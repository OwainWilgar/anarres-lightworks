// Local, authorised engine builds only. No microphone, hardware or recorded music.
// Usage: node examples/repertoire/audition.mjs <music-entry> <performance-entry> <profile>
// Optional LIGHTWORKS_ENHANCED=1 enables Music's qualified attention worker for A/B.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createRepertoire,PERFORMANCE_REVISIONS} from '../../dist/repertoire/index.js';
import {createMusicAdapter,LightworksRuntime,DiagnosticTarget} from '../../dist/index.js';

const [musicPath,performancePath,profile='enhanced']=process.argv.slice(2);
assert.ok(musicPath&&performancePath&&Object.hasOwn(PERFORMANCE_REVISIONS,profile),'Supply authorised Music and Performance entrypoints and profile');
const repertoire=createRepertoire(await import(pathToFileURL(resolve(performancePath))),PERFORMANCE_REVISIONS[profile]);
const music=await import(pathToFileURL(resolve(musicPath)));
const points=Array.from({length:48},(_,i)=>({x:(i%8)/7,y:Math.floor(i/8)/5}));
function output(frame){
  assert.ok(frame?.pixels);
  assert.equal(frame.pixels.length,points.length);
  assert.ok(frame.pixels.every(p=>p.length===4&&p.every(v=>Number.isInteger(v)&&v>=0&&v<=255)));
  return frame.pixels.flat().some(Boolean);
}
class Target extends DiagnosticTarget {
  lit=false;count=0;palettes=new Set();hashes=new Set();
  submit(frame){
    super.submit(frame);
    this.lit=output(frame)||this.lit;this.count++;
    this.palettes.add(frame.metadata.paletteId);
    this.hashes.add(JSON.stringify(frame.pixels));
  }
}
const counts={music:0,ambient:0,recipes:0,gallery:0,litMusic:0,litAmbient:0,litRecipes:0,litGallery:0};
const results=[];
let now=0,batch=0;
function newRuntime(enhanced=false){
  return new LightworksRuntime(createMusicAdapter(music,{clock:()=>now,bytes:b=>Buffer.from(b),strategy:'fusion',enhanced,
    authorisedPcm:true,provenance:'62f6ca15be0de6d9fad8727a10b80b29b70ab973'}),{delayMs:60});
}
async function runBatch(runtime,selected,hops,waitForWorker=false){
  const targets=selected.map(({id,config})=>{
    const target=new Target();
    runtime.addSession({id,performance:repertoire.createMusicSession(config,points),target,maxFps:30});
    return target;
  });
  let sample=0,seed=123;
  const start=now+50, streamId='batch-'+batch++;
  for(let hop=0;hop<hops;hop++){
    // Deterministic, non-musical broadband excitation; no synthetic Music DTO.
    const bytes=Buffer.alloc(4096);
    for(let i=0;i<1024;i++,sample++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const value=Math.round(((seed/4294967296)*2-1)*(sample%12000<2400?16000:1200));
      bytes.writeInt16LE(value,i*4);bytes.writeInt16LE(value,i*4+2);
    }
    now=start+sample/48;
    runtime.ingest({bytes,readEndMs:now,streamId,firstFrame:sample-1024},now);
    runtime.tick(now);
    if(waitForWorker)await new Promise(r=>setTimeout(r,12));
  }
  const diag=runtime.diagnostics();
  assert.equal(diag.analysisErrors,0);
  assert.equal(diag.invalid,0);
  const frames=targets.map((t,i)=>{
    const {id,config}=selected[i],d=diag.sessions.find(s=>s.id===id);
    assert.equal(d.errors,0,JSON.stringify(d));
    assert.ok(d.frames>Math.min(20,hops/3),JSON.stringify(d));assert.equal(t.count,d.frames);
    const frame=t.frame;
    assert.equal(frame.metadata.compositionId,config.compositionId);
    if(config.recipeId)assert.equal(frame.metadata.recipeId,config.recipeId);
    return {id,frame,frames:d.frames,lit:t.lit,palettes:[...t.palettes],hashes:[...t.hashes]};
  });
  assert.ok(frames.every(f=>f.frame.evidenceAt===frames[0].frame.evidenceAt&&f.frame.presentationAt===frames[0].frame.presentationAt));
  selected.forEach(({id})=>runtime.removeSession(id));
  assert.ok(targets.every(t=>t.frame===null),'Removing each interpretation clears its output');
  return {frames,diag};
}
const mode=profile==='enhanced'?'enhanced':'classic';
const config=(compositionId,extra={})=>({source:'music',compositionId,intelligence:mode,brightness:65,...extra});
const runtime=newRuntime();
try{
  const entries=repertoire.list('music').filter(c=>c.available);
  for(let i=0;i<entries.length;i+=4){
    const selected=entries.slice(i,i+4).map(c=>({id:c.id,config:config(c.id)}));
    const {frames}=await runBatch(runtime,selected,90);
    for(const f of frames){counts.music++;counts.litMusic+=Number(f.lit);results.push({id:f.id,source:'music',frames:f.frames,lit:f.lit,palettes:f.palettes});}
  }
  const base=entries.find(c=>c.recipes.length>0);
  assert.ok(base,'Expected registered spatial-voices composition');
  const recipes=repertoire.recipes();
  for(let i=0;i<recipes.length;i+=4){
    const selected=recipes.slice(i,i+4).map(r=>({id:'recipe-'+r.id,config:config(base.id,{recipeId:r.id})}));
    const {frames}=await runBatch(runtime,selected,45);
    for(const f of frames){counts.recipes++;counts.litRecipes+=Number(f.lit);results.push({id:f.id,source:'music-recipe',frames:f.frames,lit:f.lit});}
  }
}finally{runtime.close();}

