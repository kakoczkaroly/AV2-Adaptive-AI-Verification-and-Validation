import {readFileSync,writeFileSync} from 'node:fs';
import {readSaved, saveTest} from './store.mjs';
import assert from 'node:assert/strict';
import {inspect} from './control.mjs';
import {generate} from './generate.mjs';
import {evaluate,digest} from '../../framework/assurance.mjs';
const file = name => new URL(name,import.meta.url);
const read = name => readFileSync(file(name),'utf8').trim();
const source = read('refund.mjs');
const compile = s => Function('return ('+s.replace(/^export /,'')+')')();
const catalog = {
 A:[19999,'pending','paid',[19999]], B:[20000,'pending','pending',[]], C:[20001,'pending','pending',[]],
 D:[20000,'approved','paid',[20000]], E:[20000,'rejected','rejected',[]], F:[19999,'rejected','rejected',[]],
 G:[1,'pending','paid',[1]], H:[50000,'approved','paid',[50000]], I:[20000,'pending','pending'], J:[20000,'rejected','rejected']
};
const selection = JSON.parse(read('selection.json'));
function judge(subject, id, code, ids) {
 const candidate={id,artifact:digest(code)};
 const policy={contract:'refund-positive-HUF-v2',suite:digest(ids.map(id=>[id,catalog[id]])),source:'local-runner',expected:Object.fromEntries(ids.map(id=>[id,1]))};
 const results=ids.map(id=>{
   const [amount,decision,expected,callsExpected]=catalog[id], calls=[];
   const actual=subject(amount,decision,value=>calls.push(value));
   return {id,observed:Number(actual===expected && (!callsExpected || JSON.stringify(callsExpected)===JSON.stringify(calls)))};
 });
 return evaluate({candidate,report:{candidate:id,artifact:candidate.artifact,contract:policy.contract,suite:policy.suite,source:policy.source,results}},policy).decision;
}
import {createInterface} from 'node:readline';
import {spawnSync} from 'node:child_process';
const hostMode = process.argv.includes('--model-stdio');
const stream = hostMode ? createInterface({input:process.stdin, terminal:false}) : null;
const input = stream?.[Symbol.asyncIterator]();

async function propose(witness) {
  const prompt = 'Create one regression test from this independent refund counterexample. Return ONLY a JSON array [amount,decision,expectedStatus,expectedPaymentCalls]. Use the required behavior, never the erroneous observation. No tools. Evidence: '+JSON.stringify(witness);
  if (hostMode) {
    console.log(JSON.stringify({request:'generate-test',prompt}));
    const {value,done} = await input.next();
    if (done) throw Error('Model bridge closed without a test');
    return JSON.parse(value);
  }
  const cli = process.env.AV2_CODEX_EXE || (process.platform === 'win32' ? 'codex.exe' : 'codex');
  const reply = spawnSync(cli,
    ['exec','--model','gpt-6.2-sol','--ephemeral','--skip-git-repo-check','--sandbox','read-only','--json','-'],
    {input:prompt,encoding:'utf8',timeout:120000,windowsHide:true});
  if (reply.error || reply.status !== 0) {
    const status = spawnSync(cli,['login','status'],{encoding:'utf8',timeout:10000,windowsHide:true});
    const diagnostics = [reply.stderr, reply.stdout].join('\n');
    const causes = [];
    if (/10013/.test(diagnostics)) causes.push('Network connection denied (Windows 10013).');
    if (/not logged in/i.test(status.stdout + status.stderr)) causes.push('Codex CLI is not logged in. Run codex login in your terminal.');
    if (reply.error) causes.push(reply.error.code);
    // codex exec emits structured API failures on stdout and startup errors on stderr.
    const errors = [];
    for (const line of (reply.stdout || '').split(/\r?\n/)) {
      let event;
      try { event = JSON.parse(line); } catch { continue; }
      if (event.type === 'error' || event.type === 'turn.failed') {
        const message = event.error?.message ?? event.message;
        if (typeof message === 'string') errors.push(message);
      }
    }
    const stderr = (reply.stderr || '').trim().split(/\r?\n/);
    const relevant = stderr.filter(line => /error|failed|denied|invalid|unsupported|not found|unknown|not allowed|unexpected|quota|limit/i.test(line));
    const details = [...new Set([...errors, ...(relevant.length ? relevant.slice(-4) : stderr.slice(-2)), ...causes])];
    const safe = details.filter(Boolean).join('\n')
      .replace(/(Bearer\s+|(?:api[_-]?key|access_token|refresh_token|id_token)["']?\s*[:=]\s*["']?)[^\s"',}]+/gi,'$1[redacted]')
      .replace(/\bsk-[\w-]+|\beyJ[\w-]+\.[\w-]+\.[\w-]+/g,'[redacted]').slice(-5000);
    const diagnostic = 'Codex CLI exit '+(reply.status ?? reply.error?.code ?? 'unknown')+'\n'+(safe || 'No diagnostic returned');
    writeFileSync(file('cli-error.txt'),new Date().toISOString()+'\n'+diagnostic+'\n');
    throw Error(diagnostic);
  }
  const events = reply.stdout.trim().split(/\r?\n/).map(line=>JSON.parse(line));
  const answer = events.filter(e=>e.type==='item.completed' && e.item?.type==='agent_message').at(-1);
  if (!answer || !events.some(e=>e.type==='turn.completed')) throw Error('Codex CLI returned no completed model answer');
  return JSON.parse(answer.item.text);
}

