import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildDirectCommitEvidence, renderDirectCommitEvidence } from '../framework/direct-commit-evidence.mjs';

const fixture = new URL('../examples/direct-commit/packet.json', import.meta.url);
const cli = fileURLToPath(new URL('../framework/direct-commit-evidence-cli.mjs', import.meta.url));
const sample = JSON.parse(await readFile(fixture, 'utf8'));
const change = sample.change;

test('preserves introducing and actual tested commit separately', () => {
  const report = buildDirectCommitEvidence(sample);
  assert.deepEqual(report.change, change);
  assert.notEqual(change.introducedSha, change.candidateSha);
  assert.equal(report.observations[0].baseline, null);
  assert.equal(report.observations[1].baseline.status, 'FAIL');
  assert.equal(report.observations[1].candidate.status, 'PASS');
  assert.equal(report.observations[1].candidate.testSha256, null);
  assert.equal(report.verification.ciVerified, false);
  assert.equal(report.verification.independentlyReproduced, false);
});

test('rejects stale checkout, fake CI source and unrecognised PR fields', () => {
  for (const [modify, error] of [
    [p => { p.claims[1].candidate.testedSha = change.introducedSha; }, /does not match checkout/],
    [p => { p.execution.source = 'github-actions'; }, /execution.source/],
    [p => { p.change.pr = '123'; }, /Invalid change/],
    [p => { p.change.baselineSha = 'deadbeef'; }, /baselineSha/],
    [p => { p.claims[0].candidate.status = 'ok'; }, /status/],
    [p => { p.claims[0].candidate.testSha256 = 'short'; }, /testSha256/],
    [p => { p.claims[1].test = p.claims[0].test; }, /duplicate/],
  ]) {
    const input = structuredClone(sample);
    modify(input);
    assert.throws(() => buildDirectCommitEvidence(input), error);
  }
});

test('reports absent baseline and optional test hash separately without granting approval', () => {
  const input = structuredClone(sample);
  input.claims[0].candidate.testSha256 = 'a'.repeat(64);
  input.claims[0].claim = 'Check <name> and [link](https://example.com)';
  const result = renderDirectCommitEvidence(buildDirectCommitEvidence(input));
  assert.match(result, /maintainer-reported local/);
  assert.match(result, /Baseline: not reported/);
  assert.match(result, /reported test SHA-256/);
  assert.match(result, /&lt;name&gt;/);
  assert.doesNotMatch(result, /EVIDENCE_COMPLETE|\]\(https/);
});

test('CLI renders both formats, and a FAIL observation is not a CLI failure', () => {
  for (const flags of [[], ['--markdown']]) {
    const run = spawnSync(process.execPath, [cli, fileURLToPath(fixture), ...flags], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    if (flags.length) assert.match(run.stdout, /Baseline: FAIL/);
    else assert.equal(JSON.parse(run.stdout).reportType, 'direct-commit-advisory');
  }
  assert.equal(spawnSync(process.execPath, [cli, fileURLToPath(fixture), '--unknown']).status, 1);
});
