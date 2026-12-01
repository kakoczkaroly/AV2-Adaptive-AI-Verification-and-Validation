import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { assessPrEvidence, policyDigest, prEvidenceMarkdown } from '../framework/pr-evidence.mjs';

const hash = text => createHash('sha256').update(text).digest('hex');
const PRETTY = JSON.stringify({ ready: true }, null, 2);
const COMPACT = '{"ready":true}';
const checks = {
  'parse-json': output => assert.equal(JSON.parse(output).ready, true),
  'default-bytes': output => assert.equal(output, COMPACT),
  'profile-display': output => assert.equal(output, 'Example Profile')
};
const expiry = 'Fixture policy: the status command emits compact JSON by default.';
const profile = 'Fixture policy: profile display keeps the configured label.';
const reviewed = (test, assertion) => ({ test, assertion, testSha256: hash(String(checks[test])) });
export const fixturePolicy = {
  version: 1, source: 'fixture-ci', suite: 'fixture-suite-v1',
  criteria: [
    { id: 'output-default', revision: '2', source: 'spec/status.md', clause: expiry, sourceSha256: hash(expiry),
      scope: ['status/', 'spec/status.md'], scopeReason: 'Reviewed status scope; independent of profile rendering.',
      reviewed: [reviewed('default-bytes', 'Exact compact JSON bytes, not just parsed values.')] },
    { id: 'profile-label', revision: '1', source: 'spec/profile.md', clause: profile, sourceSha256: hash(profile),
      scope: ['profile/', 'spec/profile.md'], scopeReason: 'The reviewed profile rendering scope is unchanged.',
      reviewed: [reviewed('profile-display', 'Exact profile display label.')] }
  ]
};

export function fixturePacket(scenario = 'wrong-test') {
  if (!['wrong-test', 'ready', 'stale', 'regression'].includes(scenario)) throw new Error('Unknown fixture scenario');
  const output = scenario === 'regression' ? PRETTY : COMPACT;
  // The fixture bundle is immutable; its output is what the checks consume.
  const bundle = JSON.stringify({ output, edition: 2 });
  const executedBundle = scenario === 'stale' ? JSON.stringify({ output: COMPACT, edition: 1 }) : bundle;
  const candidate = { pr: 'demo-1', head: 'a'.repeat(40), tested: 'b'.repeat(40), artifact: hash(bundle) };
  const receiptCandidate = scenario === 'stale'
    ? { ...candidate, tested: 'c'.repeat(40), artifact: hash(executedBundle) } : candidate;
  const results = Object.entries(checks).map(([test, check]) => {
    let status = 'SKIPPED';
    if (test !== 'profile-display') {
      try { check(JSON.parse(executedBundle).output); status = 'PASS'; }
      catch { status = 'FAIL'; }
    }
    return { test, testSha256: hash(String(check)), status };
  });
  const policySha256 = policyDigest(fixturePolicy);
  return {
    version: 1, candidate,
    changes: { complete: true, candidate, paths: ['status/render.mjs'] },
    plan: { candidate, policySha256, choices: [{ criterion: 'output-default',
      test: scenario === 'wrong-test' ? 'parse-json' : 'default-bytes', reason: 'Fixture selection.' }] },
    run: { candidate: receiptCandidate, policySha256, id: 'fixture-build-1', source: fixturePolicy.source,
      suite: fixturePolicy.suite, results }
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args[0] === '--policy' && args.length === 1) console.log(JSON.stringify(fixturePolicy, null, 2));
  else if (args[0] === '--packet' && args.length <= 2) console.log(JSON.stringify(fixturePacket(args[1]), null, 2));
  else if (!args.length || args[0] === '--markdown') {
    for (const scenario of args[1] ? [args[1]] : ['wrong-test', 'ready', 'stale', 'regression']) {
      const report = assessPrEvidence(fixturePacket(scenario), fixturePolicy);
      console.log(args[0] === '--markdown' ? prEvidenceMarkdown(report) :
        JSON.stringify({ scenario, decision: report.decision, criteria: report.rows.map(r => [r.criterion, r.status, r.reason]) }));
    }
  } else throw new Error('Usage: node examples/pr-evidence.mjs [--policy | --packet [scenario] | --markdown [scenario]]');
}
