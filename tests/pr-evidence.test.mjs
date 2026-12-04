import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessPrEvidence, policyDigest, prEvidenceMarkdown } from '../framework/pr-evidence.mjs';
import { fixturePacket, fixturePolicy, allGreenPolicy } from '../examples/pr-evidence.mjs';

const ready = (edit = () => {}, policy = fixturePolicy) => {
  const packet = fixturePacket('ready');
  edit(packet);
  return assessPrEvidence(packet, policy);
};
const row = report => report.rows[0];
test('green parser is not proof of formatting; current reviewed alternative is visible without substituting it', () => {
  const report = assessPrEvidence(fixturePacket(), fixturePolicy);
  assert.equal(report.decision, 'HOLD');
  assert.equal(row(report).execution, 'PASS');
  assert.equal(row(report).reason, 'UNREVIEWED_SELECTION');
  assert.deepEqual(row(report).reviewedPasses.map(x => x.test), ['default-bytes']);
  assert.equal(report.tests.find(x => x.test === 'default-bytes').disposition, 'REVIEWED_FOR_AFFECTED_CRITERION_NOT_SELECTED');
  assert.equal(report.deploymentAuthorized, false);
});
test('reviewed current pass is enough for the criterion; unaffected skipped test is not a pass and does not hold', () => {
  const report = ready();
  assert.equal(report.decision, 'EVIDENCE_COMPLETE');
  assert.equal(row(report).status, 'VERIFIED');
  assert.equal(report.rows[1].status, 'NOT_APPLICABLE');
  assert.deepEqual(report.tests.find(x => x.test === 'profile-display'), {test: 'profile-display', status: 'SKIPPED',
    disposition: 'OUTSIDE_AFFECTED_CRITERIA', selectedFor: [], reviewedFor: ['profile-label']});
});
test('a relevant skipped or absent test holds; absence is distinct from explicit skip', () => {
  assert.equal(row(ready(p => p.run.results[1].status = 'SKIPPED')).reason, 'TEST_SKIPPED');
  const absent = ready(p => p.run.results.splice(1, 1));
  assert.equal(row(absent).reason, 'TEST_NOT_RUN');
  assert.equal(absent.tests.find(x => x.test === 'default-bytes').status, 'NOT_REPORTED');
});
test('observed regression and unrelated run failures remain visible', () => {
  const report = assessPrEvidence(fixturePacket('regression'), fixturePolicy);
  assert.equal(row(report).reason, 'TEST_FAIL');
  assert.equal(report.tests.find(x => x.test === 'parse-json').status, 'PASS');
  assert.equal(report.tests.find(x => x.test === 'default-bytes').status, 'FAIL');
  assert.equal(row(ready(p => p.run.results[1].status = 'ERROR')).reason, 'TEST_ERROR');
  const unrelated = ready(p => p.run.results[2].status = 'FAIL');
  assert.equal(unrelated.decision, 'HOLD');
  assert.ok(unrelated.reasons.includes('CI_FAILURE_OBSERVED'));
});
test('a stale green run cannot appear as current at criterion or test level', () => {
  const report = assessPrEvidence(fixturePacket('stale'), fixturePolicy);
  assert.equal(row(report).reason, 'RUN_STALE');
  assert.equal(row(report).execution, null);
  assert.deepEqual(row(report).reviewedPasses, []);
  assert.ok(report.tests.every(r => r.status === 'NOT_REPORTED'));
});
test('independent PR head, tested commit, PR identifier and artifact comparisons', () => {
  const fields = { pr: 'demo-2', head: '1'.repeat(40), tested: '2'.repeat(40), artifact: '3'.repeat(64) };
  for (const [k,v] of Object.entries(fields))
    assert.equal(row(ready(p => p.run.candidate = {...p.candidate, [k]:v})).reason, 'RUN_STALE', k);
});
test('policy changes, wrong source/suite, and old test bytes do not count as current proof', () => {
  const changed = structuredClone(fixturePolicy);
  changed.criteria[0].revision = '3';
  assert.equal(row(ready(() => {}, changed)).reason, 'PLAN_STALE');
  assert.equal(row(ready(p => p.run.policySha256 = 'f'.repeat(64))).reason, 'RUN_STALE');
  for (const k of ['source', 'suite'])
    assert.equal(row(ready(p => p.run[k] = 'untrusted')).reason, 'RUN_WRONG_SOURCE_OR_SUITE');
  assert.equal(row(ready(p => p.run.results[1].testSha256 = 'f'.repeat(64))).reason, 'TEST_ASSERTION_VERSION_MISMATCH');
});
test('uncertain, mismatched and unmapped changed paths fail closed', () => {
  for (const edit of [p => p.changes.complete = false, p => p.changes.candidate = {...p.candidate, head: 'f'.repeat(40)},
    p => p.changes.paths = ['../status/render.mjs'], p => p.changes.paths.push('status/render.mjs')]) {
    const report = ready(edit);
    assert.ok(report.rows.every(r => r.reason === 'CHANGE_SCOPE_UNKNOWN'));
  }
  const unknown = ready(p => p.changes.paths.push('status-old/render.mjs'));
  assert.ok(unknown.reasons.includes('UNMAPPED_CHANGED_PATHS'));
  assert.equal(unknown.rows[1].reason, 'CHANGE_SCOPE_UNKNOWN');
});
test('global rules run on changed paths without making the path map complete', () => {
  const policy = structuredClone(fixturePolicy);
  policy.criteria[0].scope.push('*');
  const report = ready(p => {
    p.changes.paths = ['new/module.mjs'];
    p.plan.policySha256 = p.run.policySha256 = policyDigest(policy);
  }, policy);
  assert.equal(row(report).status, 'VERIFIED');
  assert.equal(report.decision, 'HOLD');
  assert.deepEqual(report.unmappedPaths, ['new/module.mjs']);
});
test('empty trusted diff is neutral evidence, not a green verdict', () => {
  const report = ready(p => {p.changes.paths = []; delete p.plan; delete p.run;});
  assert.equal(report.decision, 'NO_APPLICABLE_CRITERIA');
  assert.ok(report.rows.every(r => r.status === 'NOT_APPLICABLE'));
});
test('missing plan, choices, runs and invalid duplicated observations hold', () => {
  const cases = [
    [p => delete p.plan, 'PLAN_MISSING'],
    [p => p.plan.choices.push(p.plan.choices[0]), 'PLAN_INVALID'],
    [p => p.plan.choices[0].test = null, 'MISSING_TEST_SELECTION'],
    [p => {p.plan.choices = [];}, 'MISSING_TEST_SELECTION'],
    [p => delete p.run, 'RUN_MISSING'],
    [p => p.run.results.push(p.run.results[0]), 'RUN_INVALID'],
    [p => p.run.results[0].status = 'NEUTRAL', 'RUN_INVALID']
  ];
  for (const [edit, reason] of cases) assert.equal(row(ready(edit)).reason, reason);
});
test('invalid protected policy and candidate cannot produce a positive report', () => {
  assert.deepEqual(assessPrEvidence(fixturePacket(), {}).reasons, ['INVALID_POLICY']);
  assert.deepEqual(assessPrEvidence({}, fixturePolicy).reasons, ['INVALID_CANDIDATE']);
  const p = structuredClone(fixturePolicy);
  p.criteria[0].sourceSha256 = '';
  assert.deepEqual(assessPrEvidence(fixturePacket(), p).reasons, ['INVALID_POLICY']);
});
test('canonical policy identity is stable for property order, not criterion/array revisions', () => {
  const shuffled = Object.fromEntries(Object.entries(fixturePolicy).reverse());
  assert.equal(policyDigest(shuffled), policyDigest(fixturePolicy));
  assert.notEqual(policyDigest({...shuffled, criteria: [...shuffled.criteria].reverse()}), policyDigest(fixturePolicy));
});
test('untrusted display text is rendered literally in Markdown', () => {
  const result = ready(p => p.plan.choices[0].reason = '| [link](https://bad.invalid)\n<img src=x> @user');
  const md = prEvidenceMarkdown(result);
  assert.equal(md.includes('<img'), false);
  assert.equal(md.includes('https://'), false);
  assert.equal(md.includes('@user'), false);
  assert.match(md, /&#124;.*&#10;/);
});
test('public CLI produces JSON and Markdown, remains advisory by default, and has opt-in local exit code', () => {
  const root = mkdtempSync(join(tmpdir(), 'av2-pr-evidence-'));
  const cli = fileURLToPath(new URL('../framework/pr-evidence-cli.mjs', import.meta.url));
  try {
    const policy = join(root, 'policy.json'), packet = join(root, 'packet.json');
    writeFileSync(policy, JSON.stringify(fixturePolicy));
    writeFileSync(packet, JSON.stringify(fixturePacket()));
    const run = (...flags) => spawnSync(process.execPath, [cli, policy, packet, ...flags], { encoding: 'utf8' });
    assert.equal(run().status, 0);
    assert.equal(JSON.parse(run().stdout).decision, 'HOLD');
    assert.match(run('--markdown').stdout, /advisory/);
    assert.equal(run('--fail-on-hold').status, 2);
    assert.equal(run('--unknown').status, 1);
    writeFileSync(policy, JSON.stringify(allGreenPolicy));
    writeFileSync(packet, JSON.stringify(fixturePacket('all-green')));
    const allGreen = run('--markdown');
    assert.equal(allGreen.status, 0);
    assert.match(allGreen.stdout, /\*\*4\/5\*\* known applicable verified/);
    assert.match(allGreen.stdout, /8 passed/);
    writeFileSync(packet, 'not json');
    assert.equal(run().status, 1);
  } finally { rmSync(root, { force: true, recursive: true }); }
});

test('eight passing observations do not make five applicable business criteria verified', () => {
  const report = assessPrEvidence(fixturePacket('all-green'), allGreenPolicy);
  assert.deepEqual(report.observationCounts, {PASS: 8, FAIL: 0, SKIPPED: 0, ERROR: 0});
  assert.deepEqual(report.coverage, {verified: 4, applicable: 5, outOfScope: 1, unknown: 0});
  assert.equal(report.decision, 'HOLD');
  assert.equal(report.rows[0].reason, 'UNREVIEWED_SELECTION');
  assert.equal(report.rows[0].execution, 'PASS');
  assert.equal(report.rows[0].reviewedTestSha256, null);
  assert.ok(report.rows[0].observedTestSha256);
  assert.match(report.rows[0].nextAction, /passing alternative/);
  assert.equal(report.rows[1].impact, 'OUT_OF_SCOPE');
  const md = prEvidenceMarkdown(report);
  assert.match(md, /\*\*4\/5\*\* known applicable verified/);
  assert.match(md, /8 passed/);
  assert.match(md, /Next action/);
});

test('missing reviewed assertion is distinguishable from no selection and no run', () => {
  const policy = structuredClone(fixturePolicy);
  policy.criteria[0].reviewed = [];
  const report = ready(p => {
    p.plan.policySha256 = p.run.policySha256 = policyDigest(policy);
  }, policy);
  assert.equal(row(report).reason, 'NO_REVIEWED_TEST');
  assert.match(row(report).nextAction, /independently review/);
  const absent = ready(p => p.run.results.splice(1, 1));
  assert.equal(row(absent).reason, 'TEST_NOT_RUN');
  assert.match(row(absent).nextAction, /Run the reviewed assertion/);
  const verified = row(ready());
  assert.equal(verified.reviewedTestSha256, verified.observedTestSha256);
  assert.equal(verified.nextAction, null);
});

test('unknown scope is tracked separately but still prevents an evidence complete result', () => {
  const report = ready(p => p.changes.paths.push('new/outside-map.mjs'));
  assert.equal(report.decision, 'HOLD');
  assert.deepEqual(report.coverage, {verified: 1, applicable: 1, outOfScope: 0, unknown: 1});
  assert.equal(report.rows[1].impact, 'UNKNOWN');
  assert.match(report.rows[1].nextAction, /scope map/);
});

test('wrong artifact and old policy have separate remedies and suppress current execution counts', () => {
  const wrongCandidate = ready(p => p.run.candidate = {...p.candidate, artifact: 'f'.repeat(64)});
  assert.equal(row(wrongCandidate).bindingIssue, 'WRONG_CANDIDATE');
  assert.equal(wrongCandidate.observationCounts, null);
  assert.match(row(wrongCandidate).nextAction, /exact PR head/);
  const wrongPolicy = ready(p => p.run.policySha256 = 'f'.repeat(64));
  assert.equal(row(wrongPolicy).bindingIssue, 'WRONG_POLICY');
  assert.match(row(wrongPolicy).nextAction, /current reviewed policy/);
});

test('versioned chain joins trusted requirement, assertion, observation and exact tested build', () => {
  const p = fixturePacket('ready');
  const r = row(assessPrEvidence(p, fixturePolicy));
  const e = r.evidenceChain;
  assert.equal(e.version, 1);
  assert.deepEqual(e.requirement, {criterion:r.criterion, revision:r.revision, source:r.requirement, sha256:r.requirementSha256});
  assert.equal(e.assertion.review, 'REVIEWED_FOR_REQUIREMENT');
  assert.equal(e.assertion.reviewedSha256, r.reviewedTestSha256);
  assert.deepEqual(e.run, {id:p.run.id, source:p.run.source, suite:p.run.suite, outcome:'PASS',
    observedAssertionSha256:r.observedTestSha256, assertionMatchesReview:true});
  assert.deepEqual(e.testedBuild, {testedCommit:p.candidate.tested, artifactSha256:p.candidate.artifact});
  assert.equal(e.assurance.status, 'VERIFIED');
  assert.match(prEvidenceMarkdown(assessPrEvidence(p, fixturePolicy)), /Versioned evidence chains/);
});

test('wrong test can have genuine run evidence without a reviewed requirement-to-assertion link', () => {
  const e = row(assessPrEvidence(fixturePacket('all-green'), allGreenPolicy)).evidenceChain;
  assert.equal(e.assertion.review, 'NOT_REVIEWED_FOR_REQUIREMENT');
  assert.equal(e.assertion.reviewedSha256, null);
  assert.equal(e.run.outcome, 'PASS');
  assert.equal(e.run.assertionMatchesReview, null);
  assert.equal(e.assurance.status, 'HOLD');
});

test('stale or wrong-policy run cannot populate observed execution or tested build', () => {
  for (const edit of [p => p.run.candidate = {...p.candidate, artifact:'9'.repeat(64)}, p => p.run.policySha256 = 'f'.repeat(64)]) {
    const e = row(ready(edit)).evidenceChain;
    assert.equal(e.assertion.review, 'REVIEWED_FOR_REQUIREMENT');
    assert.equal(e.run, null);
    assert.equal(e.testedBuild, null);
    assert.equal(e.assurance.status, 'HOLD');
  }
});

test('changed test bytes remain visible but not accepted; missing and out-of-scope execution is not forged', () => {
  const e = row(ready(p => p.run.results[1].testSha256 = 'e'.repeat(64))).evidenceChain;
  assert.notEqual(e.run.observedAssertionSha256, e.assertion.reviewedSha256);
  assert.equal(e.run.assertionMatchesReview, false);
  assert.equal(e.assurance.reason, 'TEST_ASSERTION_VERSION_MISMATCH');
  const missing = row(ready(p => p.run.results.splice(1,1))).evidenceChain;
  assert.equal(missing.run, null);
  assert.equal(missing.testedBuild, null);
  const scope = ready().rows[1].evidenceChain;
  assert.equal(scope.assurance.status, 'NOT_APPLICABLE');
  assert.equal(scope.run, null);
});

test('chain demo exports a complete machine-readable target and separates ready and stale outcomes', () => {
  const example = fileURLToPath(new URL('../examples/pr-evidence.mjs', import.meta.url));
  for (const [scenario, decision] of [['ready','EVIDENCE_COMPLETE'],['stale','HOLD']]) {
    const child = spawnSync(process.execPath,[example,'--chain',scenario],{encoding:'utf8'});
    assert.equal(child.status,0,child.stderr);
    const report = JSON.parse(child.stdout);
    assert.equal(report.decision,decision);
    assert.match(report.policySha256,/^[a-f0-9]{64}$/);
    if (scenario === 'stale') assert.equal(report.chains[0].testedBuild,null);
    else assert.equal(report.chains[0].testedBuild.artifactSha256,report.candidate.artifact);
  }
});
