import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import {defineLayout,performancePoints} from '../src/outputs/virtual-lighting/layout.mjs';
import {createMusicAdapter, createPerformanceAdapter, listCompositions, DiagnosticTarget, LightworksRuntime} from '../dist/index.js';

export const MUSIC_PIN='62f6ca15be0de6d9fad8727a10b80b29b70ab973';
export const PERFORMANCE_PIN='1ee5309705b711c59cf27888cff22c4d9832543e';
/** No imports or private dependencies in the public bundle. Local operator selects
 * the built entrypoints; provenance labels are expectations, not runtime SHA attestations. */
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
  if(typeof music.PcmFeatureProducer!=='function' || typeof performance.CreativeCompositionRenderer!=='function' || typeof performance.SemanticColourResolver!=='function' || typeof performance.eligiblePalettes!=='function')
    throw Error('Incompatible engine entrypoints');
  return {music,performance,musicProvenance:env.LIGHTWORKS_MUSIC_REVISION??'local checkout (revision not attested)',
    performanceProvenance:env.LIGHTWORKS_PERFORMANCE_REVISION??'local checkout (revision not attested)',catalogue:listCompositions(performance)};
}
export function createEngineHarness(engines, config) {
  if(!Array.isArray(config.sessions)||!config.sessions.length||config.sessions.length>4)throw Error('Choose 1–4 sessions');
  if(config.delayMs!==undefined&&(!Number.isFinite(config.delayMs)||config.delayMs<0||config.delayMs>=250))throw Error('Invalid presentation delay');
  let now=0;
  let cpuAt=performance.now(),cpu=process.cpuUsage();
  const resources=()=>{const at=performance.now(),delta=process.cpuUsage(cpu),elapsed=at-cpuAt;cpuAt=at;cpu=process.cpuUsage();return {rssBytes:process.memoryUsage.rss(),cpuPercent:elapsed>0?(delta.user+delta.system)/10/elapsed:null};};
  const music=createMusicAdapter(engines.music,{clock:config.clock??(()=>now),bytes:bytes=>Buffer.from(bytes),strategy:config.strategy,
    enhanced:config.enhancedMusic===true,authorisedPcm:config.authorisedPcm===true,provenance:engines.musicProvenance});
  const runtime=new LightworksRuntime(music,{delayMs:config.delayMs??60});
  const targets=new Map();
  const mappings=new Map();
  // Disposable, normalised geometry for integration tests only. Not a layout subsystem.
  const points=Array.from({length:32},(_,i)=>({x:(i%8)/7,y:Math.floor(i/8)/3}));
  try{
    for(const spec of config.sessions){
      if(spec.maxFps!==undefined&&(!Number.isFinite(spec.maxFps)||spec.maxFps<=0||spec.maxFps>30))throw Error('Invalid service interpretation FPS (maximum 30)');
      const target=new DiagnosticTarget();
      const layout=spec.layout===undefined?null:defineLayout(spec.layout);
      if(layout&&layout.points.length>1000)throw Error('Local service supports up to 1000 points per session');
      const geometry=layout?performancePoints(layout):points;
      if(layout)mappings.set(spec.id,{id:layout.id,revision:layout.revision});
      runtime.addSession({id:spec.id,performance:createPerformanceAdapter(engines.performance,spec,geometry,engines.performanceProvenance),target,maxFps:spec.maxFps??30});
      targets.set(spec.id,target);
    }
  }catch(e){runtime.close();throw e;}
  return {
    ingest(bytes,readEndMs,receivedAt,streamId='harness',firstFrame){now=receivedAt;runtime.ingest({bytes,readEndMs,streamId,firstFrame},now);},
    tick(at){now=at;runtime.tick(now);return this.snapshot();},
    snapshot(){return {diagnostics:{...runtime.diagnostics(),resources:resources()},outputs:[...targets.values()].map(t=>t.summary(config.compactOutputSummaries!==true)),frames:[...targets.entries()].map(([id,t])=>t.frame?{...t.frame,mapping:mappings.get(id)}:null)};},
    reset(){runtime.reset();},close(){runtime.close();}
  };
}
