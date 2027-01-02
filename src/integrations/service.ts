import {encodeWire,decodeFrames} from './wire.js';
import type { Selection, GallerySelection, Entry, Palette, ColourTreatment } from '../repertoire/index.js';
import type { CaptureChunk, InterpretationConfig, OutputFrame } from '../contracts/index.js';

export interface ServiceConfig {
  realtime?:boolean;
  strategy?: 'legacy'|'tempo-bank'|'interval'|'fusion';
  lowEnd?:boolean;
  enhancedMusic: boolean;
  authorisedPcm: boolean;
  /** Legacy visual delay; default zero for the authoritative host. */
  delayMs?: number;
  /** Keep counts/timing in summaries without duplicating full score/palette in frames. */
  compactOutputSummaries?:boolean;
  /** Virtual-lighting demo only: omit score and full analysis/palette data. */
  displayOnly?:boolean;
  sessions: readonly ((InterpretationConfig | {selection:Selection} | {gallery:GallerySelection}) & {id:string;layout?:unknown;maxFps?:number;revision?:number|string})[];
}
/** Display-only and ambient frames intentionally omit musical evidence. */
export type ServiceFrame = Omit<OutputFrame,'evidence'> & {evidence?:OutputFrame['evidence'];source?:'ambient';revision?:number|string;sequence?:number;rgbw?:Uint8Array;browserEvidenceAt?:number;browserReceivedAt?:number};
export interface ServiceSnapshot {
  serviceNow?:number;
  transportReset?:boolean;
  diagnostics: unknown;
  outputs: unknown[];
  frames: (ServiceFrame|null)[];
}
export interface ServiceStatus {
  available:boolean;
  catalogue:{id:string;palettes:string[]}[];
  capabilities?:{music:Entry[];ambient:Entry[];gallery:{id:string;name:string;standalone:boolean}[];defaults:{music:Selection;ambient:Selection};intelligence:('classic'|'enhanced')[]}|null;
  revisions?:{music:string;performance:string}|null;
}
/** Reference loopback protocol. All calls should be awaited in order. Transport
 * is explicit, no automatic retries of non-idempotent audio ingress. */
export class ServiceRuntimeClient {
  private token:string|null=null;
  private offset=0;
  clockUncertaintyMs=0;
  serviceTime(browserTime=performance.now()){return browserTime+this.offset;}
  constructor(private base=''){}
  async status():Promise<ServiceStatus>{
    const r=await fetch(this.base+'/api/status',{cache:'no-store'});
    if(!r.ok)throw Error('Engine service unavailable');
    return r.json();
  }
  private async call<T>(path:string,body:unknown):Promise<T>{
    const r=await fetch(this.base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(3000)});
    if(!r.ok)throw Error((await r.json().catch(()=>null))?.error??'Engine request failed');
    return JSON.parse(await r.text(),reviveEngineArrays);
  }
  async start(config:ServiceConfig){
    if(this.token)throw Error('Already active');
    const sent=performance.now();
    const r=await this.call<{token:string;serviceNow:number}>('session',config);
    const received=performance.now();this.token=r.token;
    // Conservative lower-bound offset: never timestamps a capture into the service future.
    this.offset=r.serviceNow-received;this.clockUncertaintyMs=received-sent;
    try{
      // Startup may include engine creation. Pick the fastest of three small
      // clock probes after creation, using a conservative receipt-side bound.
      for(let i=0;i<3;i++){
        const a=performance.now();
        const clock=await this.call<{serviceNow:number}>('clock',{token:this.token});
        const b=performance.now();
        if(b-a<this.clockUncertaintyMs){this.offset=clock.serviceNow-b;this.clockUncertaintyMs=b-a;}
      }
    }catch(e){await this.stop().catch(()=>{});throw e;}
  }
  async step(chunks:readonly CaptureChunk[],now:number):Promise<ServiceSnapshot>{
    if(!this.token)throw Error('Start service session first');
    return this.call<ServiceSnapshot>('step',{token:this.token,now,chunks:chunks.map(c=>({streamId:c.streamId,readEndMs:c.readEndMs,firstFrame:c.firstFrame,
      pcm:encodePcm(c.bytes)}))});
  }
  /** Separate ingress and latest-frame requests; each caller keeps at most one in flight. */
  async audio(chunks:readonly CaptureChunk[],now:number):Promise<{serviceNow:number;transportReset?:boolean}>{
    if(!this.token)throw Error('Start service session first');
    const bytes=encodeWire({token:this.token,now,chunks:chunks.map(c=>({streamId:c.streamId,readEndMs:c.readEndMs,firstFrame:c.firstFrame,length:c.bytes.length}))},chunks.map(c=>c.bytes));
    const r=await fetch(this.base+'/api/audio',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:bytes,cache:'no-store',signal:AbortSignal.timeout(3000)});
    if(!r.ok)throw Error('PCM ingress failed');return r.json();
  }
  async frame(after:number):Promise<ServiceSnapshot&{serial:number}>{
    if(!this.token)throw Error('Start service session first');
    const r=await fetch(this.base+'/api/frame',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:this.token,after}),cache:'no-store',signal:AbortSignal.timeout(3000)});
    if(!r.ok)throw Error('Frame delivery failed');
    return {outputs:[],diagnostics:{},...decodeFrames(new Uint8Array(await r.arrayBuffer()))};
  }
  async diagnostics():Promise<{diagnostics:unknown}>{if(!this.token)throw Error('Start service session first');return this.call('diagnostics',{token:this.token});}
  async configure(sessions:ServiceConfig['sessions']){if(!this.token)throw Error('Start service session first');await this.call('configure',{token:this.token,sessions});}
  async palettes(source:'music'|'ambient',compositionId:string,treatment:ColourTreatment){return (await this.call<{palettes:Palette[]}>('palettes',{source,compositionId,treatment})).palettes;}
  async validate(selection:Selection){return this.call('validate',{selection});}
  async reset(){if(this.token)await this.call('reset',{token:this.token});}
  async stop(){if(this.token){const token=this.token;this.token=null;await this.call('stop',{token});}}
}

// Compact base64 PCM; tagged numeric typed arrays preserve engine evidence across JSON.
function encodePcm(bytes:Uint8Array){return btoa(String.fromCharCode(...bytes));}
const numericArrays={Uint8Array,Uint8ClampedArray,Int8Array,Uint16Array,Int16Array,Uint32Array,Int32Array,Float32Array,Float64Array};
function reviveEngineArrays(_key:string,value:any):unknown{
    if(value&&typeof value==='object'&&Object.hasOwn(numericArrays,value.$lightworksArray)&&Array.isArray(value.data)){
      const C=numericArrays[value.$lightworksArray as keyof typeof numericArrays];return new C(value.data);
    }
    return value;
}
