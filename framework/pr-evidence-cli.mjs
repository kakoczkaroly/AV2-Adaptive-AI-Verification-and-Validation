import { readFileSync, statSync } from 'node:fs';
import { assessPrEvidence, prEvidenceMarkdown } from './pr-evidence.mjs';

try {
  const [policyFile, packetFile, ...flags] = process.argv.slice(2);
  if (!policyFile || !packetFile || flags.some(f => !['--markdown', '--fail-on-hold'].includes(f)) ||
      new Set(flags).size !== flags.length) {
    throw new Error('Usage: node framework/pr-evidence-cli.mjs POLICY.json PACKET.json [--markdown] [--fail-on-hold]');
  }
  const load = file => {
    const stat = statSync(file);
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error('Expected a regular JSON file up to 2 MiB');
    return JSON.parse(readFileSync(file, 'utf8'));
  };
  const report = assessPrEvidence(load(packetFile), load(policyFile));
  console.log(flags.includes('--markdown') ? prEvidenceMarkdown(report) : JSON.stringify(report, null, 2));
  if (report.reasons.some(r => r.startsWith('INVALID_'))) process.exitCode = 1;
  else if (flags.includes('--fail-on-hold') && report.decision === 'HOLD') process.exitCode = 2;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
