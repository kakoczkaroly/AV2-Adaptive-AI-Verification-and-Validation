import test from 'node:test';
import assert from 'node:assert/strict';
import {jiraXray,jiraRequirementDigest} from './jira-xray.mjs';
import {azureDevOps,boardsRequirementDigest} from './azure.mjs';

const candidate={pr:'PR-17',head:'1'.repeat(40),tested:'2'.repeat(40),artifact:'a'.repeat(64)};
const proof0={candidate,policySha256:'b'.repeat(64),testSha256:'c'.repeat(64),test:'checkout-assertion',suite:'checkout'};
const date='2026-12-01T10:06:00Z';
const issue={id:'101',key:'QA-9',fields:{updated:date,description:{type:'doc',version:1,content:[]}}};
const jira={candidate,jiraOrigin:'https://example.atlassian.net',xrayOrigin:'https://xray.cloud.getxray.app',
  issueKey:'QA-9',testIssueId:'2',executionIssueId:'3'};
const jp={...proof0,requirementSha256:jiraRequirementDigest(issue),xrayRunId:'run-1',xrayLastModified:date};
const xrun={id:'run-1',lastModified:date,finishedOn:date,status:{name:'PASS'},test:{issueId:'2'},testExecution:{issueId:'3'}};
const js={jira:'mock-basic',xray:'mock-bearer'};
const res=data=>new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}});
function jfetch({modifyReq,modifyRun}={}) {
  let reads=0, xreads=0;
  return async (url,opt)=>{
    assert.equal(opt.redirect,'error');
    if(url.startsWith(jira.jiraOrigin)) {
      assert.equal(opt.method,'GET');assert.equal(opt.headers.Authorization,'Basic mock-basic');
      assert.ok(url.includes('/rest/api/3/issue/QA-9?'));
      return res(modifyReq?.(structuredClone(issue), ++reads) ?? issue);
    }
    assert.equal(url,jira.xrayOrigin+'/api/v2/graphql');
    assert.equal(opt.method,'POST');assert.equal(opt.headers.Authorization,'Bearer mock-bearer');
    const req=JSON.parse(opt.body);assert.deepEqual(req.variables,{test:'2',execution:'3'});
    assert.match(req.query,/^query ExactRun/);assert.doesNotMatch(req.query,/mutation/i);
    return res({data:{getTestRun:modifyRun?.(structuredClone(xrun), ++xreads) ?? xrun}});
  };
}
test('Jira/Xray accepts exactly the independently bound terminal result',async()=>{
  const r=await jiraXray(jira,jp,js,jfetch());assert.equal(r.state,'OBSERVED');assert.equal(r.run.results[0].status,'PASS');
  assert.equal(r.deploymentAuthorized,false);assert.equal(r.run.policySha256,jp.policySha256);
});
test('Jira/Xray does not call either provider with missing proof',async()=>{
  let called=false;const r=await jiraXray(jira,null,js,()=>{called=true;});
  assert.equal(r.reason,'INDEPENDENT_BINDING_MISSING');assert.equal(called,false);
});
test('Jira/Xray rejects a stale build even when the provider result would pass',async()=>{
  const r=await jiraXray(jira,{...jp,candidate:{...candidate,tested:'3'.repeat(40)}},js,jfetch());
  assert.equal(r.state,'HOLD');assert.equal(r.run,null);
});
test('Jira/Xray rejects requirement and test-result changes mid-read',async()=>{
  const a=await jiraXray(jira,jp,js,jfetch({modifyReq:(i,n)=>n===2?{...i,fields:{...i.fields,updated:'2026-12-01T12:06:00Z'}}:i}));
  assert.equal(a.reason,'REQUIREMENT_REVISION_MISMATCH');
  const b=await jiraXray(jira,jp,js,jfetch({modifyRun:(r,n)=>n===2?{...r,status:{name:'FAIL'}}:r}));
  assert.equal(b.reason,'XRAY_RUN_CHANGED');
});
test('Jira/Xray refuses unexpected hosts, status and vendor errors',async()=>{
  assert.equal((await jiraXray({...jira,xrayOrigin:'https://example.com'},jp,js,jfetch())).reason,'CONFIG_INVALID');
  assert.equal((await jiraXray(jira,jp,js,jfetch({modifyRun:r=>({...r,status:{name:'EXECUTING'}})}))).reason,'XRAY_RESULT_NOT_TERMINAL');
  assert.equal((await jiraXray(jira,jp,js,async()=>new Response(null,{status:403}))).reason,'PROVIDER_READ_FAILED');
});
const az={candidate,native:{organization:'example',project:'project-1',build:21,pipeline:1},workItemId:4,testRunId:60,testResultId:5};
const board={id:4,rev:3,fields:{'Microsoft.VSTS.Common.AcceptanceCriteria':'a rule'}};
const ap={...proof0,requirementSha256:boardsRequirementDigest(board),testRunId:60,testResultId:5,resultRevision:2,
  resultJobId:'abc',resultJobAttempt:1,automatedTestName:'testCheckout',artifact:{sha256:candidate.artifact}};
