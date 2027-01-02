// Actual headless browser evidence, synthetic diagnostic audio (no real song).
// For headed capture use the manual acceptance checklist; do not mock getDisplayMedia.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
const out=resolve(process.env.EVIDENCE_DIR??'browser-evidence');
await mkdir(out,{recursive:true});
const port=Number(process.env.LIGHTWORKS_BROWSER_PORT??4197),base='http://127.0.0.1:'+port;
const sustain=Number(process.env.LIGHTWORKS_BROWSER_SUSTAIN_MS??12000);
const n=48000*(Math.ceil(sustain/1000)+30),wav=Buffer.alloc(44+n*4);
wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22);wav.writeUInt32LE(48000,24);wav.writeUInt32LE(192000,28);wav.writeUInt16LE(4,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(n*4,40);
for(let i=0;i<n;i++){const t=i/48000,v=Math.round(7000*Math.sin(2*Math.PI*(120*t+2*t*t))*(.3+.7*Math.exp(-(t%.5)*12)));wav.writeInt16LE(v,44+i*4);wav.writeInt16LE(v,46+i*4);}
const file=resolve(out,'diagnostic.wav');await writeFile(file,wav);
const server=spawn(process.execPath,['tools/server.mjs'],{env:{...process.env,PORT:String(port),NODE_USE_ENV_PROXY:'0'},stdio:['ignore','pipe','inherit']});
let browser,page;
try{
  await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('Server startup timeout')),15000);server.stdout.on('data',b=>{if(b.toString().includes('Lightworks:')){clearTimeout(t);ok();}});server.once('exit',fail);});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,headless:true,args:['--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+file]});
  console.log('Chromium',browser.version());
  const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,permissions:['microphone']});page=await context.newPage();
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);assert.equal(await page.locator('body').evaluate(el=>getComputedStyle(el).margin),'0px','Demo CSS must load');await page.waitForFunction(()=>document.querySelector('#provenance')?.textContent==='LOCAL ENGINE READY');
  assert.equal(await page.locator('#layout').inputValue(),'physical-wall');
  const expectedMusic=['expressive-ensemble','expressive-evolved','expressive-flow'];
  const assertMusicSelector=async pane=>assert.deepEqual(await pane.locator('.composition option').evaluateAll(opts=>opts.map(o=>o.value)),expectedMusic);
  await assertMusicSelector(page.locator('.panel').first());
  await page.locator('#experiment-tools summary').click();
  const diag=()=>page.locator('#diagnostics').textContent().then(JSON.parse);
  const wait=predicate=>page.waitForFunction(predicate,null,{timeout:15000});
  const lit=()=>wait(()=>{try{const d=JSON.parse(document.querySelector('#diagnostics').textContent);return d.runtime.servicePhase==='ready'&&d.runtime.sessions.every(s=>s.frames>3&&!s.cleared&&!s.errors);}catch{return false;}});
  const shot=async name=>{await page.locator('#experiment-tools details').evaluate(el=>el.open=false);await page.screenshot({path:resolve(out,name+'.png'),animations:'disabled',fullPage:name==='creative-controls'});await page.locator('#experiment-tools details').evaluate(el=>el.open=true);};
  await page.locator('#audio-file').setInputFiles(file);await lit();await page.waitForTimeout(3000);const initial=await diag();assert.equal(initial.panels[0].layout,'physical-wall');console.log('Renderer backend:',initial.panels[0].renderer,initial.panels[0].opticalError);await shot('primary');
  const first=page.locator('.panel').first(),second=page.locator('.panel').nth(1);
  await first.locator('.palette').selectOption({index:1});await lit();await page.waitForTimeout(1000);await shot('palette');
  await page.click('#experiment');await assertMusicSelector(second);await lit();await page.waitForTimeout(2000);await shot('comparison');
  const before=await diag();await second.locator('.composition').selectOption({label:'Classic Expressive'});await lit();
  const after=await diag();console.log('Reconfiguration epochs:',before.runtime.epoch,after.runtime.epoch,'(capture discontinuities can independently reset Music)');assert.ok(after.runtime.sessions[0].frames>=before.runtime.sessions[0].frames);
  await second.locator('.creative-details summary').first().click();await second.getByLabel('Output brightness cap').evaluate(el=>{el.value=70;el.dispatchEvent(new Event('input'));el.dispatchEvent(new Event('change'));});await lit();await second.getByLabel('Fast attack cues').uncheck();await lit();await shot('creative-controls');await second.locator('.creative-details summary').first().click();
  await second.getByLabel('Interpretation layout').selectOption('room');await lit();await shot('alternative-layouts');
  await page.locator('#layout-file').setInputFiles('src/demo/example-layout.json');await lit();
  await page.selectOption('#layout','wall');await lit();
  await second.locator('.source-kind').selectOption('ambient');assert.ok(await second.locator('.composition option').count()>3);await lit();await wait(()=>JSON.parse(document.querySelector('#diagnostics').textContent).runtime.sessions.some(s=>s.source==='ambient'));
  await second.locator('.source-kind').selectOption('gallery');await lit();
  await second.locator('.source-kind').selectOption('music');await assertMusicSelector(second);await lit();
  await page.click('#play');await wait(()=>JSON.parse(document.querySelector('#diagnostics').textContent).runtime.sessions.every(s=>s.cleared));
  await page.click('#play');await lit();await page.locator('#seek').evaluate(el=>{el.value=10;el.dispatchEvent(new Event('change'));});await lit();
  await page.click('#fullscreen');await wait(()=>document.fullscreenElement?.id==='stage');await page.screenshot({path:resolve(out,'fullscreen.png')});await page.click('#exit-fullscreen');
  await page.waitForTimeout(sustain);const sustained=await diag();console.log('Sustained',JSON.stringify(sustained));assert.ok(sustained.runtime.sessions.every(s=>s.frames>20&&!s.errors));assert.equal(sustained.runtime.analysisErrors,0);
  await page.click('#audio-source');await page.getByRole('button',{name:/Microphone/}).click();await lit();await page.click('#stop');await wait(()=>JSON.parse(document.querySelector('#diagnostics').textContent).runtime.sessions.every(s=>s.cleared));
  await page.click('#audio-source');await page.getByRole('button',{name:/Generated demo audio/}).click();await lit();await page.click('#stop');
  // Genuine tab capture is deliberately tested separately, without fake-media flags.
  assert.deepEqual(errors,[]);console.log('Laptop browser smoke PASS');
}catch(e){if(page){console.log('Failure UI:',await page.locator('body').innerText().catch(()=>''));await page.screenshot({path:resolve(out,'failure.png')}).catch(()=>{});}throw e;}
finally{await browser?.close();server.kill();await rm(file,{force:true});}
