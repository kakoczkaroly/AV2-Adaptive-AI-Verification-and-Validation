import { createHash } from 'node:crypto';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const shape = (x, keys) => record(x) && Object.keys(x).length === keys.length &&
  keys.every(k => Object.hasOwn(x, k));
const key = s => typeof s === 'string' && /^[A-Z][A-Z0-9_]{0,62}-[1-9][0-9]{0,19}$/.test(s);
const name = s => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:/@-]{0,159}$/.test(s);
const sha256 = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const strata = ['PASS', 'FAIL', 'SKIP', 'ERROR'];
const fail = (code) => { throw Object.assign(new Error(code), { code }); };
const needed = (valid, code) => { if (!valid) fail(code); };
const nonemptyText = s => typeof s === 'string' && s.trim().length > 0;
const canonical = x => Array.isArray(x)
  ? '[' + x.map(canonical).join(',') + ']'
  : record(x)
    ? '{' + Object.keys(x).sort().map(k => JSON.stringify(k) + ':' + canonical(x[k])).join(',') + '}'
    : typeof x === 'number' && !Number.isFinite(x) ? fail('INVALID_NON_FINITE_JSON_NUMBER') : JSON.stringify(x);
export const digest = value => createHash('sha256').update(canonical(value)).digest('hex');
const identities = x => {
  needed(Array.isArray(x) && x.length > 0 && x.length <= 1_000 &&
    x.every(q => shape(q, ['id', 'revisionSha256']) && name(q.id) && sha256(q.revisionSha256)),
    'INVALID_REQUIREMENT_REVISIONS');
  const ids = new Set(x.map(q => q.id));
  needed(ids.size === x.length, 'DUPLICATE_REQUIREMENT_ID');
  return x.map(q => [q.id, q.revisionSha256]).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
};
const verifyAdf = (x) => {
  if (!record(x) || x.type !== 'doc' || x.version !== 1 || !Array.isArray(x.content)) return false;
  const stack = [...x.content];
  let textNodes = 0;
  let count = 0;
  while (stack.length) {
    const n = stack.pop();
    if (++count > 5_000 || !record(n) || !nonemptyText(n.type)) return false;
    if (n.type === 'text') {
      if (typeof n.text !== 'string' || Object.hasOwn(n, 'content')) return false;
      if (nonemptyText(n.text)) textNodes++;
    }
    if (Object.hasOwn(n,'content')) {
      if (!Array.isArray(n.content)) return false;
      for (const child of n.content) stack.push(child);
    }
  }
  return textNodes > 0;
};

export function snapshotJira(issue, scope) {
  needed(shape(scope, ['scopeId']) && typeof scope.scopeId === 'string' &&
    /^[a-z0-9][a-z0-9-]{0,63}$/.test(scope.scopeId), 'INVALID_SCOPE');
  needed(record(issue) && typeof issue.id === 'string' && /^[0-9]{1,30}$/.test(issue.id) &&
    key(issue.key) && record(issue.fields) && nonemptyText(issue.fields.summary), 'INVALID_JIRA_ISSUE');
  needed(verifyAdf(issue.fields.description), 'INVALID_OR_EMPTY_JIRA_ADF');
  const updated = issue.fields.updated;
  needed(typeof updated === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?(Z|[+-]\d{2}:?\d{2})$/.test(updated) &&
    Number.isFinite(Date.parse(updated)), 'INVALID_JIRA_UPDATED');
  const snapshot = {
    schema: 'av2.requirement-snapshot/v1',
    id: 'jira-cloud:' + scope.scopeId + ':issue:' + issue.id,
    source: {
      system: 'jira-cloud', scopeId: scope.scopeId, issueId: issue.id, capturedKey: issue.key,
      reportedUpdated: updated, revisionKind: 'selected-content-sha256'
    },
    content: { title: issue.fields.summary, format: 'atlassian-document-format/v1', body: issue.fields.description }
  };
  return { ...snapshot, revisionSha256: digest(snapshot) };
}

export function requirementRef(snapshot) {
  needed(shape(snapshot, ['schema','id','source','content','revisionSha256']) &&
    snapshot.schema === 'av2.requirement-snapshot/v1' && name(snapshot.id) &&
    record(snapshot.source) && name(snapshot.source.system) &&
    snapshot.source.revisionKind === 'selected-content-sha256' &&
    shape(snapshot.content, ['title','format','body']) && nonemptyText(snapshot.content.title) &&
    name(snapshot.content.format) &&
    (nonemptyText(snapshot.content.body) || record(snapshot.content.body)) &&
    sha256(snapshot.revisionSha256), 'INVALID_REQUIREMENT_SNAPSHOT');
  const {revisionSha256, ...captured} = snapshot;
  needed(digest(captured) === revisionSha256, 'REQUIREMENT_SNAPSHOT_DIGEST_MISMATCH');
  return {id: snapshot.id, revisionSha256};
}

