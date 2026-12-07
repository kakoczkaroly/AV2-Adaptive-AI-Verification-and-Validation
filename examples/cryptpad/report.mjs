// Treat the browser observation file as locally trusted input, not a CI attestation.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { assessRequirementTrace, compileMultiRepoTrace, gitTraceReader, traceSha256 } from '../../framework/requirement-trace.mjs';
import { policyDigest, prEvidenceMarkdown } from '../../framework/pr-evidence.mjs';

const [appRoot, testsRoot, outcomeFile, choice='navigation'] = process.argv.slice(2);
if (!appRoot || !testsRoot || !outcomeFile || !['opened','navigation'].includes(choice))
  throw Error('Usage: node examples/cryptpad/report.mjs APP_ROOT TEST_ROOT OBSERVATION.json [opened|navigation]');
const git = (root,...args) => execFileSync('git',['--no-replace-objects','-C',root,...args],{maxBuffer:128*1024*1024});
for (const root of [appRoot, testsRoot]) {
  if (git(root,'status','--porcelain','--untracked-files=no').length)
    throw Error('Tracked files in both repos must match the checkout');
}
const head='71685a003b37e53c4a9f1b030f80428293f760d1';
const base='3a7021960499768dbe23024512c6fbebf973a585';
const tested=git(appRoot,'rev-parse','HEAD').toString().trim();
if (![head,base].includes(tested)) throw Error('Use one of the pinned CryptPad commits');
const testCheckout=git(testsRoot,'rev-parse','HEAD').toString().trim();
const applicationRepository='cryptpad/cryptpad';
const testRepository='kakoczkaroly/AV2-Adaptive-AI-Verification-and-Validation';
const candidate={pr:'cryptpad-2403',head,tested,
  // This is a digest of the local source archive, not a deployed build artifact.
  artifact:traceSha256(git(appRoot,'archive','--format=tar',tested)),
  checkouts:{applicationRepository,testRepository,testCheckout}};
const contract='examples/cryptpad/drive-contract.md';
const file='examples/cryptpad/drive-preview.mjs';
const read=gitTraceReader(testsRoot,testCheckout);
const reviewed=read(file);
const hash=traceSha256(reviewed);
const identifier='CRYPTPAD-DRIVE-2402';
const paths=git(appRoot,'diff','--name-only','-z',base,head).toString().split('\0').filter(Boolean);
const registry={version:2,source:'local-cryptpad',suite:'preview',applicationRepository,testRepository,criteria:[
  {id:identifier,contract,contractRepository:'tests',scope:[
    'www/common/inner/common-mediatag.js','customize.dist/src/less2/include/modals-ui-elements.less'
  ],reviews:[{test:'navigation',file,assertion:'Visible image identity: A, next B, previous A.',
    markerLine:reviewed.toString().split(/\r?\n/).findIndex(x=>x.trim()==='// av2:'+identifier)+1,
    requirementSha256:traceSha256(read(contract)),testSha256:hash}]}]};
const observations=JSON.parse(readFileSync(outcomeFile,'utf8'));
const expected={application:tested, tests:testCheckout};
if (observations.application!==expected.application || observations.tests!==expected.tests)
  throw new Error('Observation checkout labels do not match both current worktrees');
const policySha256=policyDigest(compileMultiRepoTrace(registry,candidate,appRoot,testsRoot).policy);
const p={version:1,candidate,changes:{candidate,paths,complete:true},
  plan:{candidate,policySha256,choices:[{criterion:identifier,test:choice,reason:'Compare preview-only with identity evidence.'}]},
  run:{candidate,policySha256,source:registry.source,suite:registry.suite,id:'local-preview-replay',
    results:['opened','navigation'].map(test=>({test,status:observations[test],testSha256:hash}))}};
const report=assessRequirementTrace(p,registry,appRoot,testsRoot);
console.log(process.env.AV2_JSON ? JSON.stringify(report,null,2) : prEvidenceMarkdown(report));
