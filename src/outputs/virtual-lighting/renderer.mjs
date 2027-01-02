import {SampleWindow} from '../../application/metrics.mjs';
import {defineLayout} from './layout.mjs';
import {adaptPerformanceFrame} from './frame.mjs';
import {OpticalGL} from './webgl.mjs';
import {paint,project,paintOverlay} from './paint.mjs';
export class VirtualLightingRenderer {
  constructor(canvas,layout,options={}) {
    if(!canvas?.getContext)throw new TypeError('Canvas required');
    this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});if(!this.ctx)throw new Error('Canvas 2D unavailable');
    this.layout=defineLayout(layout);this.options={mode:'perceptual',glow:1,maxDpr:2,...options};
    this.backend='canvas2d';this.opticalError=null;this.optical=null;this.opticalAttempted=false;
    this.frame=null;this.selected=-1;this.pending=null;this.disposed=false;this.lastPaintMs=0;this.drawCount=0;this.uniqueCount=0;this.coalesced=0;this.staleBeforeDraw=0;this.paintTimes=new SampleWindow();this.frameTimes=new SampleWindow();this.evidenceLatencies=new SampleWindow();this.deliveryLatencies=new SampleWindow();this.gpuTimes=new SampleWindow();this.gpuSamples=0;this.lastUniqueAt=null;this.pendingTiming=null;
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
  diagnostics(){return {backend:this.backend,opticalError:this.opticalError,gpuMs:this.gpuTimes.summary(),draws:this.drawCount,uniqueFrames:this.uniqueCount,coalesced:this.coalesced,staleBeforeDraw:this.staleBeforeDraw,paintMs:this.paintTimes.summary(),intervalMs:this.frameTimes.summary(),evidenceToDrawMs:this.evidenceLatencies.summary(),deliveryToDrawMs:this.deliveryLatencies.summary()};}
  setOptions(options){this.options={...this.options,...options};this.schedule();}
  hitTest(x,y,w,h){const p=project(this.layout,w,h);let best=-1,d=18*18;for(let i=0;i<p.points.length;i++){const q=p.points[i],n=(q.x-x)**2+(q.y-y)**2;if(n<d){best=i;d=n;}}return best;}
  selection(){const i=this.selected;return i<0?null:{index:i,point:this.layout.points[i],pixel:this.frame?.pixels[i]??null};}
  schedule(){if(this.disposed||this.pending!==null)return;this.pending=requestAnimationFrame(()=>{this.pending=null;this.draw();});}
  ensureOptical(){
    if(this.opticalAttempted||this.options.backend==='canvas2d')return;
    this.opticalAttempted=true;
    try{
      if(typeof document==='undefined')throw Error('WebGL canvas unavailable outside a browser');
      this.optical=new OpticalGL(document.createElement('canvas'),reason=>{this.opticalError=reason;this.schedule();});
    }catch(e){this.opticalError=e.message;}
  }
  draw(){
    if(this.disposed)return;const start=performance.now(),rect=this.canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
    if(w<=0||h<=0)return;
    // A delayed browser callback must not paint old Music evidence just because
    // it was fresh when received. Untimed diagnostic/recorded previews are unaffected.
    if(Number.isFinite(this.pendingTiming?.evidenceAt)&&start-this.pendingTiming.evidenceAt>250){
      this.staleBeforeDraw++;this.frame=null;this.pendingTiming=null;
    }
    const dpr=Math.min(Math.max(1,window.devicePixelRatio||1),Math.max(1,this.options.maxDpr));
    const bw=Math.round(w*dpr),bh=Math.round(h*dpr);if(this.canvas.width!==bw)this.canvas.width=bw;if(this.canvas.height!==bh)this.canvas.height=bh;
    this.ctx.setTransform(bw/w,0,0,bh/h,0,0);
    const options={...this.options,selected:this.selected};
    let drawn=false;
    if(options.mode!=='technical'&&options.backend!=='canvas2d'){
      this.ensureOptical();
      try{
        if(this.optical?.draw(w,h,bw,bh,this.layout,this.frame,options)){
          this.ctx.drawImage(this.optical.canvas,0,0,w,h);
          if(options.geometry||options.ids||options.selected>=0)paintOverlay(this.ctx,project(this.layout,w,h),this.layout,options);
          drawn=true;
        }
      }catch(e){this.opticalError=e.message;this.optical?.dispose();this.optical=null;}
    }
    this.backend=drawn?'webgl2':'canvas2d';
    if(!drawn)paint(this.ctx,w,h,this.layout,this.frame,options);
    this.lastGpuMs=drawn?this.optical.lastGpuMs:null;
    if(drawn&&this.optical.gpuSamples!==this.gpuSamples){this.gpuSamples=this.optical.gpuSamples;this.gpuTimes.add(this.lastGpuMs);}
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
  dispose(){this.disposed=true;this.optical?.dispose();this.optical=null;if(this.pending!==null)cancelAnimationFrame(this.pending);this.pending=null;this.observer.disconnect();this.canvas.removeEventListener('pointerdown',this.click);window.removeEventListener('resize',this.resize);}
}
