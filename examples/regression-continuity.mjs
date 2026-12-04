import assert, { AssertionError } from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { assessRegressionContinuity } from '../framework/regression-continuity.mjs';
import { policyDigest } from '../framework/pr-evidence.mjs';

const hash = (s, alg = 'sha256') => createHash(alg).update(s).digest('hex');
const testId = 'selected-product-identity';
const failureCode = 'WRONG_PRODUCT_ID';
const criterion = 'catalog-product-identity';
const clause = 'The detail page must show the exact product selected in the catalogue.';
const catalogue = ['lawnmower', 'microwave'];
const openDetail = (sku, offset) => ({ sku: catalogue[catalogue.indexOf(sku) + offset] });

// Pin the assertion AND the shared harness it executes. Evidence still comes from a trusted runner.
const weak = (detail, _sku) => assert.ok(detail.sku);
const strong = (detail, selected) => {
  if (detail.sku !== selected) throw new AssertionError({ message: failureCode,
    actual: detail.sku, expected: selected, operator: 'strictEqual' });
};
const subject = selected => [openDetail, selected].map(String).join('\n') + '\n' + JSON.stringify({ catalogue, failureCode });
const strongSha = hash(subject(strong));
const weakSha = hash(subject(weak));

export const policy = { version: 1, source: 'lab-runner', suite: 'catalog-qualification-v1', criteria: [{
  id: criterion, revision: '1', source: 'docs/REGRESSION-CONTINUITY.md', sourceSha256: hash(clause), clause,
  scope: ['catalog/'], scopeReason: 'Catalogue navigation scope is under review.',
  reviewed: [{ test: testId, assertion: 'Displayed product SKU equals selected product SKU.', testSha256: strongSha, failureCode }]
}] };

export function fixture(laterHasRegression = true, sameArtifact = false) {
  const digest = policyDigest(policy);
  const input = { version: 1, criterion, test: testId,
    approval: { decision: 'APPROVED', author: 'fixture-author', reviewer: 'fixture-reviewer',
      reference: 'sample-approval-not-real-signoff', policySha256: digest, criterion, test: testId, testSha256: strongSha },
    expected: {}, cases: {} };
  const observations = {};
  for (const [i, [stage, offset]] of [['before', 1], ['fixed', 0], ['later', Number(laterHasRegression)]].entries()) {
    const bundle = JSON.stringify({ offset, catalogue, version: i === 2 && sameArtifact ? 2 : i + 1 });
    const data = JSON.parse(bundle);
    const clicked = data.catalogue[0];
    const actual = openDetail(clicked, data.offset);
    const candidate = { pr: i === 2 ? 'lab-pr-2' : 'lab-pr-1',
      head: hash(bundle + ':head:' + i, 'sha1'), tested: hash(bundle + ':tested:' + i, 'sha1'), artifact: hash(bundle) };
    const results = [['detail-opens', weak, weakSha], [testId, strong, strongSha]].map(([test, fn, testSha256]) => {
      let status = 'PASS';
      let observedFailureCode;
      try { fn(actual, clicked); } catch (e) {
        status = e instanceof AssertionError ? 'FAIL' : 'ERROR';
        if (test === testId && status === 'FAIL' && e.operator === 'strictEqual' &&
            e.expected === clicked && e.actual === actual.sku && e.actual !== e.expected) observedFailureCode = failureCode;
      }
      return { test, testSha256, status, ...(observedFailureCode ? { failureCode: observedFailureCode } : {}) };
    });
    input.expected[stage] = { ...candidate };
    input.cases[stage] = { version: 1, candidate, changes: { complete: true, candidate, paths: ['catalog/detail.mjs'] },
      plan: { candidate, policySha256: digest, choices: [{ criterion, test: testId, reason: 'Identity assertion.' }] },
      run: { candidate, policySha256: digest, id: 'lab-run-' + i, source: policy.source, suite: policy.suite, results } };
    observations[stage] = { clicked, displayed: actual.sku, weakTest: results[0].status, reviewedTest: results[1].status };
  }
  input.lineage = { decision: 'FIX_INCLUDED', source: policy.source, method: 'VERIFIED_EQUIVALENCE',
    reference: 'sample-lineage-not-git-proof', fixed: { ...input.expected.fixed }, later: { ...input.expected.later } };
  return { input, observations };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (!args.length || (args.length === 1 && args[0] === '--clean')) {
    const { input, observations } = fixture(!args.length);
    console.log(JSON.stringify({ observations, ...assessRegressionContinuity(policy, input) }, null, 2));
  } else if (args.length === 2 && args[0] === '--export' && ['regression', 'clean'].includes(args[1])) {
    console.log(JSON.stringify({ policy, ...fixture(args[1] === 'regression') }, null, 2));
  } else if (args.length === 2 && args[0] === '--evaluate') {
    const { policy: supplied, input } = JSON.parse(readFileSync(args[1], 'utf8'));
    console.log(JSON.stringify(assessRegressionContinuity(supplied, input), null, 2));
  } else {
    console.error('Usage: node examples/regression-continuity.mjs [--clean | --export regression|clean | --evaluate input.json]');
    process.exitCode = 1;
  }
}
