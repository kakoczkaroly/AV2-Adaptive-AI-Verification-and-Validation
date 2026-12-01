import { createHash, createPublicKey, verify } from 'node:crypto';
import { assessPrEvidence, policyDigest } from './pr-evidence.mjs';

const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const id = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,99}$/.test(x);
const sha = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const commit = x => typeof x === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(x);
const same = (a, b, keys) => record(a) && record(b) && keys.every(k => a[k] === b[k]);
const candidateFields = ['pr', 'head', 'tested', 'artifact'];
const contextFields = ['provider', 'project', 'repository', 'pipeline', 'runId', 'attempt', 'iteration', 'author', 'target'];
const positiveInteger = x => Number.isSafeInteger(x) && x > 0;
const validContext = c => record(c) && ['github', 'azure'].includes(c.provider) &&
  ['project', 'repository', 'pipeline', 'runId', 'author'].every(k => id(c[k])) &&
  commit(c.target) && positiveInteger(c.attempt) && positiveInteger(c.iteration);
const validCandidate = c => record(c) && id(c.pr) && commit(c.head) && commit(c.tested) && sha(c.artifact);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export const signatureInput = (role, payloadBytes) =>
  Buffer.concat([Buffer.from('av2.protected-evidence.v1:' + role + '\n'), payloadBytes]);

function decode(value, maxLength) {
  if (typeof value !== 'string' || value.length > maxLength || !/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const bytes = Buffer.from(value, 'base64url');
  return bytes.toString('base64url') === value ? bytes : null;
}

function readEnvelope(envelope, role, key, keyId) {
  if (!record(envelope) || envelope.keyId !== keyId) return null;
  const p = decode(envelope.payload, 1_400_000);
  const s = decode(envelope.signature, 86);
  if (!p || !s || s.length !== 64 || !verify(null, signatureInput(role, p), key, s)) return null;
  const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(p));
  return record(value) && value.version === 1 ? { value, digest: hash(p) } : null;
}

// trust and expected must come from the operator's protected control plane, never the PR or model.
export function assessProtectedEvidence(policy, input, trust, expected) {
  const base = { version: 1, mode: 'advisory', decision: 'HOLD', deploymentAuthorized: false };
  const hold = reason => ({ ...base, reasons: [reason] });
  try {
    if (!validCandidate(expected?.candidate) || !validContext(expected?.context)) return hold('EXPECTED_IDENTITY_MISSING');
    if (!input || input.version !== 1) return hold('INVALID_PROTECTED_INPUT');
    const ci = trust?.ci;
    const qa = trust?.qa;
    if (!id(ci?.keyId) || !id(qa?.keyId) || ci.keyId === qa.keyId || !id(qa.reviewer))
      return hold('INDEPENDENT_KEYS_REQUIRED');
    const ciKey = createPublicKey(ci.publicKey);
    const qaKey = createPublicKey(qa.publicKey);
    if (ciKey.asymmetricKeyType !== 'ed25519' || qaKey.asymmetricKeyType !== 'ed25519' ||
        ciKey.export({ type: 'spki', format: 'der' }).equals(qaKey.export({ type: 'spki', format: 'der' })))
      return hold('INDEPENDENT_KEYS_REQUIRED');
    const c = expected.candidate;
    const ctx = expected.context;
    if (qa.reviewer.toLowerCase() === ctx.author.toLowerCase()) return hold('SELF_REVIEW');
    const digest = policyDigest(policy);
    const proof = readEnvelope(input.receipt, 'ci', ciKey, ci.keyId);
    if (!proof) return hold('CI_SIGNATURE_REQUIRED');
    const { value: receipt } = proof;
    if (!same(c, receipt.candidate, candidateFields) || !same(ctx, receipt.context, contextFields))
      return hold('CI_NOT_CURRENT');
    if (receipt.policySha256 !== digest || !same(c, receipt.changes?.candidate, candidateFields) ||
        !same(c, receipt.run?.candidate, candidateFields) || receipt.run.policySha256 !== digest)
      return hold('CI_BINDING_MISMATCH');
    if (receipt.run.id !== ctx.runId || !['succeeded', 'failed'].includes(receipt.conclusion))
      return hold('CI_NOT_COMPLETE');
    const review = readEnvelope(input.approval, 'qa', qaKey, qa.keyId);
    if (!review) return hold('REVIEW_SIGNATURE_REQUIRED');
    const a = review.value;
    if (a.reviewer !== qa.reviewer || !id(a.reference) || a.decision !== 'APPROVED' ||
        a.policySha256 !== digest || a.receiptSha256 !== proof.digest)
      return hold('REVIEW_NOT_BOUND_TO_RECEIPT');
    const report = assessPrEvidence({ version: 1, candidate: c, changes: receipt.changes, plan: input.plan, run: receipt.run }, policy);
    if (report.runBinding !== 'CURRENT') return hold('CI_RUN_INVALID');
    return {
      ...report,
      ...(receipt.conclusion === 'failed' ? { decision: 'HOLD', reasons: [...new Set([...report.reasons, 'CI_FAILED'])] } : {}),
      provenance: { ciKeyId: ci.keyId, qaKeyId: qa.keyId, approvalReference: a.reference,
        receiptSha256: proof.digest, provider: ctx.provider, runId: ctx.runId, attempt: ctx.attempt, iteration: ctx.iteration }
    };
  } catch {
    return hold('INVALID_PROTECTED_EVIDENCE_OR_TRUST_CONFIGURATION');
  }
}
