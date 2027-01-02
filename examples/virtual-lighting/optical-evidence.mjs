import {VirtualLightingRenderer,wall,defineLayout,inspectFrame} from '../../src/outputs/virtual-lighting/index.mjs';
import {decodeCapture,diagnosticFrame} from './fixtures.mjs';
const canvas=document.querySelector('canvas'),label=document.querySelector('#label');
const captures=Object.fromEntries(await Promise.all(['aurora','colour-tides'].map(async name=>[name,decodeCapture(await (await fetch(name+'.json')).json())])));
const r=new VirtualLightingRenderer(canvas,wall,{maxDpr:1});
let layout=wall,animation=null;
function fixture(kind,time,scale){
  const recorded=captures[kind];
  if(recorded&&layout!==wall)throw Error('Recorded capture requires original rehearsal geometry');
  const f=recorded?recorded(time):diagnosticFrame(layout,time,kind==='mixed'?'channels':kind);
  return {...f,pixels:f.pixels.map((pixel,i)=>pixel.map((v,c)=>kind==='black'?0:kind==='mixed'&&i%7===0?(c===0||c===2?Math.round(255*scale):0):kind==='mixed'&&i%7===1?(c===1||c===2?Math.round(255*scale):0):Math.min(255,Math.round(v*scale))))};
}
window.evidence={
  renderer:r,
  setLayout(raw){layout=defineLayout(raw);r.setLayout(layout);},
  show(kind='colour-tides',time=1.5,scale=1){
    if(animation!==null)cancelAnimationFrame(animation);animation=null;
    const frame=fixture(kind,time,scale);r.setFrame(frame);r.draw();
    const stats=inspectFrame(frame);
    label.textContent=kind+' · '+(scale===1?'unchanged frame':'diagnostic input multiplier ×'+scale)+' · '+r.backend+'\n'+layout.name+' · mean '+stats.mean.toFixed(1)+' / 255 · peak '+stats.peak;
    return {backend:r.backend,error:r.opticalError,stats};
  },
  async benchmark(seconds=3,kind='colour-tides',scale=1){
    if(animation!==null)cancelAnimationFrame(animation);animation=null;
    const intervals=[],paint=[],gpu=[];let previous=performance.now(),start=previous,count=0;
    return new Promise(resolve=>{
      const tick=now=>{
        const time=(now-start)/1000;
        if(count)intervals.push(now-previous);previous=now;
        r.setFrame(fixture(kind,time,scale)); // normal latest-frame rAF scheduling
        if(count){paint.push(r.lastPaintMs);if(r.lastGpuMs!==null&&Number.isFinite(r.lastGpuMs))gpu.push(r.lastGpuMs);}
        count++;
        if(time<seconds)animation=requestAnimationFrame(tick);
        else{
          animation=null;
          const quantile=(xs,q)=>xs.length?xs.slice().sort((a,b)=>a-b)[Math.min(xs.length-1,Math.floor(xs.length*q))]:null;
          resolve({backend:r.backend,error:r.opticalError,width:canvas.width,height:canvas.height,frames:count,fps:(count-1)/time,intervalP50:quantile(intervals,.5),intervalP95:quantile(intervals,.95),paintP50:quantile(paint,.5),paintP95:quantile(paint,.95),gpuP50:quantile(gpu,.5),gpuP95:quantile(gpu,.95)});
        }
      };animation=requestAnimationFrame(tick);
    });
  },
  sample(x,y){return [...canvas.getContext('2d').getImageData(x,y,1,1).data];}
};
window.evidence.show();
