/** Renderer-only evidence, NOT a browser screenshot or a live musical engine test.
 * Optional dependency @napi-rs/canvas. Run from any working directory.
 */
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {wall,paint,adaptPerformanceFrame} from '../outputs/virtual-lighting/index.mjs';
import {decodeCapture} from '../../examples/virtual-lighting/fixtures.mjs';
const require=createRequire(import.meta.url);
const {createCanvas}=require('@napi-rs/canvas');
const out=new URL('./evidence/',import.meta.url);
await mkdir(out,{recursive:true});
const capture=JSON.parse(await readFile(new URL('../../examples/virtual-lighting/colour-tides.json',import.meta.url),'utf8'));
const frame=decodeCapture(capture);
const canvas=createCanvas(1280,640);
const ctx=canvas.getContext('2d');
paint(ctx,1280,640,wall,adaptPerformanceFrame(frame(5/12+.001),wall),{mode:'perceptual'});
await writeFile(new URL('colour-tides-renderer.png',out),canvas.toBuffer('image/png'));
const left=createCanvas(640,640),right=createCanvas(640,640);
const a=left.getContext('2d'),b=right.getContext('2d');
const times=[];
for(let i=0;i<144;i++){
  const start=performance.now(),f=adaptPerformanceFrame(frame(i/12),wall);
  paint(a,640,640,wall,f,{mode:'perceptual'});
  paint(b,640,640,wall,f,{mode:'technical'});
  if(i>=12)times.push(performance.now()-start);
}
ctx.drawImage(left,0,0);ctx.drawImage(right,640,0);
await writeFile(new URL('colour-tides-comparison-renderer.png',out),canvas.toBuffer('image/png'));
times.sort((a,b)=>a-b);
console.log(JSON.stringify({backend:'Node Canvas CPU; not browser',frames:times.length,medianMs:times[Math.floor(times.length/2)],p95Ms:times[Math.floor(times.length*.95)],maxMs:times.at(-1)},null,2));
