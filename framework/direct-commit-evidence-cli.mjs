import { readFile, stat } from 'node:fs/promises';
import { buildDirectCommitEvidence, renderDirectCommitEvidence } from './direct-commit-evidence.mjs';

const args = process.argv.slice(2);
if (args.length === 1 && args[0] === '--help') {
  console.log('Usage: node framework/direct-commit-evidence-cli.mjs PACKET.json [--markdown]');
} else {
  try {
    if (!args.length || args[0].startsWith('-') || args.length > 2
      || (args.length === 2 && args[1] !== '--markdown')) {
      throw new Error('Expected PACKET.json [--markdown]; see --help.');
    }
    const meta = await stat(args[0]);
    if (!meta.isFile() || meta.size > 256 * 1024) throw new Error('Expected a regular JSON file up to 256 KiB.');
    const input = await readFile(args[0]);
    if (input.length > 256 * 1024) throw new Error('Packet exceeds 256 KiB.');
    const report = buildDirectCommitEvidence(JSON.parse(input.toString('utf8')));
    console.log(args[1] === '--markdown' ? renderDirectCommitEvidence(report) : JSON.stringify(report, null, 2));
  } catch (error) {
    console.error(error instanceof SyntaxError ? 'Invalid packet JSON' : error.message);
    process.exitCode = 1;
  }
}
