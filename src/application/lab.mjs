import {LiveLightworks} from './live.mjs';
import {layouts,VirtualLightingRenderer} from '../outputs/virtual-lighting/index.mjs';
import {virtualLightingTarget} from '../../dist/integrations/consolidation.js';
const $=id=>document.getElementById(id);
const controls=['demo','tab','system','microphone','file','play','pause','seek','seekButton','stopSource','stop'];
const enabled=v=>controls.forEach(id=>$(id).disabled=!v);
const msg=s=>$('status').textContent=s;
let intelligence=['classic','enhanced'],catalogue=[],renderers=[],lastSnapshot=null,lastTransport=null,lastDiagnosticsAt=-Infinity;
const live=new LiveLightworks({
  onStatus:s=>{$('audioStatus').textContent=[s.kind,s.phase,s.signal,s.error, s.duration!==null?'Position '+s.position?.toFixed(1)+' / '+s.duration.toFixed(1):null].filter(Boolean).join(' · ');},
  onSnapshot:(s,t)=>{lastSnapshot=s;lastTransport=t;const now=performance.now();if(now-lastDiagnosticsAt>=250){lastDiagnosticsAt=now;$('diagnostics').textContent=JSON.stringify({runtime:s.diagnostics,transport:t},null,2);}},
  onError:e=>{msg('Engine session stopped: '+e.message);enabled(false);$('configuration').disabled=false;}
});
// Local integration evidence; no PCM or engine data is persisted.
window.lightworksLab={live,get snapshot(){return lastSnapshot;},get transport(){return lastTransport;},get renderers(){return renderers;}};
const opts=(id,values)=>$(id).replaceChildren(...values.map(v=>new Option(v,v)));
for(const id of ['A','B'])$('composition'+id).onchange=()=>opts('palette'+id,catalogue.find(c=>c.id===$('composition'+id).value)?.palettes??[]);
opts('layout',layouts.map(l=>l.id));
try{
  const status=await live.status();catalogue=status.catalogue;intelligence=status.capabilities?.intelligence??intelligence;
  if(!status.available)throw Error('Real engines not configured; see README and local server terminal.');
  for(const id of ['A','B']){opts('composition'+id,catalogue.map(c=>c.id));$('composition'+id).onchange();}
  if(catalogue.some(c=>c.id==='classic-ensemble'))$('compositionA').value='classic-ensemble';
  if(catalogue.length>1)$('compositionB').selectedIndex=1;
  $('compositionA').onchange();$('compositionB').onchange();
  $('prepare').disabled=false;msg('Real Music and Performance available. Prepare interpretations, then select audio.');
}catch(e){msg(e.message);}
$('prepare').onclick=async()=>{
  $('configuration').disabled=true;
  try{
    renderers.forEach(r=>r.dispose());renderers=[];
    const layout=layouts.find(l=>l.id===$('layout').value);
    const sessions=['A','B'].map((id,i)=>({id,compositionId:$('composition'+id).value,paletteId:$('palette'+id).value,intelligence:intelligence[i]??'classic',brightness:Number($('brightness').value)}));
    const bindings=sessions.map(s=>{const renderer=new VirtualLightingRenderer($('canvas'+s.id),layout);renderers.push(renderer);
      return {id:s.id,layout,target:virtualLightingTarget(renderer,layout,s.compositionId)};});
    await live.prepare({delayMs:60,enhancedMusic:false,authorisedPcm:false,sessions},bindings);
    enabled(true);msg('Engines ready. Select an audio source. Only capture audio you are authorised to use.');
  }catch(e){msg(e.message);$('configuration').disabled=false;}
};
async function source(spec){try{const ok=await live.startSource(spec);if(ok&&['file','demo'].includes(spec.kind))await live.play();}catch(e){msg(e.message);}}
for(const kind of ['demo','tab','system','microphone'])$(kind).onclick=()=>source({kind});
$('file').onchange=()=>{const file=$('file').files[0];if(file)source({kind:'file',file});$('file').value='';};
$('play').onclick=()=>live.play();$('pause').onclick=()=>live.pause();$('seekButton').onclick=()=>live.seek(Number($('seek').value));
$('stopSource').onclick=()=>live.stopSource();
$('stop').onclick=async()=>{enabled(false);try{await live.stop();msg('Stopped. Prepare a new session to change interpretations.');}catch(e){msg(e.message);}finally{$('configuration').disabled=false;}};
window.addEventListener('pagehide',()=>{live.stopSource();void live.stop();});
