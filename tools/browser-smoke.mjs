import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {resolve} from 'node:path';
import {tmpdir} from 'node:os';
const require=createRequire(import.meta.url);
const {chromium}=require('playwright');
const dir=await mkdtemp(resolve(tmpdir(),'lightworks-browser-'));
const wav=resolve(dir,'diagnostic.wav');
const sustainMs=Number(process.env.LIGHTWORKS_BROWSER_SUSTAIN_MS??12000);
assert.ok(Number.isFinite(sustainMs)&&sustainMs>=1000&&sustainMs<=120000);
const samples=48000*(Math.ceil(sustainMs/1000)+13), data=Buffer.alloc(44+samples*4);
data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);
data.writeUInt32LE(16,16);data.writeUInt16LE(1,20);data.writeUInt16LE(2,22);data.writeUInt32LE(48000,24);
data.writeUInt32LE(192000,28);data.writeUInt16LE(4,32);data.writeUInt16LE(16,34);
data.write('data',36);data.writeUInt32LE(samples*4,40);
for(let i=0;i<samples;i++){const t=i/48000,v=Math.round(6500*Math.sin(2*Math.PI*(150*t+3*t*t))*(.3+.7*Math.exp(-(t%.5)*12)));data.writeInt16LE(v,44+i*4);data.writeInt16LE(v,46+i*4);}
await writeFile(wav,data);
const port=4192,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['tools/server.mjs'],{env:{...process.env,PORT:String(port),NODE_USE_ENV_PROXY:'0'},stdio:['ignore','pipe','inherit']});
let browser;
try{
  await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('Server startup timeout')),8000);server.stdout.on('data',b=>{if(b.toString().includes('Lightworks:')){clearTimeout(t);ok();}});server.once('exit',fail);});
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,headless:true,args:['--autoplay-policy=no-user-gesture-required','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-audio-capture='+wav]});
  console.log('Chromium:',browser.version());
  const page=await browser.newPage({viewport:{width:1100,height:850},permissions:['microphone']});
  const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
  await page.goto(base+'/examples/live-lab/');await page.click('#prepare');await page.click('#demo');
  const lit=()=>page.waitForFunction(()=>window.lightworksLab.snapshot?.frames.every(f=>f?.pixels.length===250)&&window.lightworksLab.renderers.every(r=>r.frame),{},{timeout:12000});
  const clear=()=>page.waitForFunction(()=>window.lightworksLab.snapshot?.frames.every(f=>!f)&&window.lightworksLab.renderers.every(r=>!r.frame),{},{timeout:8000});
  const report=()=>page.evaluate(()=>{const l=window.lightworksLab,s=l.snapshot;return {audio:l.live.audio.status,diagnostics:s?.diagnostics,transport:l.transport,frames:s?.frames.map(f=>f&&({id:f.sessionId,evidenceAt:f.evidenceAt,pixelCount:f.pixels.length,peak:Math.max(...f.pixels.flat())})),paintMs:l.renderers.map(r=>r.lastPaintMs),browserJsHeapBytes:performance.memory?.usedJSHeapSize??null};});
  await lit();await page.waitForTimeout(3000);const demo=await report();assert.equal(demo.diagnostics.invalid,0);assert.ok(demo.frames.every(f=>f.peak>0));console.log('Generated Web Audio:',JSON.stringify(demo));
  await page.click('#pause');await clear();await page.click('#play');await lit();
  await page.locator('#file').setInputFiles(wav);await page.waitForFunction(()=>window.lightworksLab.live.audio.status.kind==='file'&&window.lightworksLab.live.audio.status.phase==='running');await lit();
  const before=(await report()).diagnostics.epoch;
  await page.fill('#seek','8');await page.click('#seekButton');
  await page.waitForFunction(e=>window.lightworksLab.snapshot?.diagnostics.epoch>e,before);
  await lit();await page.waitForTimeout(sustainMs);const file=await report();assert.equal(file.diagnostics.invalid,0);assert.equal(file.diagnostics.analysisErrors,0);assert.ok(file.diagnostics.sessions.every(s=>!s.errors&&s.frames>100));assert.equal(file.frames[0].evidenceAt,file.frames[1].evidenceAt);console.log('Local file, seek and sustained execution:',JSON.stringify(file));
  await page.click('#microphone');await page.waitForFunction(()=>window.lightworksLab.live.audio.status.kind==='microphone'&&window.lightworksLab.live.audio.status.blocks>30);
  console.log('Browser microphone API (fake device):',JSON.stringify(await report()));
  // Exercise the real capture-ended event path without claiming physical hardware.
  await page.evaluate(()=>{const s=window.lightworksLab.live.audio.session;s.track.stop();s.track.dispatchEvent(new Event('ended'));});
  await clear();await page.click('#stop');assert.deepEqual(pageErrors,[]);console.log('Browser live pipeline: PASS');
}finally{await browser?.close();server.kill();await rm(dir,{recursive:true,force:true});}
