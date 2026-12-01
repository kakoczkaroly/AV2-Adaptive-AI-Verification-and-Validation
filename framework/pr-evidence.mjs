import { createHash } from 'node:crypto';

const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const bounded = (x, max = 500) => typeof x === 'string' && x.length <= max && x.trim().length > 0;
const id = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,99}$/.test(x);
const sha = x => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x);
const gitSha = x => typeof x === 'string' && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(x);
const path = x => bounded(x, 512) && !/[\\\x00-\x1f\x7f]/.test(x) &&
  x.split('/').every(part => part && part !== '.' && part !== '..');
const scope = x => x === '*' || (typeof x === 'string' && path(x.endsWith('/') ? x.slice(0, -1) : x));
const applies = (entry, file) => entry === '*' || (entry.endsWith('/') ? file.startsWith(entry) : entry === file);
const unique = (rows, key) => new Set(rows.map(row => row[key])).size === rows.length;
const canonical = x => Array.isArray(x) ? x.map(canonical) : record(x)
  ? Object.fromEntries(Object.keys(x).sort().map(key => [key, canonical(x[key])])) : x;
export const policyDigest = policy => createHash('sha256').update(JSON.stringify(canonical(policy))).digest('hex');

function validPolicy(policy) {
  return record(policy) && policy.version === 1 && id(policy.source) && id(policy.suite) &&
    Array.isArray(policy.criteria) && policy.criteria.length > 0 && policy.criteria.length <= 500 &&
    policy.criteria.every(c => record(c) && id(c.id) && bounded(c.revision, 120) && bounded(c.clause, 1000) &&
      bounded(c.source) && sha(c.sourceSha256) && bounded(c.scopeReason) &&
      Array.isArray(c.scope) && c.scope.length > 0 && c.scope.every(scope) &&
      Array.isArray(c.reviewed) && c.reviewed.every(t => record(t) && id(t.test) &&
        bounded(t.assertion) && sha(t.testSha256)) && unique(c.reviewed, 'test')) && unique(policy.criteria, 'id');
}

function validCandidate(c) {
  return record(c) && id(c.pr) && gitSha(c.head) && gitSha(c.tested) && sha(c.artifact);
}

function sameCandidate(a, b) {
  return validCandidate(b) && ['pr', 'head', 'tested', 'artifact'].every(k => a[k] === b[k]);
}

const states = new Set(['PASS', 'FAIL', 'SKIPPED', 'ERROR']);
const validResult = row => record(row) && id(row.test) && sha(row.testSha256) && states.has(row.status);

function binding(candidate, digest, supplied) {
  if (supplied == null) return 'MISSING';
  if (!record(supplied)) return 'INVALID';
  if (!sameCandidate(candidate, supplied.candidate) || supplied.policySha256 !== digest) return 'STALE';
  return 'CURRENT';
}

function resultStatus(row, reviewed) {
  if (!row) return 'NOT_RUN';
  if (row.testSha256 !== reviewed.testSha256) return 'ASSERTION_VERSION_MISMATCH';
  return row.status;
}