const testResult={id:5,revision:2,testRun:{id:'60'},automatedTestName:'testCheckout',state:'Completed',completedDate:date,outcome:'Passed'};
const core=async()=>({state:'BOUND',conclusion:'succeeded',expected:{candidate,context:{attempt:1}},native:{id:'abc',identifier:'Verify.Baseline.__default'}});
function afetch({changeRun,changeResult,changeBoard}={}) {
  let reads=0, boardReads=0;
  return async (url,opt)=>{
    assert.equal(opt.method,'GET');assert.equal(opt.redirect,'error');assert.equal(opt.headers.Authorization,'Bearer mock-az');
    assert.ok(url.startsWith('https://dev.azure.com/example/project-1/_apis/'));
    if(url.includes('wit/workitems/4?'))return res(changeBoard?.(structuredClone(board),++boardReads)??board);
    if(url.includes('/test/runs/60/results/5?'))return res(changeResult?.(structuredClone(testResult),++reads)??testResult);
    if(url.includes('/test/runs/60?')) {const run={id:60,build:{id:'21'},state:'Completed',pipelineReference:{pipelineId:21,pipelineDefinitionId:1,stageReference:{stageName:'Verify',attempt:1},phaseReference:{phaseName:'Baseline',attempt:1},jobReference:{jobName:'__default',attempt:1}}};return res(changeRun?.(run)??run);}
    throw Error('unexpected path');
  };
}
const as={azure:'mock-az'};
test('Azure combines the native binding, current Boards revision and actual test result',async()=>{
  const r=await azureDevOps(az,ap,as,core,afetch());assert.equal(r.state,'OBSERVED');
  assert.equal(r.run.id,'60.5.2');assert.equal(r.run.results[0].status,'PASS');
});
test('Azure refuses a passing test result attributed to the wrong job attempt',async()=>{
  const r=await azureDevOps(az,{...ap,resultJobAttempt:2},as,core,()=>assert.fail());
  assert.equal(r.reason,'AZURE_TEST_JOB_ATTEMPT_UNPROVEN');
});
test('Azure holds missing provenance before reading any result',async()=>{
  const r=await azureDevOps(az,ap,as,async()=>({state:'HOLD',reason:'ARTIFACT_PROVENANCE_MISSING'}),()=>assert.fail());
  assert.equal(r.reason,'ARTIFACT_PROVENANCE_MISSING');
});
test('Azure holds test runs from a different build and unpublished outcomes',async()=>{
  let r=await azureDevOps(az,ap,as,core,afetch({changeRun:x=>({...x,build:{id:'17'}})}));
  assert.equal(r.reason,'AZURE_TEST_RUN_NOT_BOUND');
  r=await azureDevOps(az,ap,as,core,afetch({changeResult:x=>({...x,outcome:'NotExecuted'})}));
  assert.equal(r.reason,'AZURE_RESULT_NOT_TERMINAL');
});
test('Azure holds changed candidate, result revision or work item revision during read',async()=>{
  let count=0;
  const r=await azureDevOps(az,ap,as,async()=>++count===1?core():{state:'HOLD'},afetch());
  assert.equal(r.reason,'AZURE_CANDIDATE_CHANGED');
  assert.equal((await azureDevOps(az,ap,as,core,afetch({changeResult:(x,n)=>n===2?{...x,revision:3}:x}))).reason,'AZURE_TEST_RESULT_CHANGED');
  assert.equal((await azureDevOps(az,ap,as,core,afetch({changeBoard:(x,n)=>n===2?{...x,rev:4}:x}))).reason,'REQUIREMENT_REVISION_MISMATCH');
});
test('Azure keeps a genuine failing assertion separate from transport failure',async()=>{
  const r=await azureDevOps(az,ap,as,core,afetch({changeResult:x=>({...x,outcome:'Failed'})}));
  assert.equal(r.state,'OBSERVED');assert.equal(r.run.results[0].status,'FAIL');
  assert.equal(r.deploymentAuthorized,false);
});

