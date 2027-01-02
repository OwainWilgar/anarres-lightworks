import {LiveLightworks} from './live.mjs';
import {ServiceRuntimeClient} from '../../dist/integrations/service.js';
import {defineLayout} from '../outputs/virtual-lighting/layout.mjs';

/** Stage 2G port: its UI owns BrowserAudio, this host owns the bounded service
 * transport. Configuration is latest-wins; changed render sessions are replaced while
 * Music and unchanged sessions remain running. Older hosts may restart. */
export async function createServiceRuntimeBackend({client=new ServiceRuntimeClient(),delayMs=0}={}){
  const status=await client.status();
  if(!status.available||!status.catalogue.length)throw Error('Real engines unavailable; configure and launch the local service');
  let activeHandle=false;
  return {
    kind:'real',catalogue:status.capabilities?.music??status.catalogue,intelligence:status.capabilities?.intelligence??['classic','enhanced'],
    capabilities:status.capabilities, palettesFor:(...args)=>client.palettes(...args), validateSelection:selection=>client.validate(selection),
    controlsFor:id=>status.capabilities?.music.find(e=>e.id===id)?.fastAttacks?[{id:'fastAttacks',label:'Fast attack cues',type:'boolean',default:true}]:[],
    provenance:'Local Music and Performance · '+(status.revisions?.music??'revision not attested')+' / '+(status.revisions?.performance??'revision not attested'),
    open({onError=()=>{},onConfigurationError=onError}={}){
      if(activeHandle)throw Error('Only one local service session can be open');
      activeHandle=true;
      let applied=[],desired=null,generation=0,ready=false,closed=false,job=null,last=null,phase='idle',discarded=0;
      const fail=e=>{if(closed)return;ready=false;phase='error';onError(e);};
      const live=new LiveLightworks({client,externalAudio:true,onSnapshot:(snapshot,transport)=>{last={...snapshot.diagnostics,transport};},onError:fail});
      const clear=specs=>{for(const spec of specs??[])try{spec.clear();}catch{/* UI owns its target lifecycle */}};
      async function reconcile(){
        while(!closed){
          const version=generation,specs=desired;
          if(!specs?.length){await live.stop();applied=[];phase='idle';return;}
          const sessions=specs.map(s=>({id:s.id,revision:s.revision,...s.config,maxFps:s.maxFps}));
          const bindings=specs.map(s=>({id:s.id,revision:s.revision,layout:s.layout,target:{
            submit(frame){if(!closed&&desired?.some(d=>d.id===s.id&&d.revision===s.revision))s.submit(frame);},
            clear(){if(!closed)s.clear();}
          }}));
          const config={delayMs,enhancedMusic:false,authorisedPcm:false,displayOnly:true,sessions};
          try{
            if(live.running&&client.configure)await live.configure(config,bindings);
            else {await live.stop();if(closed)return;await live.prepare(config,bindings.map(b=>client.configure?b:({...b,revision:undefined})));}
          }catch(e){
            if(live.running&&applied.length){if(version!==generation)continue;desired=applied;ready=true;phase='ready';onConfigurationError(e);return;}
            throw e;
          }
          applied=specs;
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
          clear((desired??[]).filter(old=>!checked.some(s=>s.id===old.id&&s.revision===old.revision)));generation++;desired=checked;phase='preparing';if(!client.configure){ready=false;live.fence();}schedule();
        },
        ingest(block){if(closed)return;if(ready)live.ingest(block);else discarded++;},
        tick(){/* live service owns PCM ingress and presentation scheduling, independent of UI animation */},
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
