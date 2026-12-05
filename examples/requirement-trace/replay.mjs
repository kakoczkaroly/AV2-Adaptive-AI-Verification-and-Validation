import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { assessRequirementTrace, compileRequirementTrace, gitTraceReader, traceSha256 } from '../../framework/requirement-trace.mjs';
import { policyDigest } from '../../framework/pr-evidence.mjs';

export const contract = 'docs/decoder-contract.md';
const weak = 'weak.test.mjs', exact = 'timing.test.mjs', control = 'prefix.test.mjs';
const id = 'UTF8-STREAM-01';
const tests = [weak, exact, control];
const header = `import test from 'node:test';
import assert from 'node:assert/strict';
import { decoder } from './decoder.mjs';
test('decoder behaviour', () => {
  const d = decoder();
`;
const bodies = {
  [weak]: `  // av2:${id}
  assert.equal(d.feed([255]) + d.flush(), '�');
`,
  [exact]: `  // av2:${id}
  assert.equal(d.feed([255]), '�');
  assert.equal(d.flush(), '');
`,
  [control]: `  assert.equal(d.feed([0xe2, 0x82]), '');
  assert.equal(d.feed([0xac]), '€');
  assert.equal(d.flush(), '');
  const prefix = decoder();
  assert.equal(prefix.feed([0xe2]), '');
  assert.equal(prefix.flush(), '�');
`
};
const decoder = defer => `export function decoder() {
  const reader = new TextDecoder();
  let deferred = [];
  return {
    feed(bytes) {
      ${defer ? 'if (!deferred.length && bytes.length === 1 && bytes[0] === 255) { deferred = bytes; return ""; }' : ''}
      const out = reader.decode(Uint8Array.from([...deferred, ...bytes]), { stream: true });
      deferred = [];
      return out;
    },
    flush() { return this.feed([]) + reader.decode(); }
  };
}
`;

// Independently authored functional fixture inspired by the public feedback, not upstream code.
export function replayWithRepo(use) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'av2-requirement-'));
  const git = (...args) => execFileSync('git', args, {cwd: dir, encoding:'utf8', stdio:['ignore','pipe','pipe']}).trim();
  const hooks = path.join(dir,'empty-hooks');
  const write = (file, value) => fs.writeFileSync(path.join(dir, file), value);
  const save = name => {
    git('add', '--all');
    git('-c', 'user.name=AV2 Demo', '-c', 'user.email=demo@example.invalid', '-c', 'core.hooksPath='+hooks, 'commit', '-qm', name);
    return git('rev-parse', 'HEAD');
  };
  try {
    git('init', '-q');
    fs.mkdirSync(hooks);
    git('config','core.autocrlf','false');
    git('config','commit.gpgsign','false');
    fs.mkdirSync(path.join(dir, 'docs'));
    write(contract, '# ' + id + '\nEmit one replacement by the end of the stream for an invalid byte.\n');
    for (const file of tests) write(file, header + bodies[file] + '});\n');
    write('decoder.mjs', decoder(true));
    const old = save('v1: final-output contract');
    write(contract, '# ' + id + '\nEmit a replacement in the same feed() call once a sequence is known to be invalid. Buffer a still-valid prefix until it completes or is flushed.\n');
    const beforeFix = save('v2: specify timing, before implementation fix');
    write('decoder.mjs', decoder(false));
    const head = save('v2: emit immediately');
    // Match the GitHub PR case: source head and actual merge checkout are distinct.
    git('branch','candidate',head);
    git('checkout','--detach',old);
    write('note.txt','Independent base-branch change.\n');
    save('Parallel base change');
    const base = git('rev-parse','HEAD');
    git('-c','user.name=AV2 Demo','-c','user.email=demo@example.invalid',
      '-c','core.hooksPath='+hooks,'merge','-q','--no-edit','--no-ff','candidate');
    const fixed = git('rev-parse','HEAD');
    function read(sha) { return gitTraceReader(dir, sha); }
    function reviewed(sha, file, assertion) {
      const bytes = read(sha);
      return { test:file, file, markerLine:6, assertion,
        requirementSha256:traceSha256(bytes(contract)), testSha256:traceSha256(bytes(file)) };
    }
    const previous = reviewed(old, weak, 'Combined output contains one replacement by flush.');
    const current = reviewed(fixed, exact, 'The same feed call returns the replacement; flush adds nothing.');
    const registry = reviews => ({version:1,source:'local-ci',suite:'decoder',criteria:[{id,contract,scope:['decoder.mjs'],reviews}]});
    function evaluate(tested, selection, registration, observe, candidateHead=tested) {
      git('checkout','--detach','-q',tested);
      const source = read(tested);
      const results = observe.map(file => {
        const run = spawnSync(process.execPath,['--test','--test-reporter=tap',file],{cwd:dir,encoding:'utf8',timeout:15000,env:{}});
        if (run.error || ![0,1].includes(run.status) || !/# tests 1\b/.test(run.stdout))
          throw Error('Fixture test did not complete: ' + file);
        return {test:file,testSha256:traceSha256(source(file)),status:run.status===0?'PASS':'FAIL'};
      });
      const candidate = {pr:'1',head:candidateHead,tested,artifact:traceSha256(source('decoder.mjs'))};
      const policy = compileRequirementTrace(registration,tested,source).policy;
      const bind={candidate,policySha256:policyDigest(policy)};
      const packet={version:1,candidate,changes:{candidate,complete:true,paths:[contract,'decoder.mjs']},
        plan:{...bind,choices:[{criterion:id,test:selection,reason:'Explicitly selected for the replay.'}]},
        run:{...bind,id:'local-'+tested.slice(0,12),source:'local-ci',suite:'decoder',results}};
      return {packet,registration,report:assessRequirementTrace(packet,registration,dir)};
    }
    const cases = {
      oldRequirement: evaluate(old,weak,registry([previous]),[weak,control]),
      staleRequirement: evaluate(fixed,weak,registry([previous]),[weak,control],head),
      greenWeakAssertion: evaluate(fixed,weak,registry([current]),[weak,control],head),
      oldImplementation: evaluate(beforeFix,exact,registry([current]),[weak,exact,control]),
      fixed: evaluate(fixed,exact,registry([current]),[weak,exact,control],head)
    };
    const stale = structuredClone(cases.fixed.packet);
    stale.run = cases.oldImplementation.packet.run;
    cases.staleRun = {packet:stale,registration:cases.fixed.registration,
      report:assessRequirementTrace(stale,cases.fixed.registration,dir)};
    return use({dir,cases,base,head,fixed,old,beforeFix,git});
  } finally { fs.rmSync(dir,{recursive:true,force:true}); }
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url)
  replayWithRepo(({cases}) => {
    for (const [name,{report:r}] of Object.entries(cases))
      console.log(name + ': ' + r.decision + ' / ' + (r.rows[0]?.traceIssue ?? r.rows[0]?.bindingIssue ??
        r.rows[0]?.reason ?? r.reasons[0]) + (r.observationCounts ? ' (' + r.observationCounts.PASS + ' passed)' : ''));
  });