// Inputs come from separately trusted CI and QA; this is not an authenticator or a merge gate.
export function assessPrEvidence(packet, policy) {
  const base = { version: 1, mode: 'advisory', decision: 'HOLD', deploymentAuthorized: false };
  const invalid = reason => ({ ...base, reasons: [reason], unmappedPaths: [], rows: [] });
  if (!validPolicy(policy)) return invalid('INVALID_POLICY');
  if (!record(packet) || packet.version !== 1 || !validCandidate(packet.candidate))
    return invalid('INVALID_CANDIDATE');
  const digest = policyDigest(policy);
  const { candidate, changes, plan, run } = packet;
  const scopeReady = record(changes) && changes.complete === true &&
    sameCandidate(candidate, changes.candidate) && Array.isArray(changes.paths) &&
    changes.paths.every(path) && new Set(changes.paths).size === changes.paths.length;
  const changedPaths = scopeReady ? changes.paths : [];
  const unmappedPaths = changedPaths.filter(file => !policy.criteria.some(c => c.scope.some(e => e !== '*' && applies(e, file))));
  let planBinding = binding(candidate, digest, plan);
  if (planBinding === 'CURRENT' && (!Array.isArray(plan.choices) ||
    !plan.choices.every(c => record(c) && id(c.criterion) && policy.criteria.some(p => p.id === c.criterion) &&
      (c.test === null || id(c.test)) && bounded(c.reason, 750)) || !unique(plan.choices, 'criterion'))) planBinding = 'INVALID';
  let runBinding = binding(candidate, digest, run);
  if (runBinding === 'CURRENT' && (run.source !== policy.source || run.suite !== policy.suite))
    runBinding = 'WRONG_SOURCE_OR_SUITE';
  if (runBinding === 'CURRENT' && (!id(run.id) || !Array.isArray(run.results) ||
    !run.results.every(validResult) || !unique(run.results, 'test'))) runBinding = 'INVALID';

  const choices = new Map((planBinding === 'CURRENT' ? plan.choices : []).map(x => [x.criterion, x]));
  const results = new Map((runBinding === 'CURRENT' ? run.results : []).map(x => [x.test, x]));
  const rows = policy.criteria.map(c => {
    const matches = changedPaths.filter(file => c.scope.some(e => applies(e, file)));
    const chosen = choices.get(c.id);
    const reviewed = c.reviewed.find(t => t.test === chosen?.test);
    const result = results.get(chosen?.test);
    const reviewedPasses = c.reviewed.filter(t => resultStatus(results.get(t.test), t) === 'PASS')
      .map(({ test, assertion }) => ({ test, assertion }));
    let status;
    let reason;
    if (!scopeReady) [status, reason] = ['HOLD', 'CHANGE_SCOPE_UNKNOWN'];
    else if (!matches.length && !unmappedPaths.length) [status, reason] = ['NOT_APPLICABLE', 'VERIFIED_OUT_OF_SCOPE'];
    else if (!matches.length) [status, reason] = ['HOLD', 'CHANGE_SCOPE_UNKNOWN'];
    else if (planBinding !== 'CURRENT') [status, reason] = ['HOLD', 'PLAN_' + planBinding];
    else if (!chosen?.test) [status, reason] = ['HOLD', 'MISSING_TEST_SELECTION'];
    else if (!reviewed) [status, reason] = ['HOLD', 'UNREVIEWED_SELECTION'];
    else if (runBinding !== 'CURRENT') [status, reason] = ['HOLD', 'RUN_' + runBinding];
    else {
      const observed = resultStatus(result, reviewed);
      [status, reason] = observed === 'PASS' ? ['VERIFIED', 'REVIEWED_ASSERTION_PASSED'] : ['HOLD', 'TEST_' + observed];
    }
    return {
      criterion: c.id, revision: c.revision, clause: c.clause, requirement: c.source, requirementSha256: c.sourceSha256,
      status, reason, matchedPaths: matches, scopeReason: c.scopeReason, reviewedTests: c.reviewed.map(t => t.test),
      selectedTest: chosen?.test ?? null, selectionReason: chosen?.reason ?? null,
      assertion: reviewed?.assertion ?? null, execution: result?.status ?? null,
      reviewedPasses
    };
  });

  // Preserve actual observations even when they were not selected. A run-level red cannot be
  // hidden by a narrower criterion report. Non-current results are never projected as current.
  const namedTests = new Set([...results.keys(), ...policy.criteria.flatMap(c => c.reviewed.map(t => t.test)),
    ...[...choices.values()].map(c => c.test).filter(Boolean)]);
  const tests = [...namedTests].sort().map(test => {
    const selectedFor = rows.filter(row => row.selectedTest === test).map(row => row.criterion);
    const mappings = rows.filter(row => row.reviewedTests.includes(test));
    let disposition = 'NO_REVIEWED_CRITERION';
    if (selectedFor.length) disposition = 'SELECTED';
    else if (!scopeReady || (!mappings.some(r => r.matchedPaths.length) && unmappedPaths.length)) disposition = 'SCOPE_UNKNOWN';
    else if (mappings.some(r => r.matchedPaths.length)) disposition = 'REVIEWED_FOR_AFFECTED_CRITERION_NOT_SELECTED';
    else if (mappings.length) disposition = 'OUTSIDE_AFFECTED_CRITERIA';
    return { test, status: results.get(test)?.status ?? 'NOT_REPORTED', disposition, selectedFor,
      reviewedFor: mappings.map(row => row.criterion) };
  });
  const reasons = [];
  if (!scopeReady) reasons.push('CHANGE_SCOPE_UNKNOWN');
  if (unmappedPaths.length) reasons.push('UNMAPPED_CHANGED_PATHS');
  if (rows.some(row => row.status === 'HOLD')) reasons.push('CRITERIA_ON_HOLD');
  if (tests.some(row => row.status === 'FAIL' || row.status === 'ERROR')) reasons.push('CI_FAILURE_OBSERVED');
  return {
    ...base, candidate, policySha256: digest, source: policy.source, suite: policy.suite,
    runId: runBinding === 'CURRENT' ? run.id : null, planBinding, runBinding, reasons, unmappedPaths, rows, tests,
    decision: reasons.length ? 'HOLD' : rows.some(row => row.status === 'VERIFIED') ? 'EVIDENCE_COMPLETE' : 'NO_APPLICABLE_CRITERIA'
  };
}

