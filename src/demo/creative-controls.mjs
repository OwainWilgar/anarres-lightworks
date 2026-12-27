/** Catalogue-driven editor. The host owns eligibility and validation; no creative
 * definitions, palette RGB values or rendering algorithms are duplicated here. */
export function createCreativeEditor(container,backend,{index=0,onChange,onError}){
  const caps=backend.capabilities;
  const $=s=>container.querySelector(s);
  const options=(el,items,value)=>{el.replaceChildren(...items.map(i=>new Option(i.name,i.id)));if(items.some(i=>i.id===value))el.value=value;};
  const choice=(name,items,value,parent)=>{const l=document.createElement('label'),s=document.createElement('select');l.append(name,s);parent.append(l);options(s,items.map(i=>typeof i==='string'?{id:i,name:i}:i),value);return s;};
  const range=(name,min,max,value,step,parent)=>{const l=document.createElement('label'),s=document.createElement('input'),o=document.createElement('output');s.type='range';Object.assign(s,{min,max,value,step});o.textContent=value;s.oninput=()=>o.textContent=s.value;l.append(name,o,s);parent.append(l);return s;};
  const checkbox=(name,value,parent)=>{const l=document.createElement('label'),s=document.createElement('input');s.type='checkbox';s.checked=value;l.className='feature';l.append(s,name);parent.append(l);return s;};
  container.innerHTML='<label>Repertoire<select class="source-kind"><option value="music">Music</option><option value="ambient">Ambient</option><option value="gallery">Raw effects</option></select></label><label class="composition-label">Composition<select class="composition"></select></label><label class="palette-label">Palette<select class="palette"></select></label><label class="mode-label">Performance intelligence<select class="intelligence"></select></label><details class="creative-details"><summary>Creative controls</summary><div class="creative-fields"></div></details><p class="composition-description"></p><div class="swatches" aria-label="Palette preview"></div>';
  const source=$('.source-kind'),composition=$('.composition'),palette=$('.palette'),mode=$('.intelligence'),fields=$('.creative-fields');
  let selection,entry,byId=[],treatment=()=>({kind:'interwoven'}),colour=()=>({kind:'composition'}),getAdvanced=()=>({}),ticket=0,paletteRequest=0,dead=false;
  const priority=['Classic Ensemble','Classic Expressive','Expressive','Expressive Flow','Expressive Director','Atmospheric Director','Structural Director','Lyrical','Filigree'];
  const musicOrder=(a,b)=>{const rank=x=>{const i=priority.indexOf(x.name);return i<0?priority.length:i;};return rank(a)-rank(b);};
  function swatches(){
    const p=byId.find(x=>x.id===palette.value);
    const el=$('.swatches');el.replaceChildren();
    for(const pigment of p?.pigments??[]){const dot=document.createElement('span');dot.style.background=pigment.hex;dot.title=pigment.role+' · device RGB (preview only)';el.append(dot);}
  }
  function makeConfig(){
    if(source.value==='gallery')return {gallery:{effectId:composition.value,...getAdvanced()}};
    return {selection:{source:source.value,compositionId:entry.id,...(source.value==='music'?{intelligence:mode.value}:{}),colour:colour(),treatment:treatment(),...getAdvanced()}};
  }
  async function commit(){
    const t=++ticket;
    try{
      const config=makeConfig();
      if(config.selection)await backend.validateSelection(config.selection);
      if(dead||t!==ticket)return;
      selection=config;onError(null);onChange(config);
    }catch(e){if(!dead&&t===ticket)onError(new Error('Selection not applied: '+e.message+' — choose a compatible colour or control.'));}
  }
  function rebuild(initial=false){
    ++ticket;++paletteRequest;
    fields.replaceChildren();byId=[];swatches();
    const raw=source.value==='gallery';
    const list=raw?caps.gallery.filter(e=>e.standalone):caps[source.value];
    if(!list?.length)throw Error('No available repertoire for this source');
    const defaultId=initial&&index?list.find(e=>e.name==='Expressive')?.id:caps.defaults[source.value]?.compositionId;
    options(composition,[...list].sort(source.value==='music'?musicOrder:()=>0),composition.value||defaultId);
    if(initial&&defaultId)composition.value=defaultId;
    entry=list.find(e=>e.id===composition.value);
    $('.composition-label').firstChild.textContent=raw?'Effect':'Composition';
    $('.composition-description').textContent=entry.description??'';
    $('.palette-label').hidden=raw;$('.mode-label').hidden=source.value!=='music';
    if(raw){
      const brightness=range('Brightness cap',0,100,45,1,fields),speed=range('Speed',.1,2,1,.05,fields),density=range('Density',0,1,.5,.05,fields);
      const color=document.createElement('input'),secondary=document.createElement('input');for(const [l,input,v] of [['Primary RGB',color,'#31d8b6'],['Secondary RGB',secondary,'#6549df']]){const label=document.createElement('label');input.type='color';input.value=v;label.append(l,input);fields.append(label);}
      const white=range('White channel',0,255,0,1,fields);
      getAdvanced=()=>({brightness:+brightness.value,speed:+speed.value,density:+density.value,color:color.value,secondary:secondary.value,white:+white.value});
      treatment=()=>({kind:'interwoven'});colour=()=>({kind:'composition'});
    }else{
      options(mode,entry.intelligence.map(id=>({id,name:id==='enhanced'?'Enhanced':'Classic'})),index?'enhanced':'classic');
      const brightness=range('Output brightness cap',entry.brightnessCapMin,100,55,1,fields);
      const kind=choice('Palette policy',[{id:'composition',name:'Authored'},{id:'locked',name:'Locked palette'},{id:'rotate',name:'Rotate palettes'},...(source.value==='music'?[{id:'directed',name:'Musical palette evolution'}]:[])],'composition',fields);
      const orientation=checkbox('Reverse lead / response',false,fields);
      const rotateGroup=document.createElement('div');rotateGroup.className='control-group';fields.append(rotateGroup);
      const rotateList=document.createElement('select');rotateList.multiple=true;rotateList.size=4;const rotateLabel=document.createElement('label');rotateLabel.append('Rotation palettes (select several)',rotateList);rotateGroup.append(rotateLabel);
      const interval=range('Rotation interval (seconds)',1,120,15,1,rotateGroup),coupling=choice('Rotation coupling',['independent','composition'],'independent',rotateGroup);
      const directedGroup=document.createElement('div');directedGroup.className='control-group';fields.append(directedGroup);
      const arrangement=choice('Musical cast',['solo','voices','evolve'],'evolve',directedGroup),hue=choice('Hue family',['any','warm','red','gold','blue','green','violet'],'any',directedGroup),dwell=range('Minimum dwell (seconds)',3,180,15,1,directedGroup);
      const tk=choice('Colour treatment',entry.treatments,'interwoven',fields);
      const dominant=range('Dominant balance',.55,.98,.75,.01,fields),trigger=choice('Alternate on',['phrase','section','cycle'],'cycle',fields),tdwell=range('Alternation dwell (seconds)',5,120,15,1,fields),transition=choice('Transition',['cut','wipe'],'wipe',fields),role=choice('Monochrome role',['lead','response'],'lead',fields);
      const steering={};for(const [id,min,max,value] of [['energy',-1,1,0],['movement',-1,1,0],['responsiveness',0,1,.7],['variation',0,1,.5]])if(entry[id])steering[id]=range(id[0].toUpperCase()+id.slice(1),min,max,value,.05,fields);
      const params={};for(const p of entry.controls)params[p.id]=range(p.name+(p.unit&&p.unit!=='scalar'?' ('+p.unit+')':''),p.min,p.max,p.default,'any',fields);
      const fast=entry.fastAttacks?checkbox('Fast attack cues',true,fields):null;
      const recipe=entry.recipes.length?choice('Spatial-voices recipe',entry.recipes,entry.defaultRecipeId,fields):null;
      treatment=()=>tk.value==='dominant'?{kind:'dominant',balance:+dominant.value}:tk.value==='alternating'?{kind:'alternating',trigger:trigger.value,dwellMs:+tdwell.value*1000,transition:transition.value}:tk.value==='monochrome'?{kind:'monochrome',role:role.value}:{kind:'interwoven'};
      colour=()=>kind.value==='locked'?{kind:'locked',paletteId:palette.value,...(orientation.checked?{orientation:'reversed'}:{})}:kind.value==='rotate'?{kind:'rotate',paletteIds:[...rotateList.selectedOptions].map(o=>o.value),intervalMs:+interval.value*1000,coupling:coupling.value}:kind.value==='directed'?{kind:'directed',arrangement:arrangement.value,hue:hue.value,minDwellMs:+dwell.value*1000}:{kind:'composition'};
      getAdvanced=()=>({brightness:+brightness.value,...Object.fromEntries(Object.entries(steering).map(([k,v])=>[k,+v.value])),parameters:Object.fromEntries(Object.entries(params).map(([k,v])=>[k,+v.value])),...(fast?{fastAttacks:fast.checked}:{}),...(recipe?{recipeId:recipe.value}:{}),...(source.value==='ambient'?{generator:'drift'}:{})});
      const hide=()=>{orientation.parentElement.hidden=kind.value!=='locked'||!byId.find(p=>p.id===palette.value)?.reversible;if(orientation.parentElement.hidden)orientation.checked=false;rotateGroup.hidden=kind.value!=='rotate';directedGroup.hidden=kind.value!=='directed';dominant.parentElement.hidden=tk.value!=='dominant';for(const el of [trigger,tdwell,transition])el.parentElement.hidden=tk.value!=='alternating';role.parentElement.hidden=tk.value!=='monochrome';tk.parentElement.hidden=entry.treatments.length<2;swatches();};
      const fillPalettes=(items,preferred)=>{byId=items;options(palette,[{id:'',name:'Authored colour'},...items],preferred);options(rotateList,items);for(const o of [...rotateList.options].slice(0,3))o.selected=true;if(kind.value==='locked'&&!palette.value)palette.value=items[0]?.id??'';hide();};
      fillPalettes(entry.palettes,'');
      palette.onchange=()=>{kind.value=palette.value?'locked':'composition';hide();void commit();};
      mode.onchange=()=>void commit();
      kind.onchange=()=>{if(kind.value==='locked'&&!palette.value)palette.value=byId[0]?.id??'';else if(kind.value!=='locked')palette.value='';hide();void commit();};
      tk.onchange=async()=>{const request=++paletteRequest;++ticket;try{const items=await backend.palettesFor(source.value,entry.id,treatment());if(dead||request!==paletteRequest)return;fillPalettes(items,palette.value);await commit();}catch(e){if(!dead&&request===paletteRequest)onError(e);}};
      for(const el of [dominant,trigger,tdwell,transition,role])el.onchange=()=>void commit();
      hide();
    }
    for(const el of fields.querySelectorAll('input,select'))if(!el.onchange)el.onchange=()=>void commit();
  }
  source.onchange=()=>{composition.value='';rebuild();void commit();};
  composition.onchange=()=>{rebuild();void commit();};
  rebuild(true);selection=makeConfig();
  return {get config(){return selection;},get composition(){return composition;},dispose(){dead=true;++ticket;++paletteRequest;}};
}
