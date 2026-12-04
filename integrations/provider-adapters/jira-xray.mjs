import { avId,bounded,digest,hold,numberString,observed,proofReady,stamp,token } from './shared.mjs';

const query = `query ExactRun($test: String!, $execution: String!) {
  getTestRun(testIssueId: $test, testExecIssueId: $execution) {
    id lastModified finishedOn status { name } test { issueId } testExecution { issueId }
  }
}`;
const xrayHosts = new Set(['https://xray.cloud.getxray.app','https://us.xray.cloud.getxray.app']);
const keyFormat = /^[A-Z][A-Z0-9_]{0,24}-[1-9][0-9]{0,14}$/;
export function jiraRequirementDigest(issue) {
  return digest([String(issue.id),issue.key,issue.fields.updated,issue.fields.description]);
}
// Jira issue + Xray result are not enough to assert build identity.
// proof must come from a separately authorized QA/CI evidence store.
export async function jiraXray(cfg={},proof,secrets={},fetcher=fetch) {
  if (!/^https:\/\/[a-z0-9-]+\.atlassian\.net$/.test(cfg.jiraOrigin??'') ||
      !xrayHosts.has(cfg.xrayOrigin) || !keyFormat.test(cfg.issueKey??'') ||
      !numberString(cfg.testIssueId) || !numberString(cfg.executionIssueId)) return hold('CONFIG_INVALID');
  if (!token(secrets.jira) || !token(secrets.xray)) return hold('READ_ACCESS_UNAVAILABLE');
  if (!proofReady(cfg,proof) || !avId(proof.xrayRunId) || !stamp(proof.xrayLastModified)) return hold('INDEPENDENT_BINDING_MISSING');
  try {
    const getIssue=()=>bounded(fetcher,cfg.jiraOrigin+'/rest/api/3/issue/'+cfg.issueKey+
      '?fields=description,updated','Basic '+secrets.jira);
    const getRun=()=>bounded(fetcher,cfg.xrayOrigin+'/api/v2/graphql','Bearer '+secrets.xray,'POST',
      {query,variables:{test:cfg.testIssueId,execution:cfg.executionIssueId}});
    const issueOK=issue=>issue?.key===cfg.issueKey && numberString(issue.id) &&
      stamp(issue.fields?.updated) && issue.fields.description?.type==='doc' &&
      jiraRequirementDigest(issue)===proof.requirementSha256;
    const runValue=reply=>{
      const r=reply?.data?.getTestRun;
      return !reply?.errors?.length && r?.id===proof.xrayRunId && r.lastModified===proof.xrayLastModified &&
        stamp(r.finishedOn) && r.test?.issueId===cfg.testIssueId &&
        r.testExecution?.issueId===cfg.executionIssueId ? r : null;
    };
    if(!issueOK(await getIssue())) return hold('REQUIREMENT_REVISION_MISMATCH');
    const run=runValue(await getRun());
    if(!run) return hold('XRAY_RUN_IDENTITY_UNPROVEN');
    const status=run.status?.name;
    if(status!=='PASS' && status!=='FAIL') return hold('XRAY_RESULT_NOT_TERMINAL');
    const [current,rerun]=await Promise.all([getIssue(),getRun()]);
    if(!issueOK(current)) return hold('REQUIREMENT_REVISION_MISMATCH');
    if(runValue(rerun)?.status?.name!==status) return hold('XRAY_RUN_CHANGED');
    return observed('jira-xray',cfg,proof,status,run.id);
  } catch { return hold('PROVIDER_READ_FAILED'); }
}
