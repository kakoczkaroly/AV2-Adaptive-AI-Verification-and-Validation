import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { assessPrEvidence, validCheckouts } from './pr-evidence.mjs';

export const traceSha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const commit = x => typeof x === 'string' && /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(x);
const identifier = x => typeof x === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.:-]{0,99}$/.test(x);
const trackedPath = x => typeof x === 'string' && x.length <= 512 &&
  /^[a-zA-Z0-9_./-]+$/.test(x) && x.split('/').every(p => p && p !== '.' && p !== '..');
const text = bytes => new TextDecoder('utf-8', { fatal: true }).decode(bytes);
const lines = bytes => text(bytes).split(/\r?\n/);
const hold = reason => ({ version: 1, mode: 'advisory', decision: 'HOLD',
  deploymentAuthorized: false, reasons: [reason], unmappedPaths: [], rows: [] });

export function gitTraceReader(root, tested) {
  if (!commit(tested)) throw Error('Expected a full tested commit ID');
  const git = (...args) => execFileSync('git', ['--no-replace-objects', ...args], {
    cwd: root, timeout: 10000, maxBuffer: 1024 * 1024,
    env: { ...process.env, GIT_NO_LAZY_FETCH: '1' }, stdio: ['ignore', 'pipe', 'pipe']
  });
  if (git('cat-file', '-t', tested).toString().trim() !== 'commit') throw Error('Expected a commit object');
  const cache = new Map();
  return file => {
    if (!trackedPath(file)) throw Error('Expected a repository-relative tracked file');
    if (!cache.has(file)) {
      const row = git('ls-tree', '-z', tested, '--', file).toString('utf8');
      if (!/^100(?:644|755) blob [0-9a-f]{40,64}\t/.test(row) ||
          row.slice(row.indexOf('\t') + 1) !== file + '\0') throw Error('Expected a regular tracked blob');
      const object = row.slice(row.indexOf(' blob ') + 6, row.indexOf('\t'));
      if (Number(git('cat-file', '-s', object)) > 262144) throw Error('Tracked file exceeds size limit');
      cache.set(file, git('cat-file', 'blob', object));
    }
    return cache.get(file);
  };
}

// registration is independently approved input, not a file read from the untrusted candidate.
// The exact bytes of its canonical contract and test path are read from the tested Git tree.
function compile(registration, tested, read, external) {
  if (registration?.version !== 1 || !identifier(registration.source) ||
      !identifier(registration.suite) || !commit(tested) ||
      !Array.isArray(registration.criteria) || !registration.criteria.length || registration.criteria.length > 200)
    throw Error('Invalid trace registry');
  const diagnostics = new Map();
  const criteria = registration.criteria.map(c => {
    if (!identifier(c?.id) || !trackedPath(c.contract) || diagnostics.has(c.id) ||
        !Array.isArray(c.scope) || !Array.isArray(c.reviews) || c.reviews.length > 100)
      throw Error('Invalid trace criterion');
    const contractInTests = !!external && c.contractRepository === 'tests';
    if (external && !['application', 'tests'].includes(c.contractRepository))
      throw Error('Expected contractRepository: application or tests');
    const contract = (contractInTests ? external.read : read)(c.contract);
    const clause = text(contract).trim();
    if (!clause || clause.length > 1000 || !lines(contract).includes('# ' + c.id))
      throw Error('Invalid canonical contract');
    const revision = traceSha256(contract);
    const seen = new Set();
    const statuses = c.reviews.map(r => {
      if (!identifier(r?.test) || seen.has(r.test) || !trackedPath(r.file) ||
          !digest(r.requirementSha256) || !digest(r.testSha256) ||
          !Number.isSafeInteger(r.markerLine) || r.markerLine < 1 ||
          typeof r.assertion !== 'string' || !r.assertion.trim() || r.assertion.length > 500)
        throw Error('Invalid independent review entry');
      seen.add(r.test);
      let status = 'REVIEW_CURRENT';
      if (r.requirementSha256 !== revision) status = 'REQUIREMENT_REVISION_MISMATCH';
      else {
        try {
          const bytes = (external?.read ?? read)(r.file);
          const sourceLines = lines(bytes);
          if (sourceLines[r.markerLine - 1]?.trim() !== '// av2:' + c.id ||
              !sourceLines[r.markerLine]?.trim() || sourceLines[r.markerLine].trim().startsWith('//'))
            status = 'ASSERTION_MARKER_MISSING_OR_MOVED';
          else if (traceSha256(bytes) !== r.testSha256) status = 'ASSERTION_SOURCE_CHANGED';
        } catch { status = 'ASSERTION_SOURCE_UNAVAILABLE'; }
      }
      return { test: r.test, file: r.file, markerLine: r.markerLine, status, reviewedRequirementSha256: r.requirementSha256,
        ...(external ? {repository: external.checkouts.testRepository, checkout: external.checkouts.testCheckout} : {}) };
    });
    diagnostics.set(c.id, statuses);
    return {
      id: c.id, clause, revision, source: external ?
        (contractInTests ? external.checkouts.testRepository + '@' + external.checkouts.testCheckout
          : external.checkouts.applicationRepository + '@' + tested) + ':' + c.contract
        : tested + ':' + c.contract, sourceSha256: revision,
      scope: [...new Set([...c.scope, ...(contractInTests ? [] : [c.contract]), ...(external ? [] : c.reviews.map(r => r.file))])],
      scopeReason: external ? 'Reviewed application change scope; test checkout is bound separately.'
        : 'Reviewed change scope, including the canonical contract and mapped test files.',
      reviewed: c.reviews.filter((_, i) => statuses[i].status === 'REVIEW_CURRENT')
        .map(({test, assertion, testSha256, file, markerLine}) =>
          ({test, assertion, testSha256, location: {file, markerLine, ...(external ? {repository: external.checkouts.testRepository, checkout: external.checkouts.testCheckout} : {})}}))
    };
  });
  return { policy: { version: 1, source: registration.source, suite: registration.suite, criteria, ...(external ? {checkouts: external.checkouts} : {}) }, diagnostics };
}

