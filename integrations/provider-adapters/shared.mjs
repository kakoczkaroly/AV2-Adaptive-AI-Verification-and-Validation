import { createHash } from 'node:crypto';
const canonical = v => Array.isArray(v) ? v.map(canonical) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])) : v;
export const digest = v => createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
export const hold = reason => ({ state:'HOLD', reason, deploymentAuthorized:false, run:null });
export const positive = n => Number.isSafeInteger(n) && n > 0;
export const numberString = s => typeof s === 'string' && /^[1-9][0-9]{0,15}$/.test(s ?? '');
export const token = t => typeof t === 'string' && /^[\x21-\x7e]{1,4096}$/.test(t);
export const avId = s => typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(s);
export const sha = s => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s);
const git = s => typeof s === 'string' && /^[a-f0-9]{40}$/.test(s);
export const sameCandidate = (a,b) => a && b && avId(a.pr) && git(a.head) && git(a.tested) && sha(a.artifact) &&
  ['pr','head','tested','artifact'].every(k => a[k] === b[k]);
export function observed(provider, cfg, proof, status, id) {
  return {state:'OBSERVED',provider,deploymentAuthorized:false,run:{
    candidate:cfg.candidate,policySha256:proof.policySha256,id,source:provider,suite:proof.suite,
    results:[{test:proof.test,testSha256:proof.testSha256,status}]
  }};
}
export const proofReady = (cfg,p) => sameCandidate(cfg.candidate,p?.candidate) &&
  sha(p.policySha256) && sha(p.testSha256) && sha(p.requirementSha256) && avId(p.test) && avId(p.suite);
export const stamp = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(s) && Number.isFinite(Date.parse(s));
export async function bounded(fetcher,url,key,method='GET',body) {
  const r = await fetcher(url,{method,signal:AbortSignal.timeout(10000),redirect:'error',
    headers:{Accept:'application/json',Authorization:key,...(body===undefined?{}:{'Content-Type':'application/json'})},
    ...(body===undefined?{}:{body:JSON.stringify(body)})});
  if (!r.ok || r.headers.has('x-ms-continuationtoken') || !r.body ||
      !/^application\/json(?:;|$)/i.test(r.headers.get('content-type')??'')) throw Error('READ_FAILED');
  let n=0;
  const chunks=[];
  for await (const x of r.body) {
    n+=x.length;
    if(n>2000000) throw Error('READ_LIMIT');
    chunks.push(x);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
