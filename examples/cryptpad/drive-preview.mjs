import { randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';

// Only run the replay on a disposable local CryptPad instance.
const endpoint = new URL(process.env.CRYPTPAD_URL || 'http://localhost:3000');
if (endpoint.protocol !== 'http:' || !['localhost','127.0.0.1','[::1]'].includes(endpoint.hostname) ||
    endpoint.pathname !== '/' || endpoint.username || endpoint.password || endpoint.search || endpoint.hash)
  throw new Error('Use a disposable local CryptPad instance');
const root = process.argv[2];
if (!root) throw new Error('Usage: node drive-preview.mjs APP_ROOT');
const git = (repo, ...args) => execFileSync('git',['--no-replace-objects','-C',repo,...args]);
const testRoot = fileURLToPath(new URL('../..',import.meta.url));
for (const repo of [root, testRoot]) {
  if (git(repo,'status','--porcelain','--untracked-files=no').length)
    throw Error('Run from clean tracked application and test checkouts');
}
const sourcePath = 'www/common/inner/common-mediatag.js';
const source = git(root,'show','HEAD:'+sourcePath);
const served = await fetch(endpoint.origin + '/' + sourcePath.replace(/^www\//,''),{redirect:'error',signal:AbortSignal.timeout(10000)});
if (!served.ok || !source.equals(Buffer.from(await served.arrayBuffer())))
  throw Error('The local server did not serve the expected tracked CryptPad module');
const revision = repo => git(repo,'rev-parse','HEAD').toString().trim();
const application = revision(root), tests = revision(testRoot);
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined});
const result = {opened:'ERROR',navigation:'ERROR'};
// Two synthetic PNGs, identifiable by intrinsic widths 40 and 64.
const payload = {a:'iVBORw0KGgoAAAANSUhEUgAAACgAAAAoCAIAAAADnC86AAAALklEQVR4nO3NAQ0AAAgDoGv/zhrDzUEBKplc6JNVLBaLxWKxWCwWi8VisVj8NF7afgFPdjr2KwAAAABJRU5ErkJggg==',b:'iVBORw0KGgoAAAANSUhEUgAAAEAAAAAoCAIAAADBrGu+AAAASUlEQVR4nO3PMQ0AIADAMMC/DXSCCI6GZFWwzbPH15YOeNWA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaA1oDWgNaAdgFO6QH0xcNP9wAAAABJRU5ErkJggg=='};
const names = {a:'av2-preview-a.png',b:'av2-preview-b.png'};
let stage='register';
try {
  const page = await browser.newPage({locale:'en-US',viewport:{width:1280,height:850}});
  const password = randomBytes(18).toString('hex');
  await page.goto(endpoint.origin + '/register/');
  await page.getByPlaceholder('Username',{exact:true}).fill('av2-' + randomBytes(6).toString('hex'));
  await page.getByPlaceholder('Password',{exact:true}).fill(password);
  await page.getByPlaceholder('Confirm your password',{exact:true}).fill(password);
  await page.locator('#register').click();
  await page.getByRole('button',{name:'I have written down my username and password, proceed'}).click({timeout:20000});
  await page.waitForURL(/\/drive\//,{timeout:60000});
  const drive = page.frameLocator('#sbox-iframe');
  await drive.getByText('CryptDrive',{exact:true}).first().waitFor({timeout:40000});
  stage='upload';
  for (const [label,name] of Object.entries(names)) {
    await drive.getByRole('listitem').filter({hasText:/^New$/}).locator('span').first().click({timeout:8000});
    const [picked] = await Promise.all([page.waitForEvent('filechooser',{timeout:10000}),
      drive.locator('.cp-app-drive-new-fileupload:visible').first().click({timeout:9000})]);
    await picked.setFiles({
      name,mimeType:'image/png',buffer:Buffer.from(payload[label],'base64')
    });
    await drive.getByRole('button',{name:'OK (enter)'}).click({timeout:12000});
    await drive.getByText(`Your file (${name}) has been successfully uploaded`,{exact:false}).waitFor({timeout:20000});
    const close = drive.locator('#cp-fileupload svg').first();
    if (await close.isVisible()) await close.click();
  }
  stage='open';
  const folder=drive.locator('#cp-app-drive-content-folder');
  await folder.getByText(names.a,{exact:true}).dblclick();
  const modal=drive.locator('#cp-mediatag-preview-modal');
  await modal.waitFor({state:'visible',timeout:12000});
  result.opened='PASS';
  const visibleFile = async expected => {
    const image=modal.locator('media-tag img').first();
    const until=Date.now()+5000;
    let width;
    do {
      width=await image.evaluate(el=>el.complete ? el.naturalWidth : 0,null,{timeout:3000}).catch(()=>0);
      if (width===expected) return width;
      await new Promise(resolve=>setTimeout(resolve,80));
    } while (Date.now()<until);
    return width;
  };
  stage='initial-file';
  const initial=await visibleFile(40);
  if (initial !== 40) throw Error('Fixture A was not visible; this is not a navigation failure.');
  const controls=modal.locator('.cp-mediatag-control');
  stage='next';
  await controls.nth(1).click({timeout:5000,position:{x:4,y:4}});
  const next=await visibleFile(64);
  let previous=null;
  if (next===64) {
    stage='previous';
    await controls.nth(0).click({timeout:5000,position:{x:4,y:4}});
    previous=await visibleFile(40);
  }
  stage='identity';
  const identities=[initial,next,previous];
  result.visibleImageWidths=identities;
  try {
    // av2:CRYPTPAD-DRIVE-2402
    assert.deepEqual(identities,[40,64,40]);
    result.navigation='PASS';
  } catch (e) {
    if (e.code!=='ERR_ASSERTION') throw e;
    result.navigation='FAIL';
  }
} catch (e) {
  result.errorStage=stage;
  console.error(stage + ': ' + (e instanceof Error ? e.message.split('\n')[0] : 'Browser error'));
} finally {
  await browser.close();
}
console.log(JSON.stringify({application,tests,...result}));
