import assert from 'node:assert/strict';
import { test } from 'node:test';
import { assessRegressionContinuity as assess } from '../framework/regression-continuity.mjs';
import { fixture, policy } from '../examples/regression-continuity.mjs';

const evaluate = (edit, clean = true) => {
  const { input } = fixture(!clean);
  edit?.(input);
  return assess(policy, input);
};
const reason = (edit, expected) => {
  const result = evaluate(edit);
  assert.equal(result.decision, 'HOLD');
  assert.ok(result.reasons.includes(expected), JSON.stringify(result));
  assert.equal(result.deploymentAuthorized, false);
};
test('real assertions: green smoke misses the returned defect; reviewed test catches it again', () => {
  const { input, observations } = fixture();
  assert.deepEqual(Object.values(observations).map(x => x.weakTest), ['PASS', 'PASS', 'PASS']);
  const result = assess(policy, input);
  assert.deepEqual(result.stages.map(x => x.outcome), ['FAIL', 'PASS', 'FAIL']);
  assert.equal(result.qualification, 'FAIL_THEN_PASS');
  assert.deepEqual(result.reasons, ['REGRESSION_CAUGHT']);
});
test('clean distinct later PR establishes continuity, not deployment authority', () => {
  const result = evaluate();
  assert.deepEqual(result.stages.map(x => x.outcome), ['FAIL', 'PASS', 'PASS']);
  assert.equal(result.decision, 'CONTINUITY_VERIFIED');
  assert.equal(result.deploymentAuthorized, false);
});
test('no independent version-bound approval means HOLD', () => {
  for (const edit of [i => { delete i.approval; },
    i => { i.approval.reviewer = i.approval.author.toUpperCase(); },
    i => { i.approval.testSha256 = 'f'.repeat(64); },
    i => { i.approval.policySha256 = 'f'.repeat(64); }]) reason(edit, 'INDEPENDENT_APPROVAL_REQUIRED');
});
test('a report cannot choose its own replacement candidate', () => {
  reason(i => { i.expected.later.artifact = 'f'.repeat(64); }, 'CANDIDATE_IDENTITY_MISMATCH');
});
test('later replay needs a separate PR, distinct revision and fresh run IDs', () => {
  reason(i => { i.expected.later.pr = i.cases.later.candidate.pr = i.expected.fixed.pr; }, 'DISTINCT_REVISIONS_AND_LATER_PR_REQUIRED');
  reason(i => { i.expected.later.artifact = i.cases.later.candidate.artifact = i.expected.fixed.artifact; }, 'DISTINCT_REVISIONS_AND_LATER_PR_REQUIRED');
  reason(i => { i.cases.later.run.id = i.cases.fixed.run.id; }, 'DISTINCT_CURRENT_RUNS_REQUIRED');
});
test('reusing the fixed run on the next PR cannot count', () => {
  reason(i => { i.cases.later.run = i.cases.fixed.run; }, 'DISTINCT_CURRENT_RUNS_REQUIRED');
});
test('baseline must fail its matching assertion, not merely error or pass', () => {
  for (const status of ['ERROR', 'PASS']) reason(i => { i.cases.before.run.results[1].status = status; },
    'BASELINE_DID_NOT_DEMONSTRATE_DEFECT');
});
test('green replacement, changed assertion bytes and skipped replay do not count', () => {
  for (const edit of [i => { i.cases.later.plan.choices[0].test = 'detail-opens'; },
    i => { i.cases.later.run.results[1].testSha256 = 'f'.repeat(64); },
    i => { i.cases.later.run.results[1].status = 'SKIPPED'; },
    i => { i.cases.later.run.results.pop(); }]) reason(edit, 'LATER_REPLAY_UNPROVEN');
});
test('failed fixed assertion prevents qualification', () => {
  reason(i => { i.cases.fixed.run.results[1].status = 'FAIL'; }, 'FIX_NOT_VERIFIED');
});
test('unrelated CI error still prevents a green later decision', () => {
  reason(i => { i.cases.later.run.results[0].status = 'ERROR'; }, 'LATER_PR_EVIDENCE_INCOMPLETE');
});
