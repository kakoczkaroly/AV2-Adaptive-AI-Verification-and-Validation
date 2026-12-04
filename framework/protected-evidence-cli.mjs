import { readFileSync, statSync } from 'node:fs';
import { assessProtectedEvidence } from './protected-evidence.mjs';

const args = process.argv.slice(2);
if (args.length !== 4) {
  console.error('Usage: node framework/protected-evidence-cli.mjs <policy.json> <proposal.json> <protected-trust.json> <protected-expected.json>');
  process.exitCode = 2;
} else {
  let result;
  try {
    const [policy, proposal, trust, expected] = args.map(path => {
      const file = statSync(path);
      if (!file.isFile() || file.size > 4_000_000) throw Error('Unsupported input');
      return JSON.parse(readFileSync(path, 'utf8'));
    });
    result = assessProtectedEvidence(policy, proposal, trust, expected);
  } catch {
    result = { version: 1, mode: 'advisory', decision: 'HOLD', deploymentAuthorized: false, reasons: ['INPUT_UNREADABLE'] };
  }
  console.log(JSON.stringify(result, null, 2));
}
