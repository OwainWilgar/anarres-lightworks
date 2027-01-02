import {SampleWindow} from '../application/metrics.mjs';
import {BrowserAudio,capabilities} from '../audio/index.mjs';
import {DEFAULT_OPTICS,VirtualLightingRenderer,layouts,wall,parseLayout,performancePoints,defineLayout,stripPoints} from '../outputs/virtual-lighting/index.mjs';
import {decodeCapture,diagnosticFrame} from '../../examples/virtual-lighting/fixtures.mjs';
import {primaryMusicChoices} from './music-selector.mjs';
import {createCreativeEditor} from './creative-controls.mjs';
import {frameForLayout,normalizeCatalogue} from './runtime-port.mjs';

const markup=`<main class="shell"><header class="mast"><div class="brand"><span class="mark" aria-hidden="true">${'<i></i>'.repeat(9)}</span><div><h1>Anarres Lightworks</h1><small>Virtual lighting</small></div></div><div class="actions"><button id="experiment" aria-pressed="false">Experiment</button><button id="fullscreen">Fullscreen</button></div></header>
<section class="stage" id="stage" aria-label="Virtual lighting installation"><div class="stage-top"><div><h2 id="layout-name">Twinkly physical wall</h2><small id="layout-count"></small></div><span class="tag" id="provenance"></span></div>
<div class="panels" id="panels"></div><button class="fullscreen-exit" id="exit-fullscreen">Exit fullscreen · Esc</button><span class="fullscreen-label" id="fullscreen-label"></span></section>
<section class="dock" aria-label="Audio and presentation"><div class="audio-block"><button class="primary" id="audio-source">Choose audio</button><button id="play" hidden>Play</button><button id="stop" hidden>Stop</button><div class="audio-text"><strong id="audio-title">No audio connected</strong><span id="audio-status" role="status">Choose a source to listen or capture.</span><label id="seek-label" hidden>Playback position <output id="position"></output><input id="seek" type="range" min="0" step=".1" value="0"></label><div class="signal" aria-hidden="true"><i id="signal"></i></div></div></div><div class="controls"><button id="preview-toggle" aria-pressed="true">Pause preview</button><label>Layout<select id="layout"></select></label><button id="import">Import JSON</button><input hidden type="file" accept=".json,application/json" id="layout-file"></div></section>
<p class="error" role="alert" id="error" hidden></p><section class="experiment" id="experiment-tools" hidden><p>Compare views side by side. Presentation mode changes only the display.</p><details><summary>Runtime diagnostics</summary><pre id="diagnostics"></pre></details></section>
<footer class="footer"><span id="note" class="note"></span><a href="../../examples/native-art/" target="_blank" rel="noopener" id="native-link" hidden>Screen-native artwork gallery</a></footer>
<dialog id="audio-dialog"><div class="dialog-head"><div><h2>Choose your music</h2><p>Audio is analysed locally on this laptop. Nothing is uploaded or recorded.</p></div><button id="close-dialog" aria-label="Close audio chooser">✕</button></div><div class="source-list" id="sources"></div><p id="audio-help">For Spotify Web Player or another permitted browser source, open music in another tab, choose that tab in the browser picker and enable Share tab audio. Start playback there, then return to Lightworks and keep it visible. System audio depends on the browser, operating system and selected surface.</p></dialog><input hidden type="file" accept="audio/*" id="audio-file"></main>`;

