import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assessPrEvidence, policyDigest, prEvidenceMarkdown } from '../../framework/pr-evidence.mjs';
import { mutationAdvisory, sha } from './mutation-advisory.mjs';
import { labels } from './tests/common-data.mjs';

const cwd = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
if (args.length > 1 || (args.length && args[0] !== '--with-stryker')) throw new Error('Usage: node run-pilot.mjs [--with-stryker]');
const enabled = args[0] === '--with-stryker';
const read = p => readFile(resolve(cwd,p));
const run = (args, env = process.env) => {
  const child = spawnSync(process.execPath, args, { cwd, env, encoding:'utf8', timeout:90000, maxBuffer:4*1024*1024 });
  if (child.error) throw child.error;
  if (child.status !== 0) throw new Error('Execution failed: ' + (child.stderr || child.stdout || child.signal));
  return child.stdout;
};
const map = JSON.parse(await read('map.json'));
const paths = [map.file,'requirement.txt','map.json','tests/common.mjs','tests/common-data.mjs','stryker.config.mjs','package-lock.json'];
const assemble = async suite => {
  const suitePath = 'tests/boundary-'+suite+'.mjs';
  const files = Object.fromEntries(await Promise.all([...paths,suitePath].map(async p => [p, sha(await read(p))])));
  return { suitePath, digest: sha(JSON.stringify(files)), sourceSha256: files[map.file],
    requirementSha256: files['requirement.txt'],
    testSha256: sha(JSON.stringify([files['tests/common.mjs'],files['tests/common-data.mjs'],files[suitePath]])) };
};
const root = resolve(cwd, 'AV2-MUTATION-RESULTS');
await mkdir(root,{recursive:true});
const dest = await mkdtemp(resolve(root, enabled ? 'with-' : 'without-'));
const write = (p,x) => writeFile(resolve(dest,p),typeof x==='string' ? x : JSON.stringify(x,null,2)+'\n');
for (const suite of ['weak','strong']) {
  const input = await assemble(suite);
  const tap = run(['--test','--test-reporter=tap',input.suitePath]);
  const ids = suite==='weak' ? ['regular','tooLarge'] : ['regular','tooLarge','boundary'];
  const expected = ids.map(id=>labels[id]);
  const observed = [...tap.matchAll(/^ok \d+ - (.*)$/gm)].map(m=>m[1].trim());
  assert.deepEqual(observed, expected, 'Unexpected test results');
  const candidate = {pr: 'local-booking-'+suite, head: input.digest, tested: input.digest, artifact:input.sourceSha256};
  const policy = {version:1,source:'local-node',suite:'booking-node',criteria:[{
    id:map.criterion, revision:map.revision, source:'requirement.txt', clause:(await read('requirement.txt')).toString().trim(),
    sourceSha256:input.requirementSha256, scope:[map.file], scopeReason:'Explicit mapping for this lab.',
    reviewed: suite==='weak' ? [] : [{test:'boundary', assertion:labels.boundary, testSha256:input.testSha256}]
  }]};
  const policySha256 = policyDigest(policy);
  const packet = { version:1, candidate, changes:{candidate,complete:true,paths:[map.file]},
    plan:{candidate,policySha256,choices:[{criterion:map.criterion,test:suite==='weak'?null:'boundary',reason:'Reviewed boundary assertion only.'}]},
    run:{candidate,policySha256,id:'node-'+suite,source:policy.source,suite:policy.suite,
      results:ids.map(test=>({test,status:'PASS',testSha256:input.testSha256}))}
  };
  assert.equal((await assemble(suite)).digest,input.digest,'Inputs changed during baseline execution');
  const av2 = assessPrEvidence(packet,policy);
  let measurement;
  if (enabled) {
    try {
      const file = resolve(dest,suite+'.stryker.json');
      const log = run([resolve(cwd,'node_modules/@stryker-mutator/core/bin/stryker.js'),'run'],
        {...process.env,AV2_BOOKING_SUITE:suite,AV2_STRYKER_REPORT:file});
      const raw = await readFile(file);
      assert.equal((await assemble(suite)).digest,input.digest,'Inputs changed during the run');
      measurement = { receipt:{candidate,policySha256,inputSha256:input.digest,reportSha256:sha(raw)}, raw };
      await write(suite+'.stryker.log',log);
    } catch (e) {
      measurement = null;
      await write(suite+'.stryker-error.log',String(e)+'\n');
    }
  }
  const mutation = mutationAdvisory(av2,measurement,map,input);
  await write(suite+'.json',{suite, av2, mutation});
  await write(suite+'.tap',tap);
  await write(suite+'.md',prEvidenceMarkdown(av2)+'\n\n## StrykerJS — opcionális jelzés\n\n'
    +mutation.status+(mutation.reason?' · '+mutation.reason:'')+'\n\n'
    +(mutation.recommendation??'')+'\n');
  console.log(`${suite}: ${observed.length}/${expected.length} PASS · AV² ${av2.decision} · Stryker ${mutation.status}`);
  if (mutation.status === 'UNVERIFIED' && enabled) process.exitCode = 2;
}
console.log(dest);
