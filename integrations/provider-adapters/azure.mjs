import { bounded,digest,hold,observed,positive,proofReady,sameCandidate,stamp,token } from './shared.mjs';
const DEFAULT_FIELD='Microsoft.VSTS.Common.AcceptanceCriteria';
const SUPPORTED_FIELDS=new Set([DEFAULT_FIELD,'System.Description']);
export const boardsRequirementDigest = (item,field=DEFAULT_FIELD) => digest([item.id,item.rev,item.fields?.[field]]);
export async function azureDevOps(cfg={},proof,secrets={},core,fetcher=fetch) {
  if (!positive(cfg.native?.build) || !positive(cfg.workItemId) || !positive(cfg.testRunId) ||
      !positive(cfg.testResultId) || typeof core!=='function') return hold('CONFIG_INVALID');
  if (!token(secrets.azure)) return hold('READ_ACCESS_UNAVAILABLE');
  if (!proofReady(cfg,proof) || !proof.artifact || !positive(proof.resultRevision) || !positive(proof.resultJobAttempt) || typeof proof.resultJobId!=='string' || proof.testRunId!==cfg.testRunId || proof.testResultId!==cfg.testResultId ||
      typeof proof.automatedTestName!=='string' || !proof.automatedTestName.trim()) return hold('INDEPENDENT_BINDING_MISSING');
  const boardField=cfg.workItemField ?? DEFAULT_FIELD;
  if (!SUPPORTED_FIELDS.has(boardField) || (proof.workItemField ?? DEFAULT_FIELD)!==boardField)
    return hold('REQUIREMENT_FIELD_NOT_REVIEWED');
  try {
    const native=await core(cfg.native,proof.artifact,secrets.azure,fetcher);
    if(native.state!=='BOUND') return hold(native.reason ?? 'AZURE_NATIVE_BINDING_UNPROVEN');
    if(native.conclusion!=='succeeded' || !sameCandidate(cfg.candidate,native.expected?.candidate))
      return hold('AZURE_BUILD_NOT_SUCCESSFUL_OR_WRONG');
    if(native.native?.id!==proof.resultJobId || native.expected?.context?.attempt!==proof.resultJobAttempt)
      return hold('AZURE_TEST_JOB_ATTEMPT_UNPROVEN');
    const root='https://dev.azure.com/'+cfg.native.organization+'/'+cfg.native.project+'/_apis/';
    const get=(path,params={}) => bounded(fetcher,root+path+'?'+new URLSearchParams({'api-version':'7.1',...params}),
      'Bearer '+secrets.azure);
    const wi='wit/workitems/'+cfg.workItemId, fields={'fields':boardField};
    const item=await get(wi,fields);
    if(item.id!==cfg.workItemId || !positive(item.rev) ||
       typeof item.fields?.[boardField]!=='string' ||
       boardsRequirementDigest(item,boardField)!==proof.requirementSha256) return hold('REQUIREMENT_REVISION_MISMATCH');
    const runPath='test/runs/'+cfg.testRunId;
    const run=await get(runPath);
    if(run.id!==cfg.testRunId || String(run.build?.id)!==String(cfg.native.build) || run.state!=='Completed')
      return hold('AZURE_TEST_RUN_NOT_BOUND');
    const pipeline=run.pipelineReference;
    if (pipeline?.pipelineId!==cfg.native.build || pipeline.pipelineDefinitionId!==cfg.native.pipeline ||
        [pipeline.stageReference?.stageName,pipeline.phaseReference?.phaseName,pipeline.jobReference?.jobName].join('.')!==native.native.identifier ||
        pipeline.jobReference?.attempt!==proof.resultJobAttempt)
      return hold('AZURE_TEST_JOB_ATTEMPT_UNPROVEN');
    const resultPath=runPath+'/results/'+cfg.testResultId;
    const result=await get(resultPath);
    if(result.id!==cfg.testResultId || String(result.testRun?.id)!==String(cfg.testRunId) ||
       result.revision!==proof.resultRevision || result.automatedTestName!==proof.automatedTestName ||
       result.state!=='Completed' || !stamp(result.completedDate)) return hold('AZURE_ASSERTION_RESULT_UNPROVEN');
    const status=result.outcome==='Passed'?'PASS':result.outcome==='Failed'?'FAIL':null;
    if(!status) return hold('AZURE_RESULT_NOT_TERMINAL');
    const [current,recheckedResult,recheckedRun,again]=await Promise.all([get(wi,fields),get(resultPath),get(runPath),core(cfg.native,proof.artifact,secrets.azure,fetcher)]);
    if(boardsRequirementDigest(current,boardField)!==proof.requirementSha256) return hold('REQUIREMENT_REVISION_MISMATCH');
    if(digest(recheckedRun.pipelineReference)!==digest(run.pipelineReference) || recheckedRun.state!==run.state || String(recheckedRun.build?.id)!==String(run.build?.id)) return hold('AZURE_TEST_RUN_CHANGED');
    if(digest(recheckedResult)!==digest(result)) return hold('AZURE_TEST_RESULT_CHANGED');
    if(again.state!=='BOUND' || again.conclusion!=='succeeded' ||
       !sameCandidate(cfg.candidate,again.expected?.candidate) || again.native?.id!==proof.resultJobId ||
       again.expected?.context?.attempt!==proof.resultJobAttempt) return hold('AZURE_CANDIDATE_CHANGED');
    return observed('azure-devops',cfg,proof,status,`${run.id}.${result.id}.${result.revision}`);
  } catch { return hold('PROVIDER_READ_FAILED'); }
}
