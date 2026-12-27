// Compare identical real engine snapshots with full metadata vs display-only.
import {loadEngines,createEngineHarness} from './engines.mjs';
import {wall} from '../src/outputs/virtual-lighting/index.mjs';
const engines=await loadEngines(),selection=engines.repertoire.defaultSelection('music');
const config={compactOutputSummaries:true,sessions:[{id:'A',layout:wall,selection},{id:'B',layout:wall,selection:{...selection,intelligence:engines.capabilities.intelligence.at(-1)}}]};
const results=[];
for(const displayOnly of [false,true]){
  const h=createEngineHarness(engines,{...config,displayOnly});
  try{
    let frame=0,bytes=0,serializeMs=0,frames=0;
    for(let i=0;i<150;i++){
      const pcm=Buffer.alloc(4096);for(let j=0;j<1024;j++){const v=Math.round(Math.sin((frame+j)*.07)*15000);pcm.writeInt16LE(v,j*4);pcm.writeInt16LE(v,j*4+2);}
      const first=frame;frame+=1024;h.ingest(pcm,frame/48,frame/48,'benchmark',first);const snapshot=h.tick(frame/48);
      if(i>30){const t=performance.now();const json=JSON.stringify(snapshot,(_key,v)=>ArrayBuffer.isView(v)?{$lightworksArray:v.constructor.name,data:Array.from(v)}:v);serializeMs+=performance.now()-t;bytes+=Buffer.byteLength(json);frames++;}
    }
    results.push({displayOnly,meanBytes:Math.round(bytes/frames),meanSerializeMs:+(serializeMs/frames).toFixed(3)});
  }finally{h.close();}
}
console.log(JSON.stringify(results));
