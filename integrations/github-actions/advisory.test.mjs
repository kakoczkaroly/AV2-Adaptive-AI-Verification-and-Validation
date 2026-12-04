import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {policyDigest} from '../../framework/pr-evidence.mjs';
import {observeGithub} from './advisory.mjs';

const hash=value=>createHash('sha256').update(value).digest('hex');
const repo='example/checkout',base='1'.repeat(40),head='2'.repeat(40),tested='3'.repeat(40);
const artifact=Buffer.from('{"shipping":0}');
const candidate={pr:'12',head,tested,artifact:hash(artifact)};
const result={test:'pickup',testSha256:hash('assert exact zero'),status:'PASS'};
const policy={version:1,source:'github-actions',suite:'checkout',criteria:[{
  id:'pickup',revision:'1',source:'reviewed.txt',clause:'Pickup has no shipping charge.',sourceSha256:hash('Pickup free'),
  scope:['checkout.js'],scopeReason:'Reviewed scope',reviewed:[{test:'pickup',assertion:'Exact zero',testSha256:result.testSha256}]}]};
const digest=policyDigest(policy);
const plan={candidate,policySha256:digest,choices:[{criterion:'pickup',test:'pickup',reason:'Reviewed link'}]};
const receipt={candidate,policySha256:digest,id:'13.1',source:policy.source,suite:policy.suite,results:[result]};
const run={event:{pull_request:{number:12,head:{sha:head,repo:{full_name:repo}},base:{sha:base,repo:{full_name:repo}}}},
  repository:repo,githubSha:tested,checkout:tested,parents:[base,head],paths:['checkout.js'],artifact,policy,plan,receipt};

test('accepts actual checked merge identity, not only the pull request head',()=>{
  let r=observeGithub(run);assert.equal(r.decision,'EVIDENCE_COMPLETE');assert.equal(r.deploymentAuthorized,false);
  assert.equal(r.rows[0].evidenceChain.testedBuild.testedCommit,tested);
});
test('refuses old green even when build bytes match',()=>{
  const r=observeGithub({...run,receipt:{...receipt,candidate:{...candidate,tested:'4'.repeat(40)}}});
  assert.equal(r.decision,'HOLD');assert.equal(r.rows[0].reason,'RUN_STALE');
});
test('refuses a checkout-selection or base-parent mismatch',()=>{
  for (const change of [{checkout:head},{parents:[head,base]}])
    assert.deepEqual(observeGithub({...run,...change}).reasons,['GITHUB_PR_MERGE_IDENTITY_UNPROVEN']);
});
test('does not accept an unrelated repo or absent evidence',()=>{
  assert.equal(observeGithub({...run,repository:'elsewhere/repo'}).decision,'HOLD');
  assert.equal(observeGithub({...run,receipt:null}).decision,'HOLD');
});
test('rejects different artifact bytes and an unexpected policy revision',()=>{
  assert.equal(observeGithub({...run,artifact:Buffer.from('{}')}).decision,'HOLD');
  assert.equal(observeGithub({...run,receipt:{...receipt,policySha256:'0'.repeat(64)}}).decision,'HOLD');
});
test('an honestly failing reviewed test stays on HOLD',()=>{
  const r=observeGithub({...run,receipt:{...receipt,results:[{...result,status:'FAIL'}]}});
  assert.equal(r.decision,'HOLD');assert.equal(r.rows[0].reason,'TEST_FAIL');
});

test('the CLI renders an unreadable input as a non-blocking Markdown HOLD',async()=>{
  const {execFileSync}=await import('node:child_process');
  const {fileURLToPath}=await import('node:url');
  const cli=fileURLToPath(new URL('./advisory.mjs',import.meta.url));
  const rendered=execFileSync(process.execPath,[cli,'.','missing','missing','missing','missing','--markdown'],{encoding:'utf8'});
  assert.match(rendered,/HOLD/);
  assert.match(rendered,/GITHUB&#95;INPUT&#95;UNREADABLE/);
});