if (process.env.AV2_CORE_DIR) {
  const {pathToFileURL}=await import('node:url');
  const {resolve}=await import('node:path');
  const {assessPrEvidence,policyDigest}=await import(pathToFileURL(resolve(process.env.AV2_CORE_DIR,'framework/pr-evidence.mjs')));
  for (const [source,proof,observe] of [
    ['jira-xray',jp,p=>jiraXray(jira,p,js,jfetch())],
    ['azure-devops',ap,p=>azureDevOps(az,p,as,core,afetch())]
  ]) test(source+' receipt is consumable by the actual AV² core',async()=>{
    const policy={version:1,source,suite:proof.suite,criteria:[{
      id:'checkout',revision:'1',source:'reviewed requirement',sourceSha256:proof.requirementSha256,
      clause:'Verify the checkout rule',scope:['checkout.py'],scopeReason:'Reviewed scope',
      reviewed:[{test:proof.test,assertion:'Checkout rule',testSha256:proof.testSha256}]
    }]};
    const policySha256=policyDigest(policy);
    const run=(await observe({...proof,policySha256})).run;
    const packet={version:1,candidate,changes:{candidate,complete:true,paths:['checkout.py']},
      plan:{candidate,policySha256,choices:[{criterion:'checkout',test:proof.test,reason:'Reviewed link'}]},run};
    const r=assessPrEvidence(packet,policy);
    assert.equal(r.decision,'EVIDENCE_COMPLETE');assert.equal(r.deploymentAuthorized,false);
    assert.equal(assessPrEvidence({...packet,run:null},policy).decision,'HOLD');
  });
}

test('Azure supports an explicitly reviewed Basic Boards description',async()=>{
  const record={id:4,rev:3,fields:{'System.Description':'reviewed rule'}};
  const cfg={...az,workItemField:'System.Description'};
  const proof={...ap,workItemField:'System.Description',requirementSha256:boardsRequirementDigest(record,'System.Description')};
  assert.equal((await azureDevOps(cfg,proof,as,core,afetch({changeBoard:()=>record}))).state,'OBSERVED');
  assert.equal((await azureDevOps(cfg,ap,as,core,afetch())).reason,'REQUIREMENT_FIELD_NOT_REVIEWED');
});
test('Azure rejects a native Test Run from the wrong job attempt',async()=>{
  const r=await azureDevOps(az,ap,as,core,afetch({changeRun:x=>({...x,pipelineReference:{...x.pipelineReference,jobReference:{jobName:'__default',attempt:2}}})}));
  assert.equal(r.reason,'AZURE_TEST_JOB_ATTEMPT_UNPROVEN');
});
