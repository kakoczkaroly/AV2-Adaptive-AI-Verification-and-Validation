import { readFileSync, statSync } from 'node:fs';
import { collectAzureNativeEvidence } from './azure-native-evidence.mjs';

const args = process.argv.slice(2);
if (args.length !== 2) {
  console.error('Usage: node framework/azure-native-evidence-cli.mjs <protected-config.json> <protected-artifact.json>');
  process.exitCode = 2;
} else {
  let result;
  try {
    const [config, artifact] = args.map(path => {
      const file = statSync(path);
      if (!file.isFile() || file.size > 64_000) throw Error('Unsupported input');
      return JSON.parse(readFileSync(path, 'utf8'));
    });
    result = await collectAzureNativeEvidence(config, artifact, process.env.SYSTEM_ACCESSTOKEN);
  } catch {
    result = { state: 'HOLD', reason: 'INPUT_UNREADABLE', deploymentAuthorized: false };
  }
  console.log(JSON.stringify(result, null, 2));
}
