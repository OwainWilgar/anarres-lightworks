import {BrowserAudio} from '../audio/index.mjs';
import {ServiceRuntimeClient} from '../../dist/integrations/service.js';

/** Independent application controller. Prepare engine sessions before asking for
 * capture so the browser picker still runs directly on a user gesture.
 * Each target is {id, layout, target: OutputTarget}; caller owns disposal. */
export class LiveLightworks {
  constructor({client=new ServiceRuntimeClient(),onStatus=()=>{},onSnapshot=()=>{},onError=()=>{},externalAudio=false}={}) {
    Object.assign(this,{client,onStatus,onSnapshot,onError,targets:new Map(),queue:[],generation:0,
      resetPending:false,running:false,preparing:null,disposed:false,job:null,timer:null,transportDrops:0,lastFrame:new Map(),targetErrors:new Map()});
    this.visibility=()=>{if(globalThis.document?.hidden)this.fence();};
    globalThis.document?.addEventListener('visibilitychange',this.visibility);
    this.audio=externalAudio?null:new BrowserAudio({onPcm:b=>this.ingest(b),onStatus:s=>this.onStatus(s),
      onDiscontinuity:()=>this.fence()});
  }
  status(){return this.client.status();}
  async prepare(config,bindings){
    if(this.disposed)throw Error('Application controller disposed');
    if(this.running||this.job||this.preparing)throw Error('Stop the previous engine session first');
    if(!Array.isArray(bindings)||bindings.length!==config.sessions.length)throw Error('Each session needs an output target');
    this.targets=new Map(bindings.map(b=>[b.id,b]));
    if(this.targets.size!==bindings.length||config.sessions.some(s=>!this.targets.has(s.id)))throw Error('Session identity mismatch');
    const sessions=config.sessions.map(s=>({...s,layout:this.targets.get(s.id).layout}));
    this.enhancedMusic=config.enhancedMusic===true;
    if(!this.audio&&this.enhancedMusic)throw Error('External capture host currently supports classic Music only');
    this.transportDrops=0;
    this.preparing=this.client.start({compactOutputSummaries:true,...config,sessions});
    try{await this.preparing;this.running=true;this.fence();this.timer=setInterval(()=>this.pump(),25);}
    finally{this.preparing=null;}
  }
  startSource(spec,{authorisedPcm=false}={}){
    if(!this.running)throw Error('Prepare the engines first');
    if(!this.audio)throw Error('Audio acquisition is owned by the external host');
    if(this.enhancedMusic&&spec.kind!=='demo'&&!authorisedPcm){this.audio.stop();throw Error('Enhanced Music requires explicit authorisation for this audio source');}
    return this.audio.start(spec);
  }
  play(){return this.audio?.play()??Promise.resolve(false);}
  pause(){this.audio?.pause();}
  seek(seconds){return this.audio?.seek(seconds)??false;}
  stopSource(){if(this.audio)this.audio.stop();else this.fence();}
  clearTarget(id){try{this.targets.get(id)?.target.clear(this.generation);}
    catch(e){this.targetErrors.set(id,e.message??String(e));}this.lastFrame.delete(id);}
  clearTargets(){this.targetErrors.clear();for(const id of this.targets.keys())this.clearTarget(id);}
  fence(){this.generation++;this.queue=[];this.resetPending=true;this.clearTargets();}
  ingest(block){
    if(!this.running||globalThis.document?.hidden)return;
    if(this.queue.length>=6){this.transportDrops+=this.queue.length;this.fence();}
    const readEndMs=this.client.serviceTime(block.readEndMs);
    if(readEndMs<block.pcm.length/192)return;
    this.queue.push({streamId:'browser:'+block.epoch+':'+this.generation,readEndMs,firstFrame:block.firstFrame,bytes:block.pcm});
  }
  pump(){
    if(!this.running)return;
    const now=this.client.serviceTime();
    for(const [id,frame] of this.lastFrame)if(now+this.client.clockUncertaintyMs-frame.evidenceAt>250){
      this.clearTarget(id);
    }
    if(this.queue.length&&now-this.queue[0].readEndMs>150){this.transportDrops+=this.queue.length;this.fence();}
    if(this.job||this.reconfiguring)return;
    const generation=this.generation;
    this.job=this.step(generation).catch(e=>{
      this.running=false;clearInterval(this.timer);this.stopSource();this.onError(e);
      return this.client.stop().catch(()=>{});
    }).finally(()=>{this.job=null;});
  }
  async step(generation){
    if(this.resetPending){this.resetPending=false;await this.client.reset();}
    if(!this.running||generation!==this.generation)return;
    const snapshot=await this.client.step(this.queue.splice(0,6),Math.max(0,this.client.serviceTime()));
    if(!this.running||generation!==this.generation)return;
    if(snapshot.transportReset){this.fence();return;}
    const now=this.client.serviceTime();
    for(const frame of snapshot.frames){
      if(!frame)continue;
      const binding=this.targets.get(frame.sessionId);
      if(!binding||this.targetErrors.has(frame.sessionId)||binding.revision!==undefined&&frame.revision!==binding.revision)continue;
      if(binding.layout&&(frame.mapping?.id!==binding.layout.id||frame.mapping?.revision!==binding.layout.revision)){this.clearTarget(frame.sessionId);this.targetErrors.set(frame.sessionId,'Output mapping mismatch');continue;}
      if(now+this.client.clockUncertaintyMs-frame.evidenceAt>250||frame.submittedAt>now+this.client.clockUncertaintyMs+5)continue;
      const previous=this.lastFrame.get(frame.sessionId);
      if(previous&&previous.epoch===frame.epoch&&previous.submittedAt>=frame.submittedAt)continue;
      try{binding.target.submit(frame);this.lastFrame.set(frame.sessionId,frame);}
      catch(e){this.clearTarget(frame.sessionId);this.targetErrors.set(frame.sessionId,e.message??String(e));}
    }
    for(const id of this.targets.keys())if(this.lastFrame.has(id)&&!snapshot.frames.some(f=>f?.sessionId===id)){
      this.clearTarget(id);
    }
    this.onSnapshot(snapshot,{transportDrops:this.transportDrops,clockUncertaintyMs:this.client.clockUncertaintyMs,
      queued:this.queue.length,targetErrors:Object.fromEntries(this.targetErrors),evidenceToBrowserMs:[...this.lastFrame.values()].map(f=>Math.max(0,now-f.evidenceAt))});
  }
  /** Serialize against PCM ingress without replacing Music or unaffected targets. */
  async configure(config,bindings){
    if(!this.running||this.reconfiguring)throw Error('Engine session not ready');
    this.reconfiguring=true;
    try{
      await this.job;
      if(!this.running)throw Error('Engine session stopped');
      const next=new Map(bindings.map(b=>[b.id,b]));
      await this.client.configure(config.sessions.map(s=>({...s,layout:next.get(s.id).layout})));
      for(const [id,b] of this.targets)if(next.get(id)?.revision!==b.revision||!next.has(id)){
        this.clearTarget(id);this.targetErrors.delete(id);
      }
      this.targets=next;
    }finally{this.reconfiguring=false;}
  }
  async stop(){
    if(this.preparing)await this.preparing.catch(()=>{});
    this.running=false;clearInterval(this.timer);this.stopSource();await this.job;
    try{await this.client.stop();}finally{this.targets.clear();}
  }
  async dispose(){this.disposed=true;try{await this.stop();}finally{this.audio?.dispose();globalThis.document?.removeEventListener('visibilitychange',this.visibility);}}
}
