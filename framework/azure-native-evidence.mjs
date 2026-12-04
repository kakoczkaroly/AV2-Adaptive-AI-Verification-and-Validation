const numberId = x => Number.isSafeInteger(x) && x > 0;
const uuid = x => typeof x === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
const git = x => typeof x === 'string' && /^[a-f0-9]{40}$/.test(x);
const digest = x => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x);
const branch = x => typeof x === 'string' && x.length <= 512 && x.startsWith('refs/heads/') && x.length > 11;
const name = x => typeof x === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,99}$/.test(x);
const equalId = (a, b) => uuid(a) && uuid(b) && a.toLowerCase() === b.toLowerCase();
const field = (x, ...keys) => Object.fromEntries(keys.map(k => [k, x[k]]));
const hold = reason => ({ state: 'HOLD', reason, deploymentAuthorized: false });
const validConfig = c => name(c?.organization) && uuid(c.project) && uuid(c.repository) &&
  numberId(c.pr) && numberId(c.build) && numberId(c.pipeline) &&
  typeof c.job === 'string' && /^[a-z][a-z0-9_.:-]{0,99}$/i.test(c.job);

// All provider documents and the artifact identity must be independently acquired
// by the protected collector. No candidate/model code runs in this process.
export function bindAzureNativeEvidence(config, snapshot, artifact) {
  if (!validConfig(config)) return hold('CONFIG_INVALID');
  const { pr, iterations, build, timeline, sourceRef, targetRef } = snapshot ?? {};
  if (pr?.status !== 'active' || pr?.isDraft !== false || pr?.pullRequestId !== config.pr ||
      !equalId(pr.repository?.id, config.repository) || !equalId(pr.repository?.project?.id, config.project) ||
      !uuid(pr.createdBy?.id) || pr.forkSource != null || !branch(pr.sourceRefName) || !branch(pr.targetRefName)) return hold('PR_NOT_CURRENT_OR_ELIGIBLE');
  const head = pr.lastMergeSourceCommit?.commitId;
  const target = pr.lastMergeTargetCommit?.commitId;
  const tested = pr.lastMergeCommit?.commitId;
  if (![head, target, tested].every(git) || pr.mergeStatus !== 'succeeded') return hold('PR_MERGE_IDENTITY_UNAVAILABLE');
  const refCommit = (response, ref) => {
    if (!Array.isArray(response?.value) || response.count !== response.value.length) return null;
    const matching = response.value.filter(x => x?.name === ref);
    return matching.length === 1 ? matching[0].objectId : null;
  };
  if (refCommit(sourceRef, pr.sourceRefName) !== head || refCommit(targetRef, pr.targetRefName) !== target)
    return hold('NATIVE_REFS_CHANGED_OR_UNAVAILABLE');
  if (!Array.isArray(iterations?.value) || !iterations.value.length ||
      iterations.count !== iterations.value.length || iterations.value.some(x => !numberId(x?.id)) ||
      new Set(iterations.value.map(x => x.id)).size !== iterations.value.length) return hold('ITERATION_UNAVAILABLE');
  const latest = iterations.value.reduce((a, b) => a.id > b.id ? a : b);
  if (latest.sourceRefCommit?.commitId !== head || latest.targetRefCommit?.commitId !== target)
    return hold('ITERATION_COMMIT_MISMATCH');
  if (build?.id !== config.build || build.definition?.id !== config.pipeline ||
      !equalId(build.project?.id, config.project) || !equalId(build.repository?.id, config.repository) ||
      build.repository?.type !== 'TfsGit' || build.reason !== 'pullRequest' ||
      build.sourceBranch !== 'refs/pull/' + config.pr + '/merge' || build.sourceVersion !== tested)
    return hold('NATIVE_BUILD_MISMATCH');
  if (build.status !== 'completed' || !['succeeded', 'failed'].includes(build.result))
    return hold('NATIVE_BUILD_INCOMPLETE');
  const jobs = Array.isArray(timeline?.records) ? timeline.records.filter(x =>
    x?.type === 'Job' && x.identifier === config.job) : [];
  const job = jobs[0];
  if (jobs.length !== 1 || !uuid(job.id) || !numberId(job.attempt) || job.state !== 'completed' ||
      !['succeeded', 'failed'].includes(job.result)) return hold('NATIVE_JOB_ATTEMPT_UNPROVEN');
  if (artifact?.build !== build.id || !equalId(artifact?.jobId, job.id) ||
      artifact?.attempt !== job.attempt || !digest(artifact?.sha256)) return hold('ARTIFACT_PROVENANCE_MISSING');
  return {
    state: 'BOUND', deploymentAuthorized: false,
    conclusion: build.result === 'failed' || job.result === 'failed' ? 'failed' : 'succeeded',
    expected: {
      candidate: { pr: 'PR-' + config.pr, head, tested, artifact: artifact.sha256 },
      context: { provider: 'azure', project: config.project.toLowerCase(), repository: config.repository.toLowerCase(),
        pipeline: String(config.pipeline), runId: String(config.build), attempt: job.attempt,
        iteration: latest.id, author: pr.createdBy.id.toLowerCase(), target }
    },
    native: { ...field(job, 'id', 'identifier'), buildId: build.id }
  };
}

async function boundedJSON(response) {
  if (!response.ok || response.headers.has('x-ms-continuationtoken') || !response.body ||
      !/^application\/json(?:;|$)/i.test(response.headers.get('content-type') ?? '')) throw Error('Response unavailable');
  const chunks = [];
  let length = 0;
  for await (const chunk of response.body) {
    length += chunk.length;
    if (length > 2_000_000) throw Error('Response limit');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

export async function collectAzureNativeEvidence(config, artifact, token, fetcher = fetch) {
  if (!validConfig(config)) return hold('CONFIG_INVALID');
  if (typeof token !== 'string' || !token || !/^[\x21-\x7e]+$/.test(token)) return hold('READ_ACCESS_UNAVAILABLE');
  const base = 'https://dev.azure.com/' + config.organization + '/' + config.project + '/_apis/';
  const prPath = 'git/repositories/' + config.repository + '/pullRequests/' + config.pr;
  const buildPath = 'build/builds/' + config.build;
  const get = async (path, params = {}) => boundedJSON(await fetcher(base + path + '?' + new URLSearchParams({ 'api-version': '7.1', ...params }), {
    method: 'GET', redirect: 'error', signal: AbortSignal.timeout(10_000),
    headers: { authorization: 'Bearer ' + token, accept: 'application/json' }
  }));
  const read = async () => {
    const [pr, iterations, build, timeline] = await Promise.all([get(prPath), get(prPath + '/iterations'),
      get(buildPath), get(buildPath + '/timeline')]);
    const refs = 'git/repositories/' + config.repository + '/refs';
    const resolveRef = ref => branch(ref) ? get(refs, { filter: ref.slice(5) }) : null;
    const [sourceRef, targetRef] = await Promise.all([resolveRef(pr?.sourceRefName), resolveRef(pr?.targetRefName)]);
    return bindAzureNativeEvidence(config, { pr, iterations, build, timeline, sourceRef, targetRef }, artifact);
  };
  try {
    const first = await read();
    if (first.state !== 'BOUND') return first;
    const latest = await read();
    return JSON.stringify(first) === JSON.stringify(latest) ? latest : hold('NATIVE_SNAPSHOT_CHANGED');
  } catch {
    return hold('NATIVE_READ_UNAVAILABLE');
  }
}
