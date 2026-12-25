import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {createMusicAdapter, createPerformanceAdapter, listCompositions, DiagnosticTarget, LightworksRuntime} from '../dist/index.js';

export const MUSIC_PIN='62f6ca15be0de6d9fad8727a10b80b29b70ab973';
export const PERFORMANCE_PIN='1ee5309705b711c59cf27888cff22c4d9832543e';
/** No imports or private dependencies in the public bundle. Local operator selects
 * the built entrypoints; provenance labels are expectations, not runtime SHA attestations. */
export async function loadEngines(env=process.env) {
  if(!env.LIGHTWORKS_MUSIC_ENTRY || !env.LIGHTWORKS_PERFORMANCE_ENTRY)
    throw Error('Set LIGHTWORKS_MUSIC_ENTRY and LIGHTWORKS_PERFORMANCE_ENTRY to authorised local build entrypoints');
  const [music, rawPerformance]=await Promise.all([
    import(pathToFileURL(resolve(env.LIGHTWORKS_MUSIC_ENTRY)).href),
    import(pathToFileURL(resolve(env.LIGHTWORKS_PERFORMANCE_ENTRY)).href)
  ]);
  const performance=rawPerformance.default?.CreativeCompositionRenderer?rawPerformance.default:rawPerformance;
  if(typeof music.PcmFeatureProducer!=='function' || typeof performance.CreativeCompositionRenderer!=='function')
    throw Error('Incompatible engine entrypoints');
  return {music,performance,musicProvenance:env.LIGHTWORKS_MUSIC_REVISION??'local checkout (revision not attested)',
    performanceProvenance:env.LIGHTWORKS_PERFORMANCE_REVISION??'local checkout (revision not attested)',catalogue:listCompositions(performance)};
}
export function createEngineHarness(engines, config) {
  let now=0;
  const music=createMusicAdapter(engines.music,{clock:config.clock??(()=>now),bytes:bytes=>Buffer.from(bytes),strategy:config.strategy,
    enhanced:config.enhancedMusic===true,authorisedPcm:config.authorisedPcm===true,provenance:engines.musicProvenance});
  const runtime=new LightworksRuntime(music,{delayMs:config.delayMs??60});
  const targets=new Map();
  // Disposable, normalised geometry for integration tests only. Not a layout subsystem.
  const points=Array.from({length:32},(_,i)=>({x:(i%8)/7,y:Math.floor(i/8)/3}));
  try{
    if(!Array.isArray(config.sessions)||!config.sessions.length||config.sessions.length>4) throw Error('Choose 1–4 sessions');
    for(const spec of config.sessions){
      const target=new DiagnosticTarget();
      runtime.addSession({id:spec.id,performance:createPerformanceAdapter(engines.performance,spec,points,engines.performanceProvenance),target,maxFps:30});
      targets.set(spec.id,target);
    }
  }catch(e){runtime.close();throw e;}
  return {
    ingest(bytes,readEndMs,receivedAt,streamId='harness',firstFrame){now=receivedAt;runtime.ingest({bytes,readEndMs,streamId,firstFrame},now);},
    tick(at){now=at;runtime.tick(now);return this.snapshot();},
    snapshot(){return {diagnostics:runtime.diagnostics(),outputs:[...targets.values()].map(t=>t.summary()),frames:[...targets.values()].map(t=>t.frame)};},
    reset(){runtime.reset();},close(){runtime.close();}
  };
}