// Render arbitrary packet text as literal table text, not Markdown, links, or raw HTML.
const md = x => [...String(x ?? '—')].map(c => /[\p{L}\p{N} \t]/u.test(c) ? c : '&#' + c.codePointAt(0) + ';').join('');
export function prEvidenceMarkdown(report) {
  const c = report.candidate;
  return [
    '### AV² PR evidence (advisory)', '',
    '**' + report.decision + '** · This report cannot approve a merge or deployment.', '',
    ...(c ? ['PR: ' + md(c.pr) + ' · Head: ' + md(c.head) + ' · Tested: ' + md(c.tested),
      'Artifact SHA-256: ' + md(c.artifact) + ' · Run: ' + md(report.runId),
      'Plan identity: ' + md(report.planBinding) + ' · Run identity: ' + md(report.runBinding), ''] : []),
    ...(report.reasons.length ? ['Reasons: ' + md(report.reasons.join(', ')), ''] : []),
    ...(report.unmappedPaths.length ? ['Unmapped changed paths: ' + md(report.unmappedPaths.join(', ')), ''] : []),
    '| Criterion | Scope | Selected test / assertion | Execution | Decision |',
    '| --- | --- | --- | --- | --- |',
    ...report.rows.map(r => '| ' + [
      r.criterion + '@' + r.revision + ': ' + r.clause + ' (' + r.requirement + ')',
      (r.matchedPaths.length ? r.matchedPaths.join(', ') : 'No matched paths') + '; ' + r.scopeReason,
      [r.selectedTest, r.assertion, r.selectionReason].filter(Boolean).join(' · ') || null,
      r.execution,
      r.status + ': ' + r.reason + (r.reviewedPasses.some(x => x.test !== r.selectedTest)
        ? '; current reviewed alternative: ' + r.reviewedPasses.filter(x => x.test !== r.selectedTest)
            .map(x => x.test + ' (' + x.assertion + ')').join(', ') : '')
    ].map(md).join(' | ') + ' |'),
    '', '| Test | Execution | Scope / selection | Selected for | Reviewed for |', '| --- | --- | --- | --- | --- |',
    ...(report.tests ?? []).map(t => '| ' + [t.test, t.status, t.disposition, t.selectedFor.join(', ') || null,
      t.reviewedFor.join(', ') || null].map(md).join(' | ') + ' |'), ''
  ].join('\n');
}
