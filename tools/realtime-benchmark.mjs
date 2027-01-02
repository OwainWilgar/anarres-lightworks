// Run from repository root after setup/build. No copyrighted audio is bundled.
// An explicitly provided authorised local audio file never leaves the computer.
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
import {resolve} from 'node:path';
import {writeFile,mkdir,rm} from 'node:fs/promises';
import assert from 'node:assert/strict';
const duration=Number(process.env.BENCH_DURATION_MS??600000);
const count=Number(process.env.BENCH_WALLS??1);
const port=Number(process.env.PORT??4197),base='http://127.0.0.1:'+port;
const width=Number(process.env.BENCH_WIDTH??1920),height=Number(process.env.BENCH_HEIGHT??1080);
assert.ok(duration>=1000&&[1,2].includes(count));
const directory=resolve(process.env.BENCH_OUTPUT??'browser-evidence-realtime');await mkdir(directory,{recursive:true});
const generated=!process.env.BENCH_AUDIO_FILE;
const file=resolve(process.env.BENCH_AUDIO_FILE??directory+'/diagnostic.wav');
if(generated){
  // Long non-looping deterministic stereo diagnostic input; not a musical work.
  const frames=48000*(Math.ceil(duration/1000)+30),b=Buffer.alloc(44+frames*4);
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(2,22);b.writeUInt32LE(48000,24);b.writeUInt32LE(192000,28);b.writeUInt16LE(4,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(frames*4,40);
  for(let i=0;i<frames;i++){
    const t=i/48000,env=.25+.75*Math.exp(-(t%.5)*18),v=Math.round(9000*Math.sin(2*Math.PI*120*t)*env),r=Math.round(8000*Math.sin(2*Math.PI*187*t)*env);
    b.writeInt16LE(v,44+i*4);b.writeInt16LE(r,46+i*4);
  }
  await writeFile(file,b);
}
const server=spawn(process.execPath,['tools/server.mjs'],{env:{...process.env,PORT:String(port),NODE_USE_ENV_PROXY:'0'},stdio:['ignore','pipe','inherit']});
let browser;
try{
  await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('Server startup timeout')),15000);server.stdout.on('data',b=>{if(b.toString().includes('Lightworks:')){clearTimeout(t);ok();}});server.once('exit',fail);});
  const status=await (await fetch(base+'/api/status')).json();assert.ok(status.available,'Pinned engines required');
  const headless=process.env.BENCH_HEADED!=='1';
  browser=await chromium.launch({headless,executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--autoplay-policy=no-user-gesture-required']});
  const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1});
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.waitForFunction(()=>document.querySelector('#provenance')?.textContent==='LOCAL ENGINE READY');
  if(count===2)await page.click('#experiment');
  await page.locator('#experiment-tools details').evaluate(el=>el.open=true);
  await page.locator('#audio-file').setInputFiles(file);
  await page.waitForFunction(n=>{try{const d=JSON.parse(document.querySelector('#diagnostics').textContent);return d.runtime.sessions.length===n&&d.runtime.sessions.every(s=>s.frames>5&&!s.cleared&&!s.errors);}catch{return false;}},count,{timeout:30000});
  if(process.env.BENCH_FULLSCREEN==='1')await page.click('#fullscreen');
  const diag=async()=>JSON.parse(await page.locator('#diagnostics').textContent());
  await page.waitForTimeout(2000);
  const start=await diag();assert.ok(start.panels.every(p=>p.layout==='physical-wall'&&p.points===250));
  const startAt=performance.now(),samples=[];
  do {
    await page.waitForTimeout(Math.min(5000,Math.max(1,duration-(performance.now()-startAt))));
    const snapshot=await diag();samples.push({elapsedMs:performance.now()-startAt,...snapshot});
    console.log(JSON.stringify({elapsedMs:Math.round(performance.now()-startAt),fps:snapshot.runtime.sessions.map(s=>s.fps),blocks:snapshot.audio.blocks,drops:snapshot.audio.dropped,transport:snapshot.runtime.transport?.transportDrops}));
  }while(performance.now()-startAt<duration);
  const end=samples.at(-1),seconds=end.elapsedMs/1000;
  const report={headless,browser:browser.version(),viewport:{width,height},count,generated,seconds,revisions:status.revisions,start,end,samples,errors,
    evaluationFps:end.runtime.sessions.map(s=>({id:s.id,fps:(s.frames-start.runtime.sessions.find(b=>b.id===s.id).frames)/seconds})),
    renderers:end.panels.map(p=>({id:p.id,backend:p.renderer,opticalError:p.opticalError,gpuMs:p.timing.gpuMs})),
    presentationRafFps:(end.presentation.rafCount-start.presentation.rafCount)/seconds,
    receiveFps:end.panels.map(p=>({id:p.id,fps:((end.runtime.transport.receivedBySession[p.id]??0)-(start.runtime.transport.receivedBySession[p.id]??0))/seconds})),
    drawFps:end.panels.map((p,i)=>({id:p.id,fps:p.timing?(p.timing.uniqueFrames-start.panels[i].timing.uniqueFrames)/seconds:null})),
    acquisitionDrops:end.audio.dropped-start.audio.dropped,transportDrops:(end.runtime.transport?.transportDrops??0)-(start.runtime.transport?.transportDrops??0)};
  if(process.env.BENCH_RECONFIGURE==='1'&&count===2){
    const before=await diag(),at=performance.now();await page.locator('.panel').nth(1).locator('.palette').selectOption({index:1});
    await page.waitForFunction(()=>{try{const d=JSON.parse(document.querySelector('#diagnostics').textContent);return d.runtime.servicePhase==='ready'&&d.runtime.sessions.every(s=>s.frames>3&&!s.cleared);}catch{return false;}});
    report.reconfigure={elapsedMs:performance.now()-at,before,after:await diag()};
  }
  if(process.env.BENCH_FULLSCREEN==='1')await page.click('#exit-fullscreen');
  await page.click('#stop');
  await page.waitForFunction(()=>{try{return JSON.parse(document.querySelector('#diagnostics').textContent).runtime.sessions.every(s=>s.cleared);}catch{return false;}});
  report.cleanup=await diag();await context.close();
  await writeFile(resolve(directory,'report-'+count+'.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({evaluationFps:report.evaluationFps,receiveFps:report.receiveFps,presentationRafFps:report.presentationRafFps,renderers:report.renderers,drawFps:report.drawFps,acquisitionDrops:report.acquisitionDrops,transportDrops:report.transportDrops,errors}));
  assert.deepEqual(errors,[]);
}finally{await browser?.close();server.kill();if(generated)await rm(file,{force:true});}
