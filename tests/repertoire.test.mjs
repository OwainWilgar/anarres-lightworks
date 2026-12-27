import test from 'node:test';
import assert from 'node:assert/strict';
import {createRepertoire,PERFORMANCE_REVISIONS} from '../dist/repertoire/index.js';

// Contract double only. It records calls rather than simulating creative behaviour.
const palette=(id)=>({id,name:id,family:'test',white:{mode:'off',maxShare:0},pigments:[]});
const composition=(id,source,engine,parameters={brightness:72})=>({id,name:id,category:'test',status:'featured',sources:[source],engine,parameters,colour:{kind:'roles'}});
const native=composition('classic-ensemble','music',{kind:'native',rendererId:'classic'},{brightness:72,sensitivity:1,sceneMotion:1,sceneSpace:.32});
const voice=composition('voices','music',{kind:'effect',effectId:'performance:voices'},{brightness:70,speed:1,space:.45,intensity:1,treatment:0});
const ambient=composition('northern-current','ambient',{kind:'effect',effectId:'art:veil'},{brightness:68,speed:1});
const study=composition('research','music',{kind:'effect',effectId:'study'});
study.status='research';
const param=(id,min,max,def)=>({id,name:id,min,max,default:def,unit:'scalar'});
function fixture(enhanced=true){
  const cats={compositions:[native,voice,ambient,study],palettes:[palette('a'),palette('b'),palette('historical')],
    effects:[{id:'performance:voices',name:'Voices',rendererId:'performance:voices',kind:'renderer',maturity:'established',sources:['music'],signals:['time'],parameters:[param('brightness',0,100,70),param('speed',.1,2,1),param('space',0,1,.45),param('intensity',0,1.6,1)],colour:{}},
      {id:'art:veil',name:'Veil',rendererId:'art:veil',kind:'renderer',maturity:'established',sources:['ambient'],signals:['time'],parameters:[param('brightness',0,100,68),param('speed',.1,2,1)],colour:{}},
      {id:'study',name:'Study',rendererId:'study',kind:'study',sources:['music'],parameters:[],signals:['time'],colour:{}}]};
  const logs=[],instances=[];
  let engine={
    CREATIVE_CATALOGUE:cats,MUSICAL_CREATIVE_CATALOGUE:cats,
    MUSICAL_REVERSIBLE_PALETTE_IDS:['a'], PERFORMANCE_TREATMENTS:[{id:'r1',name:'Recipe 1',family:'test',index:0},{id:'r2',name:'Recipe 2',family:'test',index:1}],
    EFFECTS:[{id:'solid',name:'Solid',description:'Test',group:'classic'},{id:'reaction-diffusion',name:'Simulation',description:'Test',group:'experimental'}],
    renderEffect(id,points,settings,t){logs.push({id,settings,t,points});return points.map(()=>[0,0,0,0]);},
    eligiblePalettes(c,cat,intent,source,treatment){
      if(c.id==='research'||(source==='ambient'&&treatment?.kind&&treatment.kind!=='interwoven'))return [];
      return cat.palettes.filter(p=>intent.kind==='locked'?intent.paletteId===p.id:
        intent.kind==='rotate'?intent.paletteIds.includes(p.id):p.id!=='historical');
    },
    hasCompositionRenderer:c=>c.id!=='research',hasEffectRenderer:id=>id!=='study',
    validateColourTreatment(t){if(!t||!['interwoven','dominant','alternating','monochrome'].includes(t.kind))throw Error('upstream treatment invalid');},
    validatePerformance(p,cat){logs.push({validated:p});if(!engine.eligiblePalettes(cat.compositions.find(c=>c.id===p.director.compositionId),cat,p.colour,p.source,p.treatment).length)throw Error('upstream invalid performance');},
    validateRenderedFrame(pixels,n){assert.equal(pixels.length,n);},
    CreativeCompositionRenderer:class {
      constructor(mode){this.mode=mode;this.observed=[];this.rendered=[];this.resets=0;instances.push(this);}
      observeMusic(features,context){this.sectionContext=context;return {at:features.at,kind:'phrase',confidence:.9};}
      prepareObservation(observation){this.observed.push(observation);this.expressiveControl={at:observation.at};return this.expressiveControl;}
      render(request,liveAmbient){this.rendered.push({request,liveAmbient});return request.points.map(()=>[0,0,0,0]);}
      reset(){this.resets++;this.observed=[];}
    },
    SemanticColourResolver:class {
      resolve(p,c,cat,at,observation){this.latest={p,c,at,observation};return {paletteId:p.colour.kind==='locked'?p.colour.paletteId:'a'};}
      reset(){}
    },
    ...(enhanced?{interpretAttention(){}}:{})
  };
  const repertoire=createRepertoire(engine,enhanced?PERFORMANCE_REVISIONS.enhanced:PERFORMANCE_REVISIONS.ambientRefinement);
  return {engine,repertoire,logs,instances};
}
const points=[{x:0,y:0},{x:1,y:1}];
const selection={source:'music',compositionId:'classic-ensemble'};
const evidence=(at,sequence,epoch=1,attention)=>({packet:{epoch,sequence,projected:{at,relativeEnergy:.5}},availableAt:at,presentedAt:at+10,intelligence:attention});
const ctx=(e)=>({epoch:e.packet.epoch,evidence:e,presentationAt:e.packet.projected.at+5,now:e.presentedAt,attacks:[{estimatedAt:e.packet.projected.at-2,strength:.8}]});