const candidateOk = c => shape(c, ['id', 'artifactSha256']) && name(c.id) && sha256(c.artifactSha256);
function validateBinding(binding) {
  needed(shape(binding, ['schema', 'candidate', 'suiteRevision', 'requirementRevisions', 'requiredCheckIds']) &&
    binding.schema === 'av2.report-binding/v1' && candidateOk(binding.candidate) && name(binding.suiteRevision),
    'INVALID_BINDING');
  const requirements = identities(binding.requirementRevisions);
  const c = binding.requiredCheckIds;
  needed(Array.isArray(c) && c.length >= 1 && c.length <= 1_000 &&
    c.every(name) && new Set(c).size === c.length, 'INVALID_REQUIRED_CHECKS');
  return requirements;
}
function validateReport(report) {
  needed(shape(report, ['schema','candidate','runId','suiteRevision','requirementRevisions','results']) &&
    report.schema === 'av2.portable-report/v1' && candidateOk(report.candidate) &&
    name(report.runId) && name(report.suiteRevision), 'INVALID_PORTABLE_REPORT');
  const requirements = identities(report.requirementRevisions);
  const r = report.results;
  needed(Array.isArray(r) && r.length >= 1 && r.length <= 1_000 && r.every(
    q => shape(q, ['checkId','status']) && name(q.checkId) && strata.includes(q.status)
  ), 'INVALID_CHECK_RESULT');
  needed(new Set(r.map(q => q.checkId)).size === r.length, 'DUPLICATE_CHECK_ID');
  return requirements;
}

export function inspectReport(binding, report) {
  const limits = { deployAuthorised: false, provenanceVerified: false };
  try {
    const required = validateBinding(binding);
    const supplied = validateReport(report);
    needed(binding.candidate.id === report.candidate.id &&
      binding.candidate.artifactSha256 === report.candidate.artifactSha256, 'CANDIDATE_MISMATCH');
    needed(binding.suiteRevision === report.suiteRevision, 'SUITE_REVISION_MISMATCH');
    needed(canonical(required) === canonical(supplied), 'REQUIREMENT_REVISION_MISMATCH');
    const ran = new Map(report.results.map(x => [x.checkId, x.status]));
    const checks = binding.requiredCheckIds.map(checkId => ({ checkId, status: ran.get(checkId) ?? 'MISSING' }));
    const missing = checks.some(q => q.status === 'MISSING');
    const passed = checks.every(q => q.status === 'PASS');
    return {
      schema: 'av2.portable-inspection/v1', disposition: passed ? 'BOUND_PASS_OBSERVATION' : 'HOLD',
      reason: passed ? 'REQUIRED_CHECKS_REPORTED_PASS' : missing ? 'MISSING_REQUIRED_CHECK' : 'REQUIRED_CHECK_NOT_PASS',
      identityMatched: true, bindingDigest: digest(binding), reportDigest: digest(report),
      runId: report.runId, candidate: report.candidate, checks, ...limits
    };
  } catch (e) {
    return { schema: 'av2.portable-inspection/v1', disposition:'HOLD',
      reason: e.code ?? 'INVALID_INPUT', identityMatched: false, ...limits };
  }
}

export function planXray(binding, report, mapping) {
  const inspection = inspectReport(binding, report);
  needed(inspection.identityMatched && inspection.reason !== 'MISSING_REQUIRED_CHECK', inspection.reason);
  needed(shape(mapping, ['schema','testExecutionKey','testKeys']) &&
    mapping.schema === 'av2.xray-output-map/v1' && key(mapping.testExecutionKey) && record(mapping.testKeys),
    'INVALID_XRAY_MAPPING');
  const keys = Object.keys(mapping.testKeys);
  needed(keys.length === report.results.length && report.results.every(row =>
    Object.hasOwn(mapping.testKeys,row.checkId) && key(mapping.testKeys[row.checkId])),
    'INCOMPLETE_OR_INVALID_XRAY_MAPPING');
  needed(new Set(Object.values(mapping.testKeys)).size === keys.length &&
    !Object.values(mapping.testKeys).includes(mapping.testExecutionKey), 'DUPLICATE_OR_OVERLAPPING_XRAY_TEST_KEY');
  needed(report.results.every(row => row.status === 'PASS' || row.status === 'FAIL'),
    'UNMAPPABLE_XRAY_STATUS');
  return {
    schema: 'av2.xray-execution-preview/v1', offlinePreview: true, networkWritePerformed: false,
    inspection, payload: { testExecutionKey: mapping.testExecutionKey, tests: report.results.map(
      row => ({ testKey: mapping.testKeys[row.checkId], status: row.status === 'PASS' ? 'PASSED' : 'FAILED' })
    ) }
  };
}
