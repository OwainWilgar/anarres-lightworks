import {createNativeArtRenderer,repertoire,screenPalettes} from '../../src/outputs/native-art/index.mjs';
import {FIXTURES,DURATION,galleryFixtureAt} from '../../src/outputs/native-art/fixtures.mjs';
import {createReplay} from '../../src/outputs/native-art/replay.mjs';
const $=id=>document.getElementById(id),primary=$('primary'), secondary=$('secondary');
let main,comparison,fixture=FIXTURES.at(-1),replay=null,look='tide',pos=4100,playing=false,anchor=0,raf=0,lastPaint=-Infinity,dirty=true;
let samples=[],count=0,statAt=performance.now();
const getRange=()=>replay?[replay.start,replay.end]:[0,DURATION];
const frameAt=t=>replay?replay.at(t):{at:t,...galleryFixtureAt(fixture,t)};
const currentTime=()=>playing?Math.min(getRange()[1],performance.now()-anchor):pos;
for(const f of FIXTURES)$('fixture').add(new Option(f.name,f.id));
$('fixture').add(new Option('Engine replay · synthetic features','engine'));
$('fixture').value=fixture.id;
for(const name of Object.keys(screenPalettes))$('palette').add(new Option(name,name));
for(const work of repertoire){
 const b=document.createElement('button'),name=document.createElement('strong'),desc=document.createElement('small');
 name.textContent=work.name;desc.textContent=work.focus;b.append(name,desc);b.dataset.id=work.id;
 b.onclick=()=>choose(work.id);$('works').append(b);$('compare').add(new Option(work.name,work.id));
}
function choose(id){look=id;const work=repertoire.find(w=>w.id===id);$('title').textContent=work.name;$('description').textContent=work.description;for(const b of $('works').children)b.setAttribute('aria-pressed',String(b.dataset.id===look));invalidate();}
function invalidate(){dirty=true;if(!raf)raf=requestAnimationFrame(tick);}
function setPlaying(on){pos=currentTime();playing=on;if(on){if(pos>=getRange()[1])pos=getRange()[0];anchor=performance.now()-pos;}$('play').textContent=on?'Pause':'Play';invalidate();}
function setPosition(t){pos=t;if(playing)anchor=performance.now()-t;invalidate();}
function setRange(){const [start,end]=getRange();$('seek').min=start;$('seek').max=end;setPosition(start===0&&!replay?4100:start);}
function size(renderer,canvas){const r=canvas.getBoundingClientRect();return renderer.resize(r.width,r.height,{scale:Number($('quality').value),dpr:devicePixelRatio||1});}
function paint(t){
 const start=performance.now(),data=frameAt(t),palette=screenPalettes[$('palette').value];
 const evolution=$('evolve').checked?(data.score?.passage?.build??0):0;
 // Fixture gallery supplies candidate journeys; replay leaves the actual host palette unchanged.
 const journeys={'Copper / tide':['#f3bd83','#9be2ea','#d0b2ed','#69c2ac'],'Ember / silk':['#ed946c','#ffe0a8','#e9ab88','#ba7194'],'Glacial':['#78d1d7','#d4ecf4','#b9baf0','#648bc1'],'Orchard':['#e6b76c','#d0e8a2','#f3b698','#62aa86']};
 const dest=!replay&&$('evolve').checked?journeys[$('palette').value]??palette:palette;
 const options={look,palette,paletteDestination:dest,evolution,brightness:Number($('brightness').value),roomRole:$('role').value};
 const [w,h]=size(main,primary);main.render(data,options);
 if($('compare').value){secondary.hidden=false;comparison??=createNativeArtRenderer(secondary);size(comparison,secondary);comparison.render(data,{...options,look:$('compare').value});}
 $('seek').value=t;$('time').value=(t/1000).toFixed(2)+' s';
 $('voices').textContent=data.score?.quiet?'Rest':data.score?.voices?.lead?'Musical lead: '+data.score.voices.lead:'No current evidence';
 samples.push(performance.now()-start);if(samples.length>120)samples.shift();count++;
 if(performance.now()-statAt>750||!playing){const sorted=[...samples].sort((a,b)=>a-b);$('stats').textContent=w+' × '+h+' · CPU submit p90 '+(sorted[Math.floor(sorted.length*.9)]??0).toFixed(1)+' ms'+(playing?' · '+Math.round(count*1000/Math.max(1,performance.now()-statAt))+' fps':' · paused');statAt=performance.now();count=0;}
}
function tick(now){raf=0;if(!main)return;
 if(dirty||playing&&now-lastPaint>=1000/Number($('fps').value)-1){
  const t=currentTime();dirty=false;lastPaint=now;
  try{paint(t);$('error').textContent='';}catch(e){$('error').textContent=e.message;setPlaying(false);cancelAnimationFrame(raf);raf=0;return;}
  if(playing&&t>=getRange()[1]){pos=t;setPlaying(false);}
 }
 if(playing&&!raf)raf=requestAnimationFrame(tick);
}
$('play').onclick=()=>setPlaying(!playing);$('seek').oninput=()=>setPosition(Number($('seek').value));
$('fixture').onchange=async()=>{setPlaying(false);const id=$('fixture').value;if(id==='engine'){try{const r=await fetch('engine-replay.json');if(!r.ok)throw Error('Engine replay unavailable');const candidate=createReplay(await r.json());if($('fixture').value!==id)return;replay=candidate;$('source').textContent='Actual Performance score · synthetic features';setRange();}catch(e){$('error').textContent=e.message;$('fixture').value=fixture.id;}return;}replay=null;fixture=FIXTURES.find(f=>f.id===id);$('source').textContent='Deterministic score fixture';setRange();};
$('file').onchange=async()=>{let file=$('file').files[0];if(!file)return;try{if(file.size>20_000_000)throw Error('Replay must be under 20 MB');const candidate=createReplay(JSON.parse(await file.text()));setPlaying(false);replay=candidate;$('source').textContent='Imported score replay · '+file.name;setRange();}catch(e){$('error').textContent=e.message;}finally{$('file').value='';}};
for(const id of ['palette','brightness','quality','fps','role','evolve'])$(id).oninput=invalidate;
$('compare').onchange=()=>{secondary.hidden=!$('compare').value;invalidate();};
$('fullscreen').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await $('stage').requestFullscreen();}catch(e){$('error').textContent=e.message;}};
new ResizeObserver(invalidate).observe($('stage'));
document.addEventListener('visibilitychange',()=>{if(document.hidden)setPlaying(false);});
for(const canvas of [primary,secondary]){
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();setPlaying(false);if(canvas===primary)main=null;else comparison=null;$('error').textContent='Graphics context lost; waiting for restore.';});
 canvas.addEventListener('webglcontextrestored',()=>{try{const r=createNativeArtRenderer(canvas);if(canvas===primary)main=r;else comparison=r;invalidate();}catch(e){$('error').textContent=e.message;}});
}
window.addEventListener('pagehide',()=>{setPlaying(false);cancelAnimationFrame(raf);main?.dispose();comparison?.dispose();});
try{main=createNativeArtRenderer(primary);choose(look);}catch(e){$('error').textContent=e.message;choose(look);}
