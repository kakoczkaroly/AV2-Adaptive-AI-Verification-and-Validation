import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindAzureNativeEvidence, collectAzureNativeEvidence } from '../framework/azure-native-evidence.mjs';

const uid = n => '00000000-0000-0000-0000-00000000000' + n;
const sha = n => String(n).repeat(40);
const cfg = { organization: 'sample', project: uid(1), repository: uid(2), pr: 4, build: 14, pipeline: 1, job: 'Verify' };
function fixture() {
  const pr = { status: 'active', isDraft: false, pullRequestId: cfg.pr,
    repository: { id: cfg.repository, project: { id: cfg.project } }, createdBy: { id: uid(3) },
    sourceRefName: 'refs/heads/feature', targetRefName: 'refs/heads/main',
    mergeStatus: 'succeeded', lastMergeSourceCommit: { commitId: sha(1) },
    lastMergeTargetCommit: { commitId: sha(2) }, lastMergeCommit: { commitId: sha(3) } };
  const iterations = { count: 2, value: [
    { id: 2, sourceRefCommit: { commitId: sha(1) }, targetRefCommit: { commitId: sha(2) } },
    { id: 1, sourceRefCommit: { commitId: sha(7) }, targetRefCommit: { commitId: sha(2) } }
  ] };
  const refs = (name, objectId) => ({ count: 1, value: [{ name, objectId }] });
  const build = { id: cfg.build, definition: { id: cfg.pipeline }, project: { id: cfg.project },
    repository: { id: cfg.repository, type: 'TfsGit' }, reason: 'pullRequest', status: 'completed',
    sourceBranch: 'refs/pull/4/merge', sourceVersion: sha(3), result: 'succeeded' };
  const timeline = { records: [{ type: 'Job', identifier: cfg.job, id: uid(4), state: 'completed', result: 'succeeded', attempt: 2 }] };
  return { snapshot: { pr, iterations, build, timeline, sourceRef: refs(pr.sourceRefName, sha(1)), targetRef: refs(pr.targetRefName, sha(2)) },
    artifact: { build: cfg.build, jobId: uid(4), attempt: 2, sha256: '6'.repeat(64) } };
}
const bind = f => bindAzureNativeEvidence(cfg, f.snapshot, f.artifact);
const reject = (r, reason) => assert.deepEqual(r, { state: 'HOLD', reason, deploymentAuthorized: false });
function mock(data, onGet = () => {}) {
  let calls = 0;
  return async (url, opts) => {
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.method, 'GET');
    assert.equal(opts.headers.authorization, 'Bearer test-token');
    const u = new URL(url);
    assert.equal(u.origin, 'https://dev.azure.com');
    assert.equal(u.searchParams.get('api-version'), '7.1');
    const path = u.pathname;
    const key = path.endsWith('/iterations') ? 'iterations' : path.endsWith('/timeline') ? 'timeline' :
      path.endsWith('/pullRequests/4') ? 'pr' : path.endsWith('/builds/14') ? 'build' :
      path.endsWith('/refs') && u.searchParams.get('filter') === 'heads/main' ? 'targetRef' :
      path.endsWith('/refs') && u.searchParams.get('filter') === 'heads/feature' ? 'sourceRef' : null;
    assert.ok(key);
    return onGet(key, ++calls) ?? Response.json(data[key]);
  };
}
test('uses the exact tested merge commit and current job attempt, not the PR source', () => {
  const r = bind(fixture());
  assert.equal(r.state, 'BOUND');
  assert.equal(r.expected.candidate.head, sha(1));
  assert.equal(r.expected.candidate.tested, sha(3));
  assert.equal(r.expected.context.target, sha(2));
  assert.equal(r.expected.context.iteration, 2);
  assert.equal(r.expected.context.attempt, 2);
  assert.equal(r.deploymentAuthorized, false);
});
for (const [label, change, reason] of [
  ['old green PR iteration', f => { f.snapshot.iterations.value[0].sourceRefCommit.commitId = sha(8); }, 'ITERATION_COMMIT_MISMATCH'],
  ['target moved since validation', f => { f.snapshot.targetRef.value[0].objectId = sha(8); }, 'NATIVE_REFS_CHANGED_OR_UNAVAILABLE'],
  ['source moved since validation', f => { f.snapshot.sourceRef.value[0].objectId = sha(8); }, 'NATIVE_REFS_CHANGED_OR_UNAVAILABLE'],
  ['green build from another PR', f => { f.snapshot.build.sourceBranch = 'refs/pull/5/merge'; }, 'NATIVE_BUILD_MISMATCH'],
  ['green build from an old commit', f => { f.snapshot.build.sourceVersion = sha(8); }, 'NATIVE_BUILD_MISMATCH'],
  ['unapproved pipeline', f => { f.snapshot.build.definition.id = 2; }, 'NATIVE_BUILD_MISMATCH'],
  ['build in progress', f => { f.snapshot.build.status = 'inProgress'; }, 'NATIVE_BUILD_INCOMPLETE'],
  ['ambiguous job', f => { f.snapshot.timeline.records.push(f.snapshot.timeline.records[0]); }, 'NATIVE_JOB_ATTEMPT_UNPROVEN'],
  ['artifact from first attempt', f => { f.artifact.attempt = 1; }, 'ARTIFACT_PROVENANCE_MISSING'],
  ['missing digest', f => { delete f.artifact.sha256; }, 'ARTIFACT_PROVENANCE_MISSING'],
  ['draft PR', f => { f.snapshot.pr.isDraft = true; }, 'PR_NOT_CURRENT_OR_ELIGIBLE']
]) {
  test(label + ' gives HOLD without an expected identity', () => {
    const f = fixture(); change(f); reject(bind(f), reason);
  });
}
test('failed build stays failed even if the evidence job passed', () => {
  const f = fixture(); f.snapshot.build.result = 'failed'; assert.equal(bind(f).conclusion, 'failed');
});
test('read-only collection uses approved Azure endpoints and repeats all metadata reads', async () => {
  const f = fixture(); let reads = 0;
  const r = await collectAzureNativeEvidence(cfg, f.artifact, 'test-token', mock(f.snapshot, () => { reads++; }));
  assert.deepEqual(r, bind(f));
  assert.equal(reads, 12);
});
test('PR ref moves during collection', async () => {
  const f = fixture();
  const r = await collectAzureNativeEvidence(cfg, f.artifact, 'test-token', mock(f.snapshot, (key, n) =>
    n > 6 && key === 'targetRef' ? Response.json({ count: 1, value: [{ name: 'refs/heads/main', objectId: sha(8) }] }) : null));
  reject(r, 'NATIVE_SNAPSHOT_CHANGED');
});
test('authorization failure and truncated reads cannot be mistaken for no changes', async () => {
  const f = fixture();
  for (const response of [new Response('private failure details', { status: 401 }),
    Response.json(f.snapshot.iterations, { headers: { 'x-ms-continuationtoken': 'next' } })]) {
    reject(await collectAzureNativeEvidence(cfg, f.artifact, 'test-token', mock(f.snapshot, key => key === 'iterations' ? response : null)),
      'NATIVE_READ_UNAVAILABLE');
  }
});
