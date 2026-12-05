import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { gitTraceReader, assessRequirementTrace, compileRequirementTrace, traceSha256 } from '../framework/requirement-trace.mjs';
import { prEvidenceMarkdown, policyDigest } from '../framework/pr-evidence.mjs';
import { observeGithub } from '../integrations/github-actions/advisory.mjs';
import { replayWithRepo, contract } from '../examples/requirement-trace/replay.mjs';

test('versioned trace: functional replay, provenance, fail-closed paths and supported entry points', async t => {
  const assertions = [];
  replayWithRepo(({dir,cases:c,base,head,fixed,old}) => {
    const check = (name, f) => assertions.push([name, (()=>{try {f();return null;} catch(e){return e;}})()]);
    const good = c.fixed, row = name => c[name].report.rows[0];
    const assess = (packet=good.packet, registry=good.registration) => assessRequirementTrace(packet,registry,dir);
    check('old contract evidence was valid against its own revision', () => assert.equal(c.oldRequirement.report.decision,'EVIDENCE_COMPLETE'));
    check('green weak assertion is not evidence even with a matching requirement ID in its source', () => {
      assert.equal(c.greenWeakAssertion.report.decision,'HOLD');
      assert.equal(c.greenWeakAssertion.report.observationCounts.PASS,2);
      assert.equal(row('greenWeakAssertion').reason,'UNREVIEWED_SELECTION');
    });
    check('a green check against a previous approved contract is stale', () => {
      assert.equal(c.staleRequirement.report.decision,'HOLD');
      assert.equal(row('staleRequirement').traceIssue,'REQUIREMENT_REVISION_MISMATCH');
      assert.match(prEvidenceMarkdown(c.staleRequirement.report),/REQUIREMENT&#95;REVISION/);
    });
    check('strong timing assertion detects the earlier implementation', () => {
      assert.equal(c.oldImplementation.report.decision,'HOLD');
      assert.equal(row('oldImplementation').reason,'TEST_FAIL');
      assert.equal(c.oldImplementation.report.observationCounts.PASS,2);
    });
    check('strong assertion and split-prefix controls pass on the current checkout', () => {
      assert.equal(good.report.decision,'EVIDENCE_COMPLETE');
      assert.equal(good.report.observationCounts.PASS,3);
      assert.equal(good.report.deploymentAuthorized,false);
      assert.notEqual(head,fixed);
      assert.equal(good.report.candidate.head,head);
      assert.equal(good.report.candidate.tested,fixed);
      assert.deepEqual(row('fixed').evidenceChain.assertion.reviewedLocation,
        {file:'timing.test.mjs',markerLine:6});
    });
    check('previous run is held and not attributed to the new candidate', () => {
      assert.equal(c.staleRun.report.decision,'HOLD');
      assert.equal(row('staleRun').bindingIssue,'WRONG_CANDIDATE');
      assert.equal(c.staleRun.report.observationCounts,null);
    });
    check('an unchanged canonical contract keeps its revision across unrelated merge changes', () => {
      const readHead=gitTraceReader(dir,head), readFixed=gitTraceReader(dir,fixed);
      assert.equal(traceSha256(readHead(contract)),traceSha256(readFixed(contract)));
      assert.notEqual(traceSha256(readFixed(contract)),traceSha256(gitTraceReader(dir,old)(contract)));
      assert.equal(row('fixed').evidenceChain.requirement.source,fixed+':'+contract);
    });
    check('local edited worktree does not replace tested committed source', () => {
      fs.writeFileSync(resolve(dir,contract),'not the tested contract');
      assert.equal(assess().decision,'EVIDENCE_COMPLETE');
    });
    check('missing marker, tampered hash and unbound observed test result are not verified', () => {
      for (const [key,value,reason] of [['markerLine',1,'ASSERTION_MARKER_MISSING_OR_MOVED'],
          ['testSha256','f'.repeat(64),'ASSERTION_SOURCE_CHANGED']]) {
        const reg=structuredClone(good.registration);
        reg.criteria[0].reviews[0][key]=value;
        const p=structuredClone(good.packet);
        // Produce a fresh receipt for the altered registry to isolate the review check.
        const {policy}=compileRequirementTrace(reg,fixed,gitTraceReader(dir,fixed));
        p.plan.policySha256=p.run.policySha256=policyDigest(policy);
        assert.equal(assess(p,reg).rows[0].traceIssue,reason);
      }
      const p=structuredClone(good.packet);
      p.run.results.find(x=>x.test==='timing.test.mjs').testSha256='f'.repeat(64);
      assert.equal(assess(p).rows[0].reason,'TEST_ASSERTION_VERSION_MISMATCH');
    });
    check('duplicate and missing contracts fail closed; traversal does not resolve', () => {
      const bad=structuredClone(good.registration);
      bad.criteria.push(bad.criteria[0]);
      assert.equal(assess(good.packet,bad).reasons[0],'TRACE_REGISTRY_OR_CONTRACT_UNREADABLE');
      for (const file of ['../leak','docs/missing.md','docs']) {
        const reg=structuredClone(good.registration);reg.criteria[0].contract=file;
        assert.equal(assess(good.packet,reg).decision,'HOLD');
      }
    });
    check('contract-only and test-only changes are automatically in scope', () => {
      for (const file of [contract,'timing.test.mjs']) {
        const p=structuredClone(good.packet);p.changes.paths=[file];
        assert.equal(assess(p).rows[0].impact,'APPLICABLE');
      }
    });
    check('CLI returns JSON and markdown, and sets HOLD status only when requested', () => {
      const r=resolve(dir,'registry.json'), p=resolve(dir,'packet.json');
      fs.writeFileSync(r,JSON.stringify(good.registration)); fs.writeFileSync(p,JSON.stringify(good.packet));
      const cli=(...flags)=>spawnSync(process.execPath,['framework/pr-evidence-cli.mjs',r,p,'--trace-root='+dir,...flags],{encoding:'utf8'});
      assert.equal(JSON.parse(cli().stdout).decision,'EVIDENCE_COMPLETE');
      assert.match(cli('--markdown').stdout,/Versioned evidence chains/);
      fs.writeFileSync(p,JSON.stringify(c.staleRun.packet));
      assert.equal(cli().status,0);
      assert.equal(cli('--fail-on-hold').status,2);
    });
    check('GitHub opt-in binds actual merge SHA and rejects mismatched checkout', () => {
      const repo='example/decoder';
      const opts={event:{pull_request:{number:1,head:{sha:head,repo:{full_name:repo}},base:{sha:base,repo:{full_name:repo}}}},
        repository:repo,githubSha:fixed,checkout:fixed,parents:[base,head],paths:[contract],
        artifact:gitTraceReader(dir,fixed)('decoder.mjs'),policy:good.registration,plan:good.packet.plan,
        receipt:good.packet.run,traceRoot:dir};
      assert.equal(observeGithub(opts).decision,'EVIDENCE_COMPLETE');
      assert.equal(observeGithub({...opts,checkout:head}).reasons[0],'GITHUB_PR_MERGE_IDENTITY_UNPROVEN');
    });
  });
  for (const [name,error] of assertions) await t.test(name,()=>{if(error)throw error;});
});
