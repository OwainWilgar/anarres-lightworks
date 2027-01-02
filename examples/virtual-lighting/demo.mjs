import {VirtualLightingRenderer,layouts,wall as rehearsalWall,parseLayout,inspectFrame} from '../../src/outputs/virtual-lighting/index.mjs';
import {diagnosticFrame,decodeCapture} from './fixtures.mjs';
const $=id=>document.getElementById(id);
let layout=rehearsalWall,playing=!matchMedia('(prefers-reduced-motion: reduce)').matches,t=0,last=performance.now(),lastFrame=-1,selected=null,source='aurora';
const captures=new Map(),available=[...layouts],error=e=>{$('error').textContent=e?.message??String(e);};
const renderers=[new VirtualLightingRenderer($('perceptual'),layout,{onSelect:select}),new VirtualLightingRenderer($('technical'),layout,{mode:'technical',onSelect:select})];
function select(p){selected=p?.index??null;for(const r of renderers){r.selected=selected??-1;r.schedule();}inspect();}
for(const l of available)$('layout').add(new Option(l.name,l.id));
function inspect(){const f=renderers[0].frame;if(!f)return;const m=inspectFrame(f);
  $('lit').textContent=m.lit+' / '+m.count;$('peak').textContent=m.peak+' / 255';$('ms').textContent=renderers[0].lastPaintMs.toFixed(1)+' ms';$('time').textContent=(f.at/1000).toFixed(2)+' s';
  if(selected!==null){const p=layout.points[selected];$('point').textContent='Index '+selected+' · ID '+p.id+' · '+p.group+' · x '+p.x.toFixed(3)+' / y '+p.y.toFixed(3)+' · RGBW ['+f.pixels[selected].join(', ')+']';}
  else $('point').textContent='Select an emitter to inspect its index, position and original RGBW values.';
}
function label(){ $('layout-name').textContent=layout.name;$('provenance').textContent=layout.provenance;$('count').textContent=layout.points.length+' points';
  const wall=layout.id==='wall'&&layout.revision==='v1'&&JSON.stringify(layout.points)===JSON.stringify(rehearsalWall.points);
  for(const op of $('source').options)if(['aurora','colour-tides'].includes(op.value))op.disabled=!wall;
  if(!wall&&['aurora','colour-tides'].includes(source))source='wave';
  $('source').value=source;
  $('source-note').textContent=['aurora','colour-tides'].includes(source)?'Actual upstream renderEffect capture · 12 fps, 6 s loop · no music analysis.':'Illustrative diagnostic pixels only · not a Performance rendering.';
}
function updateLayout(l){layout=l;selected=null;for(const r of renderers)r.setLayout(l);lastFrame=-1;label();render();}
function render(){const fn=captures.get(source);const f=fn?fn(t):diagnosticFrame(layout,t,source);if(!fn&&['aurora','colour-tides'].includes(source))return;
  for(const r of renderers)r.setFrame(f);inspect();
}
function tick(now){if(playing){t+=Math.min(.1,(now-last)/1000);const frame=Math.floor(t*(captures.has(source)?12:30));if(frame!==lastFrame){lastFrame=frame;render();}}last=now;requestAnimationFrame(tick);}
$('layout').onchange=()=>updateLayout(available.find(l=>l.id===$('layout').value));
$('source').onchange=()=>{source=$('source').value;t=0;label();render();};
$('play').onclick=()=>{playing=!playing;$('play').textContent=playing?'Pause playback':'Resume playback';};
$('play').textContent=playing?'Pause playback':'Resume playback';
$('glow').oninput=()=>{const glow=Number($('glow').value);$('glow-value').textContent=Math.round(glow*100)+'%';renderers[0].setOptions({glow});};
for(const key of ['geometry','ids'])$(key).onchange=()=>renderers.forEach(r=>r.setOptions({[key]:$(key).checked}));
$('comparison').onchange=()=>{$('technical-section').hidden=!$('comparison').checked;};
$('fullscreen').onclick=()=>renderers[0].fullscreen().catch(error);
$('import').onchange=async()=>{try{const f=$('import').files[0];if(!f)return;if(f.size>2_000_000)throw Error('Layout exceeds 2 MB');const l=parseLayout(await f.text());if(available.some(x=>x.id===l.id))throw Error('Layout ID already exists; choose a unique ID');available.push(l);$('layout').add(new Option(l.name,l.id));$('layout').value=l.id;updateLayout(l);$('error').textContent='';}catch(e){error(e);}finally{$('import').value='';}};
$('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(layout,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=layout.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
label();
Promise.all(['aurora','colour-tides'].map(async k=>{const response=await fetch('./'+k+'.json');if(!response.ok)throw Error('Capture unavailable: '+k);captures.set(k,decodeCapture(await response.json()));})).catch(e=>{error(e);source='wave';label();}).finally(()=>{render();requestAnimationFrame(tick);});
