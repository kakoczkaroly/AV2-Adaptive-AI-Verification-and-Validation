import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { mutationAdvisory, sha } from './mutation-advisory.mjs';

const withoutPath = process.env.AV2_VERIFY_WITHOUT;
const withPath = process.env.AV2_VERIFY_WITH;
if (!withoutPath || !withPath) throw new Error('Set AV2_VERIFY_WITHOUT and AV2_VERIFY_WITH to both result folders.');
const read = (p) => readFile(p);
const json = async (p) => JSON.parse(await read(p));
const map = await json(new URL('./map.json',import.meta.url));
for (const [suite, decision, status] of [['weak','HOLD','TEST_GAP'],['strong','EVIDENCE_COMPLETE','DETECTED_BY_SUITE']]) {
  const absent = await json(resolve(withoutPath,suite+'.json'));
  const added = await json(resolve(withPath,suite+'.json'));
  const bytes = await read(resolve(withPath,suite+'.stryker.json'));
  const raw = JSON.parse(bytes);
  const target = raw.files[map.file].mutants.find(m=>m.replacement===map.replacement);
  const core = added.av2;
  const input = { digest: core.candidate.tested, sourceSha256:core.candidate.artifact,
    requirementSha256:core.rows[0].requirementSha256 };
  const measure = { raw:bytes, receipt:{candidate:core.candidate,policySha256:core.policySha256,
    inputSha256:input.digest,reportSha256:sha(bytes)} };
  const altered = fn => {
    const report = structuredClone(raw);
    fn(report);
    const rawBytes = Buffer.from(JSON.stringify(report));
    return {raw:rawBytes,receipt:{...measure.receipt,reportSha256:sha(rawBytes)}};
  };
  test(suite+' — AV² decision and full report unchanged',()=>{
    assert.deepEqual(absent.av2,core);
    assert.equal(core.decision,decision);
    assert.equal(core.deploymentAuthorized,false);
    assert.equal(absent.mutation.status,'DISABLED');
  });
  test(suite+' — reads a real Stryker mutation for the mapped rule',()=>{
    assert.equal(added.mutation.status,status);
    assert.equal(added.mutation.criterion,map.criterion);
    assert.equal(added.mutation.affectsDecision,false);
    assert.equal(added.mutation.reportSha256,sha(bytes));
    assert.equal(target.status,suite==='weak'?'Survived':'Killed');
    if (suite==='strong') {
      assert.match(target.statusReason,/fail 1/);
      assert.match(target.statusReason,/boundary: exactly 6 guests are allowed/);
    } else assert.match(added.mutation.recommendation,/pontosan 6/);
  });
  test(suite+' — rejects a different candidate, test suite, or source',()=>{
    assert.equal(mutationAdvisory(core,{...measure,receipt:{...measure.receipt,candidate:{...core.candidate,head:'f'.repeat(64)}}},map,input).reason,'INPUT_MISMATCH');
    assert.equal(mutationAdvisory(core,{...measure,receipt:{...measure.receipt,inputSha256:'0'.repeat(64)}},map,input).reason,'INPUT_MISMATCH');
    const changed = altered(report => { report.files[map.file].source+='\n'; });
    assert.equal(mutationAdvisory(core,changed,map,input).reason,'SOURCE_MISMATCH');
  });
  test(suite+' — changing report bytes without changing the receipt is not accepted',()=>{
    assert.equal(mutationAdvisory(core,{...measure,raw:Buffer.concat([bytes,Buffer.from(' ')])},map,input).reason,'REPORT_DIGEST_MISMATCH');
    const invalid = Buffer.from('not JSON');
    assert.equal(mutationAdvisory(core,{raw:invalid,receipt:{...measure.receipt,reportSha256:sha(invalid)}},map,input).reason,'MALFORMED_REPORT');
  });
  test(suite+' — timeouts, missing reports and unmatched mutations are not success',()=>{
    assert.equal(mutationAdvisory(core,null,map,input).status,'UNVERIFIED');
    const changed = altered(report => { report.files[map.file].mutants.find(m=>m.replacement===map.replacement).status='Timeout'; });
    assert.equal(mutationAdvisory(core,changed,map,input).reason,'MUTATION_NOT_CONCLUSIVE');
    assert.equal(mutationAdvisory(core,measure,{...map,replacement:'guests < 5'},input).reason,'MUTATION_MISSING_OR_AMBIGUOUS');
  });
}
