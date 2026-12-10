const SHA = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;
const DIGEST = /^[0-9a-f]{64}$/;
const STATUSES = new Set(['PASS', 'FAIL', 'SKIPPED', 'ERROR']);

function requireThat(condition, label) {
  if (!condition) throw new TypeError('Invalid ' + label);
}
function shape(value, keys, label) {
  requireThat(value !== null && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).every(key => keys.includes(key)), label);
}
function singleLine(value, label) {
  requireThat(typeof value === 'string' && value.trim().length > 0 && value.length <= 300
    && !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(value), label);
  return value.trim();
}
function hash(value, pattern, label) {
  requireThat(typeof value === 'string' && pattern.test(value), label);
  return value;
}
function observation(value, expectedSha, label) {
  shape(value, ['testedSha', 'status', 'testSha256'], label);
  requireThat(value.testedSha === expectedSha, label + '.testedSha (does not match checkout)');
  requireThat(STATUSES.has(value.status), label + '.status');
  return {
    testedSha: value.testedSha,
    status: value.status,
    testSha256: value.testSha256 === undefined ? null
      : hash(value.testSha256, DIGEST, label + '.testSha256'),
  };
}

export function buildDirectCommitEvidence(packet) {
  shape(packet, ['version', 'change', 'execution', 'claims'], 'packet');
  requireThat(packet.version === 1, 'packet version');
  const { change, execution, claims } = packet;
  shape(change, ['kind', 'introducedSha', 'baselineSha', 'candidateSha'], 'change');
  requireThat(change.kind === 'direct-commit', 'change.kind');
  const introducedSha = hash(change.introducedSha, SHA, 'change.introducedSha');
  const baselineSha = hash(change.baselineSha, SHA, 'change.baselineSha');
  const candidateSha = hash(change.candidateSha, SHA, 'change.candidateSha');
  requireThat(baselineSha !== candidateSha && baselineSha !== introducedSha, 'distinct baseline checkout');
  shape(execution, ['source', 'reportedBy'], 'execution');
  requireThat(execution.source === 'maintainer-reported-local', 'execution.source');
  const reportedBy = singleLine(execution.reportedBy, 'execution.reportedBy');
  requireThat(Array.isArray(claims) && claims.length >= 1 && claims.length <= 50, 'claims');
  const seen = new Set();
  const observations = claims.map((claim, index) => {
    const label = 'claims[' + index + ']';
    shape(claim, ['claim', 'test', 'baseline', 'candidate'], label);
    const description = singleLine(claim.claim, label + '.claim');
    const test = singleLine(claim.test, label + '.test');
    requireThat(!seen.has(test), label + '.test (duplicate)');
    seen.add(test);
    const baseline = claim.baseline === undefined ? null : observation(claim.baseline, baselineSha, label + '.baseline');
    const candidate = observation(claim.candidate, candidateSha, label + '.candidate');
    return { claim: description, test, baseline, candidate };
  });
  return {
    version: 1,
    reportType: 'direct-commit-advisory',
    change: { kind: 'direct-commit', introducedSha, baselineSha, candidateSha },
    execution: { source: 'maintainer-reported-local', reportedBy },
    verification: { independentlyReproduced: false, ciVerified: false },
    observations,
  };
}

function markdownText(value) {
  return value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
    .replace(/[\\`*_{}\[\]()#!|~]/g, '\\$&');
}
export function renderDirectCommitEvidence(report) {
  const { change, execution, observations } = report;
  const lines = [
    '# AV² direct-commit evidence (advisory)', '',
    '- Source: maintainer-reported local runs (' + markdownText(execution.reportedBy) + ')',
    '- Change introduced: `' + change.introducedSha + '`',
    '- Baseline tested: `' + change.baselineSha + '`',
    '- Candidate tested: `' + change.candidateSha + '`',
    '- No independent reproduction, CI verification or release decision.', '',
  ];
  for (const item of observations) {
    lines.push('## ' + markdownText(item.claim), '', 'Test: ' + markdownText(item.test), '');
    for (const [label, observation] of [['Baseline', item.baseline], ['Candidate', item.candidate]]) {
      lines.push('- ' + label + ': ' + (observation
        ? observation.status + (observation.testSha256 ? ' (reported test SHA-256: `' + observation.testSha256 + '`)' : ' (test SHA-256 not supplied)')
        : 'not reported'));
    }
    lines.push('');
  }
  return lines.join('\n');
}
