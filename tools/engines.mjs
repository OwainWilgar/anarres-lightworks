import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {defineLayout,performancePoints} from '../src/outputs/virtual-lighting/layout.mjs';
import {createMusicAdapter, DiagnosticTarget, LightworksRuntime} from '../dist/index.js';
import {createRepertoire,PERFORMANCE_REVISIONS} from '../dist/repertoire/index.js';

export const MUSIC_PIN='bd381e785d1e3420a0ef809f843bcc0748c9ffa1';
export const PERFORMANCE_PIN=PERFORMANCE_REVISIONS.authoritative;
export async function loadEngines(env=process.env) {
  const file=resolve(env.LIGHTWORKS_CONFIG??'lightworks.local.json');
  let local={};
  try{local=JSON.parse(await readFile(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw Error('Invalid local engine configuration: '+e.message);}
  env={LIGHTWORKS_MUSIC_ENTRY:local.musicEntry,LIGHTWORKS_PERFORMANCE_ENTRY:local.performanceEntry,
    LIGHTWORKS_MUSIC_REVISION:local.musicRevision,LIGHTWORKS_PERFORMANCE_REVISION:local.performanceRevision,...env};
  if(!env.LIGHTWORKS_MUSIC_ENTRY || !env.LIGHTWORKS_PERFORMANCE_ENTRY)
    throw Error('Configure musicEntry and performanceEntry in lightworks.local.json (see README)');
  const [music, rawPerformance]=await Promise.all([
    import(pathToFileURL(resolve(env.LIGHTWORKS_MUSIC_ENTRY)).href),
    import(pathToFileURL(resolve(env.LIGHTWORKS_PERFORMANCE_ENTRY)).href)
  ]);
  const performance=rawPerformance.default?.CreativeCompositionRenderer?rawPerformance.default:rawPerformance;
  if(typeof music.PcmFeatureProducer!=='function')throw Error('Incompatible Music entrypoint');
  const musicProvenance=env.LIGHTWORKS_MUSIC_REVISION??MUSIC_PIN;
  if(musicProvenance!==MUSIC_PIN)throw Error('Unreviewed Music revision');
  const performanceProvenance=env.LIGHTWORKS_PERFORMANCE_REVISION??PERFORMANCE_PIN;
  const repertoire=createRepertoire(performance,performanceProvenance);
  const catalogue=repertoire.demoCatalogue();
  const describe=source=>repertoire.list(source).filter(e=>e.available).map(e=>({...e,palettes:repertoire.lockedPalettesFor(source,e.id)}));
  return {music,performance,repertoire,musicProvenance,performanceProvenance,catalogue:catalogue.map(e=>({...e,palettes:e.palettes.map(p=>p.id)})),
    capabilities:{music:catalogue,ambient:describe('ambient'),gallery:repertoire.galleryEffects(),defaults:{music:repertoire.defaultSelection('music'),ambient:repertoire.defaultSelection('ambient')},
      intelligence:performanceProvenance!==PERFORMANCE_REVISIONS.ambientRefinement?['classic','enhanced']:['classic']}};
}
export function createEngineHarness(engines, config) {
  const {repertoire}=engines;
  if(config.delayMs!==undefined&&(!Number.isFinite(config.delayMs)||config.delayMs<0||config.delayMs>=250))throw Error('Invalid presentation delay');
  let now=0;
  let cpuAt=performance.now(),cpu=process.cpuUsage();
  const resources=()=>{const at=performance.now(),delta=process.cpuUsage(cpu),elapsed=at-cpuAt;cpuAt=at;cpu=process.cpuUsage();const usage=process.memoryUsage();return {rssBytes:usage.rss,heapUsedBytes:usage.heapUsed,heapTotalBytes:usage.heapTotal,arrayBuffersBytes:usage.arrayBuffers,cpuPercent:elapsed>0?(delta.user+delta.system)/10/elapsed:null};};
  const music=createMusicAdapter(engines.music,{clock:config.clock??(()=>now),bytes:bytes=>Buffer.from(bytes.buffer,bytes.byteOffset,bytes.byteLength),strategy:config.strategy,lowEnd:config.lowEnd!==false,
    enhanced:config.enhancedMusic===true,authorisedPcm:config.authorisedPcm===true,provenance:engines.musicProvenance});
  const runtime=new LightworksRuntime(music,{delayMs:config.delayMs??0});
  const sessions=new Map();
  const points=Array.from({length:32},(_,i)=>({x:(i%8)/7,y:Math.floor(i/8)/3}));
  function prepare(spec){
    if(typeof spec.id!=='string'||!spec.id||spec.id.length>100)throw Error('Invalid interpretation ID');
    const maxFps=spec.maxFps??30;
    if(!Number.isFinite(maxFps)||maxFps<=0||maxFps>60)throw Error('Invalid service interpretation FPS (maximum 60)');
    const layout=spec.layout===undefined?null:defineLayout(spec.layout);
    if(layout&&layout.points.length>1000)throw Error('Local service supports up to 1000 points per session');
    const geometry=layout?performancePoints(layout):points;
    const target=new DiagnosticTarget(config.realtime===true&&config.displayOnly===true);
    let adapter,ambient;
    if(spec.gallery)ambient=repertoire.createGallerySession(spec.gallery,geometry);
    else {
      const {id,layout,maxFps,revision,selection,...legacy}=spec;
      const selected=selection??repertoire.fromDemoConfig(legacy);
      if(selected.source==='ambient')ambient=repertoire.createAmbientSession(selected,geometry);
      else adapter=repertoire.createMusicSession(selected,geometry);
    }
    return {spec,target,adapter,ambient,maxFps,mapping:layout?{id:layout.id,revision:layout.revision}:undefined,frames:0,next:-Infinity,recent:[],error:null};
  }
  function configure(specs){
    if(!Array.isArray(specs)||!specs.length||specs.length>4||new Set(specs.map(s=>s.id)).size!==specs.length)throw Error('Choose 1–4 unique sessions');
    // Validate and construct every changed session before touching running ones.
    const next=new Map(specs.map(spec=>{
      const old=sessions.get(spec.id);
      return [spec.id,old&&JSON.stringify(old.spec)===JSON.stringify(spec)?old:prepare(spec)];
    }));
    for(const [id,old] of sessions)if(next.get(id)!==old){if(old.adapter)runtime.removeSession(id);old.target.clear();}
    for(const [id,s] of next)if(sessions.get(id)!==s&&s.adapter)runtime.addSession({id,performance:s.adapter,target:s.target,maxFps:s.maxFps});
    sessions.clear();for(const [id,s] of next)sessions.set(id,s);
  }
  try{configure(config.sessions);}catch(e){runtime.close();throw e;}
  function paintAmbient(at){
    for(const [id,s] of sessions)if(s.ambient&&!s.error&&at>=s.next){
      const interval=1000/s.maxFps;
      if(!Number.isFinite(s.next))s.next=at;
      s.next+=Math.max(1,Math.floor((at-s.next)/interval)+1)*interval;
      try{
        const frame=s.ambient.paint(at);
        s.target.submit({...frame,sessionId:id,epoch:runtime.epoch,evidenceAt:at,presentationAt:at,submittedAt:at,source:'ambient'});
        s.frames++;s.recent=s.recent.filter(t=>t>=at-1000);s.recent.push(at);
      }catch(e){s.error=e.message;s.target.clear();}
    }
  }
  return {
    configure,
    ingest(bytes,readEndMs,receivedAt,streamId='harness',firstFrame){now=receivedAt;runtime.ingest({bytes,readEndMs,streamId,firstFrame},now);},
    advance(at){now=at;runtime.tick(now);paintAmbient(now);},
    tick(at){this.advance(at);return this.snapshot();},
    diagnostics(includeTimings=true){const diagnostics=runtime.diagnostics(includeTimings);return {...diagnostics,sessions:[...diagnostics.sessions,...[...sessions].filter(([,s])=>s.ambient).map(([id,s])=>({id,source:'ambient',frames:s.frames,fps:s.recent.filter(t=>t>=now-1000).length,errors:s.error?1:0,lastError:s.error,cleared:!s.target.frame}))],resources:resources()};},
    frameKey(){return JSON.stringify([...sessions.values()].map(s=>[s.spec.id,s.spec.revision,s.target.sequence,!!s.target.frame]));},
    frames(){return [...sessions.values()].map(s=>{const f=s.target.frame;if(!f)return null;const payload=config.displayOnly===true?{sessionId:f.sessionId,epoch:f.epoch,pixels:f.pixels,evidenceAt:f.evidenceAt,presentationAt:f.presentationAt,submittedAt:f.submittedAt,sequence:s.target.sequence,source:f.source,metadata:{compositionId:f.metadata?.compositionId,paletteId:f.metadata?.paletteId,recipeId:f.metadata?.recipeId}}:f;return {...payload,mapping:s.mapping,revision:s.spec.revision};});},
    snapshot(){return {diagnostics:this.diagnostics(false),outputs:[...sessions.values()].map(s=>s.target.summary(config.compactOutputSummaries!==true)),frames:this.frames()};},
    reset(){runtime.reset();for(const s of sessions.values())if(s.ambient){s.ambient.reset();s.target.clear();s.next=-Infinity;s.error=null;s.recent=[];}},
    close(){runtime.close();for(const s of sessions.values())s.target.clear();sessions.clear();}
  };
}
