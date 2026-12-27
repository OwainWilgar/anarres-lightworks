// Optional independent actual Canvas 2D smoke against the Stage 1 output branch.
// node examples/repertoire/virtual-smoke.mjs <music-entry> <performance-entry>
//   <virtual-lighting/index.mjs> <@napi-rs/canvas/index.js> [profile]
// Dependencies stay in authorised local checkouts and outside this repository.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createRepertoire,PERFORMANCE_REVISIONS} from '../../dist/repertoire/index.js';
import {createMusicAdapter,LightworksRuntime,virtualLightingTarget} from '../../dist/index.js';

const [musicEntry,performanceEntry,virtualEntry,canvasEntry,profile='enhanced']=process.argv.slice(2);
assert.ok(musicEntry&&performanceEntry&&virtualEntry&&canvasEntry&&Object.hasOwn(PERFORMANCE_REVISIONS,profile));
const local=path=>import(pathToFileURL(resolve(path)).href);
const [music,performance,virtual]=await Promise.all([local(musicEntry),local(performanceEntry),local(virtualEntry)]);
const {createCanvas}=createRequire(import.meta.url)(resolve(canvasEntry));
const repertoire=createRepertoire(performance,PERFORMANCE_REVISIONS[profile]);
const layout=virtual.wall,points=virtual.performancePoints(layout);
const digest=canvas=>createHash('sha256').update(canvas.toBuffer('image/png')).digest('hex');
const captures=[];
function target(id){
  const canvas=createCanvas(800,500),ctx=canvas.getContext('2d');
  let latest=null,frames=0;
  const draw=()=>virtual.paint(ctx,canvas.width,canvas.height,layout,latest,{mode:'perceptual'});
  draw();const blank=digest(canvas);
  const renderer={
    setFrame(raw){latest=virtual.adaptPerformanceFrame(raw,layout);frames++;},
    setLayout(next){assert.equal(next.id,layout.id);latest=null;draw();},dispose(){}
  };
  return {port:virtualLightingTarget(renderer,layout,id),
    setAmbient(frame,at){renderer.setFrame({at,groupId:layout.id,mappingRevision:layout.revision,effectId:id,pixels:frame.pixels});},
    capture(){assert.ok(latest);draw();const pngSha256=digest(canvas);
      assert.notEqual(pngSha256,blank,'Actual virtual wall should differ from blank');
      const record={id,frames,points:latest.pixels.length,pngSha256};
      captures.push(record);return record;
    },isBlank(){return digest(canvas)===blank}};
}
let now=0,seed=123,sample=0;
const runtime=new LightworksRuntime(createMusicAdapter(music,{clock:()=>now,bytes:b=>Buffer.from(b),strategy:'fusion',
  authorisedPcm:true,provenance:'62f6ca15be0de6d9fad8727a10b80b29b70ab973'}),{delayMs:60});
try{
  const selections=['classic-ensemble','expressive-evolved','lyrical'];
  const targets=selections.map(id=>{
    const t=target(id);
    runtime.addSession({id,performance:repertoire.createMusicSession({source:'music',compositionId:id,brightness:65},points),target:t.port,maxFps:30});
    return t;
  });
  for(let hop=0;hop<100;hop++){
    const bytes=Buffer.alloc(4096);
    for(let i=0;i<1024;i++,sample++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const n=Math.round((seed/4294967296*2-1)*(sample%12000<2400?16000:1200));
      bytes.writeInt16LE(n,i*4);bytes.writeInt16LE(n,i*4+2);
    }
    now=sample/48;runtime.ingest({bytes,readEndMs:now,streamId:'virtual-test',firstFrame:sample-1024},now);runtime.tick(now);
  }
  assert.ok(runtime.diagnostics().sessions.every(s=>s.errors===0&&s.frames>20));
  assert.equal(new Set(targets.map(t=>t.capture().pngSha256)).size,targets.length);
  runtime.reset();assert.ok(targets.every(t=>t.isBlank()));
}finally{runtime.close();}
for(const id of ['northern-current','gentle-fairy-lights']){
  const t=target(id),session=repertoire.createAmbientSession({source:'ambient',compositionId:id,brightness:55},points);
  for(const at of [0,100,1000,5000,12000]){
    const frame=session.paint(at);
    t.setAmbient(frame,at);
  }
  t.capture();t.port.clear(1);assert.ok(t.isBlank());
}
console.log(JSON.stringify({profile,pointCount:points.length,captures,resetClears:true},null,2));
