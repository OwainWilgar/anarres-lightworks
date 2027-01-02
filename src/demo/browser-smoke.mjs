/** Optional actual-browser test. Run with Playwright installed and the harness
 * running at the URL. Outputs actual screenshots, not mockups.
 */
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
const base=process.env.DEMO_URL??'http://127.0.0.1:8765/src/demo/';
const out=process.env.EVIDENCE_DIR??'browser-evidence';
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:2});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);
 await page.waitForFunction(()=>document.querySelector('#provenance')?.textContent==='DIAGNOSTIC FIXTURE');
 assert.equal(await page.locator('#layout').inputValue(),'physical-wall');
 // Recorded captures are valid only on their original rehearsal mapping.
 await page.locator('#layout').selectOption('wall');
 await page.locator('.composition').first().selectOption('colour-tides');
 await page.waitForFunction(()=>document.querySelector('#provenance')?.textContent==='RECORDED ENGINE OUTPUT');
 await page.waitForFunction(()=>document.querySelector('canvas')?.width>1000);
 await page.screenshot({path:out+'/laptop.png'});
 assert.equal(await page.locator('canvas').count(),1);
 await page.locator('#audio-source').click();
 assert.equal(await page.locator('#sources button').count(),5);
 await page.screenshot({path:out+'/audio-chooser.png'});
 await page.locator('#close-dialog').click();
 // Generated diagnostic PCM only. Nothing is fetched from external music services.
 await page.locator('#audio-source').click();
 const demo=page.locator('#sources button').filter({hasText:'Generated demo audio'});
 if(await demo.isEnabled()){
  await demo.click();await page.waitForFunction(()=>/Ready to play|Audio connected|Connected|Waiting for signal/.test(document.querySelector('#audio-status').textContent));
  const play=page.locator('#play');if(await play.isVisible()&&await play.textContent()==='Play')await play.click();
  await page.locator('#stop').click();
 }else await page.locator('#close-dialog').click();
 await page.locator('#experiment').click();assert.equal(await page.locator('canvas').count(),2);
 await page.locator('.composition').nth(1).selectOption('colour-tides');
 await page.locator('.presentation').nth(1).selectOption('technical');
 await page.locator('details summary').click();
 await page.waitForFunction(()=>document.querySelector('#diagnostics').textContent.includes('paintMs'));
 await page.screenshot({path:out+'/comparison.png'});
 await page.locator('#layout').selectOption('curtain');
 assert.equal(await page.locator('#provenance').textContent(),'DIAGNOSTIC FIXTURE');
 await page.locator('#layout-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{}')});
 await page.locator('#error').waitFor({state:'visible'});
 await page.locator('#layout-file').setInputFiles({name:'arch.json',mimeType:'application/json',buffer:await readFile(new URL('./example-layout.json',import.meta.url))});
 await page.waitForFunction(()=>document.querySelector('#layout-name').textContent==='Five-point arch');
 await page.locator('#layout').selectOption('wall');
 await page.locator('#experiment').click();assert.equal(await page.locator('canvas').count(),1);
 if(await page.locator('#fullscreen').isEnabled()){
  await page.locator('#fullscreen').click();
  await page.waitForFunction(()=>document.fullscreenElement?.id==='stage');
  await page.screenshot({path:out+'/fullscreen.png'});
  await page.locator('#exit-fullscreen').click();
  await page.waitForFunction(()=>!document.fullscreenElement);
 }
 await page.waitForTimeout(10000);
 assert.deepEqual(errors,[]);
 const mobile=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
 await mobile.goto(base);await mobile.waitForFunction(()=>document.querySelector('#preview-toggle')?.textContent==='Play preview');
 assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await mobile.screenshot({path:out+'/mobile.png',fullPage:true});
 console.log('Browser smoke passed. Screenshot directory:',out);
}finally{await browser.close();}
