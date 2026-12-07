import { readFileSync, statSync } from 'node:fs';
import { assessPrEvidence, prEvidenceMarkdown } from './pr-evidence.mjs';

import { assessRequirementTrace } from './requirement-trace.mjs';

try {
  const [policyFile, packetFile, ...options] = process.argv.slice(2);
  const trace = options.find(flag => flag.startsWith('--trace-root='));
  const tests = options.find(flag => flag.startsWith('--trace-test-root='));
  const flags = options.filter(flag => flag !== trace && flag !== tests);
  if (tests && (!trace || tests === '--trace-test-root=' ||
      options.filter(flag => flag.startsWith('--trace-test-root=')).length !== 1))
    throw new Error('Supply one non-empty trace test root alongside a trace root.');
  if (trace === '--trace-root=' || options.filter(flag => flag.startsWith('--trace-root=')).length > 1)
    throw new Error('Supply exactly one non-empty trace root.');
  if (!policyFile || !packetFile || flags.some(f => !['--markdown', '--fail-on-hold'].includes(f)) ||
      new Set(flags).size !== flags.length) {
    throw new Error('Usage: node framework/pr-evidence-cli.mjs POLICY.json PACKET.json [--trace-root=GIT_REPO] [--trace-test-root=TEST_GIT_REPO] [--markdown] [--fail-on-hold]');
  }
  const load = file => {
    const stat = statSync(file);
    if (!stat.isFile() || stat.size > 2 * 1024 * 1024) throw new Error('Expected a regular JSON file up to 2 MiB');
    return JSON.parse(readFileSync(file, 'utf8'));
  };
  const packet = load(packetFile);
  const policy = load(policyFile);
  const report = trace ? assessRequirementTrace(packet, policy, trace.slice('--trace-root='.length), tests?.slice('--trace-test-root='.length))
    : assessPrEvidence(packet, policy);
  console.log(flags.includes('--markdown') ? prEvidenceMarkdown(report) : JSON.stringify(report, null, 2));
  if (report.reasons.some(r => r.startsWith('INVALID_') || r.startsWith('TRACE_'))) process.exitCode = 1;
  else if (flags.includes('--fail-on-hold') && report.decision === 'HOLD') process.exitCode = 2;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
