import {displayRGB,perceptualRGB,DEFAULT_WHITE} from './frame.mjs';
export function project(layout,w,h,padding=.12) {
  const scale=Math.min(w*(1-2*padding)/layout.width,h*(1-2*padding)/layout.height);
  const width=layout.width*scale,height=layout.height*scale,x=(w-width)/2,y=(h-height)/2;
  return {x,y,width,height,points:layout.points.map(p=>({x:x+p.x*width,y:y+p.y*height}))};
}
const rgb = c=>'rgb('+c.join(',')+')';
const rgba = (c,a)=>'rgba('+c.join(',')+','+a+')';
const dot=(ctx,x,y,r)=>{ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();};
export function paint(ctx,w,h,layout,frame,options={}) {
  const {mode='perceptual',glow=1,exposure=1,geometry=false,ids=false,selected=-1,white=DEFAULT_WHITE}=options;
  const neutral=mode==='technical',p=project(layout,w,h),points=p.points;
  const pitch=Math.sqrt(p.width*p.height/points.length),r=Math.max(1.25,Math.min(5.5,pitch*.13));
  ctx.save();ctx.globalCompositeOperation='source-over';ctx.fillStyle=neutral?'#10151a':'#090b10';ctx.fillRect(0,0,w,h);
  if(!neutral){
    const wall=ctx.createLinearGradient(0,0,w,h);wall.addColorStop(0,'#191c25');wall.addColorStop(.55,'#10131b');wall.addColorStop(1,'#080a10');
    ctx.fillStyle=wall;ctx.fillRect(0,0,w,h);
    // Quiet framing, not extra emitters or synthetic animation.
    ctx.strokeStyle='#ffffff0b';ctx.lineWidth=1;ctx.strokeRect(p.x-23,p.y-23,p.width+46,p.height+46);
  }
  if(geometry){
    ctx.strokeStyle='#64768775';ctx.lineWidth=1;ctx.strokeRect(p.x,p.y,p.width,p.height);
    for(let i=1;i<points.length;i++){if(layout.points[i].group!==layout.points[i-1].group)continue;
      ctx.beginPath();ctx.moveTo(points[i-1].x,points[i-1].y);ctx.lineTo(points[i].x,points[i].y);ctx.stroke();}
  }
  const colours=frame?.pixels.map(pixel=>{const c=displayRGB(pixel,white);if(neutral)return c;const viewed=perceptualRGB(c),peak=Math.max(...viewed);const gain=peak?Math.min(255/peak,Math.max(.25,Math.min(4,exposure))):1;return viewed.map(v=>Math.round(v*gain));})??points.map(()=>[0,0,0]);
  if(!neutral&&glow>0){
    ctx.globalCompositeOperation='lighter';
    // Bounded halo footprint; no temporal interpolation, colour correction or fictitious points.
    for(let i=0;i<points.length;i++){
      const c=colours[i],peak=Math.max(...c);if(!peak)continue;
      const {x,y}=points[i],rad=Math.max(r*4,Math.min(36,pitch*.85))*Math.min(1.5,Math.sqrt(glow));
      const g=ctx.createRadialGradient(x,y,0,x,y,rad);
      g.addColorStop(0,rgba(c,.65*Math.min(1,glow)));g.addColorStop(.24,rgba(c,.32*Math.min(1,glow)));
      g.addColorStop(.58,rgba(c,.055*Math.min(1,glow)));g.addColorStop(1,rgba(c,0));ctx.fillStyle=g;
      ctx.fillRect(x-rad,y-rad,rad*2,rad*2);
    }
    ctx.globalCompositeOperation='source-over';
  }
  for(let i=0;i<points.length;i++){
    const {x,y}=points[i],c=colours[i],lit=c.some(Boolean);
    ctx.fillStyle=neutral?'#313940':'#242731';dot(ctx,x,y,r+1);
    ctx.fillStyle=lit?rgb(c):'#0b0d11';dot(ctx,x,y,neutral?r:r*.84);
    if(!neutral&&lit){ // subtle, colour-preserving emitter lens; core remains exact RGB
      ctx.fillStyle=rgba(c,.5);dot(ctx,x,y,r*1.13);ctx.fillStyle=rgb(c);dot(ctx,x,y,r*.64);
    }
    if(i===selected){ctx.strokeStyle='#fff';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(x,y,r+5,0,Math.PI*2);ctx.stroke();}
    if(ids){ctx.fillStyle='#e3e8ee';ctx.font='9px monospace';ctx.fillText(String(i),x+r+2,y-3);}
  }
  ctx.restore();return p;
}
