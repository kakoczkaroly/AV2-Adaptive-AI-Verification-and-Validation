import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { assessProtectedEvidence, signatureInput } from '../framework/protected-evidence.mjs';
import { policyDigest } from '../framework/pr-evidence.mjs';

const ci = generateKeyPairSync('ed25519');
const qa = generateKeyPairSync('ed25519');
const publicPem = key => key.export({ type: 'spki', format: 'pem' });
const trust = { ci: { keyId: 'ci', publicKey: publicPem(ci.publicKey) },
  qa: { keyId: 'qa', publicKey: publicPem(qa.publicKey), reviewer: 'qa-user' } };
const signed = (role, data, key = role === 'ci' ? ci.privateKey : qa.privateKey) => {
  const bytes = Buffer.from(JSON.stringify(data));
  return { keyId: role, payload: bytes.toString('base64url'),
    signature: sign(null, signatureInput(role, bytes), key).toString('base64url') };
};
const sha = n => String(n).repeat(64);
const git = n => String(n).repeat(40);
function fixture(editReceipt = () => {}, editReview = () => {}) {
  const c = { pr: 'PR-3', head: git(1), tested: git(2), artifact: sha(3) };
  const ctx = { provider: 'azure', project: 'project', repository: 'repo', pipeline: 'pipeline-1',
    runId: '14', attempt: 1, iteration: 2, author: 'developer', target: git(4) };
  const policy = { version: 1, source: 'azure', suite: 'qa', criteria: [{
    id: 'default-format', revision: '2', clause: 'Default output is compact JSON.',
    source: 'REQ-4', sourceSha256: sha(4), scope: ['cli.py'], scopeReason: 'CLI output changed',
    reviewed: [{ test: 'compact-json', testSha256: sha(5), assertion: 'Rejects pretty JSON without flag.' }]
  }] };
  const digest = policyDigest(policy);
  const plan = { candidate: c, policySha256: digest,
    choices: [{ criterion: 'default-format', test: 'compact-json', reason: 'Separates compact from pretty.' }] };
  const receipt = { version: 1, context: ctx, candidate: c, conclusion: 'succeeded', policySha256: digest,
    changes: { candidate: { ...c }, complete: true, paths: ['cli.py'] },
    run: { candidate: { ...c }, policySha256: digest, source: 'azure', suite: 'qa', id: ctx.runId,
      results: [{ test: 'compact-json', testSha256: sha(5), status: 'PASS' }] } };
  editReceipt(receipt);
  const envelope = signed('ci', receipt);
  const review = { version: 1, decision: 'APPROVED', reviewer: 'qa-user', reference: 'review-7', policySha256: digest,
    receiptSha256: createHash('sha256').update(Buffer.from(envelope.payload, 'base64url')).digest('hex') };
  editReview(review);
  return { policy, expected: { candidate: { ...c }, context: { ...ctx } },
    input: { version: 1, receipt: envelope, approval: signed('qa', review), plan } };
}
const evaluate = (f, keys = trust) => assessProtectedEvidence(f.policy, f.input, keys, f.expected);
const reason = (f, expected, keys) => {
  const r = evaluate(f, keys);
  assert.equal(r.decision, 'HOLD');
  assert.equal(r.deploymentAuthorized, false);
  assert.ok(r.reasons.includes(expected), JSON.stringify(r.reasons));
  return r;
};

test('correct CI and independent review bind exact reviewed business evidence', () => {
  const r = evaluate(fixture());
  assert.equal(r.decision, 'EVIDENCE_COMPLETE');
  assert.equal(r.deploymentAuthorized, false);
  assert.equal(r.rows[0].reason, 'REVIEWED_ASSERTION_PASSED');
  assert.equal(r.provenance.runId, '14');
});
for (const field of ['pr', 'head', 'tested', 'artifact']) {
  test('signed green from a different ' + field + ' stays HOLD', () => {
    const f = fixture();
    f.expected.candidate[field] = field === 'pr' ? 'PR-4' : field === 'artifact' ? sha(9) : git(9);
    reason(f, 'CI_NOT_CURRENT');
  });
}
for (const [field, value] of Object.entries({ pipeline:'wrong', runId:'99', attempt:2, iteration:3, target:git(9), repository:'wrong' })) {
  test('signed green from a different ' + field + ' stays HOLD', () => {
    const f = fixture(); f.expected.context[field] = value; reason(f, 'CI_NOT_CURRENT');
  });
}
test('missing approval never becomes verified', () => {
  const f = fixture(); delete f.input.approval; reason(f, 'REVIEW_SIGNATURE_REQUIRED');
});
test('tampered receipt cannot be accepted', () => {
  const f = fixture(); f.input.receipt.payload = Buffer.from('{}').toString('base64url'); reason(f, 'CI_SIGNATURE_REQUIRED');
});
test('QA signature made with the CI key is rejected', () => {
  const f = fixture();
  f.input.approval = signed('qa', JSON.parse(Buffer.from(f.input.approval.payload, 'base64url')), ci.privateKey);
  reason(f, 'REVIEW_SIGNATURE_REQUIRED');
});
test('separate labels on one key do not count as independent', () => {
  reason(fixture(), 'INDEPENDENT_KEYS_REQUIRED', { ...trust, qa: { ...trust.qa, publicKey: trust.ci.publicKey } });
});
test('same reviewer and PR author cannot approve', () => {
  reason(fixture(), 'SELF_REVIEW', { ...trust, qa: { ...trust.qa, reviewer: 'Developer' } });
});
test('a different receipt cannot reuse a valid reviewer signature', () => {
  const f = fixture();
  f.input.receipt = fixture(r => { r.changes.paths.push('docs.md'); }).input.receipt;
  reason(f, 'REVIEW_NOT_BOUND_TO_RECEIPT');
});
test('a real red run remains HOLD', () => {
  const r = reason(fixture(p => { p.conclusion = 'failed'; p.run.results[0].status = 'FAIL'; }), 'CI_FAILED');
  assert.equal(r.rows[0].reason, 'TEST_FAIL');
});
test('unreviewed model selection is not evidence even with signed green CI', () => {
  const f = fixture(); f.input.plan.choices[0].test = 'weak-json-test';
  assert.equal(reason(f, 'CRITERIA_ON_HOLD').rows[0].reason, 'UNREVIEWED_SELECTION');
});
test('incomplete diff does not yield out-of-scope', () => {
  assert.equal(reason(fixture(p => { p.changes.complete = false; }), 'CHANGE_SCOPE_UNKNOWN').rows[0].status, 'HOLD');
});
test('unreadable CLI records stay advisory HOLD; usable records round-trip', () => {
  const f = fixture();
  const dir = mkdtempSync(join(tmpdir(), 'av2-protected-'));
  const cli = fileURLToPath(new URL('../framework/protected-evidence-cli.mjs', import.meta.url));
  try {
    const files = [f.policy, f.input, trust, f.expected].map((x, i) => {
      const file = join(dir, i + '.json'); writeFileSync(file, JSON.stringify(x)); return file;
    });
    const run = () => spawnSync(process.execPath, [cli, ...files], { encoding: 'utf8' });
    const valid = run();
    assert.equal(valid.status, 0); assert.equal(JSON.parse(valid.stdout).decision, 'EVIDENCE_COMPLETE');
    writeFileSync(files[1], '[');
    const bad = run();
    assert.equal(bad.status, 0); assert.deepEqual(JSON.parse(bad.stdout).reasons, ['INPUT_UNREADABLE']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
