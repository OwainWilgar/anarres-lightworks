import {SampleWindow} from '../../application/metrics.mjs';
import {defineLayout} from './layout.mjs';
import {adaptPerformanceFrame} from './frame.mjs';
import {paint,project} from './paint.mjs';
export class VirtualLightingRenderer {
  constructor(canvas,layout,options={}) {
    if(!canvas?.getContext)throw new TypeError('Canvas required');
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});if(!this.ctx)throw new Error('Canvas 2D unavailable');
    this.layout=defineLayout(layout);this.options={mode:'perceptual',glow:1,maxDpr:2,...options};
    this.frame=null;this.selected=-1;this.pending=null;this.disposed=false;this.lastPaintMs=0;this.drawCount=0;this.uniqueCount=0;this.coalesced=0;this.paintTimes=new SampleWindow();this.frameTimes=new SampleWindow();this.evidenceLatencies=new SampleWindow();this.deliveryLatencies=new SampleWindow();this.lastUniqueAt=null;this.pendingTiming=null;
    this.resize=()=>this.schedule();this.observer=new ResizeObserver(this.resize);this.observer.observe(canvas);
    this.click=e=>{const rect=canvas.getBoundingClientRect();this.selected=this.hitTest(e.clientX-rect.left,e.clientY-rect.top,rect.width,rect.height);this.options.onSelect?.(this.selection());this.schedule();};
    canvas.addEventListener('pointerdown',this.click);window.addEventListener('resize',this.resize);
    this.schedule();
  }
  setLayout(layout){this.pendingTiming=null;this.layout=defineLayout(layout);this.frame=null;this.selected=-1;this.schedule();}
  setFrame(output){
    this.frame=adaptPerformanceFrame(output,this.layout);
    if(this.pendingTiming)this.coalesced++;
    this.pendingTiming={evidenceAt:output.browserEvidenceAt,receivedAt:output.browserReceivedAt};
    this.schedule();return this.frame;
  }
  diagnostics(){return {draws:this.drawCount,uniqueFrames:this.uniqueCount,coalesced:this.coalesced,paintMs:this.paintTimes.summary(),intervalMs:this.frameTimes.summary(),evidenceToDrawMs:this.evidenceLatencies.summary(),deliveryToDrawMs:this.deliveryLatencies.summary()};}
  setOptions(options){this.options={...this.options,...options};this.schedule();}
  hitTest(x,y,w,h){const p=project(this.layout,w,h);let best=-1,d=18*18;for(let i=0;i<p.points.length;i++){const q=p.points[i],n=(q.x-x)**2+(q.y-y)**2;if(n<d){best=i;d=n;}}return best;}
  selection(){const i=this.selected;return i<0?null:{index:i,point:this.layout.points[i],pixel:this.frame?.pixels[i]??null};}
  schedule(){if(this.disposed||this.pending!==null)return;this.pending=requestAnimationFrame(()=>{this.pending=null;this.draw();});}
  draw(){
    if(this.disposed)return;const start=performance.now(),rect=this.canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
    if(w<=0||h<=0)return;
    const dpr=Math.min(Math.max(1,window.devicePixelRatio||1),Math.max(1,this.options.maxDpr));
    const bw=Math.round(w*dpr),bh=Math.round(h*dpr);if(this.canvas.width!==bw)this.canvas.width=bw;if(this.canvas.height!==bh)this.canvas.height=bh;
    this.ctx.setTransform(bw/w,0,0,bh/h,0,0);paint(this.ctx,w,h,this.layout,this.frame,{...this.options,selected:this.selected});
    this.lastPaintMs=performance.now()-start;this.drawCount++;this.paintTimes.add(this.lastPaintMs);
    if(this.pendingTiming&&this.frame){
      const at=performance.now();this.uniqueCount++;
      if(this.lastUniqueAt!==null)this.frameTimes.add(at-this.lastUniqueAt);
      this.lastUniqueAt=at;
      this.evidenceLatencies.add(at-this.pendingTiming.evidenceAt);
      this.deliveryLatencies.add(at-this.pendingTiming.receivedAt);
    }
    this.pendingTiming=null;
  }
  fullscreen(){return this.canvas.parentElement.requestFullscreen();}
  dispose(){this.disposed=true;if(this.pending!==null)cancelAnimationFrame(this.pending);this.pending=null;this.observer.disconnect();this.canvas.removeEventListener('pointerdown',this.click);window.removeEventListener('resize',this.resize);}
}
