import { createHash, createPublicKey, verify } from 'node:crypto';
import { evaluate } from './assurance.mjs';

const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const revision = value => typeof value === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(value);
const named = value => typeof value === 'string' && value.trim().length > 0 && value.length <= 160;
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const hold = (reason, checks = []) => ({ decision: 'HOLD', reason, checks, deployAuthorised: false });

// The policy, live clock and candidate descriptor must come from the trusted
// release controller, not from the pull request. This function cannot deploy.
export function assessRelease({ policy, target, artifact, evidence, signature, nowMs }) {
  if (!policy || !named(policy.id) || !Number.isSafeInteger(nowMs) || nowMs <= 0 ||
      !Number.isSafeInteger(policy.maxAgeSeconds) || policy.maxAgeSeconds < 1 ||
      policy.maxAgeSeconds > 86400) return hold('INVALID_TRUSTED_POLICY');
  let key;
  try { key = createPublicKey(policy.publicKeyPem); }
  catch { return hold('INVALID_TRUSTED_POLICY'); }
  if (key.asymmetricKeyType !== 'ed25519') return hold('INVALID_TRUSTED_POLICY');

  if (!revision(target?.revision) || !sha(target?.artifact) || !Buffer.isBuffer(artifact))
    return hold('INVALID_TRUSTED_TARGET');
  if (hash(artifact) !== target.artifact) return hold('TARGET_BYTES_MISMATCH');

  if (!Buffer.isBuffer(evidence) || evidence.length === 0) return hold('MISSING_REPORT');
  if (evidence.length > 1048576 || !Buffer.isBuffer(signature) || signature.length !== 64 ||
      !verify(null, evidence, key, signature)) return hold('UNVERIFIED_EVIDENCE');
  let report;
  try { report = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(evidence)); }
  catch { return hold('INVALID_SIGNED_REPORT'); }
  if (!report || report.schema !== 'av2-release-evidence/v1' || !named(report.runId) ||
      !Number.isSafeInteger(report.issuedAtMs) || report.issuedAtMs < 1)
    return hold('INVALID_SIGNED_REPORT');
  if (report.issuedAtMs > nowMs) return hold('EVIDENCE_FROM_FUTURE');
  if (nowMs - report.issuedAtMs > policy.maxAgeSeconds * 1000) return hold('EXPIRED_EVIDENCE');
  if (report.policyDigest !== hash(Buffer.from(JSON.stringify(policy))))
    return hold('STALE_OR_WRONG_POLICY');
  const result = evaluate({ candidate: { id: target.revision, artifact: target.artifact }, report }, policy);
  if (result.decision !== 'ELIGIBLE') return result;
  return {
    ...result, policy: policy.id, policyDigest: report.policyDigest,
    signedEvidenceDigest: hash(evidence), runId: report.runId, issuedAtMs: report.issuedAtMs,
    next: 'INDEPENDENT_OWNER_APPROVAL', deployAuthorised: false,
  };
}
