import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { assessRelease } from '../framework/release-gate.mjs';

const hash = data => createHash('sha256').update(data).digest('hex');
const pair = generateKeyPairSync('ed25519');
const other = generateKeyPairSync('ed25519');
const artifact = Buffer.from('fixture bundle, revision 2');
const target = { revision: '2'.repeat(40), artifact: hash(artifact) };
const nowMs = 1796040000000;
const policy = {
  id: 'fixture-policy@1', suite: 'lab@1', contract: 'business@2',
  source: 'independent-fixture-job', expected: { createsInvoice: 1, doubleCharges: 0 },
  maxAgeSeconds: 600, publicKeyPem: pair.publicKey.export({ type: 'spki', format: 'pem' }),
};
const report = {
  schema: 'av2-release-evidence/v1', runId: 'lab-run-2', issuedAtMs: nowMs - 1000,
  policyDigest: hash(JSON.stringify(policy)), artifact: target.artifact, candidate: target.revision,
  source: policy.source, suite: policy.suite, contract: policy.contract,
  results: [{ id: 'createsInvoice', observed: 1 }, { id: 'doubleCharges', observed: 0 }],
};
function packet(patch = {}, key = pair.privateKey) {
  const evidence = Buffer.from(JSON.stringify({ ...report, ...patch }));
  return { policy, target, artifact, evidence, signature: sign(null, evidence, key), nowMs };
}
const cases = [
  ['clean evidence next requires independent approval', () => packet(), 'ELIGIBLE', undefined],
  ['signed failed mandatory check', () => packet({ results: [{ id: 'createsInvoice', observed: 0 }, report.results[1]] }), 'HOLD', 'REQUIRED_CHECK_NOT_PASSED'],
  ['signed missing mandatory check', () => packet({ results: report.results.slice(0, 1) }), 'HOLD', 'REQUIRED_CHECK_NOT_PASSED'],
  ['missing report', () => ({ ...packet(), evidence: null }), 'HOLD', 'MISSING_REPORT'],
  ['missing signature', () => ({ ...packet(), signature: null }), 'HOLD', 'UNVERIFIED_EVIDENCE'],
  ['different signing key', () => packet({}, other.privateKey), 'HOLD', 'UNVERIFIED_EVIDENCE'],
  ['modified signed bytes', () => ({ ...packet(), evidence: Buffer.from('{}') }), 'HOLD', 'UNVERIFIED_EVIDENCE'],
  ['old revision, green results', () => packet({ candidate: '1'.repeat(40) }), 'HOLD', 'STALE_OR_WRONG_ARTIFACT'],
  ['other artifact, green results', () => packet({ artifact: hash('other fixture') }), 'HOLD', 'STALE_OR_WRONG_ARTIFACT'],
  ['delivery bytes differ from descriptor', () => ({ ...packet(), artifact: Buffer.from('other fixture') }), 'HOLD', 'TARGET_BYTES_MISMATCH'],
  ['evidence past the freshness window', () => packet({ issuedAtMs: nowMs - 600001 }), 'HOLD', 'EXPIRED_EVIDENCE'],
  ['future-dated report', () => packet({ issuedAtMs: nowMs + 1 }), 'HOLD', 'EVIDENCE_FROM_FUTURE'],
  ['signed old policy', () => packet({ policyDigest: hash('old policy') }), 'HOLD', 'STALE_OR_WRONG_POLICY'],
  ['policy edited without new QA evidence', () => ({ ...packet(), policy: { ...policy, expected: { createsInvoice: 1 } } }), 'HOLD', 'STALE_OR_WRONG_POLICY'],
  ['old test suite', () => packet({ suite: 'lab@0' }), 'HOLD', 'STALE_CONTRACT_OR_SUITE'],
  ['duplicate reported check', () => packet({ results: [...report.results, report.results[0]] }), 'HOLD', 'INVALID_OR_DUPLICATE_RESULT'],
];
for (const [name, fixture, decision, reason] of cases) {
  test(name, () => {
    const out = assessRelease(fixture());
    assert.equal(out.decision, decision);
    assert.equal(out.reason, reason);
    assert.equal(out.deployAuthorised, false);
    if (decision === 'ELIGIBLE') {
      assert.equal(out.next, 'INDEPENDENT_OWNER_APPROVAL');
      assert.equal(out.artifact, target.artifact);
      assert.equal(out.runId, report.runId);
    }
  });
}

test('CLI gives a release job different exit codes for eligibility and HOLD', () => {
  const dir = mkdtempSync(join(tmpdir(), 'av2-release-test-'));
  try {
    const args = ['policy.json', 'target.json', 'artifact.bin', 'report.json', 'report.sig'].map(n => join(dir,n));
    const fresh = packet({ issuedAtMs: Date.now() - 1000 });
    [JSON.stringify(policy), JSON.stringify(target), artifact, fresh.evidence, fresh.signature]
      .forEach((data, i) => writeFileSync(args[i], data));
    const cli = fileURLToPath(new URL('../framework/release-gate-cli.mjs', import.meta.url));
    const run = () => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8' });
    const good = run();
    assert.equal(good.status, 0);
    assert.equal(JSON.parse(good.stdout).next, 'INDEPENDENT_OWNER_APPROVAL');
    rmSync(args[3]);
    const blocked = run();
    assert.equal(blocked.status, 2);
    assert.equal(JSON.parse(blocked.stdout).reason, 'MISSING_REPORT');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
