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

const repoId = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}\/[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/.test(x);
export const validCheckouts = x => record(x) && repoId(x.applicationRepository) &&
  repoId(x.testRepository) && x.applicationRepository.toLowerCase() !== x.testRepository.toLowerCase() &&
  gitSha(x.testCheckout);

function validCandidate(c) {
  return record(c) && id(c.pr) && gitSha(c.head) && gitSha(c.tested) && sha(c.artifact) &&
    (c.checkouts === undefined || validCheckouts(c.checkouts));
}

function sameCheckouts(a, b) {
  if (a === undefined || b === undefined) return a === b;
  return validCheckouts(a) && validCheckouts(b) &&
    ['applicationRepository', 'testRepository', 'testCheckout'].every(k => a[k] === b[k]);
}

function sameApplication(a, b) {
  return record(b) && ['pr', 'head', 'tested', 'artifact'].every(k => a[k] === b[k]);
}

function sameCandidate(a, b) {
  return validCandidate(b) && sameApplication(a, b) && sameCheckouts(a.checkouts, b.checkouts);
}

const states = new Set(['PASS', 'FAIL', 'SKIPPED', 'ERROR']);
const validResult = row => record(row) && id(row.test) && sha(row.testSha256) && states.has(row.status);

function bindingProblem(candidate, digest, supplied) {
  if (!record(supplied)) return null;
  if (!sameApplication(candidate, supplied.candidate)) return 'WRONG_CANDIDATE';
  if (!sameCheckouts(candidate.checkouts, supplied.candidate.checkouts)) return 'WRONG_TEST_CHECKOUT';
  if (supplied.policySha256 !== digest) return 'WRONG_POLICY';
  return null;
}

function binding(candidate, digest, supplied) {
  if (supplied == null) return 'MISSING';
  if (!record(supplied)) return 'INVALID';
  if (bindingProblem(candidate, digest, supplied)) return 'STALE';
  return 'CURRENT';
}

function resultStatus(row, reviewed) {
  if (!row) return 'NOT_RUN';
  if (row.testSha256 !== reviewed.testSha256) return 'ASSERTION_VERSION_MISMATCH';
  return row.status;
}

function nextAction(cause, alternative) {
  if (alternative && ['MISSING_TEST_SELECTION', 'UNREVIEWED_SELECTION'].includes(cause))
    return 'Review the current passing alternative and correct the selection; do not silently substitute it.';
  if (cause === 'CHANGE_SCOPE_UNKNOWN') return 'Confirm the complete change set and update the reviewed scope map.';
  if (cause === 'NO_REVIEWED_TEST') return 'Add and independently review an assertion for this requirement revision.';
  if (cause === 'MISSING_TEST_SELECTION') return 'Select and explain a reviewed assertion for this criterion.';
  if (cause === 'UNREVIEWED_SELECTION') return 'Select an assertion reviewed for this criterion, or independently review a new one.';
  if (cause === 'WRONG_CANDIDATE') return 'Collect the plan and execution evidence for this exact PR head, tested commit, and artifact.';
  if (cause === 'WRONG_TEST_CHECKOUT') return 'Collect the plan and execution evidence for the exact application and test repositories and test checkout.';
  if (cause === 'WRONG_POLICY') return 'Regenerate the evidence against the current reviewed policy and requirement revisions.';
  if (['TEST_NOT_RUN', 'TEST_SKIPPED'].includes(cause)) return 'Run the reviewed assertion on this candidate and attach the result.';
  if (cause === 'TEST_ASSERTION_VERSION_MISMATCH') return 'Run the reviewed assertion revision or review the updated assertion first.';
  if (cause === 'TEST_FAIL' || cause === 'TEST_ERROR') return 'Resolve the failing check or execution error and rerun the reviewed assertion.';
  if (cause.startsWith('PLAN_')) return 'Supply a valid selection plan for this candidate and policy.';
  if (cause.startsWith('RUN_')) return 'Collect a valid report from the configured CI source and suite for this candidate.';
  return null;
}

// Inputs come from separately trusted CI and QA; this is not an authenticator or a merge gate.
export function assessPrEvidence(packet, policy) {
  const base = { version: 1, mode: 'advisory', decision: 'HOLD', deploymentAuthorized: false };
  const invalid = reason => ({ ...base, reasons: [reason], unmappedPaths: [], rows: [] });
  if (!validPolicy(policy)) return invalid('INVALID_POLICY');
  if (!record(packet) || packet.version !== 1 || !validCandidate(packet.candidate))
    return invalid('INVALID_CANDIDATE');
  if (!sameCheckouts(policy.checkouts, packet.candidate.checkouts)) return invalid('INVALID_CHECKOUT_POLICY_BINDING');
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
    const impact = !scopeReady || (!matches.length && unmappedPaths.length) ? 'UNKNOWN'
      : matches.length ? 'APPLICABLE' : 'OUT_OF_SCOPE';
    let status;
    let reason;
    if (!scopeReady) [status, reason] = ['HOLD', 'CHANGE_SCOPE_UNKNOWN'];
    else if (!matches.length && !unmappedPaths.length) [status, reason] = ['NOT_APPLICABLE', 'VERIFIED_OUT_OF_SCOPE'];
    else if (!matches.length) [status, reason] = ['HOLD', 'CHANGE_SCOPE_UNKNOWN'];
    else if (planBinding !== 'CURRENT') [status, reason] = ['HOLD', 'PLAN_' + planBinding];
    else if (c.reviewed.length === 0) [status, reason] = ['HOLD', 'NO_REVIEWED_TEST'];
    else if (!chosen?.test) [status, reason] = ['HOLD', 'MISSING_TEST_SELECTION'];
    else if (!reviewed) [status, reason] = ['HOLD', 'UNREVIEWED_SELECTION'];
    else if (runBinding !== 'CURRENT') [status, reason] = ['HOLD', 'RUN_' + runBinding];
    else {
      const observed = resultStatus(result, reviewed);
      [status, reason] = observed === 'PASS' ? ['VERIFIED', 'REVIEWED_ASSERTION_PASSED'] : ['HOLD', 'TEST_' + observed];
    }
    const bindingIssue = reason === 'PLAN_STALE' ? bindingProblem(candidate, digest, plan)
      : reason === 'RUN_STALE' ? bindingProblem(candidate, digest, run) : null;
    // Project links only from the same review and binding checks used by the verdict.
    // The target build is always report.candidate; testedBuild is present only for an observed selected test.
    const evidenceChain = {
      version: 1,
      requirement: { criterion: c.id, revision: c.revision, source: c.source, sha256: c.sourceSha256 },
      assertion: chosen?.test ? {
        test: chosen.test,
        review: reviewed ? 'REVIEWED_FOR_REQUIREMENT' : 'NOT_REVIEWED_FOR_REQUIREMENT',
        description: reviewed?.assertion ?? null,
        reviewedSha256: reviewed?.testSha256 ?? null,
        ...(reviewed?.location ? { reviewedLocation: reviewed.location } : {})
      } : null,
      run: result ? {
        id: run.id, source: run.source, suite: run.suite,
        outcome: result.status, observedAssertionSha256: result.testSha256,
        assertionMatchesReview: reviewed ? result.testSha256 === reviewed.testSha256 : null
      } : null,
      testedBuild: result ? {
        testedCommit: run.candidate.tested, artifactSha256: run.candidate.artifact,
        ...(candidate.checkouts ? { ...candidate.checkouts } : {})
      } : null,
      assurance: { status, reason, bindingIssue }
    };
    return {
      criterion: c.id, revision: c.revision, clause: c.clause, requirement: c.source, requirementSha256: c.sourceSha256,
      evidenceChain,
      impact, status, reason, bindingIssue,
      nextAction: status === 'HOLD' ? nextAction(bindingIssue ?? reason, reviewedPasses.length > 0) : null,
      matchedPaths: matches, scopeReason: c.scopeReason, reviewedTests: c.reviewed.map(t => t.test),
      selectedTest: chosen?.test ?? null, selectionReason: chosen?.reason ?? null,
      assertion: reviewed?.assertion ?? null, reviewedTestSha256: reviewed?.testSha256 ?? null,
      observedTestSha256: result?.testSha256 ?? null, execution: result?.status ?? null,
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
  const coverage = { verified: 0, applicable: 0, outOfScope: 0, unknown: 0 };
  for (const row of rows) {
    if (row.impact === 'APPLICABLE') {
      coverage.applicable++;
      if (row.status === 'VERIFIED') coverage.verified++;
    } else if (row.impact === 'OUT_OF_SCOPE') coverage.outOfScope++;
    else coverage.unknown++;
  }
  const observationCounts = runBinding === 'CURRENT' ? { PASS: 0, FAIL: 0, SKIPPED: 0, ERROR: 0 } : null;
  if (observationCounts) for (const result of results.values()) observationCounts[result.status]++;
  return {
    ...base, candidate, policySha256: digest, source: policy.source, suite: policy.suite,
    runId: runBinding === 'CURRENT' ? run.id : null, planBinding, runBinding, reasons, unmappedPaths, rows, tests, coverage, observationCounts,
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
      'Plan identity: ' + md(report.planBinding) + ' · Run identity: ' + md(report.runBinding),
      ...(c.checkouts ? ['Application repository: ' + md(c.checkouts.applicationRepository),
        'Test repository: ' + md(c.checkouts.testRepository) + ' · Test checkout: ' + md(c.checkouts.testCheckout)] : []), ''] : []),
    ...(report.coverage ? [
      'Business evidence: **' + report.coverage.verified + '/' + report.coverage.applicable + '** known applicable verified · ' +
        report.coverage.outOfScope + ' out of scope · ' + report.coverage.unknown + ' unknown impact.',
      ...(report.observationCounts ? ['Current CI observations: ' + report.observationCounts.PASS + ' passed · ' +
        report.observationCounts.FAIL + ' failed · ' + report.observationCounts.SKIPPED + ' skipped · ' +
        report.observationCounts.ERROR + ' errors. Counts are not proof of business coverage.']
        : ['No usable current CI observation counts.']), ''
    ] : []),
    ...(report.reasons.length ? ['Reasons: ' + md(report.reasons.join(', ')), ''] : []),
    ...(report.unmappedPaths.length ? ['Unmapped changed paths: ' + md(report.unmappedPaths.join(', ')), ''] : []),
    '| Criterion | Scope | Selected test / assertion | Execution | Decision | Next action |',
    '| --- | --- | --- | --- | --- | --- |',
    ...report.rows.map(r => '| ' + [
      r.criterion + '@' + r.revision + ': ' + r.clause + ' (' + r.requirement + ')',
      r.impact + ': ' + (r.matchedPaths.length ? r.matchedPaths.join(', ') : 'No matched paths') + '; ' + r.scopeReason,
      [r.selectedTest, r.assertion, r.selectionReason].filter(Boolean).join(' · ') || null,
      r.execution,
      r.status + ': ' + r.reason + (r.traceIssue ? ' (' + r.traceIssue + ')' : '') + (r.bindingIssue ? ' (' + r.bindingIssue + ')' : '') + (r.reviewedPasses.some(x => x.test !== r.selectedTest)
        ? '; current reviewed alternative: ' + r.reviewedPasses.filter(x => x.test !== r.selectedTest)
            .map(x => x.test + ' (' + x.assertion + ')').join(', ') : ''),
      r.nextAction
    ].map(md).join(' | ') + ' |'),
    '',
    ...(report.rows.some(r => r.evidenceChain) ? [
      '#### Versioned evidence chains',
      '',
      'Hash prefixes are for display only. Full identities are in JSON. A run observation is not a verified requirement.',
      '',
      '| Requirement source hash | Selected assertion / reviewed hash | CI run / observed hash | Tested commit / artifact | Assurance |',
      '| --- | --- | --- | --- | --- |',
      ...report.rows.filter(r => r.evidenceChain).map(({evidenceChain: e}) => '| ' + [
        e.requirement.criterion + '@' + e.requirement.revision + ' · ' + e.requirement.sha256.slice(0, 12),
        e.assertion && [e.assertion.test, e.assertion.review, e.assertion.reviewedSha256?.slice(0, 12)].filter(Boolean).join(' · '),
        e.run && [e.run.id, e.run.outcome, e.run.observedAssertionSha256.slice(0, 12)].join(' · '),
        e.testedBuild && [e.testedBuild.testedCommit.slice(0, 12), e.testedBuild.artifactSha256.slice(0, 12)].join(' · '),
        [e.assurance.status, e.assurance.bindingIssue ?? e.assurance.reason].join(' · '),
      ].map(md).join(' | ') + ' |'), ''
    ] : []),
    '| Test | Execution | Scope / selection | Selected for | Reviewed for |', '| --- | --- | --- | --- | --- |',
    ...(report.tests ?? []).map(t => '| ' + [t.test, t.status, t.disposition, t.selectedFor.join(', ') || null,
      t.reviewedFor.join(', ') || null].map(md).join(' | ') + ' |'), ''
  ].join('\n');
}
