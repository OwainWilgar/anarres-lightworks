// Actual browser renderer lifecycle check, independent of the live audio benchmark.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {spawn} from 'node:child_process';
const port=Number(process.env.PORT??4198),base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['tools/server.mjs'],{env:{...process.env,PORT:String(port),NODE_USE_ENV_PROXY:'0'},stdio:['ignore','pipe','inherit']});
let browser;
try{
  await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('Server startup timeout')),15000);server.stdout.on('data',b=>{if(b.toString().includes('Lightworks:')){clearTimeout(t);ok();}});server.once('exit',fail);});
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE});
  const page=await browser.newPage({viewport:{width:960,height:640}});
  await page.goto(base+'/examples/virtual-lighting/optical-evidence.html');
  await page.waitForFunction(()=>window.evidence?.renderer.backend==='webgl2');
  const before=await page.evaluate(async()=>{
    const {physicalWall}=await import('/src/outputs/virtual-lighting/layout.mjs');
    evidence.setLayout(physicalWall);evidence.show('channels',1);
    return {pixels:JSON.stringify(evidence.renderer.frame.pixels),count:physicalWall.points.length,layout:physicalWall.id};
  });
  assert.equal(before.count,250);assert.equal(before.layout,'physical-wall');
  await page.evaluate(()=>evidence.renderer.setOptions({exposure:1.5,reflection:.5}));
  assert.equal(await page.evaluate(()=>JSON.stringify(evidence.renderer.frame.pixels)),before.pixels);
  await page.evaluate(()=>evidence.renderer.setOptions({mode:'technical'}));
  await page.waitForFunction(()=>evidence.renderer.backend==='canvas2d');
  await page.evaluate(()=>evidence.renderer.setOptions({mode:'perceptual'}));
  await page.waitForFunction(()=>evidence.renderer.backend==='webgl2');
  const supported=await page.evaluate(()=>{
    const ext=evidence.renderer.optical.gl.getExtension('WEBGL_lose_context');
    if(!ext)return false;
    window.lossExtension=ext;ext.loseContext();return true;
  });
  if(supported){
    await page.waitForFunction(()=>evidence.renderer.backend==='canvas2d'&&evidence.renderer.opticalError?.includes('lost'));
    // Restoration is asynchronous and browsers may enforce a short loss interval.
    await page.waitForTimeout(1200);
    await page.evaluate(()=>window.lossExtension.restoreContext());
    await page.waitForFunction(()=>evidence.renderer.backend==='webgl2'&&evidence.renderer.opticalError===null);
    assert.equal(await page.evaluate(()=>JSON.stringify(evidence.renderer.frame.pixels)),before.pixels);
  }
  console.log(JSON.stringify({backend:'webgl2',physicalPoints:before.count,displayOnlyCalibration:true,technicalFallback:true,contextLossRestoration:supported?'passed':'extension unavailable'}));
}finally{await browser?.close();server.kill();}
