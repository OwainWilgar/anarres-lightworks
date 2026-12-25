// Optional native Canvas 2D evidence rendering (npm install @napi-rs/canvas outside project).
// node render-evidence.mjs /absolute/path/to/@napi-rs/canvas/index.js
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {wall,curtain,paint,adaptPerformanceFrame} from '../../src/outputs/virtual-lighting/index.mjs';
import {decodeCapture,diagnosticFrame} from './fixtures.mjs';
const require=createRequire(import.meta.url);
const {createCanvas}=require(process.argv[2]??'@napi-rs/canvas');
const capture=JSON.parse(readFileSync(new URL('colour-tides.json',import.meta.url)));
const frame=adaptPerformanceFrame(decodeCapture(capture)(1.5),wall);
const canvas=createCanvas(1200,800),ctx=canvas.getContext('2d');
ctx.fillStyle='#10151a';ctx.fillRect(0,0,1200,800);ctx.fillStyle='#c9eae3';ctx.font='24px sans-serif';ctx.fillText('ANARRES LIGHTWORKS  /  VIRTUAL LIGHTING',30,40);
function draw(x,y,w,h,l,f,mode,label){ctx.save();ctx.translate(x,y);paint(ctx,w,h,l,f,{mode});ctx.restore();ctx.fillStyle='#c9eae3';ctx.font='16px sans-serif';ctx.fillText(label,x+12,y+22);}
draw(20,65,760,700,wall,frame,'perceptual','Performance colour-tides · perceptual');
draw(800,65,380,300,wall,frame,'technical','Same frame · technical');
draw(800,380,380,385,curtain,adaptPerformanceFrame(diagnosticFrame(curtain,2),curtain),'perceptual','Curtain · diagnostic fixture');
writeFileSync(new URL('../../docs/virtual-lighting/render-evidence.jpg',import.meta.url),canvas.toBuffer('image/jpeg', 93));
const bench=createCanvas(1000,650).getContext('2d');
for(const mode of ['technical','perceptual']){
 for(let i=0;i<10;i++)paint(bench,1000,650,wall,frame,{mode});
 const samples=[];for(let i=0;i<100;i++){const t=performance.now();paint(bench,1000,650,wall,frame,{mode});samples.push(performance.now()-t);}
 samples.sort((a,b)=>a-b);console.log(mode, 'p50',samples[50].toFixed(2),'p95',samples[95].toFixed(2),'ms');
}