export function compileRequirementTrace(registration, tested, read) {
  return compile(registration, tested, read);
}

// Both clones and repository labels are chosen by the trusted caller, never by a packet URL.
export function compileMultiRepoTrace(registration, candidate, appRoot, testRoot) {
  const checkouts = candidate?.checkouts;
  if (registration?.version !== 2 || !validCheckouts(checkouts) ||
      registration.applicationRepository !== checkouts.applicationRepository ||
      registration.testRepository !== checkouts.testRepository)
    throw Error('TRACE_CHECKOUT_IDENTITY_MISMATCH');
  if (typeof appRoot !== 'string' || typeof testRoot !== 'string' || realpathSync(appRoot) === realpathSync(testRoot))
    throw Error('TRACE_SEPARATE_ROOTS_REQUIRED');
  const app = gitTraceReader(appRoot, candidate.tested);
  const external = {checkouts, read: gitTraceReader(testRoot, checkouts.testCheckout)};
  return compile({...registration, version: 1}, candidate.tested, app, external);
}

export function assessRequirementTrace(packet, registration, root, testRoot) {
  const tested = packet?.candidate?.tested;
  const multi = registration?.version === 2;
  let compiled;
  if (multi && (!validCheckouts(packet?.candidate?.checkouts) ||
      registration.applicationRepository !== packet.candidate.checkouts.applicationRepository ||
      registration.testRepository !== packet.candidate.checkouts.testRepository))
    return hold('TRACE_CHECKOUT_IDENTITY_MISMATCH');
  if (!multi && (testRoot !== undefined || packet?.candidate?.checkouts !== undefined))
    return hold('TRACE_REGISTRY_V2_REQUIRED');
  try {
    compiled = multi ? compileMultiRepoTrace(registration, packet?.candidate, root, testRoot)
      : compileRequirementTrace(registration, tested, gitTraceReader(root, tested));
  } catch { return hold(multi ? 'TRACE_CHECKOUT_OR_CONTRACT_UNREADABLE' : 'TRACE_REGISTRY_OR_CONTRACT_UNREADABLE'); }
  const report = assessPrEvidence(packet, compiled.policy);
  return { ...report, traceVersion: multi ? 2 : 1, rows: report.rows.map(row => {
    const reviews = compiled.diagnostics.get(row.criterion);
    // Keep the core HOLD/coverage intact. Expose why a known mapping could not be used.
    const rejected = row.status === 'HOLD' &&
      ['UNREVIEWED_SELECTION', 'NO_REVIEWED_TEST'].includes(row.reason) &&
      reviews.find(r => (row.selectedTest == null || r.test === row.selectedTest) && r.status !== 'REVIEW_CURRENT');
    return { ...row, ...(rejected ? {
      traceIssue: rejected.status,
      nextAction: 'Independently review this assertion against the current contract and pin both source digests.'
    } : {}), traceReviews: reviews };
  }) };
}
