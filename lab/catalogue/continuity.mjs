import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import { assessRegressionContinuity } from '../../framework/regression-continuity.mjs';
import { policyDigest } from '../../framework/pr-evidence.mjs';

const [before, fixed, later, laterHead, fixPr, laterPr, runId, expected] = process.argv.slice(2);
const git = (...args) => execFileSync('git', args, { stdio: ['ignore', 'pipe', 'pipe'] });
for (const sha of [before, fixed, later, laterHead]) assert.match(sha, /^[a-f0-9]{40}$/);
for (const n of [fixPr, laterPr]) assert.match(n, /^[0-9]+$/);
assert.match(runId, /^[0-9]+:[0-9]+$/);
assert.ok(['clean', 'regression'].includes(expected));
git('merge-base', '--is-ancestor', before, fixed);
git('merge-base', '--is-ancestor', fixed, later);
git('merge-base', '--is-ancestor', laterHead, later);

const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const criterion = 'catalogue-product-identity';
const check = 'http-selected-product-id';
const failureCode = 'WRONG_PRODUCT_ID';
const clause = 'GET /products/{sku} must return the exact requested product SKU.';
const testSha256 = digest(readFileSync(new URL(import.meta.url)));
const policy = { version: 1, source: 'github-actions-lab', suite: 'catalogue-http', criteria: [{
  id: criterion, revision: '1', source: 'lab/catalogue/README.md', clause, sourceSha256: digest(clause),
  scope: ['catalog/', 'lab/catalogue/'], scopeReason: 'Run the critical catalogue check on every candidate in this experiment.',
  reviewed: [{ test: check, assertion: 'HTTP 200 and response SKU equals request SKU.', testSha256, failureCode }]
}] };
const policySha256 = policyDigest(policy);
const input = { version: 1, criterion, test: check, expected: {}, cases: {}, approval: {
  decision: 'APPROVED', author: 'lab-author', reviewer: 'lab-fixture-reviewer', reference: 'sample-approval-not-real-signoff',
  criterion, test: check, testSha256, policySha256
} };
const details = {};
for (const [stage, sha, head, pr] of [['before', before, before, fixPr], ['fixed', fixed, fixed, fixPr],
    ['later', later, laterHead, laterPr]]) {
  const file = 'catalog/detail.mjs';
  const bytes = git('show', sha + ':' + file);
  const candidate = { pr, head, tested: sha, artifact: digest(bytes) };
  const dir = mkdtempSync(join(tmpdir(), 'av2-http-'));
  const app = join(dir, 'detail.mjs');
  writeFileSync(app, bytes);
  const child = spawn(process.execPath, [app], { cwd: dir, env: {}, stdio: ['ignore', 'pipe', 'inherit'] });
  const closed = once(child, 'close');
  let result, smoke, observed;
  try {
    const port = await Promise.race([once(child.stdout, 'data').then(([chunk]) => Number(String(chunk).trim())),
      closed.then(() => { throw new Error('App process exited before starting'); })]);
    assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
    const sku = 'lawnmower';
    const response = await fetch('http://127.0.0.1:' + port + '/products/' + sku, { signal: AbortSignal.timeout(3000) });
    const data = await response.json();
    observed = { requested: sku, observed: data.sku, status: response.status };
    smoke = response.status === 200 && typeof data.sku === 'string' && data.sku.length ? 'PASS' : 'FAIL';
    result = smoke !== 'PASS' ? { status: 'ERROR' } : data.sku === sku ? { status: 'PASS' } : { status: 'FAIL', failureCode };
  } finally {
    child.kill();
    await closed;
    rmSync(dir, { recursive: true, force: true });
  }
  input.expected[stage] = candidate;
  input.cases[stage] = { version: 1, candidate,
    changes: { complete: true, candidate, paths: stage === 'later' ?
      git('diff', '--name-only', '-z', fixed, later).toString().split('\0').filter(Boolean) : [file] },
    plan: { candidate, policySha256, choices: [{ criterion, test: check, reason: 'Mandatory qualification scope.' }] },
    run: { candidate, policySha256, source: policy.source, suite: policy.suite, id: runId + ':' + stage,
      results: [{ test: 'http-detail-opens', testSha256, status: smoke }, { test: check, testSha256, ...result }] } };
  details[stage] = { ...observed, smoke, assertion: result.status };
}
input.lineage = { decision: 'FIX_INCLUDED', source: policy.source, reference: runId, method: 'GIT_ANCESTRY',
  fixed: input.expected.fixed, later: input.expected.later };
const report = assessRegressionContinuity(policy, input);
console.log(JSON.stringify({ details, input, report }, null, 2));
assert.deepEqual(Object.values(details).map(x => x.smoke), ['PASS', 'PASS', 'PASS']);
assert.deepEqual(report.stages.map(x => x.outcome), ['FAIL', 'PASS', expected === 'clean' ? 'PASS' : 'FAIL']);
assert.equal(report.decision, expected === 'clean' ? 'CONTINUITY_VERIFIED' : 'HOLD');
if (expected === 'clean') {
  assert.equal(input.expected.fixed.artifact, input.expected.later.artifact);
} else {
  assert.deepEqual(report.reasons, ['REGRESSION_CAUGHT']);
}
assert.equal(report.deploymentAuthorized, false);
