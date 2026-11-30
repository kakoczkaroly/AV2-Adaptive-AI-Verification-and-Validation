import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { snapshotJira, requirementRef, digest, inspectReport, planXray } from '../portable.mjs';

const read = f => JSON.parse(readFileSync(new URL('../examples/' + f + '.json', import.meta.url)));
const inspect = (b=read('binding'),r=read('report-pass')) => inspectReport(b,r);
const compareReport = (change) => {const r=read('report-pass'); change(r); return inspect(read('binding'),r);};
const hold = (x, reason) => {
  assert.equal(x.reason,reason); assert.equal(x.disposition,'HOLD');
  assert.equal(x.deployAuthorised,false); assert.equal(x.provenanceVerified,false);
};
const snapshot = () => snapshotJira(read('jira-issue'),read('scope'));

test('Jira ADF captured intact and deterministic across field order', () => {
  const x = read('jira-issue');
  const reordered = { key: x.key, id:x.id, fields: { description:x.fields.description, updated:x.fields.updated, summary:x.fields.summary }};
  assert.deepEqual(snapshotJira(reordered,read('scope')),snapshot());
  assert.deepEqual(snapshot().content.body,x.fields.description);
  assert.deepEqual(snapshot(),read('requirement-snapshot'));
});
test('same updated date but changed captured business text changes revision',()=>{
  const x=read('jira-issue');
  x.fields.description.content[0].content[0].text='Different requirement';
  assert.equal(snapshotJira(x,read('scope')).id,snapshot().id);
  assert.notEqual(snapshotJira(x,read('scope')).revisionSha256,snapshot().revisionSha256);
});
test('key rename maintains scoped issue identity; scope distinguishes otherwise identical IDs',()=>{
  const x=read('jira-issue'); x.key='MOVED-142';
  assert.equal(snapshotJira(x,read('scope')).id,snapshot().id);
  assert.notEqual(snapshotJira(x,read('scope')).revisionSha256,snapshot().revisionSha256);
  assert.notEqual(snapshotJira(x,{scopeId:'other-tenant'}).id,snapshot().id);
});
test('missing description, legacy plain text and empty ADF refused',()=>{
  for (const bad of [null,'plain string',{type:'doc',version:1,content:[]},
    {type:'doc',version:2,content:[{type:'text',text:'not v1'}]}]) {
    const x=read('jira-issue'); x.fields.description=bad;
    assert.throws(()=>snapshotJira(x,read('scope')), /INVALID_OR_EMPTY_JIRA_ADF/);
  }
});
test('pass is only a bound observation; no provenance or release authority',()=>{
  const x=inspect();
  assert.equal(x.disposition,'BOUND_PASS_OBSERVATION');
  assert.equal(x.identityMatched,true);
  assert.equal(x.deployAuthorised,false);
  assert.equal(x.provenanceVerified,false);
  assert.match(x.reportDigest,/^[a-f0-9]{64}$/);
});
test('wrong artifact or candidate ID holds',()=>{
  hold(inspect(read('binding'),read('report-wrong-artifact')),'CANDIDATE_MISMATCH');
  hold(compareReport(r=>{r.candidate.id='other';}),'CANDIDATE_MISMATCH');
});
test('stale or extra requirement revision and stale suite hold',()=>{
  hold(compareReport(r=>{r.requirementRevisions[0].revisionSha256='f'.repeat(64);}), 'REQUIREMENT_REVISION_MISMATCH');
  hold(compareReport(r=>{r.requirementRevisions.push({id:'extra',revisionSha256:'1'.repeat(64)});}), 'REQUIREMENT_REVISION_MISMATCH');
  hold(compareReport(r=>{r.suiteRevision='gift-checks@2';}), 'SUITE_REVISION_MISMATCH');
});
test('missing, failed, skipped or errored required checks hold',()=>{
  hold(compareReport(r=>{r.results.pop();}), 'MISSING_REQUIRED_CHECK');
  for(const status of ['FAIL','SKIP','ERROR']) hold(compareReport(r=>{r.results[0].status=status;}), 'REQUIRED_CHECK_NOT_PASS');
});
test('unknown statuses, duplicate result IDs and duplicate requirement IDs hold',()=>{
  hold(compareReport(r=>{r.results[0].status='SUCCESS';}), 'INVALID_CHECK_RESULT');
  hold(compareReport(r=>{r.results.push(r.results[0]);}), 'DUPLICATE_CHECK_ID');
  hold(compareReport(r=>{r.requirementRevisions.push(r.requirementRevisions[0]);}), 'DUPLICATE_REQUIREMENT_ID');
});
test('missing or speculative binding fields prevent a pass',()=>{
  const b=read('binding'); delete b.requiredCheckIds;
  hold(inspect(b),'INVALID_BINDING');
  hold(compareReport(r=>{r.deployAuthorised=true;}),'INVALID_PORTABLE_REPORT');
});
test('generic requirement reference checks the snapshot digest and can read non-Jira input', () => {
  const snapshot = {
    schema: 'av2.requirement-snapshot/v1', id:'local:ticket:42',
    source:{system:'local-tracker',revisionKind:'selected-content-sha256',recordedRevision:'v3'},
    content:{title:'Gift receipt rule',format:'plain-text',body:'The price must not appear.'}
  };
  const full = {...snapshot, revisionSha256:digest(snapshot)};
  assert.deepEqual(requirementRef(full),{id:full.id,revisionSha256:full.revisionSha256});
  assert.deepEqual(requirementRef(read('requirement-snapshot')),read('binding').requirementRevisions[0]);
  full.content.body='Changed after capture.';
  assert.throws(()=>requirementRef(full),/REQUIREMENT_SNAPSHOT_DIGEST_MISMATCH/);
});

