// Requires Stage 2G source in this checkout, local engines, built Lightworks and Playwright.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {access} from 'node:fs/promises';
import {spawn} from 'node:child_process';
await access('src/demo/main.mjs').catch(()=>{throw Error('Stage 2G src/demo/ must be present before running this smoke');});
const {chromium}=createRequire(import.meta.url)('playwright');
const port=4196,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['tools/server.mjs'],{env:{...process.env,PORT:String(port),NODE_USE_ENV_PROXY:'0'},stdio:['ignore','pipe','inherit']});
let browser;
try{
  await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('Server startup timeout')),8000);server.stdout.on('data',b=>{if(b.toString().includes('Lightworks:')){clearTimeout(t);ok();}});server.once('exit',fail);});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,headless:true,args:['--autoplay-policy=no-user-gesture-required']});
  const page=await browser.newPage({viewport:{width:1200,height:800}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/examples/stage2-demo/');await page.click('#experiment');await page.click('#experiment-tools summary');
  await page.click('#audio-source');await page.getByRole('button',{name:/Generated demo audio/}).click();
  const lit=layout=>page.waitForFunction(id=>{try{const d=JSON.parse(document.querySelector('#diagnostics').textContent);return d.runtime.servicePhase==='ready'&&d.runtime.sessions?.length===2&&d.runtime.sessions.every(s=>s.frames>3&&!s.cleared&&!s.errors)&&d.panels.every(p=>p.layout===id);}catch{return false;}},layout,{timeout:20000});
  await lit('wall');console.log('Wall:',await page.locator('#diagnostics').textContent());
  await page.selectOption('#layout','room');await lit('room');console.log('Room:',await page.locator('#diagnostics').textContent());
  await page.click('#stop');
  await page.waitForFunction(()=>{try{return JSON.parse(document.querySelector('#diagnostics').textContent).runtime.sessions.every(s=>s.cleared);}catch{return false;}},{},{timeout:10000});
  assert.deepEqual(errors,[]);console.log('Stage 2G real UI backend: PASS');
}finally{await browser?.close();server.kill();}
