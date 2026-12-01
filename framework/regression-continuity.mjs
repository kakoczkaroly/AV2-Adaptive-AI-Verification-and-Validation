import { assessPrEvidence, policyDigest } from './pr-evidence.mjs';

const stages = ['before', 'fixed', 'later'];
const candidateKey = c => JSON.stringify([c?.pr, c?.head, c?.tested, c?.artifact]);
const name = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,99}$/.test(x);
const distinct = values => new Set(values).size === values.length;

// Case identities and approval must come from trusted QA/CI, not from the PR under review.
export function assessRegressionContinuity(policy, input) {
  const out = { version: 1, mode: 'advisory', decision: 'HOLD', qualification: 'NOT_DEMONSTRATED',
    deploymentAuthorized: false, criterion: input?.criterion ?? null, test: input?.test ?? null, stages: [], reasons: [] };
  const hold = reason => ({ ...out, reasons: [...out.reasons, reason] });
  if (input?.version !== 1 || !Array.isArray(policy?.criteria) || !name(input.criterion) || !name(input.test))
    return hold('INVALID_INPUT');
  const criterion = policy.criteria.find(c => c?.id === input.criterion);
  const reviewed = Array.isArray(criterion?.reviewed) && criterion.reviewed.find(t => t?.test === input.test);
  if (!reviewed || !name(reviewed.failureCode)) return hold('NO_REVIEWED_ASSERTION_OR_FAILURE_CODE');
  const digest = policyDigest(policy);
  const a = input.approval;
  if (!a || a.decision !== 'APPROVED' || a.policySha256 !== digest || a.criterion !== input.criterion ||
      a.test !== input.test || a.testSha256 !== reviewed.testSha256 ||
      !name(a.author) || !name(a.reviewer) || a.author.toLowerCase() === a.reviewer.toLowerCase() ||
      !name(a.reference)) return hold('INDEPENDENT_APPROVAL_REQUIRED');
  out.approvalReference = a.reference;

  const packets = stages.map(stage => input.cases?.[stage]);
  const candidates = stages.map(stage => input.expected?.[stage]);
  if (packets.some((packet, i) => !packet?.candidate || !candidates[i] ||
      candidateKey(packet.candidate) !== candidateKey(candidates[i]))) return hold('CANDIDATE_IDENTITY_MISMATCH');
  if (!['head', 'tested'].every(key => distinct(candidates.map(c => c[key]))) ||
      candidates[0].artifact === candidates[1].artifact ||
      candidates[2].pr === candidates[0].pr || candidates[2].pr === candidates[1].pr)
    return hold('DISTINCT_REVISIONS_AND_LATER_PR_REQUIRED');
  const lineage = input.lineage;
  if (!lineage || lineage.decision !== 'FIX_INCLUDED' || lineage.source !== policy.source ||
      !name(lineage.reference) || !['GIT_ANCESTRY', 'VERIFIED_EQUIVALENCE'].includes(lineage.method) ||
      candidateKey(lineage.fixed) !== candidateKey(candidates[1]) ||
      candidateKey(lineage.later) !== candidateKey(candidates[2])) return hold('FIX_LINEAGE_UNPROVEN');
  out.lineageReference = lineage.reference;

  for (const [i, stage] of stages.entries()) {
    const report = assessPrEvidence(packets[i], policy);
    const row = report.rows.find(r => r.criterion === input.criterion);
    // No alternative substitution: proving the same reviewed assertion is the point.
    const semanticMatch = report.planBinding === 'CURRENT' && report.runBinding === 'CURRENT' &&
      row?.selectedTest === input.test && row.matchedPaths.length > 0 && report.unmappedPaths.length === 0;
    const outcome = semanticMatch && row.reason === 'TEST_FAIL' ? 'FAIL' :
      semanticMatch && row.reason === 'REVIEWED_ASSERTION_PASSED' ? 'PASS' : 'UNPROVEN';
    // The classified run is current and binds this exact test digest and selected assertion.
    const failureCode = outcome === 'FAIL' && packets[i].run.results.find(r => r.test === input.test)?.failureCode;
    out.stages.push({ stage, knownViolation: failureCode === reviewed.failureCode, candidate: candidates[i], runId: report.runId ?? null,
      outcome, reason: row?.selectedTest && row.selectedTest !== input.test ? 'DIFFERENT_TEST_SELECTED' :
        row?.reason ?? report.reasons[0] ?? 'NO_CRITERION', prDecision: report.decision });
  }
  if (out.stages.some(x => !x.runId) || !distinct(out.stages.map(x => x.runId)))
    return hold('DISTINCT_CURRENT_RUNS_REQUIRED');
  if (out.stages[0].outcome !== 'FAIL' || !out.stages[0].knownViolation) return hold('BASELINE_DID_NOT_DEMONSTRATE_DEFECT');
  if (out.stages[1].outcome !== 'PASS' || out.stages[1].prDecision !== 'EVIDENCE_COMPLETE')
    return hold('FIX_NOT_VERIFIED');
  out.qualification = 'FAIL_THEN_PASS';
  if (out.stages[2].outcome === 'FAIL')
    return hold(out.stages[2].knownViolation ? 'REGRESSION_CAUGHT' : 'LATER_FAILURE_CAUSE_UNPROVEN');
  if (out.stages[2].outcome !== 'PASS') return hold('LATER_REPLAY_UNPROVEN');
  if (out.stages[2].prDecision !== 'EVIDENCE_COMPLETE') return hold('LATER_PR_EVIDENCE_INCOMPLETE');
  return { ...out, decision: 'CONTINUITY_VERIFIED' };
}