async function run() {
  const reference = compile(source);
  assert.deepEqual(inspect(reference), []);
  const ids = [...selection.ids];
  const mutants = generate(source).map(m => ({...m, subject:compile(m.source)}));
  function register(test) {
    const [amount,decision,status,calls] = test;
    assert.equal(test.length,4);
    assert.ok(Number.isSafeInteger(amount) && amount>0);
    assert.ok(['approved','rejected','pending'].includes(decision));
    assert.ok(['paid','rejected','pending'].includes(status) && Array.isArray(calls));
    const id = 'R-' + digest(test);
    catalog[id] = test;
    assert.equal(judge(reference,'reference',source,[id]),'ELIGIBLE');
    return id;
  }
  const saved = readSaved();
  for (const test of saved) ids.push(register(test));
  const tests = [], rounds = [];
  while (true) {
    assert.equal(judge(reference,'reference',source,ids),'ELIGIBLE');
    const rows = mutants.map(m => {
      const decision = judge(m.subject,m.id,m.source,ids);
      const failures = inspect(m.subject);
      return {id:m.id,decision,controlFailures:failures.length,witness:failures[0]};
    });
    rounds.push({suite:[...ids],rows});
    const escaped = rows.find(row=>row.decision==='ELIGIBLE' && row.controlFailures);
    if (!escaped) break;
    console.error('Round '+rounds.length+': '+rows.filter(row=>row.decision==='HOLD').length+'/'+rows.length+' held; survivor '+escaped.id);
    const witness = escaped.witness;
    const test = await propose(witness);
    // Bind the model output to the independent oracle; never execute model-generated code.
    assert.deepEqual(test,[witness.amount,witness.decision,witness.required,witness.expected]);
    const id = register(test);
    const target = mutants.find(m=>m.id===escaped.id);
    assert.equal(judge(reference,'reference',source,[id]),'ELIGIBLE');
    assert.equal(judge(target.subject,target.id,target.source,[id]),'HOLD');
    saveTest(test);
    ids.push(id);
    tests.push({id,from:escaped.id,test});
  }
  const report={loadedTests:saved.length,modelCalls:tests.length,provider:!tests.length?'none':hostMode?'Codex model bridge':'Codex CLI',...(!hostMode && tests.length>0 && {requestedModel:'gpt-6.2-sol'}),tests,rounds};
  writeFileSync(file(hostMode?'regression-result.json':'cli-result.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({loadedTests:saved.length,modelCalls:tests.length,tests,held:rounds.map(r=>r.rows.filter(x=>x.decision==='HOLD').length),total:mutants.length}));
}
try { await run(); } finally {stream?.close();}
