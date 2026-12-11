import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { digest } from '../../framework/assurance.mjs';

const source = readFileSync(new URL('../../framework/assurance.mjs', import.meta.url), 'utf8');
const candidate = { id: 'release', artifact: digest('reference') };
const policy = { contract: 'refund', suite: 'approved', source: 'qa', expected: { paid: 1 } };
const report = { candidate: candidate.id, artifact: candidate.artifact, contract: policy.contract,
  suite: policy.suite, source: policy.source, results: [{ id: 'paid', observed: 1 }] };
const probes = [
  ['valid', {}, 'ELIGIBLE'],
  ['wrong artifact', {artifact: digest('other')}, 'HOLD'],
  ['wrong source', {source: 'other'}, 'HOLD'],
  ['wrong suite', {suite: 'old'}, 'HOLD'],
  ['missing assertion', {results: []}, 'HOLD'],
  ['failed assertion', {results: [{id:'paid',observed:0}]}, 'HOLD']
];
async function failures(code) {
  const {evaluate} = await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  return probes.filter(([, delta, expected]) => {
    const verdict = evaluate({candidate,report:{...report,...delta}},policy);
    return verdict.decision !== expected || verdict.deployAuthorised !== false;
  }).map(([name])=>name);
}
assert.deepEqual(await failures(source), []);
const edits = [
  ['artifact comparison','!timingSafeEqual','false && !timingSafeEqual'],
  ['report source','report.source !== policy.source','false'],
  ['suite identity','report.suite !== policy.suite','false'],
  ['required checks',"checks.some(x => x.status !== 'PASS')",'false'],
  ['deployment flag','deployAuthorised: false','deployAuthorised: true']
];
let count = 0;
for (const [name, before, after] of edits) {
  const matches = [...source.matchAll(new RegExp(before.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'g'))];
  assert.ok(matches.length, 'Mutation site missing: '+name);
  for (const {index} of matches) {
    const killedBy = await failures(source.slice(0,index)+after+source.slice(index+before.length));
    assert.ok(killedBy.length,'Surviving evaluator mutant: '+name);
    console.log(name, index, killedBy.join(', '));
    count++;
  }
}
console.log(JSON.stringify({reference:'PASS',evaluatorMutantsCaught:count}));
