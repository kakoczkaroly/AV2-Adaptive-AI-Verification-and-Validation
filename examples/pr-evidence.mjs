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
const greenChecks = {
  'http-code': payload => assert.equal(payload.code, 200),
  'content-type': payload => assert.equal(payload.type, 'application/json'),
  'timestamp': payload => assert.match(payload.timestamp, /^\d{4}-\d{2}-\d{2}T/),
  'locale': payload => assert.equal(payload.locale, 'en'),
  'body-present': payload => assert.ok(payload.body.length > 0),
  'one-ready-key': payload => assert.deepEqual(Object.keys(JSON.parse(payload.body)), ['ready'])
};
const greenCriteria = [
  ['response-code', 'http-code', 'The status endpoint returns HTTP 200.', 'Code equals 200.'],
  ['response-type', 'content-type', 'The status endpoint declares application/json.', 'Media type equals application/json.'],
  ['timestamp-format', 'timestamp', 'The timestamp starts with a calendar date and T.', 'Timestamp matches the required prefix.'],
  ['default-locale', 'locale', 'The status response defaults to English.', 'Locale equals en.']
];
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

export const allGreenPolicy = {
  ...fixturePolicy, suite: 'fixture-all-green-v1',
  criteria: [...fixturePolicy.criteria, ...greenCriteria.map(([id, test, clause, assertion]) => ({
    id, revision: '1', clause, source: 'spec/status.md', sourceSha256: hash(clause),
    scope: ['status/', 'spec/status.md'], scopeReason: 'Reviewed status response scope.',
    reviewed: [{ test, assertion, testSha256: hash(String(greenChecks[test])) }]
  }))]
};

export function allGreenFixturePacket() {
  const bundle = JSON.stringify({ body: COMPACT, code: 200, type: 'application/json',
    timestamp: '2026-01-02T03:04:05Z', locale: 'en' });
  const executed = JSON.parse(bundle);
  const candidates = { 'parse-json': checks['parse-json'], 'default-bytes': checks['default-bytes'], ...greenChecks };
  const results = Object.entries(candidates).map(([test, assertion]) => {
    let status;
    try {
      assertion(Object.hasOwn(greenChecks, test) ? executed : executed.body);
      status = 'PASS';
    } catch { status = 'FAIL'; }
    return { test, testSha256: hash(String(assertion)), status };
  });
  const candidate = { pr: 'demo-8', head: 'a'.repeat(40), tested: 'b'.repeat(40), artifact: hash(bundle) };
  const policySha256 = policyDigest(allGreenPolicy);
  return {
    version: 1, candidate,
    changes: { complete: true, candidate, paths: ['status/render.mjs'] },
    plan: { candidate, policySha256, choices: [
      { criterion: 'output-default', test: 'parse-json', reason: 'Intentionally unsuitable synthetic nomination.' },
      ...greenCriteria.map(([criterion, test]) => ({ criterion, test, reason: 'Synthetic nomination.' }))
    ] },
    run: { candidate, policySha256, id: 'fixture-build-8', source: allGreenPolicy.source,
      suite: allGreenPolicy.suite, results }
  };
}

export function fixturePacket(scenario = 'wrong-test') {
  if (scenario === 'all-green') return allGreenFixturePacket();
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
  const policyFor = scenario => scenario === 'all-green' ? allGreenPolicy : fixturePolicy;
  if (args[0] === '--policy' && args.length <= 2) {
    if (args[1]) fixturePacket(args[1]); // Reject unknown scenario names instead of emitting the default policy.
    console.log(JSON.stringify(policyFor(args[1]), null, 2));
  }
  else if (args[0] === '--packet' && args.length <= 2) console.log(JSON.stringify(fixturePacket(args[1]), null, 2));
  else if (args[0] === '--chain' && args.length <= 2) {
    const scenario = args[1] ?? 'all-green';
    const report = assessPrEvidence(fixturePacket(scenario), policyFor(scenario));
    console.log(JSON.stringify({scenario, decision: report.decision, candidate: report.candidate,
      policySha256: report.policySha256, chains: report.rows.map(r => r.evidenceChain)}, null, 2));
  }
  else if (!args.length || args[0] === '--markdown') {
    for (const scenario of args[1] ? [args[1]] : ['wrong-test', 'ready', 'stale', 'regression', 'all-green']) {
      const report = assessPrEvidence(fixturePacket(scenario), policyFor(scenario));
      console.log(args[0] === '--markdown' ? prEvidenceMarkdown(report) :
        JSON.stringify({ scenario, decision: report.decision, observations: report.observationCounts, coverage: report.coverage, criteria: report.rows.map(r => [r.criterion, r.status, r.reason]) }));
    }
  } else throw new Error('Usage: node examples/pr-evidence.mjs [--policy [scenario] | --packet [scenario] | --markdown [scenario] | --chain [scenario]]');
}
