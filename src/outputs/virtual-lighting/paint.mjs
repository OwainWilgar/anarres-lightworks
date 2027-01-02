import {displayRGB,DEFAULT_WHITE} from './frame.mjs';
import {opticalProfile,writeEmitter,OPTICAL_STRIDE,toneMap,opticalKernel} from './optics.mjs';
export function project(layout,w,h,padding=.12) {
  const scale=Math.min(w*(1-2*padding)/layout.width,h*(1-2*padding)/layout.height);
  const width=layout.width*scale,height=layout.height*scale,x=(w-width)/2,y=(h-height)/2;
  return {x,y,width,height,points:layout.points.map(p=>({x:x+p.x*width,y:y+p.y*height}))};
}
const rgb = c=>'rgb('+c.join(',')+')';
const rgba = (c,a)=>'rgba('+c.join(',')+','+a+')';
const dot=(ctx,x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
export function paintOverlay(ctx,p,layout,{geometry=false,ids=false,selected=-1}={}){
  const points=p.points,r=Math.max(1.25,Math.min(5.5,Math.sqrt(p.width*p.height/points.length)*.13));
  ctx.save();ctx.globalCompositeOperation='source-over';
  if(geometry){
    ctx.strokeStyle='#64768775';ctx.lineWidth=1;ctx.strokeRect(p.x,p.y,p.width,p.height);
    for(let i=1;i<points.length;i++){if(layout.points[i].group!==layout.points[i-1].group)continue;
      ctx.beginPath();ctx.moveTo(points[i-1].x,points[i-1].y);ctx.lineTo(points[i].x,points[i].y);ctx.stroke();}
  }
  if(selected>=0&&selected<points.length){const {x,y}=points[selected];ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,r+5,0,Math.PI*2);ctx.stroke();}
  if(ids){ctx.fillStyle='#e3e8ee';ctx.font='9px monospace';for(let i=0;i<points.length;i++){const {x,y}=points[i];ctx.fillText(String(i),x+r+2,y-3);}}
  ctx.restore();
}
/** Portable Canvas2D fallback/export. Uses the same optical footprint but
 * screen-space additive gradients, not HDR linear accumulation. */
export function paint(ctx,w,h,layout,frame,options={}) {
  const {mode='perceptual',white=DEFAULT_WHITE}=options;
  const neutral=mode==='technical',p=project(layout,w,h),points=p.points;
  const pitch=Math.sqrt(p.width*p.height/points.length),r=Math.max(1.25,Math.min(5.5,pitch*.13));
  ctx.save();ctx.globalCompositeOperation='source-over';ctx.fillStyle=neutral?'#10151a':'#000';ctx.fillRect(0,0,w,h);
  if(neutral){
    for(let i=0;i<points.length;i++){
      const {x,y}=points[i],c=frame?displayRGB(frame.pixels[i],white):[0,0,0];
      ctx.fillStyle='#313940';dot(ctx,x,y,r+1);
      ctx.fillStyle=c.some(Boolean)?rgb(c):'#0b0d11';dot(ctx,x,y,r);
    }
  }else if(frame){
    const profile=opticalProfile(options),data=new Float32Array(OPTICAL_STRIDE);
    ctx.globalCompositeOperation='lighter';
    for(let i=0;i<points.length;i++){
      const pixel=frame.pixels[i];if(!pixel.some(Boolean))continue;
      const {x,y}=points[i];writeEmitter(data,0,pixel,x,y,pitch,profile);
      for(let j=3;j>=0;j--){
        const radius=data[5+j],gain=data[9+j];if(!gain)continue;
        const sharpness=[data[13],4,3.5,3][j],gradient=ctx.createRadialGradient(x,y,0,x,y,radius);
        const peak=Math.max(data[2],data[3],data[4]),t=Math.max(0,Math.min(1,(peak-.35)/.85));
        const highlight=j===0?.12*t*t*(3-2*t)*peak*gain:0;
        const c=toneMap([data[2]*gain+highlight,data[3]*gain+highlight,data[4]*gain+highlight],profile.exposure).map(v=>Math.round(v*255));
        for(const stop of [0,.25,.5,.75,1])gradient.addColorStop(stop,rgba(c,opticalKernel(stop,sharpness)));
        ctx.fillStyle=gradient;ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
      }
    }
  }
  ctx.restore();paintOverlay(ctx,p,layout,options);return p;
}