test('discovers source-specific catalogue, explicit historical palette and genuine recipe capabilities',()=>{
  const {repertoire:r,engine}=fixture();
  const entries=r.list('music');
  assert.equal(entries.length,3);
  assert.deepEqual(entries[0].intelligence,['classic','enhanced']);
  assert.equal(entries[0].movement,false,'Native Classic does not use sceneMotion');
  assert.deepEqual(entries[0].controls.map(p=>p.id),['brightness','sensitivity']);
  assert.equal(entries[0].brightnessCapMin,5);
  assert.equal(entries[0].fastAttacks,true);
  assert.equal(entries[1].defaultRecipeId,'r1');
  assert.deepEqual(entries[1].recipes.map(p=>p.id),['r1','r2']);
  assert.equal(entries[2].available,false);
  assert.equal(r.list('ambient').length,1);
  assert.deepEqual(r.palettesFor('music','classic-ensemble').map(p=>p.id),['a','b']);
  assert.deepEqual(r.lockedPalettesFor('music','classic-ensemble').map(p=>[p.id,p.reversible]),[['a',true],['b',false],['historical',false]]);
  assert.equal(r.effects('music').find(p=>p.id==='study').rendererAvailable,false);
  entries[0].name='mutated';entries[0].palettes[0].name='mutated';
  assert.equal(engine.MUSICAL_CREATIVE_CATALOGUE.compositions[0].name,'classic-ensemble');
  assert.equal(r.list('music')[0].palettes[0].name,'a');
  assert.equal(r.defaultSelection('music').compositionId,'classic-ensemble');
  assert.equal(r.defaultSelection('ambient').source,'ambient');
  assert.deepEqual(r.demoCatalogue().map(e=>e.id),['classic-ensemble','voices']);
  assert.deepEqual(r.controlsFor('classic-ensemble'),[{id:'fastAttacks',label:'Fast attack cues',type:'boolean',default:true}]);
  assert.deepEqual(r.controlsFor('voices'),[]);
  const fromDemo=r.fromDemoConfig({compositionId:'classic-ensemble',paletteId:'a',intelligence:'classic',brightness:55,energy:0,movement:0,features:{fastAttacks:false}});
  assert.equal(fromDemo.movement,undefined);assert.equal(fromDemo.fastAttacks,false);assert.equal(fromDemo.colour.paletteId,'a');
  assert.throws(()=>r.fromDemoConfig({compositionId:'classic-ensemble',brightness:55,movement:1}),/Movement steering/);
  assert.throws(()=>r.fromDemoConfig({compositionId:'voices',brightness:55,features:{fastAttacks:false}}),/Unknown demo feature/);
  assert.deepEqual(r.validateSelection({...selection,colour:{kind:'locked',paletteId:'a'}}).eligiblePaletteIds,['a']);
  assert.throws(()=>r.list('other'),/Unknown source/);
});
test('rejects incompatible revisions, unsupported selections and invalid input before rendering',()=>{
  const {repertoire:r,engine}=fixture();
  assert.throws(()=>createRepertoire(engine,'unknown'),/Unreviewed/);
  assert.throws(()=>createRepertoire(engine,PERFORMANCE_REVISIONS.ambientRefinement),/do not match/);
  for(const [override,pattern] of [
    [{brightness:0},/brightness cap/],[{movement:1},/Movement steering/],
    [{parameters:{sensitivity:0}},/sensitivity/],[{parameters:{sceneMotion:1}},/Unsupported parameter/],
    [{colour:{kind:'locked',paletteId:'missing'}},/invalid performance/],
    [{colour:{kind:'locked',paletteId:'b',orientation:'reversed'}},/cannot be reversed/],
    [{colour:{kind:'rotate',paletteIds:['a','missing'],intervalMs:1000,coupling:'independent'}},/incompatible palette/],
    [{colour:{kind:'rotate',paletteIds:['a'],intervalMs:10,coupling:'independent'}},/rotation interval/],
    [{colour:{kind:'bogus'}},/Unknown colour/],[{colour:null},/Unknown colour/],
    [{colour:{kind:'restricted',hues:[{from:-1,to:300}],minSaturation:0,maxWhiteShare:0}},/hue from/],
    [{intelligence:'other'},/Unsupported intelligence/],[{recipeId:'r1'},/Recipe is unavailable/],
    [{compositionId:'research'},/Composition unavailable/],[{unknown:true},/Unknown selection/],
    [{energy:NaN},/energy/],[{energy:null},/energy/]
  ])assert.throws(()=>r.createMusicSession({...selection,...override},points),pattern);
  assert.throws(()=>r.createMusicSession(selection,[{x:2,y:0}]),/normalized/);
  assert.throws(()=>r.createMusicSession({source:'music',compositionId:'voices',fastAttacks:false},points),/Fast-attack override/);
  assert.throws(()=>r.createAmbientSession({source:'ambient',compositionId:'northern-current',intelligence:'classic'},points),/Ambient has no music/);
  assert.throws(()=>fixture(false).repertoire.createMusicSession({...selection,intelligence:'enhanced'},points),/Unsupported intelligence/);
});
test('real adapter boundary delegates exact evidence, sections, colour, attack switch and independent state',()=>{
  const {repertoire:r,instances}=fixture();
  const config={...selection,intelligence:'enhanced',colour:{kind:'locked',paletteId:'a',orientation:'reversed'},energy:-1,brightness:50,fastAttacks:true,parameters:{sensitivity:.3},responsiveness:0};
  const a=r.createMusicSession(config,points);
  const b=r.createMusicSession({...selection,colour:{kind:'locked',paletteId:'b'},fastAttacks:false},points);
  config.colour.paletteId='b';
  const first=evidence(10,1,1,{audioAt:10,presentedAt:20,epoch:1,sequence:1,attention:{valid:true}});
  const second=evidence(20,2,1,{audioAt:20,presentedAt:500,epoch:1,sequence:2,attention:{future:true}});
  for(const x of [a,b]){x.observe(first);x.observe(second);}
  const fa=a.paint(ctx(second)),fb=b.paint(ctx(second));
  const req=instances[0].rendered[0].request;
  assert.equal(req.performance.colour.paletteId,'a');
  assert.equal(req.composition.id,'classic-ensemble');
  assert.equal(req.composition.parameters.sensitivity,.3);
  assert.equal(req.composition.parameters.brightness,72*.62);
  assert.equal(req.observation.music,second.packet.projected);
  assert.equal(req.observation.section.kind,'phrase');
  assert.equal(req.observation.attentionSnapshot,undefined);
  assert.deepEqual(req.preceding[0].observation.attentionSnapshot,{valid:true});
  assert.deepEqual(req.fastAttacks,[{at:18,strength:.8}]);
  assert.deepEqual(instances[1].rendered[0].request.fastAttacks,[]);
  assert.equal(fa.metadata.paletteId,'a');assert.equal(fb.metadata.paletteId,'b');
  assert.equal(fa.metadata.provenance.revision,PERFORMANCE_REVISIONS.enhanced);
  assert.equal(instances[0].mode,'enhanced');assert.equal(instances[1].mode,'classic');
  assert.throws(()=>a.paint(ctx(first)),/observation mismatch/);
  a.reset();assert.equal(instances[0].resets,1);assert.equal(instances[1].resets,0);
  assert.throws(()=>a.paint(ctx(second)),/observation mismatch/);
  assert.equal(b.paint({...ctx(second),epoch:999}).metadata.paletteId,'b','Runtime generation need not equal producer epoch');
});
test('recipe selection uses actual index separately from composition; energy, movement, variation drive parameters',()=>{
  const {repertoire:r,instances}=fixture();
  const a=r.createMusicSession({source:'music',compositionId:'voices',recipeId:'r2',movement:.5,energy:.5,variation:1},points);
  const e=evidence(10,1);a.observe(e);
  const f=a.paint(ctx(e));const req=instances[0].rendered[0].request;
  assert.equal(req.composition.id,'voices');assert.equal(req.composition.parameters.treatment,1);
  assert.equal(req.composition.parameters.speed,1.325*1.5);
  assert.equal(req.composition.parameters.intensity,1.19);
  assert.equal(f.metadata.recipeId,'r2');
  assert.throws(()=>r.createMusicSession({source:'music',compositionId:'voices',parameters:{treatment:1}},points),/Unsupported parameter/);
});
test('ambient/generated evidence never invents music, raw gallery is separate and cache-backed effect is unavailable',()=>{
  const {repertoire:r,instances,logs}=fixture(false);
  const s=r.createAmbientSession({source:'ambient',compositionId:'northern-current',generator:'static'},points);
  s.paint(100,.1,.2);const render=instances[0].rendered[0];
  assert.equal(render.liveAmbient,true);assert.deepEqual(render.request.observation,{at:100,ambient:{energy:.1,motion:.2,generator:'static'}});
  assert.equal(instances[0].mode,undefined);assert.throws(()=>s.paint(90),/clock regressed/);s.reset();s.paint(0);
  const settings={effectId:'solid',brightness:45,speed:1,density:.5,color:'#123456',secondary:'#654321',white:0};
  const gallery=r.createGallerySession(settings,points);
  gallery.paint(500);gallery.paint(1500);assert.equal(logs.at(-1).t,1);
  assert.equal(logs.at(-1).settings.effect,'solid');
  assert.equal(gallery.paint(1500).metadata.source,'ambient-gallery');
  gallery.reset();gallery.paint(0);assert.equal(logs.at(-1).t,0);
  assert.equal(r.galleryEffects().find(g=>g.id==='reaction-diffusion').standalone,false);
  assert.throws(()=>r.createGallerySession({...settings,effectId:'reaction-diffusion'},points),/unavailable/);
});
