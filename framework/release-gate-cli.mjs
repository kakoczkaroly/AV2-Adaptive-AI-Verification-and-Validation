import { readFileSync } from 'node:fs';
import { assessRelease } from './release-gate.mjs';

const [policyPath, targetPath, artifactPath, evidencePath, signaturePath, extra] = process.argv.slice(2);
function optional(path) {
  try { return readFileSync(path); }
  catch (e) { if (e?.code === 'ENOENT') return null; throw e; }
}

try {
  if (!signaturePath || extra !== undefined)
    throw new Error('Usage: node framework/release-gate-cli.mjs POLICY TARGET ARTIFACT EVIDENCE SIGNATURE');
  const result = assessRelease({
    policy: JSON.parse(readFileSync(policyPath, 'utf8')),
    target: JSON.parse(readFileSync(targetPath, 'utf8')),
    artifact: readFileSync(artifactPath),
    evidence: optional(evidencePath),
    signature: optional(signaturePath),
    nowMs: Date.now(),
  });
  console.log(JSON.stringify(result, null, 2));
  process.exitCode = result.decision === 'ELIGIBLE' ? 0 : 2;
} catch {
  console.log(JSON.stringify({ decision: 'HOLD', reason: 'UNREADABLE_INPUT_OR_INVALID_USAGE', deployAuthorised: false }));
  process.exitCode = 2;
}