for(const c of repertoire.list('ambient').filter(c=>c.available)){
  const s=repertoire.createAmbientSession({source:'ambient',compositionId:c.id,brightness:65},points);
  let lit=false;
  for(const at of [0,100,1000,5000,12000,30000,60000])lit=output(s.paint(at))||lit;
  counts.ambient++;counts.litAmbient+=Number(lit);s.reset();results.push({id:c.id,source:'ambient',lit});
}
for(const e of repertoire.galleryEffects().filter(e=>e.standalone)){
  // Explicit gallery settings, not a new palette or composition.
  const s=repertoire.createGallerySession({effectId:e.id,brightness:45,speed:1,density:.5,color:'#31d8b6',secondary:'#6549df',white:0},points);
  let lit=false;
  for(const at of [0,1000,7000,15000])lit=output(s.paint(at))||lit;
  counts.gallery++;counts.litGallery+=Number(lit);s.reset();results.push({id:e.id,source:'raw-gallery',lit});
}

// Genuine A/B over identical causal input: differing caps, locked palettes,
// orientation, upstream treatments, rotation and the independent attack lane.
const id='classic-ensemble',options=repertoire.lockedPalettesFor('music',id);
const lead=options.find(p=>p.reversible),second=options.find(p=>p.id!==lead?.id&&p.family!==lead?.family);
assert.ok(lead&&second);
const enhancedMusic=process.env.LIGHTWORKS_ENHANCED==='1'&&profile==='enhanced';
const comparisonRuntime=newRuntime(enhancedMusic);
let comparison;
try{
  const selected=[
    {id:'A',config:config(id,{intelligence:'classic',colour:{kind:'locked',paletteId:lead.id},brightness:20,fastAttacks:false})},
    {id:'B',config:config(id,{colour:{kind:'locked',paletteId:second.id},brightness:65,fastAttacks:true,energy:.4})},
    {id:'C',config:config(id,{colour:{kind:'locked',paletteId:lead.id,orientation:'reversed'},treatment:{kind:'dominant',balance:.8}})},
    {id:'D',config:config(id,{colour:{kind:'rotate',paletteIds:[lead.id,second.id],intervalMs:1000,coupling:'independent'},treatment:{kind:'monochrome',role:'lead'}})}
  ];
  const {frames,diag}=await runBatch(comparisonRuntime,selected,160,enhancedMusic);
  const [a,b,c,d]=frames;
  assert.equal(a.frame.metadata.paletteId,lead.id);assert.equal(b.frame.metadata.paletteId,second.id);
  assert.equal(c.frame.metadata.colourPlan.orientation,'reversed');
  assert.equal(d.palettes.length,2,'Independent palette rotation should use both selected casts');
  assert.notDeepEqual(a.hashes,b.hashes,'A/B configurations should produce different pixel histories');
  assert.ok(a.lit&&b.lit&&c.lit&&d.lit);
  if(enhancedMusic)assert.ok(diag.intelligenceFrames>20,'Expected Music-owned sidecars');
  comparison={enhancedMusic,intelligenceFrames:diag.intelligenceFrames,frames:frames.map(f=>({id:f.id,frames:f.frames,lit:f.lit,palettes:f.palettes})),distinctAB:true};
}finally{comparisonRuntime.close();}

const controlRuntime=newRuntime();
let extraControls;
try{
  const directed={kind:'directed',arrangement:'evolve',hue:'any',minDwellMs:3000};
  const restricted={kind:'restricted',hues:[{from:0,to:360}],minSaturation:.65,maxWhiteShare:0};
  const configs=[
    {id:'alternating',config:config('expressive-ensemble',{colour:{kind:'locked',paletteId:lead.id},treatment:{kind:'alternating',trigger:'cycle',dwellMs:5000,transition:'wipe'}})},
    {id:'directed',config:config('gesture-expressive',{colour:directed,movement:.4,variation:.8,parameters:{restraint:.2}})},
    {id:'restricted',config:config('lyrical',{colour:restricted,energy:-.2,parameters:{restraint:.9,speed:.6}})}
  ];
  const {frames}=await runBatch(controlRuntime,configs,330);
  assert.equal(frames[0].frame.metadata.treatment.kind,'alternating');
  assert.equal(frames[0].frame.metadata.treatment.cause,'slow cycle','Expected upstream slow-cycle handoff');
  assert.equal(frames[0].frame.metadata.treatment.dominant,'response');
  for(const i of [1,2]){
    const selected=configs[i].config;
    const allowed=repertoire.palettesFor('music',selected.compositionId,selected.colour).map(p=>p.id);
    assert.ok(frames[i].palettes.every(p=>allowed.includes(p)));
  }
  extraControls=frames.map(f=>({id:f.id,frames:f.frames,lit:f.lit,palettes:f.palettes,treatment:f.frame.metadata.treatment}));
}finally{controlRuntime.close();}

console.log(JSON.stringify({profile,revision:repertoire.revision,counts,comparison,extraControls,results},null,2));
assert.ok(counts.litMusic>0&&counts.litAmbient>0&&counts.litRecipes>0&&counts.litGallery>0);
