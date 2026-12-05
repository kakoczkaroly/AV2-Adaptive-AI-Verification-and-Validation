import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assessPrEvidence, prEvidenceMarkdown } from '../../framework/pr-evidence.mjs';

import { assessRequirementTrace } from '../../framework/requirement-trace.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const gitSha = s => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s);
const hold = reason => ({mode:'advisory',decision:'HOLD',deploymentAuthorized:false,reasons:[reason],unmappedPaths:[],rows:[]});
function read(path,maximum=2*1024*1024) {
  const stat=fs.lstatSync(path);
  if(!stat.isFile()||stat.size>maximum)throw Error('Expected a bounded regular file');
  return fs.readFileSync(path);
}
const json=path=>JSON.parse(read(path));

export function observeGithub({event,repository,githubSha,checkout,parents,paths,artifact,policy,plan,receipt,traceRoot}) {
  const pr=event?.pull_request;
  if(!pr || !Number.isSafeInteger(pr.number)||pr.number<1 || pr.base?.repo?.full_name!==repository ||
     pr.head?.repo?.full_name!==repository || !repository || !gitSha(pr.base.sha) || !gitSha(pr.head.sha) ||
     !gitSha(githubSha) || checkout!==githubSha || !Array.isArray(parents) || parents.length!==2 ||
     parents[0]!==pr.base.sha || parents[1]!==pr.head.sha) return hold('GITHUB_PR_MERGE_IDENTITY_UNPROVEN');
  if(!Array.isArray(paths) || !Buffer.isBuffer(artifact)) return hold('GITHUB_INPUT_MISSING');
  const candidate={pr:String(pr.number),head:pr.head.sha,tested:checkout,artifact:sha(artifact)};
  const packet={version:1,candidate,changes:{candidate,complete:true,paths},plan,run:receipt};
  return traceRoot ? assessRequirementTrace(packet,policy,traceRoot) : assessPrEvidence(packet,policy);
}

export function checkedGithubInputs(root,event,artifactFile) {
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',timeout:15000,maxBuffer:2*1024*1024});
  const checkout=git('rev-parse','HEAD').trim();
  const parents=git('show','-s','--format=%P','HEAD').trim().split(' ');
  // The actual merge commit's first parent is used instead of an untrusted ref name.
  if(!gitSha(parents[0]))throw Error('No merge base');
  const paths=git('diff','--name-only','--no-renames','-z',parents[0],checkout).split('\0').filter(Boolean);
  return {event,checkout,parents,paths,artifact:read(artifactFile,32*1024*1024)};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url) {
  const [worktree,artifact,policy,plan,receipt,...flags]=process.argv.slice(2);
  let report;
  try {
    if(flags.some(x=>!['--markdown','--requirement-trace'].includes(x)) || new Set(flags).size!==flags.length)throw Error('Unknown option');
    const event=json(process.env.GITHUB_EVENT_PATH);
    report=observeGithub({...checkedGithubInputs(worktree,event,artifact),githubSha:process.env.GITHUB_SHA,
      repository:process.env.GITHUB_REPOSITORY,traceRoot:flags.includes('--requirement-trace') ? worktree : undefined,policy:json(policy),plan:json(plan),receipt:json(receipt)});
  } catch { report=hold('GITHUB_INPUT_UNREADABLE'); }
  console.log(flags.includes('--markdown') ? prEvidenceMarkdown(report) : JSON.stringify(report,null,2));
}
