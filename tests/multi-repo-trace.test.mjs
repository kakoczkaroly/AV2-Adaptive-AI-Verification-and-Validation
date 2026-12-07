import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { assessRequirementTrace, compileMultiRepoTrace, traceSha256 } from '../framework/requirement-trace.mjs';
import { policyDigest, prEvidenceMarkdown } from '../framework/pr-evidence.mjs';

test('versioned application and test checkouts', async t => {
  const temp = mkdtempSync(join(tmpdir(), 'av2-checkouts-'));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  const app = join(temp, 'application'), tests = join(temp, 'tests');
  const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], {encoding:'utf8', stdio:['ignore','pipe','pipe']}).trim();
  for (const root of [app, tests]) {
    mkdirSync(root);
    git(root, 'init', '-q', '--object-format=sha1');
    git(root, 'config', 'user.email', 'local@example.invalid');
    git(root, 'config', 'user.name', 'AV2 test');
  }
  const save = (root, file, body) => {
    writeFileSync(join(root, file), body);
    git(root, 'add', file);
    git(root, 'commit', '-qm', file);
    return git(root, 'rev-parse', 'HEAD');
  };
  const oldApp = save(app, 'app.js', 'old build');
  const appHead = save(app, 'app.js', 'new build');
  const rule = '# DRIVE-01\nPreview identity follows next and previous.\n';
  const reviewed = '// av2:DRIVE-01\nassert.deepEqual(actual, ["A", "B", "A"]);\n';
  // Same path exists in each repository; only the test tree can supply the assertion.
  const testedApp = save(app, 'drive.spec.js', '// wrong repository\n');
  save(tests, 'contract.md', rule);
  const oldTest = save(tests, 'drive.spec.js', '// av2:DRIVE-01\nassert(previewOpened);\n');
  const testedTest = save(tests, 'drive.spec.js', reviewed);
  const sameFileNewCommit = save(tests, 'configuration.json', '{}\n');
  const registry = {version:2, source:'local', suite:'drive', applicationRepository:'example/app',
    testRepository:'example/tests', criteria:[{id:'DRIVE-01', contract:'contract.md', contractRepository:'tests',
      scope:['app.js'], reviews:[{test:'navigation', file:'drive.spec.js', markerLine:1,
        requirementSha256:traceSha256(rule), testSha256:traceSha256(reviewed),
        assertion:'Assert A, then B, then A.'}]}]};
  const candidate = {pr:'2403', head:appHead, tested:testedApp, artifact:traceSha256('new build'),
    checkouts:{applicationRepository:'example/app', testRepository:'example/tests', testCheckout:testedTest}};
  const digest = policyDigest(compileMultiRepoTrace(registry,candidate,app,tests).policy);
  const packet = {version:1, candidate, changes:{candidate:{...candidate},complete:true,paths:['app.js']},
    plan:{candidate:{...candidate},policySha256:digest,choices:[{criterion:'DRIVE-01',test:'navigation',reason:'Choose identity check'}]},
    run:{candidate:{...candidate},policySha256:digest,source:'local',suite:'drive',id:'local-1',
      results:[{test:'navigation',status:'PASS',testSha256:traceSha256(reviewed)}]}};
  const evaluate = (p=packet,r=registry,a=app,b=tests) => assessRequirementTrace(p,r,a,b);
  await t.test('both full checkouts appear separately in JSON and markdown', () => {
    const report = evaluate();
    assert.equal(report.decision,'EVIDENCE_COMPLETE');
    assert.equal(report.deploymentAuthorized,false);
    assert.deepEqual(report.rows[0].evidenceChain.testedBuild,{testedCommit:testedApp,artifactSha256:candidate.artifact,...candidate.checkouts});
    assert.equal(report.rows[0].evidenceChain.assertion.reviewedLocation.checkout,testedTest);
    assert.match(prEvidenceMarkdown(report),new RegExp(testedTest));
    assert.match(prEvidenceMarkdown(report),/Test repository:/);
  });
  await t.test('same test file at a different checkout is not the same run or plan', () => {
    for (const key of ['plan','run']) {
      const p=structuredClone(packet);
      p[key].candidate.checkouts={...candidate.checkouts,testCheckout:sameFileNewCommit};
      const report=evaluate(p);
      assert.equal(report.decision,'HOLD');
      assert.equal(report.rows[0].bindingIssue,'WRONG_TEST_CHECKOUT');
      assert.equal(report.rows[0].evidenceChain.testedBuild,null);
    }
  });
  await t.test('wrong application checkout remains a distinct stale cause', () => {
    const p=structuredClone(packet);
    p.run.candidate.tested=oldApp;
    assert.equal(evaluate(p).rows[0].bindingIssue,'WRONG_CANDIDATE');
  });
  await t.test('missing or wrong repository identity never verifies a run', () => {
    for (const checkouts of [undefined, {...candidate.checkouts,testRepository:'example/other'}]) {
      const p=structuredClone(packet);
      p.run.candidate.checkouts=checkouts;
      assert.equal(evaluate(p).rows[0].bindingIssue,'WRONG_TEST_CHECKOUT');
    }
    const p=structuredClone(packet);
    p.candidate.checkouts={...candidate.checkouts,testRepository:'example/other'};
    assert.deepEqual(evaluate(p).reasons,['TRACE_CHECKOUT_IDENTITY_MISMATCH']);
  });
  await t.test('old test contents do not borrow independently reviewed assertions', () => {
    const p=structuredClone(packet), c={...candidate,checkouts:{...candidate.checkouts,testCheckout:oldTest}};
    for (const section of ['changes','plan','run']) p[section].candidate=c;
    p.candidate=c;
    p.plan.policySha256=p.run.policySha256=policyDigest(compileMultiRepoTrace(registry,c,app,tests).policy);
    assert.equal(evaluate(p).rows[0].traceIssue,'ASSERTION_SOURCE_CHANGED');
  });
  await t.test('wrong or reused roots cannot turn a true result into evidence', () => {
    for (const b of [app,join(temp,'missing')]) assert.equal(evaluate(packet,registry,app,b).decision,'HOLD');
    assert.equal(evaluate(packet,registry,tests,app).decision,'HOLD');
    const p=structuredClone(packet);
    p.candidate.checkouts={...candidate.checkouts,testCheckout:'f'.repeat(40)};
    assert.deepEqual(evaluate(p).reasons,['TRACE_CHECKOUT_OR_CONTRACT_UNREADABLE']);
  });
  await t.test('v1 cannot silently consume v2 checkouts', () => {
    assert.deepEqual(evaluate(packet,{...registry,version:1}).reasons,['TRACE_REGISTRY_V2_REQUIRED']);
  });
  await t.test('an identically named file in the application repo is not implicitly in scope', () => {
    const p=structuredClone(packet);
    p.changes.paths=['drive.spec.js'];
    const report=evaluate(p);
    assert.equal(report.decision,'HOLD');
    assert.deepEqual(report.unmappedPaths,['drive.spec.js']);
  });
  await t.test('contract can live in application repo rather than test repo', () => {
    const c={...candidate,tested:save(app,'contract.md',rule)};
    const r=structuredClone(registry);
    r.criteria[0].contractRepository='application';
    const p=structuredClone(packet);
    p.candidate=c;
    for (const section of ['changes','plan','run']) p[section].candidate=c;
    p.plan.policySha256=p.run.policySha256=policyDigest(compileMultiRepoTrace(r,c,app,tests).policy);
    const report=evaluate(p,r);
    assert.equal(report.decision,'EVIDENCE_COMPLETE');
    assert.equal(report.rows[0].requirement,'example/app@'+c.tested+':contract.md');
  });
  await t.test('CLI reads separate trusted roots and fails clearly if omitted', () => {
    const r=join(temp,'registry.json'),p=join(temp,'packet.json');
    writeFileSync(r,JSON.stringify(registry)); writeFileSync(p,JSON.stringify(packet));
    const cli=(...extra)=>spawnSync(process.execPath,['framework/pr-evidence-cli.mjs',r,p,'--trace-root='+app,...extra],{encoding:'utf8'});
    assert.equal(JSON.parse(cli('--trace-test-root='+tests).stdout).decision,'EVIDENCE_COMPLETE');
    assert.equal(cli().status,1);
    assert.equal(cli('--trace-test-root='+tests,'--trace-test-root='+tests).status,1);
  });
});
