// Optional actual display capture test, no fake media flags. Headed Chromium
// requires a desktop/display; choose the named tab in the real picker.
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
const port=4198,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['tools/server.mjs'],{env:{...process.env,PORT:String(port)},stdio:['ignore','pipe','inherit']});
let browser;
try{
  await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('Service startup timeout')),15000);server.stdout.on('data',b=>{if(b.toString().includes('Lightworks:')){clearTimeout(timeout);resolve();}});server.once('exit',reject);});
  browser=await chromium.launch({headless:process.env.HEADED!=='1',executablePath:process.env.CHROMIUM_EXECUTABLE});
  const context=await browser.newContext(),source=await context.newPage(),page=await context.newPage();
  await source.route(base+'/authorised-local-source',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>Lightworks authorised local diagnostic audio</title><button>Play diagnostic tone</button><script>document.querySelector("button").onclick=async()=>{const c=new AudioContext();await c.resume();const o=c.createOscillator(),g=c.createGain();o.frequency.value=220;g.gain.value=.1;o.connect(g).connect(c.destination);o.start()};</script>'}));
  await source.goto(base+'/authorised-local-source');await source.click('button');
  await page.goto(base);await page.bringToFront();await page.waitForFunction(()=>document.querySelector('#provenance')?.textContent==='LOCAL ENGINE READY');
  await page.click('#audio-source');await page.getByRole('button',{name:/Browser tab/}).click();
  console.log('Capture requested; select Lightworks authorised local diagnostic audio and enable Share tab audio if a picker opens.');
  await page.waitForTimeout(process.env.HEADED==='1'?20000:2500);
  const status=await page.locator('#audio-status').textContent();
  await page.locator('#experiment-tools summary').click();await page.waitForTimeout(500);
  const d=JSON.parse(await page.locator('#diagnostics').textContent());console.log(JSON.stringify({status,audio:d.audio,analysed:d.runtime?.analysed,frames:d.runtime?.sessions?.map(s=>s.frames)}));
  if(!d.audio.blocks||!d.runtime?.analysed)process.exitCode=2;
  else console.log('Captured actual PCM in display-capture path; check signal and picker surface.');
}finally{await browser?.close();server.kill();}