export async function mountDemo(root,{backend=null, captureBase=new URL('../../examples/virtual-lighting/',import.meta.url).href, nativeGallery=false, audioFactory=opts=>new BrowserAudio(opts)}={}) {
  if(!root)throw Error('Demo root is required');
  root.innerHTML=markup;
  const $=id=>root.querySelector('#'+id);
  const error=e=>{ if(!root.contains($('error')))return; $('error').hidden=!e;$('error').textContent=e?.message??String(e??''); };
  const isReal=backend?.kind==='real',rich=!!backend?.capabilities;
  const catalogue=primaryMusicChoices(normalizeCatalogue(isReal?backend.catalogue??[]:[]));
  if(isReal&&!catalogue.length)throw Error('Runtime supplied no musical repertoire');
  const strip=defineLayout({version:1,id:'demo-strip',revision:'v1',name:'Linear strip',width:3,height:.3,points:stripPoints(100,{x:0,y:.5},{x:1,y:.5}),provenance:'Illustrative linear strip, not measured geometry'});
  let available=[...layouts,strip],layout=available[0],compare=false,disposed=false,revision=0,raf=0,frameAt=-Infinity,previewTime=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const rafTimes=new SampleWindow();let rafCount=0,previousRaf=null;
  let previewPlaying=!reduced.matches,renderEnabled=!reduced.matches;
  let runtime=null, runtimeFailed=false, sourceAttempt=0, audioState={phase:'idle'}, panes=[], captures=new Map(), last=performance.now(), lastUi=0,lastDiagnosticsUi=-Infinity;
  const listeners=[];
  const listen=(el,type,fn)=>{el.addEventListener(type,fn);listeners.push(()=>el.removeEventListener(type,fn));};
  const option=(n,v)=>new Option(n,v);
  const fill=(el,items,current)=>{el.replaceChildren(...items.map(i=>option(i.name,i.id)));if(items.some(i=>i.id===current))el.value=current;};
  const runtimeError=e=>{if(disposed)return;error(e);const failed=runtime;runtime=null;runtimeFailed=true;try{failed?.close();}finally{audio.stop('runtime-error');for(const p of panes)clear(p);labels();}};
  const clear=p=>{p.renderer.frame=null;p.renderer.pendingTiming=null;p.renderer.schedule();};
  function updateSourceStatus(s) {
    if(disposed)return;audioState=s;
    $('audio-title').textContent=s.kind?(s.kind==='demo'?'Generated demonstration audio':s.kind==='file'?s.label:s.kind==='tab'?'Browser tab':s.kind==='system'?'System audio':'Microphone'):'No audio connected';
    $('audio-status').textContent=s.error??({idle:'Choose a source to listen or capture.',requesting:'Waiting for browser permission…',running:'Audio connected',paused:'Ready to play',ended:'Audio ended or sharing stopped',muted:'Capture muted',buffering:'Buffering audio…',suspended:'Audio context suspended; resume or restart.'}[s.phase]??s.phase);
    $('stop').hidden=s.phase==='idle'||s.phase==='ended'||s.phase==='error';
    $('play').hidden=s.phase!=='suspended'&&(!['demo','file'].includes(s.kind)||!['paused','running','buffering','ended'].includes(s.phase));
    $('play').textContent=s.phase==='suspended'?'Resume audio':s.phase==='running'?'Pause':'Play';
    $('seek-label').hidden=!Number.isFinite(s.duration);
    if(Number.isFinite(s.duration)){$('seek').max=s.duration;if(document.activeElement!==$('seek'))$('seek').value=s.position??0;$('position').textContent=Math.round(s.position??0)+' / '+Math.round(s.duration)+' s';}
    if(s.error)error(s.error);
  }
  const audio=audioFactory({onStatus:updateSourceStatus,onDiscontinuity:()=>{try{runtime?.reset();}catch(e){runtimeError(e);}if(isReal)panes.forEach(clear);},onPcm:block=>{try{runtime?.ingest(block);}catch(e){runtimeError(e);}}});
  async function startAudio(spec) {
    const attempt=++sourceAttempt;error(null);
    if(isReal&&!runtime){configure();if(!runtime)return;}
    try {
      const started=await audio.start(spec);
      if(started&&!disposed&&attempt===sourceAttempt&&['demo','file'].includes(spec.kind))await audio.play();
    }catch(e){error(e);}
  }
  function updateLayoutOptions(){fill($('layout'),available,layout.id);}
  function wallSelected(){return layout===wall;}
  const previewOptions=()=>[...(wallSelected()?['colour-tides','aurora'].filter(id=>captures.has(id)).map(id=>({id,name:id==='aurora'?'Aurora · capture':'Colour tides · capture'})):[]),{id:'wave',name:'Diagnostic wave'},{id:'channels',name:'RGBW channel check'},{id:'index',name:'Emitter index check'}];
  function updatePalette(p,preferred) {
    const entry=catalogue.find(c=>c.id===p.composition.value);
    fill(p.palette,entry?.palettes??[],preferred);p.palette.disabled=!isReal;
  }
  // Optional repertoire capability descriptors. Stage 1 does not advertise
  // individual expressive toggles, so none are invented in the standalone UI.
  function updateFeatures(p) {
    p.features.clear();p.featureBox.replaceChildren();
    for(const descriptor of backend.controlsFor?.(p.composition.value)??[]){
      if(descriptor.type!=='boolean'||typeof descriptor.id!=='string'||p.features.has(descriptor.id))continue;
      const label=document.createElement('label'),input=document.createElement('input');
      label.className='feature';input.type='checkbox';input.checked=descriptor.default===true;
      label.append(input,document.createTextNode(descriptor.label??descriptor.id));p.featureBox.append(label);
      p.features.set(descriptor.id,input);input.onchange=()=>changed(p);
    }
  }
  function makePane(i) {
    const node=document.createElement('article');node.className='panel';
    node.innerHTML=`<header class="panel-head"><strong>${i?'Interpretation B':'Interpretation A'}</strong><span class="panel-type"></span></header><div class="canvas-wrap"><canvas role="img" aria-label="Ordered virtual lighting emitters"></canvas></div><div class="panel-config"><label>${isReal?'Composition':'Preview source'}<select class="composition"></select></label><label class="palette-label">Palette<select class="palette"></select></label><label class="mode-label">Interpretation<select class="intelligence"></select></label><label>Presentation<select class="presentation"><option value="perceptual">Perceptual</option><option value="technical">Technical</option></select></label><label class="advanced">Brightness <output>100%</output><input class="brightness" type="range" min="1" max="100" value="100"></label><label class="advanced">Energy<input class="energy" type="range" min="-1" max="1" step=".1" value="0"></label><label class="advanced">Movement<input class="movement" type="range" min="-1" max="1" step=".1" value="0"></label><div class="feature-controls advanced"></div></div>`;
    $('panels').append(node);
    const q=s=>node.querySelector(s), p={id:'panel-'+i,node,renderer:new VirtualLightingRenderer(q('canvas'),layout,{maxDpr:1.5}),composition:q('.composition'),palette:q('.palette'),mode:q('.intelligence'),presentation:q('.presentation'),brightness:q('.brightness'),energy:q('.energy'),movement:q('.movement'),type:q('.panel-type'),head:q('.panel-head'),featureBox:q('.feature-controls'),features:new Map(),revision:++revision,previewKey:null};
    if(rich){
      const config=q('.panel-config');config.replaceChildren();
      p.editor=createCreativeEditor(config,backend,{index:i,onChange:()=>changed(p),onError:error});
      p.composition=p.editor.composition;
      const presentation=document.createElement('label');presentation.append('Presentation',p.presentation);config.append(presentation);
      const layoutLabel=document.createElement('label'),layoutSelect=document.createElement('select');
      layoutLabel.append('Interpretation layout',layoutSelect);config.append(layoutLabel);p.layoutSelect=layoutSelect;
      fill(layoutSelect,available,layout.id);layoutSelect.onchange=()=>{p.layout=available.find(l=>l.id===layoutSelect.value);p.renderer.setLayout(p.layout);changed(p);};
    }else if(isReal){
      fill(p.composition,catalogue,catalogue[i%catalogue.length].id);updatePalette(p);updateFeatures(p);
      fill(p.mode,(backend.intelligence??['classic']).map(id=>({id,name:id==='enhanced'?'Enhanced':'Classic'})),'classic');
    }else{
      fill(p.composition,previewOptions(),i?'aurora':'colour-tides');
      q('.palette-label').hidden=true;q('.mode-label').hidden=true;
      node.querySelectorAll('.advanced').forEach(e=>e.hidden=true);
    }
    const optics=document.createElement('details');optics.className='creative-details';
    const summary=document.createElement('summary');summary.textContent='Optical calibration (display only)';optics.append(summary);
    for(const [key,label,min,max,step] of [['exposure','Exposure',.25,4,.05],['emitterScale','Emitter scale',.5,2,.05],['glow','Local illumination',0,2,.05],['collective','Collective illumination',0,2,.05],['reflection','Surface reflection',0,2,.05],['response','Channel response exponent',.5,2,.05]]){
      const field=document.createElement('label'),input=document.createElement('input'),value=document.createElement('output');
      Object.assign(input,{type:'range',min,max,step,value:DEFAULT_OPTICS[key]});value.textContent=input.value;
      field.append(label,' ',value,input);optics.append(field);input.oninput=()=>{value.textContent=input.value;p.renderer.setOptions({[key]:+input.value});};
    }
    q('.panel-config').append(optics);
    p.presentation.value='perceptual';p.layout=layout;
    p.renderer.setOptions({mode:p.presentation.value});
    p.presentation.onchange=()=>p.renderer.setOptions({mode:p.presentation.value});
    if(!rich){p.composition.onchange=()=>{if(isReal){updatePalette(p);updateFeatures(p);}changed(p);};
    for(const el of [p.palette,p.mode,p.brightness,p.energy,p.movement])el.onchange=()=>changed(p);
    p.brightness.oninput=()=>q('output').textContent=p.brightness.value+'%';}
    return p;
  }
  function changed(p){p.revision=++revision;p.previewKey=null;clear(p);frameAt=-Infinity;labels();configure();}
  function configure(){
    if(!isReal)return;
    try {
      if(!runtime)runtime=backend.open({onError:runtimeError,onConfigurationError:error});
      runtimeFailed=false;
      runtime.configure(panes.map(p=>{
        const mapping=p.layout??layout, rev=p.revision, effect=rich?(p.editor.config.selection?.compositionId??p.editor.config.gallery.effectId):p.composition.value;
        const current=()=>!disposed&&panes.includes(p)&&p.revision===rev&&(p.layout??layout)===mapping;
        return {id:p.id,revision:rev,points:performancePoints(mapping),layout:mapping,
          config:rich?p.editor.config:{compositionId:effect,paletteId:p.palette.value,intelligence:p.mode.value,brightness:+p.brightness.value,energy:+p.energy.value,movement:+p.movement.value,...(p.features.size?{features:Object.fromEntries([...p.features].map(([id,input])=>[id,input.checked]))}:{})},
          maxFps:reduced.matches?12:60,
          submit:f=>{if(current()&&renderEnabled)p.renderer.setFrame(frameForLayout(f,mapping,effect));},clear:()=>{if(current())clear(p);}};
      }));
    labels();
    }catch(e){runtimeError(e);}
  }
  function labels() {
    $('layout-name').textContent=layout.name;
    const dimensions=layout.dimensionUnit==='m'?Math.round(layout.width*100)+' × '+Math.round(layout.height*100)+' cm':layout.width+' × '+layout.height+' nominal units';
    $('layout-count').textContent=layout.points.length+' emitters · '+dimensions;
    $('experiment-tools').querySelector('p').textContent=isReal?'Musical interpretations share one analysis stream. Ambient and raw effects run independently.':'Preview panels share a clock, not a musical analysis.';
    const labels=panes.map(p=>isReal?(runtimeFailed?'Engine unavailable':rich&&p.editor.config.gallery?'Raw ambient effect':rich&&p.editor.config.selection.source==='ambient'?'Ambient composition':'Musical composition'):captures.has(p.composition.value)&&wallSelected()?'Recorded engine output':'Diagnostic fixture');
    panes.forEach((p,i)=>{p.type.textContent=labels[i];p.head.hidden=!compare;});
    const label=isReal?(runtimeFailed?'ENGINE UNAVAILABLE':'LIVE ENGINE'):labels.every(l=>l==='Recorded engine output')?'RECORDED ENGINE OUTPUT':labels.every(l=>l==='Diagnostic fixture')?'DIAGNOSTIC FIXTURE':'MIXED PREVIEW SOURCES';
    $('provenance').textContent=label;$('provenance').classList.toggle('real',isReal&&!runtimeFailed);
    $('fullscreen-label').textContent=label+' · '+layout.name;
    $('note').textContent=isReal?'Classic Music analysis · Performance intelligence is selected per interpretation. Perceptual models emitted and reflected light; Technical shows direct RGBW. '+backend.provenance:
      'Preview only · recorded Performance captures are not music-reactive. Diagnostic fixtures are not compositions. Audio acquisition is independent until a real runtime is connected.';
    $('preview-toggle').textContent=(isReal?renderEnabled:previewPlaying)?(isReal?'Freeze display':'Pause preview'):(isReal?'Resume display':'Play preview');
    $('preview-toggle').setAttribute('aria-pressed',String(isReal?renderEnabled:previewPlaying));
  }
  function setLayout(next) {
    layout=next;
    for(const p of panes){p.layout=layout;p.renderer.setLayout(layout);if(p.layoutSelect)fill(p.layoutSelect,available,layout.id);p.revision=++revision;p.previewKey=null;if(!isReal)fill(p.composition,previewOptions(),p.composition.value);}
    frameAt=-Infinity;labels();configure();
  }
  function setComparison(on){
    compare=on;
    if(on&&panes.length===1)panes.push(makePane(1));
    if(!on&&panes.length>1){const p=panes.pop();p.editor?.dispose();p.renderer.dispose();p.node.remove();}
    $('panels').classList.toggle('compare',on);$('experiment').setAttribute('aria-pressed',String(on));$('experiment-tools').hidden=!on&&!isReal;
    for(const p of panes){p.node.querySelectorAll('.advanced').forEach(e=>e.hidden=!isReal||!on);if(!rich)p.node.querySelector('.mode-label').hidden=!isReal;}
    labels();frameAt=-Infinity;configure();
  }
  function tick(now){
    if(disposed)return;
    rafCount++;if(previousRaf!==null)rafTimes.add(now-previousRaf);previousRaf=now;
    if(isReal){try{runtime?.tick(performance.now());}catch(e){runtimeError(e);}}
    else{
      if(previewPlaying)previewTime+=Math.min(.1,(now-last)/1000);
      if(frameAt===-Infinity||previewPlaying&&now-frameAt>=1000/30){
        frameAt=now;
        for(const p of panes){
          const fn=wallSelected()&&captures.get(p.composition.value);
          const key=p.composition.value+':'+Math.floor(previewTime*(fn?12:30));
          if(key===p.previewKey)continue;
          p.previewKey=key;
          try{p.renderer.setFrame(fn?fn(previewTime):diagnosticFrame(layout,previewTime,p.composition.value));}catch(e){error(e);clear(p);}
        }
      }
    }
    if(now-lastUi>=250){
      lastUi=now;const s=audio.status??audioState;
      $('signal').style.width=Math.min(100,Math.max(0,...(s.peak??[0]))*100)+'%';
      if(s.phase==='running'&&!s.error)$('audio-status').textContent=s.signal==='silent'?'Connected · no audible signal':s.signal==='stalled'?'Audio delivery stalled':s.signal==='waiting'?'Waiting for signal':s.signal==='clipping'?'Connected · clipping':'Audio connected';
      const d=runtime?.diagnostics?.();
      if(isReal&&!runtimeFailed){$('provenance').textContent=d?.servicePhase==='preparing'?'PREPARING…':d?.servicePhase==='ready'?'LOCAL ENGINE READY':'LOCAL ENGINE';$('audio-source').disabled=d?.servicePhase==='preparing'&&!d?.music;}

      for(const session of d?.sessions??[])if(session.lastError)error(session.id+': '+session.lastError);
      if($('diagnostics').parentElement.open&&now-lastDiagnosticsUi>=500){
        lastDiagnosticsUi=now;
        $('diagnostics').textContent=JSON.stringify({audio:{phase:s.phase,signal:s.signal,epoch:s.epoch,blocks:s.blocks,dropped:s.dropped,deliveryLagMs:s.deliveryLagMs,consumerErrors:s.consumerErrors,timing:audio.timings?.()},runtime:d??'No real runtime configured',presentation:{rafCount,intervalMs:rafTimes.summary()},panels:panes.map(p=>({id:p.id,layout:(p.layout??layout).id,points:(p.layout??layout).points.length,paintMs:+p.renderer.lastPaintMs.toFixed(2),timing:p.renderer.diagnostics?.(),gpuMs:p.renderer.lastGpuMs,renderer:p.renderer.backend,opticalError:p.renderer.opticalError,source:p.type.textContent}))},null,2);
      }
    }
    last=now;raf=requestAnimationFrame(tick);
  }
  const sources=[
    ['demo','Generated demo audio','Play the Stage 1 diagnostic loop; no account or file required.'],
    ['tab','Browser tab','Spotify Web Player or other permitted audio in a separate browser tab.'],
    ['file','Local audio file','Select an audio file to play locally.'],
    ['microphone','Microphone','Use a connected microphone. Monitoring is off to avoid feedback.'],
    ['system','System audio','Only where the browser and operating system provide an audio track.']
  ];
  const caps=capabilities();
  for(const [id,name,desc] of sources){
    const button=document.createElement('button');button.type='button';const title=document.createElement('strong');title.textContent=name;const subtitle=document.createElement('span');subtitle.textContent=desc;button.append(title,subtitle);
    const unsupported=!caps.secure||!caps.audioContext||!caps.worklet||(['tab','system'].includes(id)&&!caps.display)||(id==='microphone'&&!caps.microphone);
    button.disabled=unsupported;if(unsupported)subtitle.textContent+=' Unavailable in this browser/context.';
    button.onclick=()=>{$('audio-dialog').close();if(id==='file')$('audio-file').click();else void startAudio({kind:id});};
    $('sources').append(button);
  }
  $('audio-source').onclick=()=>$('audio-dialog').showModal();$('close-dialog').onclick=()=>$('audio-dialog').close();
  $('audio-file').onchange=()=>{const f=$('audio-file').files[0];if(f)void startAudio({kind:'file',file:f});$('audio-file').value='';};
  $('play').onclick=()=>audioState.phase==='suspended'?void audio.resumeContext():audioState.phase==='running'?audio.pause():void audio.play();
  $('seek').onchange=()=>audio.seek(+$('seek').value);
  $('stop').onclick=()=>{sourceAttempt++;audio.stop();error(null);};
  $('experiment').onclick=()=>setComparison(!compare);
  $('fullscreen').onclick=()=>{if(!$('stage').requestFullscreen){error('Fullscreen is unavailable in this browser');return;}$('stage').requestFullscreen().catch(error);};
  $('exit-fullscreen').onclick=()=>document.exitFullscreen().catch(error);
  $('fullscreen').disabled=!document.fullscreenEnabled;
  $('preview-toggle').onclick=()=>{if(isReal){renderEnabled=!renderEnabled;}else previewPlaying=!previewPlaying;labels();};
  $('layout').onchange=()=>setLayout(available.find(l=>l.id===$('layout').value));
  $('import').onclick=()=>$('layout-file').click();
  $('layout-file').onchange=async()=>{try{const f=$('layout-file').files[0];if(!f)return;if(f.size>2_000_000)throw Error('Layout exceeds 2 MB');const l=parseLayout(await f.text());if(disposed)return;if(isReal&&l.points.length>1000)throw Error('Local engine service supports up to 1000 ordered emitters per interpretation');if(available.some(x=>x.id===l.id))throw Error('Layout ID already exists');available.push(l);updateLayoutOptions();$('layout').value=l.id;setLayout(l);error(null);}catch(e){error(e);}finally{$('layout-file').value='';}};
  $('native-link').hidden=!nativeGallery;if(nativeGallery)$('native-link').href=typeof nativeGallery==='string'?nativeGallery:new URL('../../examples/native-art/',import.meta.url).href;
  listen(reduced,'change',()=>{if(reduced.matches){previewPlaying=false;renderEnabled=false;}panes.forEach(p=>p.revision=++revision);configure();labels();});
  listen(document,'visibilitychange',()=>{if(document.hidden){try{runtime?.reset();}catch(e){runtimeError(e);}if(isReal)panes.forEach(clear);}last=performance.now();});
  updateLayoutOptions();panes.push(makePane(0));setComparison(false);updateSourceStatus(audio.status);
  listen(window,'pagehide',dispose);
  if(!isReal){
    // Recorded upstream pixels, not reconstructed or interpolated. Failure is visible.
    await Promise.all(['aurora','colour-tides'].map(async id=>{try{const res=await fetch(captureBase+id+'.json');if(!res.ok)throw Error(id+' capture unavailable');const data=await res.json();captures.set(id,decodeCapture(data));}catch(e){error(e);}}));
    if(!disposed){for(const [i,p] of panes.entries()){fill(p.composition,previewOptions(),i?'aurora':'colour-tides');p.previewKey=null;}labels();}
  }
  if(!disposed)raf=requestAnimationFrame(tick);
  function dispose(){if(disposed)return;disposed=true;sourceAttempt++;cancelAnimationFrame(raf);const active=runtime;runtime=null;try{audio.dispose();}finally{try{active?.close();}finally{panes.forEach(p=>{p.editor?.dispose();p.renderer.dispose();});listeners.forEach(fn=>fn());root.replaceChildren();}}}
  return {dispose};
}

