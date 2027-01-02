import {SampleWindow} from './metrics.mjs';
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
    this.realtime=config.displayOnly===true&&typeof this.client.audio==='function'&&typeof this.client.frame==='function'&&typeof this.client.diagnostics==='function';
    this.audioRtt=new SampleWindow();this.audioQueueAge=new SampleWindow();this.frameAge=new SampleWindow();this.serial=-1;this.lastDiagnostics=0;this.frameJob=null;this.diagnosticJob=null;this.receivedBySession=new Map();this.transportStats={received:0,missed:0,duplicate:0,stale:0,queueHighWater:0};
    this.preparing=this.client.start({compactOutputSummaries:true,...config,sessions,realtime:this.realtime});
    try{await this.preparing;this.running=true;this.fence();this.timer=setInterval(()=>this.pump(),this.realtime?8:25);if(this.realtime)this.frameJob=this.receiveFrames();}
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
    if(this.transportStats)this.transportStats.queueHighWater=Math.max(this.transportStats.queueHighWater,this.queue.length);
    if(this.realtime)this.pump();
  }
  pump(){
    if(!this.running)return;
    const now=this.client.serviceTime();
    for(const [id,frame] of this.lastFrame)if(now+this.client.clockUncertaintyMs-frame.evidenceAt>250){
      this.clearTarget(id);
    }
    if(this.queue.length&&now-this.queue[0].readEndMs>150){this.transportDrops+=this.queue.length;this.fence();}
    if(this.realtime&&now-this.lastDiagnostics>=500&&!this.diagnosticJob){
      this.lastDiagnostics=now;
      this.diagnosticJob=this.client.diagnostics().then(snapshot=>{
        if(this.running)this.onSnapshot(snapshot,this.transportDiagnostics());
      }).catch(e=>{if(this.running)this.fail(e);}).finally(()=>{this.diagnosticJob=null;});
    }
    if(this.job||this.reconfiguring||this.realtime&&!this.resetPending&&!this.queue.length)return;
    const generation=this.generation;
    this.job=this.step(generation).catch(e=>{
      return this.fail(e);
    }).finally(()=>{this.job=null;});
  }
  fail(e){
    if(!this.running)return;
    this.running=false;clearInterval(this.timer);this.stopSource();this.onError(e);
    return this.client.stop().catch(()=>{});
  }
  transportDiagnostics(){
    const now=this.client.serviceTime();
    return {transportDrops:this.transportDrops,clockUncertaintyMs:this.client.clockUncertaintyMs,
      queued:this.queue.length,receivedBySession:Object.fromEntries(this.receivedBySession??[]),targetErrors:Object.fromEntries(this.targetErrors),...this.transportStats,timing:{audioRttMs:this.audioRtt?.summary(),audioQueueAgeMs:this.audioQueueAge?.summary(),evidenceToReceiptMs:this.frameAge?.summary()},
      evidenceToBrowserMs:[...this.lastFrame.values()].map(f=>Math.max(0,now-f.evidenceAt))};
  }
  async receiveFrames(){
    try{
      while(this.running){
        const generation=this.generation;
        const snapshot=await this.client.frame(this.serial);
        if(!this.running)break;
        if(snapshot.serial===this.serial)continue;
        this.serial=snapshot.serial;
        if(generation!==this.generation||this.resetPending||this.resetting)continue;
        this.acceptFrames(snapshot);
      }
    }catch(e){if(this.running)await this.fail(e);}
  }
  async step(generation){
    if(this.resetPending){this.resetPending=false;this.resetting=true;try{await this.client.reset();}finally{this.resetting=false;}}
    if(!this.running||generation!==this.generation)return;
    const chunks=this.queue.splice(0,6),nowAt=Math.max(0,this.client.serviceTime());
    if(this.realtime){if(chunks.length){for(const c of chunks)this.audioQueueAge.add(nowAt-c.readEndMs);const sent=performance.now(),ack=await this.client.audio(chunks,nowAt);this.audioRtt.add(performance.now()-sent);if(this.running&&generation===this.generation&&ack.transportReset){this.transportDrops+=chunks.length+this.queue.length;this.fence();}}return;}
    const snapshot=await this.client.step(chunks,nowAt);
    if(!this.running||generation!==this.generation)return;
    if(snapshot.transportReset){this.fence();return;}
    this.acceptFrames(snapshot);
    this.onSnapshot(snapshot,this.transportDiagnostics());
  }
  acceptFrames(snapshot){
    const now=this.client.serviceTime();
    for(const frame of snapshot.frames){
      if(!frame)continue;
      const binding=this.targets.get(frame.sessionId);
      if(!binding||this.targetErrors.has(frame.sessionId)||binding.revision!==undefined&&frame.revision!==binding.revision)continue;
      if(binding.layout&&(frame.mapping?.id!==binding.layout.id||frame.mapping?.revision!==binding.layout.revision)){this.clearTarget(frame.sessionId);this.targetErrors.set(frame.sessionId,'Output mapping mismatch');continue;}
      if(now+this.client.clockUncertaintyMs-frame.evidenceAt>250||frame.submittedAt>now+this.client.clockUncertaintyMs+5){if(this.transportStats)this.transportStats.stale++;continue;}
      const previous=this.lastFrame.get(frame.sessionId);
      if(previous&&previous.epoch===frame.epoch&&previous.submittedAt>=frame.submittedAt){if(this.transportStats)this.transportStats.duplicate++;continue;}
      if(this.transportStats){
        this.transportStats.received++;
        this.receivedBySession.set(frame.sessionId,(this.receivedBySession.get(frame.sessionId)??0)+1);
        if(previous&&previous.epoch===frame.epoch&&previous.revision===frame.revision&&Number.isSafeInteger(frame.sequence)&&Number.isSafeInteger(previous.sequence))
          this.transportStats.missed+=Math.max(0,frame.sequence-previous.sequence-1);
      }
      this.frameAge?.add(Math.max(0,now-frame.evidenceAt));
      const received=performance.now();
      const timed={...frame,browserReceivedAt:received,browserEvidenceAt:received-(now-frame.evidenceAt)};
      try{binding.target.submit(timed);this.lastFrame.set(frame.sessionId,frame);}
      catch(e){this.clearTarget(frame.sessionId);this.targetErrors.set(frame.sessionId,e.message??String(e));}
    }
    for(const id of this.targets.keys())if(this.lastFrame.has(id)&&!snapshot.frames.some(f=>f?.sessionId===id)){
      this.clearTarget(id);
    }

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
    await this.frameJob;await this.diagnosticJob;
    try{await this.client.stop();}finally{this.targets.clear();}
  }
  async dispose(){this.disposed=true;try{await this.stop();}finally{this.audio?.dispose();globalThis.document?.removeEventListener('visibilitychange',this.visibility);}}
}
