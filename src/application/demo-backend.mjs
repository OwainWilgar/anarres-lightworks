import {LiveLightworks} from './live.mjs';
import {ServiceRuntimeClient} from '../../dist/integrations/service.js';
import {defineLayout} from '../outputs/virtual-lighting/layout.mjs';

/** Stage 2G port: its UI owns BrowserAudio, this host owns the bounded service
 * transport. Configuration is latest-wins; the async service restarts when
 * a composition/layout is changed. Never replay PCM across reconfiguration. */
export async function createServiceRuntimeBackend({client=new ServiceRuntimeClient(),delayMs=60}={}){
  const status=await client.status();
  if(!status.available||!status.catalogue.length)throw Error('Real engines unavailable; configure and launch the local service');
  let activeHandle=false;
  return {
    kind:'real',catalogue:status.catalogue,intelligence:['classic','enhanced'],
    provenance:'Local Music and Performance · '+(status.revisions?.music??'revision not attested')+' / '+(status.revisions?.performance??'revision not attested'),
    open({onError=()=>{}}={}){
      if(activeHandle)throw Error('Only one local service session can be open');
      activeHandle=true;
      let desired=null,generation=0,ready=false,closed=false,job=null,last=null,phase='idle',discarded=0;
      const fail=e=>{if(closed)return;ready=false;phase='error';onError(e);};
      const live=new LiveLightworks({client,externalAudio:true,onSnapshot:(snapshot,transport)=>{last={...snapshot.diagnostics,transport};},onError:fail});
      const clear=specs=>{for(const spec of specs??[])try{spec.clear();}catch{/* UI owns its target lifecycle */}};
      async function reconcile(){
        while(!closed){
          const version=generation,specs=desired;
          await live.stop();
          if(closed)return;
          if(version!==generation)continue;
          if(!specs?.length){phase='idle';return;}
          const sessions=specs.map(s=>({id:s.id,...s.config,maxFps:s.maxFps}));
          const bindings=specs.map(s=>({id:s.id,layout:s.layout,target:{
            submit(frame){if(!closed&&version===generation&&ready)s.submit(frame);},
            clear(){if(!closed&&version===generation)s.clear();}
          }}));
          await live.prepare({delayMs,enhancedMusic:false,authorisedPcm:false,sessions},bindings);
          if(closed)return;
          if(version!==generation)continue;
          ready=true;phase='ready';return;
        }
      }
      const schedule=()=>{
        if(job)return;
        job=reconcile().catch(fail).finally(()=>{
          job=null;
          if(closed){void live.dispose().catch(()=>{}).finally(()=>{activeHandle=false;});}
        });
      };
      return {
        configure(specs){
          if(closed)throw Error('Runtime closed');
          if(!Array.isArray(specs)||specs.length>4)throw Error('Choose up to four interpretations');
          const checked=specs.map(s=>{
            const layout=defineLayout(s.layout);
            if(layout.points.length>1000||!Array.isArray(s.points)||s.points.length!==layout.points.length||
              s.points.some((p,i)=>p.x!==layout.points[i].x||p.y!==layout.points[i].y))throw Error('Invalid or mismatched service layout');
            return {...s,layout};
          });
          if(new Set(checked.map(s=>s.id)).size!==checked.length)throw Error('Duplicate session ID');
          if(desired&&desired.length===checked.length&&checked.every(s=>desired.some(old=>old.id===s.id&&old.revision===s.revision)))return;
          clear(desired);ready=false;generation++;desired=checked;phase='preparing';live.fence();schedule();
        },
        ingest(block){if(closed)return;if(ready)live.ingest(block);else discarded++;},
        tick(){/* live service owns ordered 25 ms pump, independent of UI animation */},
        reset(){if(closed)return;live.fence();clear(desired);},
        diagnostics(){return {...last,servicePhase:phase,reconfigurationDrops:discarded};},
        close(){
          if(closed)return;
          closed=true;ready=false;generation++;clear(desired);live.fence();
          if(!job)void live.dispose().catch(()=>{}).finally(()=>{activeHandle=false;});
        }
      };
    }
  };
}
