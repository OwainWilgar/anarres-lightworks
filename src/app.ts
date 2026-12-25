import {LightworksRuntime,fixtureMusic,fixturePerformance,DiagnosticTarget,ServiceRuntimeClient} from './index.js';
import type {CaptureChunk, ServiceConfig, ServiceStatus} from './index.js';
const $=<T extends HTMLElement>(id:string)=>document.getElementById(id) as T;
const execution=$<HTMLSelectElement>('execution'), composition=$<HTMLSelectElement>('composition'),palette=$<HTMLSelectElement>('palette');
const status=$('status'),diagnostics=$('diagnostics'),settings=$<HTMLFieldSetElement>('settings');
const start=$<HTMLButtonElement>('start'),stop=$<HTMLButtonElement>('stop');
const client=new ServiceRuntimeClient();
let catalogue:ServiceStatus['catalogue']=[];
let runId=0,active=false,job:Promise<void>|null=null;
let runtime:LightworksRuntime|null=null;
const options=(select:HTMLSelectElement,values:string[])=>{select.replaceChildren(...values.map(v=>new Option(v,v)));};
function refresh(){
  const real=execution.value==='service';
  options(composition,real?catalogue.map(c=>c.id):['Not available in fixture']);
  updatePalette();
  for(const id of ['composition','palette','music','modeA','modeB','brightness'])$<HTMLInputElement>(id).disabled=!real;
}
function updatePalette(){options(palette,catalogue.find(c=>c.id===composition.value)?.palettes??['Engine default']);}
execution.onchange=refresh;composition.onchange=updatePalette;
refresh();
client.status().then(s=>{
  catalogue=s.catalogue;
  execution.options[1]!.disabled=!s.available;
  if(s.available){execution.value='service';status.textContent='Real local engines available';}
  else status.textContent='Browser fixture only · real engines not configured';
  refresh();
}).catch(()=>{status.textContent='Browser fixture only · service unavailable';});
const pause=(ms:number)=>new Promise<void>(r=>setTimeout(r,ms));
function makeChunk(sample:number,seed:number):{chunk:CaptureChunk;seed:number}{
  const bytes=new Uint8Array(4096),view=new DataView(bytes.buffer);
  for(let i=0;i<1024;i++){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    const v=Math.round((seed/4294967296*2-1)*((sample+i)%12000<2400?16000:1200));
    view.setInt16(i*4,v,true);view.setInt16(i*4+2,v,true);
  }
  return {chunk:{bytes,readEndMs:(sample+1024)/48,streamId:'diagnostic-noise'},seed};
}
const display=(d:unknown,o:unknown)=>{diagnostics.textContent=JSON.stringify({runtime:d,outputs:o},null,2);};
async function run(id:number){
  const real=execution.value==='service',delayMs=Number($<HTMLInputElement>('delay').value);
  const mode=(key:string)=>$<HTMLSelectElement>(key).value as 'classic'|'enhanced';
  const selected=$<HTMLSelectElement>('music').value;
  const config:ServiceConfig={delayMs,enhancedMusic:selected==='enhanced',authorisedPcm:true,
    ...(selected==='fusion'?{strategy:'fusion' as const}:{}),
    sessions:['A','B'].map((id,i)=>({id,compositionId:composition.value,paletteId:palette.value,
      intelligence:mode(i?'modeB':'modeA'),brightness:Number($<HTMLInputElement>('brightness').value)}))};
  const targets=[new DiagnosticTarget(),new DiagnosticTarget()];
  try{
    if(real)await client.start(config);
    else{
      runtime=new LightworksRuntime(fixtureMusic(),{delayMs});
      ['A','B'].forEach((id,i)=>runtime!.addSession({id,performance:fixturePerformance(),target:targets[i]!}));
    }
    status.textContent=real?'Real engines · running diagnostic PCM':'Fixture · no musical analysis';
    const origin=performance.now();
    let sample=0,seed=123;
    while(active&&id===runId){
      const now=performance.now()-origin;
      const chunks:CaptureChunk[]=[];
      // No unbounded catchup after a hidden tab or stalled transport. Restart
      // stream at a real sample boundary and let the runtime fence the gap.
      if(now-sample/48>160) sample=Math.floor((now-40)*48/1024)*1024;
      while((sample+1024)/48<=now&&chunks.length<6){
        const next=makeChunk(sample,seed);seed=next.seed;chunks.push(next.chunk);sample+=1024;
      }
      if(real){const s=await client.step(chunks,now);display(s.diagnostics,s.outputs);}
      else{
        for(const c of chunks)runtime!.ingest(c,now);
        runtime!.tick(now);display(runtime!.diagnostics(),targets.map(t=>t.summary()));
      }
      await pause(16);
    }
  }catch(e){active=false;status.textContent='Stopped: '+(e instanceof Error?e.message:String(e));}
  finally{
    runtime?.close();runtime=null;
    try{await client.stop();}catch{status.textContent='Service disconnected; its session expires after 30s idle.';}
    if(id===runId){active=false;if(status.textContent==='Stopping…')status.textContent='Stopped · see diagnostics';}
    settings.disabled=false;start.disabled=false;stop.disabled=true;job=null;
  }
}
start.onclick=()=>{if(job)return;active=true;settings.disabled=true;start.disabled=true;stop.disabled=false;job=run(++runId);};
stop.onclick=()=>{active=false;stop.disabled=true;status.textContent='Stopping…';};