test('Xray offline preview uses only existing test/exec references, preserves local inspection',()=>{
  const b=read('binding'), m=read('xray-mapping');
  for(const [fixture,status] of [['report-pass','PASSED'],['report-fail','FAILED']]){
    const x=planXray(b,read(fixture),m);
    assert.deepEqual(x.payload,{testExecutionKey:'SHOP-160',tests:[{testKey:'SHOP-71',status},{testKey:'SHOP-72',status:'PASSED'}]});
    assert.equal(x.networkWritePerformed,false);
    assert.equal(x.offlinePreview,true);
    assert.equal(x.inspection.deployAuthorised,false);
  }
});
test('Xray preview fails for wrong artifacts, missing checks, skipped statuses and ambiguous mappings',()=>{
  const b=read('binding'),m=read('xray-mapping'),r=read('report-pass');
  assert.throws(()=>planXray(b,read('report-wrong-artifact'),m),/CANDIDATE_MISMATCH/);
  const partial=structuredClone(r); partial.results.pop();
  assert.throws(()=>planXray(b,partial,m),/MISSING_REQUIRED_CHECK/);
  const skipped=structuredClone(r); skipped.results[0].status='SKIP';
  assert.throws(()=>planXray(b,skipped,m),/UNMAPPABLE_XRAY_STATUS/);
  const noBinding=structuredClone(m); delete noBinding.testKeys['normal-receipt-keeps-price'];
  assert.throws(()=>planXray(b,r,noBinding),/INCOMPLETE_OR_INVALID_XRAY_MAPPING/);
  m.testKeys['gift-receipt-no-price']='SHOP-72';
  assert.throws(()=>planXray(b,r,m),/DUPLICATE_OR_OVERLAPPING_XRAY_TEST_KEY/);
});
test('CLI exit codes, stdout JSON and no raw parsing errors',()=>{
  const root = new URL('../',import.meta.url);
  const run = (...args) => spawnSync(process.execPath,['cli.mjs',...args],{cwd:root,encoding:'utf8'});
  const args=['inspect','examples/binding.json'];
  const positive=run(...args,'examples/report-pass.json');
  assert.equal(positive.status,0);
  assert.equal(JSON.parse(positive.stdout).disposition,'BOUND_PASS_OBSERVATION');
  const mismatch=run(...args,'examples/report-wrong-artifact.json');
  assert.equal(mismatch.status,2);
  assert.equal(JSON.parse(mismatch.stdout).reason,'CANDIDATE_MISMATCH');
  const unreadable=run(...args,'test-does-not-exist.json');
  assert.equal(unreadable.status,2);
  assert.equal(JSON.parse(unreadable.stdout).reason,'INPUT_UNREADABLE_OR_INVALID_JSON');
  const x=run('xray-preview','examples/binding.json','examples/report-fail.json','examples/xray-mapping.json');
  assert.equal(x.status,2);
  assert.equal(JSON.parse(x.stdout).payload.tests[0].status,'FAILED');
  const ref = run('requirement-ref','examples/requirement-snapshot.json');
  assert.equal(ref.status,0);
  assert.deepEqual(JSON.parse(ref.stdout),read('binding').requirementRevisions[0]);
  assert.equal(run().status,1);
});
