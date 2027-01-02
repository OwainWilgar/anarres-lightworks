import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalRuntimeBackend,frameForLayout,normalizeCatalogue} from './runtime-port.mjs';
import {physicalWall,wall,curtain,defineLayout,performancePoints,adaptPerformanceFrame} from '../outputs/virtual-lighting/index.mjs';
import {decodeCapture,diagnosticFrame} from '../../examples/virtual-lighting/fixtures.mjs';
import {readFile} from 'node:fs/promises';

test('normalizes eligible repertoire without inventing unavailable palettes',()=>{
 assert.deepEqual(normalizeCatalogue([{id:'a',palettes:['p']},{id:'b',palettes:[]}]),[{id:'a',name:'a',palettes:[{id:'p',name:'p'}]}]);
});
test('actual Stage 1 recorded captures map to the exact 250-point wall',async()=>{
 for(const id of ['aurora','colour-tides']){
  const data=JSON.parse(await readFile(new URL('../../examples/virtual-lighting/'+id+'.json',import.meta.url),'utf8'));
  const replay=decodeCapture(data);
  for(let i=0;i<data.frames;i++)assert.equal(adaptPerformanceFrame(replay((i+.1)/data.fps),wall).pixels.length,250);
  assert.throws(()=>adaptPerformanceFrame(replay(0),curtain),/match layout/);
 }
});
test('diagnostic fixtures use current geometry and ordered channel frames',()=>{
 for(const l of [wall,curtain,defineLayout({version:1,id:'custom',revision:'v1',name:'Custom',width:1,height:1,points:[{id:'x',x:.1,y:.3}]})]){
  assert.equal(adaptPerformanceFrame(diagnosticFrame(l,.2),l).pixels.length,l.points.length);
 }
});
test('OutputFrame layout binding checks pixel count and preserves pixel values',()=>{
 const pixels=wall.points.map(()=>[1,2,3,4]);
 const frame=frameForLayout({pixels,presentationAt:2},wall,'test');
 assert.equal(frame.pixels,pixels);
 assert.deepEqual(adaptPerformanceFrame(frame,wall).pixels[0],[1,2,3,4]);
 assert.throws(()=>frameForLayout({pixels,presentationAt:2},curtain,'test'),/does not match/);
 assert.throws(()=>frameForLayout({pixels,presentationAt:2,mapping:{id:wall.id,revision:wall.revision}},physicalWall,'test'),/mapping does not match/);
});
test('one shared runtime receives PCM once; sessions have independent configs and replace on layout revision',()=>{
 const calls=[],active=new Map();
 const runtime={diagnostics:()=>({music:{kind:'real'}}),addSession:s=>{active.set(s.id,s);calls.push(['add',s.id]);},removeSession:id=>{active.delete(id);calls.push(['remove',id]);},ingest:(c)=>calls.push(['ingest',c]),tick:()=>{},reset:()=>calls.push(['reset']),close:()=>calls.push(['close'])};
 const backend=createLocalRuntimeBackend({catalogue:[],createRuntime:()=>runtime,createPerformance:(config,points)=>({identity:{kind:'real'},config,points})});
 const handle=backend.open();
 const spec=(id,revision,layout,paletteId)=>({id,revision,points:performancePoints(layout),config:{paletteId},submit(){},clear(){}});
 const a=spec('a',1,wall,'a'),b=spec('b',2,wall,'b');
 handle.configure([a,b]);handle.ingest({pcm:new Uint8Array(4),readEndMs:1,firstFrame:0,epoch:2});
 assert.equal(calls.filter(c=>c[0]==='ingest').length,1);
 assert.equal(active.get('a').performance.config.paletteId,'a');assert.equal(active.get('b').performance.config.paletteId,'b');
 handle.configure([a,spec('b',3,curtain,'b')]);assert.equal(active.get('b').performance.points.length,curtain.points.length);
 assert.deepEqual(calls.filter(c=>c[0]==='remove'),[['remove','b']]);
 handle.configure([a]);assert.equal(active.size,1);handle.reset();handle.close();handle.close();assert.equal(calls.filter(c=>c[0]==='close').length,1);
});
test('refuses to advertise a fixture as a real Music adapter',()=>{
 const backend=createLocalRuntimeBackend({catalogue:[],createRuntime:()=>({diagnostics:()=>({music:{kind:'fixture'}}),close(){}}),createPerformance(){}});
 assert.throws(()=>backend.open(),/real Music/);
});
