import type { CaptureChunk, InterpretationConfig, OutputFrame } from '../contracts/index.js';

export interface ServiceConfig {
  strategy?: 'fusion';
  enhancedMusic: boolean;
  authorisedPcm: boolean;
  delayMs: number;
  sessions: readonly (InterpretationConfig & {id:string})[];
}
export interface ServiceSnapshot {
  diagnostics: unknown;
  outputs: unknown[];
  frames: (OutputFrame|null)[];
}
export interface ServiceStatus {
  available:boolean;
  catalogue:{id:string;palettes:string[]}[];
}
/** Reference loopback protocol. All calls should be awaited in order. Transport
 * is explicit, no automatic retries of non-idempotent audio ingress. */
export class ServiceRuntimeClient {
  private token:string|null=null;
  constructor(private base=''){}
  async status():Promise<ServiceStatus>{
    const r=await fetch(this.base+'/api/status',{cache:'no-store'});
    if(!r.ok)throw Error('Engine service unavailable');
    return r.json();
  }
  private async call<T>(path:string,body:unknown):Promise<T>{
    const r=await fetch(this.base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
    if(!r.ok)throw Error((await r.json().catch(()=>null))?.error??'Engine request failed');
    return r.json();
  }
  async start(config:ServiceConfig){
    if(this.token)throw Error('Already active');
    const r=await this.call<{token:string}>('session',config);this.token=r.token;
  }
  async step(chunks:readonly CaptureChunk[],now:number):Promise<ServiceSnapshot>{
    if(!this.token)throw Error('Start service session first');
    return this.call('step',{token:this.token,now,chunks:chunks.map(c=>({streamId:c.streamId,readEndMs:c.readEndMs,firstFrame:c.firstFrame,
      bytes:Array.from(c.bytes)}))});
  }
  async reset(){if(this.token)await this.call('reset',{token:this.token});}
  async stop(){if(this.token){const token=this.token;this.token=null;await this.call('stop',{token});}}
}
