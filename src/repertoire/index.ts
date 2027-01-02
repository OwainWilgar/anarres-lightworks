/** Catalogue and session boundary for locally authorised Performance builds.
 * No engine source, authored palettes or compositions are bundled here. */
import type {Frame, PaintContext, PerformanceAdapter, Pixel, Point, PresentedEvidence} from '../contracts/index.js';

export const PERFORMANCE_REVISIONS = {
  authoritative: 'd7ef80e7c70e655d7a89dc68284e318429697112',
  enhanced: '1ee5309705b711c59cf27888cff22c4d9832543e',
  ambientRefinement: 'a401ab9fbfa866befbbcb07b57d5d783fd6d1e2d'
} as const;
export type Source = 'music' | 'ambient';
export type Intelligence = 'classic' | 'enhanced';
export type ColourIntent =
  | {kind:'composition'}
  | {kind:'locked';paletteId:string;orientation?:'normal'|'reversed'}
  | {kind:'restricted';hues:readonly {from:number;to:number}[];minSaturation:number;maxWhiteShare:number}
  | {kind:'rotate';paletteIds:readonly string[];intervalMs:number;coupling:'composition'|'independent'}
  | {kind:'directed';arrangement:'solo'|'voices'|'evolve';hue:'any'|'warm'|'red'|'gold'|'blue'|'green'|'violet';minDwellMs:number};
export type ColourTreatment =
  | {kind:'interwoven'}
  | {kind:'dominant';balance:number}
  | {kind:'alternating';trigger:'phrase'|'section'|'cycle';dwellMs:number;transition:'cut'|'wipe'}
  | {kind:'monochrome';role:'lead'|'response'};
type EngineRef = {kind:'native';rendererId:string}|{kind:'effect';effectId:string}|{kind:'stack';layers:readonly {effectId:string;weight:number;blend:string}[]};
export interface Recipe {id:string;name:string;family:string;index:number}
export interface Parameter {id:string;name:string;min:number;max:number;default:number;unit:string}
export type ColourRole='shadow'|'body'|'lead'|'response'|'rhythm'|'support'|'accent'|'highlight';
export type ColourContract=
  | {kind:'free';minPigments:number;maxPigments:number}
  | {kind:'roles';requiredRoles:readonly ColourRole[];minHueDistance:number}
  | {kind:'curated';paletteIds:readonly string[]}
  | {kind:'signature';paletteId:string};
export interface PigmentFamily {
  id:string;anchorPigmentId:string;stops:readonly string[];interpolation:'adjacent'|'discrete';provenance:'wall-anchors'|'candidate';
}
export interface Palette {
  id:string;name:string;family:string;pigments:readonly {id:string;hex:string;role:ColourRole}[];
  white:{mode:'off'|'limited'|'allowed';maxShare:number};pigmentFamilies?:readonly PigmentFamily[];
  music?:{preferredFor?:readonly string[];prominence?:Partial<Readonly<Record<ColourRole,number>>>};
}
interface Composition {id:string;name:string;category:string;status:string;sources:readonly Source[];engine:EngineRef;parameters:Readonly<Record<string,number>>;colour:ColourContract}
interface Effect {id:string;name:string;rendererId:string;kind:string;maturity:string;sources:readonly Source[];signals:readonly string[];parameters:readonly Parameter[];colour:ColourContract}
interface Catalogue {compositions:readonly Composition[];effects:readonly Effect[];palettes:readonly Palette[]}
interface Section {at:number;kind:'new'|'return'|'phrase';confidence:number}
interface Observation {at:number;presentedAt?:number;attentionAudioAt?:number;attentionInput?:unknown;music?:unknown;attentionSnapshot?:unknown;section?:Section;ambient?:{energy:number;motion:number;generator:'static'|'drift'|'circadian'}}
interface Plan {paletteId:string}
interface Renderer {reset():void;observeMusic(features:unknown,context?:{attentionSnapshot?:unknown}):Section|null;prepareObservation(obs:Observation):unknown;render(request:Record<string,unknown>,liveAmbient?:boolean):readonly Pixel[];readonly expressiveControl:unknown;readonly colourTreatmentTrace?:unknown;readonly gestureDirection?:unknown}
interface BridgeResult {compositionId:string;paletteId:string;cause:string;evidence:readonly string[];colours:string[];pixels:readonly Pixel[];treatment?:unknown}
interface StudioBridge {reset():void;readonly expressiveControl:unknown;render(performance:unknown,frame:Observation,points:readonly Point[],preview:boolean,presentation:{at:number;preceding:readonly Observation[];fastAttacks:readonly unknown[]},liveIntelligence:Intelligence):BridgeResult}
interface Resolver {reset():void;resolve(performance:unknown,composition:Composition,catalogue:Catalogue,at:number,observation:Observation):Plan}
/** Structural ABI; source-specific validation remains upstream's responsibility. */
export interface EngineModule {
  CREATIVE_CATALOGUE:Catalogue;MUSICAL_CREATIVE_CATALOGUE:Catalogue;
  eligiblePalettes(c:Composition,cat:Catalogue,intent:ColourIntent,source:Source,treatment?:ColourTreatment):readonly Palette[];
  hasCompositionRenderer(c:Composition):boolean;hasEffectRenderer(id:string):boolean;
  validatePerformance(p:unknown,cat:Catalogue):void;
  validateColourTreatment(t:unknown):void;
  validateRenderedFrame(pixels:readonly Pixel[],pointCount:number):void;
  CreativeCompositionRenderer:new(mode?:Intelligence)=>Renderer;
  SemanticColourResolver:new(preferences?:Record<string,string[]>)=>Resolver;
  StudioCreativeV2?:new(mode?:Intelligence)=>StudioBridge;
  createCompositionDirector?:(config:unknown)=>{select(performance:unknown,catalogue:Catalogue,observation:Observation):unknown;reset():void};
  MUSICAL_REVERSIBLE_PALETTE_IDS:readonly string[];
  interpretAttention?:unknown;
  LEGACY_ID_MAP?:readonly {compositionId?:string;rendererId:string;description:string}[];
  PERFORMANCE_TREATMENTS:readonly Recipe[];
  EFFECTS?:readonly {id:string;name:string;group:string;description:string}[];
  renderEffect?(effect:string,points:Point[],settings:GallerySettings,timeSeconds:number):readonly Pixel[];
}
export interface GallerySettings {
  effect:string;color:string;secondary:string;white:number;colourStyle:'rich'|'original';
  brightness:number;speed:number;density:number;fps:number;transitionMs:number;
}
export interface GallerySelection {
  effectId:string;brightness:number;speed:number;density:number;
  /** Raw RGB/white controls have effect-dependent meaning; not semantic Palette IDs. */
  color:string;secondary:string;white:number;
}
export interface Provenance {repository:'OwainWilgar/annares-performance';revision:string;verification:'operator-supplied';catalogue:'MUSICAL_CREATIVE_CATALOGUE'|'CREATIVE_CATALOGUE'}
export interface Selection {
  source:Source;compositionId:string;
  intelligence?:Intelligence;
  colour?:ColourIntent;
  treatment?:ColourTreatment;
  /** Authored renderer parameter overrides; treatment index/identity is not editable. */
  parameters?:Readonly<Record<string,number>>;
  /** Select an existing spatial-voices recipe without presenting it as a new Composition. */
  recipeId?:string;
  responsiveness?:number;variation?:number;
  /** Studio's held-composition steering; not Music analysis. */
  energy?:number;movement?:number;brightness?:number;
  /** Optional independent, upstream fast-attack evidence lane (native renderers only). */
  fastAttacks?:boolean;
  /** Ambient generator is not a musical interpretation. */
  generator?:'static'|'drift'|'circadian';
}
/** Current Stage 2E/2G music-only selection shape, translated explicitly. */
export interface DemoConfig {
  compositionId:string;paletteId?:string;intelligence?:Intelligence;brightness:number;
  energy?:number;movement?:number;features?:Readonly<Record<string,boolean>>;
}
export interface Entry {
  id:string;name:string;description:string;family:string;status:string;source:Source;renderer:EngineRef;
  available:boolean;unavailableReason?:string;provenance:Provenance;
  colourContract:ColourContract;palettes:readonly Palette[];controls:readonly Parameter[];
  intelligence:readonly Intelligence[];fastAttacks:boolean;energy:boolean;movement:boolean;
  /** Supported non-interwoven treatments depend on the chosen palette and intent. */
  treatments:readonly ColourTreatment['kind'][];
  brightnessCapMin:number;responsiveness:boolean;variation:boolean;
  defaultRecipeId?:string;recipes:readonly Recipe[];
}
const copy=<T>(value:T):T=>structuredClone(value);
// Core PerformanceRuntime's final output guard is host-coupled, not exported:
// cap each RGBW pixel proportionally, without changing hue/white ratios.
export function limitOutputBrightness(pixels:readonly Pixel[],maxBrightness:number):readonly Pixel[]{
  const ceiling=Math.round(maxBrightness*255/100);
  return pixels.every(p=>p.every(v=>v<=ceiling))?pixels:pixels.map(p=>{
    const peak=Math.max(...p),scale=peak>ceiling?ceiling/peak:1;
    return p.map(v=>Math.round(v*scale)) as unknown as Pixel;
  });
}
const check=(ok:unknown,message:string)=>{if(!ok)throw Error(message)};
const number=(value:number,min:number,max:number,label:string)=>check(typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max,'Invalid '+label);
const control=(id:string,name:string,min:number,max:number,def:number,unit='scalar'):Parameter=>({id,name,min,max,default:def,unit});
const allowedKeys=(value:object,keys:readonly string[],label:string)=>check(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).every(k=>keys.includes(k)), 'Unknown '+label+' field');
const transition={kind:'cut',durationMs:0} as const;
function geometry(points:readonly Point[]) {
  check(points.length>0&&points.length<=16384&&points.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1),'Invalid normalized points');
  return copy(points);
}
function controls(c:Composition,cat:Catalogue):Parameter[]{
  const declared=c.engine.kind==='effect'?cat.effects.find(e=>e.id=== (c.engine as {effectId:string}).effectId)?.parameters??[]:[];
  const options=c.engine.kind==='native'?[control('brightness','Brightness',5,100,72,'percent'),control('sensitivity','Sensitivity',.3,2,1)]:declared;
  return options.filter(p=>p.id!=='treatment'&&c.parameters[p.id]!==undefined).map(p=>({...p,default:c.parameters[p.id]!}));
}
function parts(c:Composition,cat:Catalogue):Effect[]{
  const ids=c.engine.kind==='effect'?[c.engine.effectId]:c.engine.kind==='stack'?c.engine.layers.map(l=>l.effectId):[];
  return cat.effects.filter(e=>ids.includes(e.id));
}
export function createRepertoire(raw:unknown,revision:string){
  check(raw&&typeof raw==='object','Missing Performance module');
  const module=raw as {default?:EngineModule}&EngineModule;
  const engine=module.default?.CREATIVE_CATALOGUE?module.default:module;
  const authoritative=revision===PERFORMANCE_REVISIONS.authoritative;
  check(authoritative||revision===PERFORMANCE_REVISIONS.enhanced||revision===PERFORMANCE_REVISIONS.ambientRefinement,'Unreviewed Performance revision');
  for(const key of ['eligiblePalettes','hasCompositionRenderer','hasEffectRenderer','validatePerformance','validateColourTreatment','validateRenderedFrame','CreativeCompositionRenderer','SemanticColourResolver'] as const)
    check(typeof engine[key]==='function','Incompatible Performance export: '+key);
  for(const cat of [engine.CREATIVE_CATALOGUE,engine.MUSICAL_CREATIVE_CATALOGUE])
    check(cat&&Array.isArray(cat.compositions)&&Array.isArray(cat.effects)&&Array.isArray(cat.palettes),'Missing source catalogues');
  check(Array.isArray(engine.MUSICAL_REVERSIBLE_PALETTE_IDS),'Missing reversible palette inventory');
  check(Array.isArray(engine.PERFORMANCE_TREATMENTS),'Missing spatial-voices recipe inventory');
  const enhanced=authoritative||revision===PERFORMANCE_REVISIONS.enhanced;
  if(authoritative)check(typeof engine.StudioCreativeV2==='function'&&typeof engine.createCompositionDirector==='function','Missing authoritative Studio bridge/director');
  check(enhanced=== (typeof engine.interpretAttention==='function'),'Engine exports do not match selected revision profile');
  const catalogue=(source:Source)=>{
    check(source==='music'||source==='ambient','Unknown source');
    return source==='music'?engine.MUSICAL_CREATIVE_CATALOGUE:engine.CREATIVE_CATALOGUE;
  };
  const provenance=(source:Source):Provenance=>({repository:'OwainWilgar/annares-performance',revision,verification:'operator-supplied',catalogue:source==='music'?'MUSICAL_CREATIVE_CATALOGUE':'CREATIVE_CATALOGUE'});
  function describe(c:Composition,source:Source,cat:Catalogue):Entry {
      const palettes=engine.eligiblePalettes(c,cat,{kind:'composition'},source);
      const available=engine.hasCompositionRenderer(c)&&palettes.length>0&&c.status!=='research';
      const params=controls(c,cat);
      const ids=params.map(p=>p.id);
      const effect=parts(c,cat);
      const treatmentChoices:ColourTreatment[]=[{kind:'interwoven'},{kind:'dominant',balance:.8},
        {kind:'alternating',trigger:'cycle',dwellMs:10000,transition:'cut'},{kind:'monochrome',role:'lead'}];
      const treatments=treatmentChoices.filter(t=>engine.eligiblePalettes(c,cat,
        {kind:'rotate',paletteIds:cat.palettes.map(p=>p.id),intervalMs:10000,coupling:'independent'},source,t).length>0).map(t=>t.kind);
      const recipes=c.engine.kind==='effect'&&c.engine.effectId==='performance:voices'?engine.PERFORMANCE_TREATMENTS:[];
      const defaultRecipeId=recipes.find(r=>r.index===c.parameters.treatment)?.id;
      const authored=engine.LEGACY_ID_MAP?.find(e=>e.compositionId===c.id)?.description;
      return copy({id:c.id,name:c.name,description:authored??(effect.length?effect.map(e=>e.name).join(' / ')+' · '+c.category:c.name+' · '+c.category+' (native renderer)'),
        family:c.category,status:c.status,source,renderer:c.engine,available,
        ...(!available?{unavailableReason:'No compatible live renderer or default palette'}:{}),provenance:provenance(source),colourContract:c.colour,palettes,
        controls:params,intelligence:source==='music'?(enhanced?['classic','enhanced']:['classic']):[],
        fastAttacks:source==='music'&&c.engine.kind==='native',treatments,
        brightnessCapMin:c.engine.kind==='native'?5:0,responsiveness:ids.includes('sensitivity'),variation:ids.includes('speed'),
        recipes,...(defaultRecipeId?{defaultRecipeId}:{}),
        energy:ids.includes('brightness')||ids.includes('intensity'),movement:ids.includes('speed')||authoritative&&c.parameters.sceneMotion!==undefined});
  }
  function list(source:Source):Entry[]{
    const cat=catalogue(source);
    return cat.compositions.filter(c=>c.sources.includes(source)).map(c=>describe(c,source,cat));
  }
  function find(source:Source,id:string){
    check(source==='music'||source==='ambient','Unknown source');
    const cat=catalogue(source);
    const c=cat.compositions.find(c=>c.id===id&&c.sources.includes(source));
    if(!c||!engine.hasCompositionRenderer(c)||c.status==='research')throw Error('Composition unavailable for source: '+id);
    return {cat,c};
  }
  function palettesFor(source:Source,id:string,colour:ColourIntent={kind:'composition'},treatment:ColourTreatment={kind:'interwoven'}){
    const {cat,c}=find(source,id);
    validateColour(colour,source);
    engine.validateColourTreatment(treatment);
    return copy(engine.eligiblePalettes(c,cat,colour,source,treatment));
  }
  /** Explicit locked choices may include older compatible casts excluded from
   * automatic selection. Use the upstream explicit-intent eligibility rules. */
  function lockedPalettesFor(source:Source,id:string,treatment:ColourTreatment={kind:'interwoven'}){
    const {cat}=find(source,id);
    return palettesFor(source,id,{kind:'rotate',paletteIds:cat.palettes.map(p=>p.id),intervalMs:10000,coupling:'independent'},treatment)
      .map(p=>({...p,reversible:source==='music'&&engine.MUSICAL_REVERSIBLE_PALETTE_IDS.includes(p.id)}));
  }
  function validateColour(colour:ColourIntent,source:Source){
    const colourKeys:Record<string,string[]>={composition:['kind'],locked:['kind','paletteId','orientation'],restricted:['kind','hues','minSaturation','maxWhiteShare'],rotate:['kind','paletteIds','intervalMs','coupling'],directed:['kind','arrangement','hue','minDwellMs']};
    check(colour&&Object.hasOwn(colourKeys,colour.kind),'Unknown colour intent');
    allowedKeys(colour,colourKeys[colour.kind]!,'colour intent');
    if(colour.kind==='locked'){
      check(typeof colour.paletteId==='string'&&colour.paletteId.length>0,'Invalid locked palette');
      check(colour.orientation===undefined||colour.orientation==='normal'||colour.orientation==='reversed','Invalid orientation');
      check(colour.orientation!=='reversed'||source==='music'&&engine.MUSICAL_REVERSIBLE_PALETTE_IDS.includes(colour.paletteId),'Palette cannot be reversed');
    }
    if(colour.kind==='rotate'){
      check(Array.isArray(colour.paletteIds)&&colour.paletteIds.length>0&&colour.paletteIds.every(p=>typeof p==='string'&&p.length>0)&&new Set(colour.paletteIds).size===colour.paletteIds.length,'Invalid rotation palettes');
      number(colour.intervalMs,1000,3600000,'rotation interval');
      check(['composition','independent'].includes(colour.coupling),'Invalid palette rotation coupling');
    }
    if(colour.kind==='restricted'){
      check(Array.isArray(colour.hues)&&colour.hues.length>0,'Invalid hue restrictions');
      for(const h of colour.hues){allowedKeys(h,['from','to'],'hue range');number(h.from,0,360,'hue from');number(h.to,0,360,'hue to');}
      number(colour.minSaturation,0,1,'minimum saturation');number(colour.maxWhiteShare,0,1,'maximum white share');
    }
    if(colour.kind==='directed'){
      check(source==='music','Directed casting requires music evidence');
      check(['solo','voices','evolve'].includes(colour.arrangement)&&['any','warm','red','gold','blue','green','violet'].includes(colour.hue),'Invalid directed cast');
      number(colour.minDwellMs,3000,180000,'directed dwell');
    }
  }
  function resolveSelection(input:Selection){
    const selection=copy(input);
    allowedKeys(selection,['source','compositionId','intelligence','colour','treatment','parameters','energy','movement','brightness','fastAttacks','generator','recipeId','responsiveness','variation'],'selection');
    const {cat,c}=find(selection.source,selection.compositionId);
    const entry=describe(c,selection.source,cat);
    const intelligence=selection.intelligence===undefined?'classic':selection.intelligence;
    check(intelligence==='classic'||intelligence==='enhanced'&&enhanced&&selection.source==='music','Unsupported intelligence for engine/source');
    if(selection.source==='ambient')check(selection.intelligence===undefined&&selection.fastAttacks===undefined,'Ambient has no music intelligence or attack lane');
    if(selection.fastAttacks!==undefined)check(entry.fastAttacks&&typeof selection.fastAttacks==='boolean','Fast-attack override unavailable for this composition');
    if(selection.generator!==undefined)check(selection.source==='ambient'&&['static','drift','circadian'].includes(selection.generator),'Invalid ambient generator');
    const energy=selection.energy===undefined?0:selection.energy,movement=selection.movement===undefined?0:selection.movement,
      brightness=selection.brightness===undefined?100:selection.brightness;
    const responsiveness=selection.responsiveness===undefined ? .7 : selection.responsiveness;
    const variation=selection.variation===undefined ? .5 : selection.variation;
    number(energy,-1,1,'energy');number(movement,-1,1,'movement');number(brightness,entry.brightnessCapMin,100,'brightness cap');
    number(responsiveness,0,1,'responsiveness');number(variation,0,1,'variation');
    check(selection.responsiveness===undefined||entry.responsiveness,'Responsiveness unsupported');
    check(selection.variation===undefined||entry.variation,'Variation unsupported');
    check(selection.energy===undefined||entry.energy,'Energy steering unsupported');
    check(selection.movement===undefined||entry.movement,'Movement steering unsupported');
    const params={...c.parameters};
    const recipe=selection.recipeId===undefined?entry.recipes.find(r=>r.id===entry.defaultRecipeId):entry.recipes.find(r=>r.id===selection.recipeId);
    if(selection.recipeId!==undefined)check(!!recipe,'Recipe is unavailable for this composition');
    if(recipe)params.treatment=recipe.index;
    if(selection.parameters!==undefined)check(selection.parameters&&typeof selection.parameters==='object'&&!Array.isArray(selection.parameters),'Invalid parameter overrides');
    for(const [id,value] of Object.entries(selection.parameters??{})){
      const spec=entry.controls.find(p=>p.id===id);
      if(!spec)throw Error('Unsupported parameter: '+id);
      number(value,spec.min,spec.max,id);params[id]=value;
    }
    // Same held-composition steering semantics as Performance's StudioCreativeV2 bridge.
    // No post-paint gain or recolouring.
    for(const id of ['brightness','intensity'])if(params[id]!==undefined)params[id]*=1+energy*.38;
    if(params.speed!==undefined)params.speed*=(1+movement*.65)*(.5+variation);
    if(authoritative&&params.sceneMotion!==undefined)params.sceneMotion*=1+movement*.65;
    if(params.sensitivity!==undefined)params.sensitivity*=.3+responsiveness;
    // The nested native MusicDirector rejects brightness <5 and sensitivity
    // <.3 (even though the outer v2 composition validator allows zero).
    // Saturate those two steering results within its actual accepted domain.
    if(c.engine.kind==='native'){
      if(params.brightness!==undefined)params.brightness=Math.max(5,params.brightness);
      if(params.sensitivity!==undefined)params.sensitivity=Math.max(.3,params.sensitivity);
    }
    const composition={...c,parameters:params};
    const colour=selection.colour===undefined?{kind:'composition'} as const:selection.colour;
    const treatment=selection.treatment===undefined?{kind:'interwoven'} as const:selection.treatment;
    validateColour(colour,selection.source);
    engine.validateColourTreatment(treatment);
    const performance={schemaVersion:2,id:'lightworks',name:'Lightworks',source:selection.source,
      director:{kind:'hold',compositionId:c.id},repertoire:[{compositionId:c.id,weight:1}],
      colour,treatment,...(enhanced?{intelligence}:{}),steering:{energy,movement,responsiveness,variation},
      transition,constraints:{maxBrightness:brightness,maxFps:30,power:'respect-existing'},canvasGroupId:'virtual'};
    engine.validatePerformance(performance,cat);
    const eligible=engine.eligiblePalettes(c,cat,colour,selection.source,treatment);
    check(eligible.length>0,'No eligible palette');
    if(colour.kind==='rotate')check(colour.paletteIds.every(id=>eligible.some(p=>p.id===id)),'Rotation includes incompatible palette');
    return {selection,cat,c,composition,performance,eligible,intelligence,recipe};
  }
  /** Preflight without allocating or advancing an interpretation session. */
  function validateSelection(input:Selection){
    const {selection,composition,eligible,intelligence,recipe}=resolveSelection(input);
    return copy({selection,eligiblePaletteIds:eligible.map(p=>p.id),effectiveParameters:composition.parameters,
      intelligence:selection.source==='music'?intelligence:null,...(recipe?{recipeId:recipe.id}:{}),provenance:provenance(selection.source)});
  }
  function prepare(input:Selection,points:readonly Point[]){
    const {selection,cat,c,composition,performance,intelligence,recipe}=resolveSelection(input);
    const renderer=enhanced?new engine.CreativeCompositionRenderer(intelligence):new engine.CreativeCompositionRenderer();
    // The current upstream bridge is the authority for authored palette preferences
    // and held Composition decisions. Explicit parameter overrides use the same
    // underlying renderer/resolver (the bridge has no parameter override port).
    const resolver=new engine.SemanticColourResolver(authoritative?{
      'expressive-ensemble':['voices-red-blue','voices-cobalt','voices-ember'],
      'expressive-evolved':['voices-red-blue','voices-cobalt','voices-ember'],
      'expressive-gesture-paint':['voices-red-blue','voices-cobalt','voices-ember'],
      'classic-ensemble':['voices-red-blue','voices-cyan-ember'],
      bassline:['voices-red-blue','voices-ember'],counterpoint:['voices-red-blue','voices-cobalt'],
      overture:['voices-red-blue','voices-cyan-ember']
    }:undefined);
    const director=authoritative?engine.createCompositionDirector!(performance.director):undefined;
    check(typeof renderer.observeMusic==='function'&&typeof renderer.prepareObservation==='function','Incompatible observation API');
    const mapping=geometry(points);
    function paint(observation:Observation,presentationAt:number,preceding:readonly unknown[]=[],fastAttacks:readonly unknown[]=[]):Frame{
      const colours=resolver.resolve(performance,composition,cat,observation.at,observation);
      const pixels=renderer.render({composition,performance,observation,colours,points:mapping,decision:director?.select(performance,cat,observation)??{at:observation.at,compositionId:c.id,cause:'initial',evidence:[],transition},presentationAt,preceding,fastAttacks},selection.source==='ambient');
      engine.validateRenderedFrame(pixels,mapping.length);
      return {pixels:authoritative?limitOutputBrightness(pixels,performance.constraints.maxBrightness):pixels,score:renderer.expressiveControl,metadata:{compositionId:c.id,...(recipe?{recipeId:recipe.id}:{}),paletteId:colours.paletteId,colourPlan:colours,resolvedPalette:copy(cat.palettes.find(p=>p.id===colours.paletteId)),intelligence:selection.source==='music'?intelligence:null,provenance:provenance(selection.source),treatment:renderer.colourTreatmentTrace,gestureDirection:renderer.gestureDirection}};
    }
    return {selection,renderer,resolver,paint,intelligence,director};
  }
  function createMusicSession(selection:Selection,points:readonly Point[]):PerformanceAdapter{
    check(selection.source==='music','Use createAmbientSession for ambient');
    const resolved=resolveSelection(selection);
    // Native authored compositions (including neutral UI parameter values)
    // execute through the exact upstream Studio bridge. It owns observation,
    // conductor, palette lifecycle and RGBW production.
    const useBridge=authoritative&&resolved.c.engine.kind==='native'&&
      Object.entries(selection.parameters??{}).every(([id,value])=>resolved.c.parameters[id]===value);
    if(useBridge){
      const bridge=new engine.StudioCreativeV2!(resolved.intelligence);
      const config=resolved.performance;
      const draft={id:config.id,name:config.name,input:{kind:'music'},
        creative:{director:config.director,repertoire:config.repertoire,colour:config.colour,
          treatment:config.treatment,intelligence:resolved.intelligence,
          responsiveness:config.steering.responsiveness,variation:config.steering.variation},
        steering:{energy:config.steering.energy,motion:config.steering.movement},
        transition:config.transition,constraints:config.constraints,canvasGroupId:config.canvasGroupId};
      const mapping=geometry(points);
      let latest:PresentedEvidence|null=null;
      let pending:PresentedEvidence[]=[];
      const observation=(e:PresentedEvidence,now:number):Observation=>{
        const v=e.intelligence as {audioAt?:number;presentedAt?:number;epoch?:number;sequence?:number;attention?:unknown;attentionInput?:unknown;tonalExpiresAtMs?:number|null}|undefined;
        const qualified=resolved.intelligence==='enhanced'&&v&&v.audioAt===e.packet.projected.at&&v.epoch===e.packet.epoch&&v.sequence===e.packet.sequence&&typeof v.presentedAt==='number'&&v.presentedAt<=e.presentedAt&&v.presentedAt<=now&&now-v.audioAt<=250&&(v.tonalExpiresAtMs==null||v.tonalExpiresAtMs>=now)&&v.attention;
        return {at:e.packet.projected.at,music:e.packet.projected,
          ...(qualified?{attentionSnapshot:v!.attention,attentionInput:v!.attentionInput,attentionAudioAt:v!.audioAt,presentedAt:v!.presentedAt}:{})};
      };
      return {identity:{name:'Annares Performance',kind:'real',execution:'local',provenance:revision},
        observe(e){latest=e;pending.push(e);check(pending.length<=64,'Performance observation backlog exceeded');},
        paint(ctx){
          if(!latest||latest.packet.epoch!==ctx.evidence.packet.epoch||latest.packet.sequence!==ctx.evidence.packet.sequence)throw Error('Performance observation mismatch');
          const current=observation(latest,ctx.now);
          const result=bridge.render(draft,current,mapping,false,{at:ctx.presentationAt,
            preceding:pending.filter(o=>o.packet.projected.at<current.at).map(o=>observation(o,ctx.now)),
            fastAttacks:selection.fastAttacks===false?[]:ctx.attacks.map(a=>({at:a.estimatedAt,strength:a.strength}))},resolved.intelligence);
          pending=[];
          engine.validateRenderedFrame(result.pixels,mapping.length);
          return {pixels:limitOutputBrightness(result.pixels,config.constraints.maxBrightness),score:bridge.expressiveControl,metadata:{compositionId:result.compositionId,
            paletteId:result.paletteId,resolvedPalette:copy(resolved.cat.palettes.find(p=>p.id===result.paletteId)),
            resolvedColours:result.colours,decision:{cause:result.cause,evidence:result.evidence},
            treatment:result.treatment,intelligence:resolved.intelligence,provenance:provenance('music'),execution:'studio-bridge'}};
        },
        reset(){latest=null;pending=[];bridge.reset();}
      };
    }
    const s=prepare(selection,points);
    let latest:Observation|null=null;
    let latestKey:{epoch:number;sequence:number}|null=null;
    let pending:{observation:Observation;score:unknown}[]=[];
    return {identity:{name:'Annares Performance',kind:'real',execution:'local',provenance:revision},
      observe(e:PresentedEvidence){
        const v=e.intelligence as {audioAt?:number;presentedAt?:number;epoch?:number;sequence?:number;attention?:unknown}|undefined;
        const attention=v&&v.audioAt===e.packet.projected.at&&v.epoch===e.packet.epoch&&v.sequence===e.packet.sequence&&typeof v.presentedAt==='number'&&v.presentedAt<=e.presentedAt?v.attention:undefined;
        const qualified=attention&&s.intelligence==='enhanced'?{attentionSnapshot:attention}:{};
        // Same causal section observer used by StudioCreativeV2; no guessed
        // phrase/section from beat flags, and no second music analyser.
        const section=s.renderer.observeMusic(e.packet.projected,qualified);
        latest={at:e.packet.projected.at,music:e.packet.projected,...qualified,...(section?{section}:{})};
        latestKey={epoch:e.packet.epoch,sequence:e.packet.sequence};
        pending.push({observation:latest,score:s.renderer.prepareObservation(latest)});
        check(pending.length<=64,'Performance observation backlog exceeded');
      },
      paint(ctx:PaintContext){
        if(!latest||!latestKey||latestKey.epoch!==ctx.evidence.packet.epoch||latestKey.sequence!==ctx.evidence.packet.sequence||latest.at!==ctx.evidence.packet.projected.at)throw Error('Performance observation mismatch');
        const frame=s.paint(latest,ctx.presentationAt,pending.slice(0,-1),s.selection.fastAttacks===false?[]:ctx.attacks.map(a=>({at:a.estimatedAt,strength:a.strength})));
        pending=[];return frame;
      },
      reset(){latest=null;latestKey=null;pending=[];s.renderer.reset();s.resolver.reset();s.director?.reset();}
    };
  }
  function createAmbientSession(selection:Selection,points:readonly Point[]){
    check(selection.source==='ambient','Ambient session requires ambient source');
    const s=prepare(selection,points);
    let last=-1;
    return {paint(at:number,energy=0,motion=0):Frame{
      number(at,0,Number.MAX_SAFE_INTEGER,'ambient time');number(energy,-1,1,'ambient energy');number(motion,-1,1,'ambient motion');
      check(at>=last,'Ambient clock regressed; reset first');last=at;
      return s.paint({at,ambient:{energy,motion,generator:s.selection.generator??'drift'}},at);
    },reset(){last=-1;s.renderer.reset();s.resolver.reset();s.director?.reset();}};
  }
  function effects(source:Source){
    const cat=catalogue(source);
    return copy(cat.effects.filter(e=>e.sources.includes(source)).map(e=>({...e,provenance:provenance(source),rendererAvailable:engine.hasEffectRenderer(e.id),
      compositionIds:cat.compositions.filter(c=>c.sources.includes(source)&&parts(c,cat).some(p=>p.id===e.id)).map(c=>c.id),
      standalone:false})));
  }
  function defaultSelection(source:Source):Selection{
    const available=list(source).filter(e=>e.available);
    const chosen=available.find(e=>e.id===(source==='music'?(authoritative?'expressive-ensemble':'classic-ensemble'):'northern-current'))??available[0];
    if(!chosen)throw Error('No live composition for '+source);
    return {source,compositionId:chosen.id,colour:{kind:'composition'},brightness:authoritative&&source==='music'?100:55,...(source==='music'?{intelligence:'classic' as const}:{generator:'drift' as const})};
  }
  function galleryEffects(){
    // The upstream reaction-diffusion kernel has a module-global evolving cache.
    // It cannot guarantee per-session isolation in this process.
    return copy((engine.EFFECTS??[]).map(e=>({...e,provenance:{repository:'OwainWilgar/annares-performance' as const,revision,verification:'operator-supplied' as const,catalogue:'EFFECTS' as const},
      standalone:typeof engine.renderEffect==='function'&&e.id!=='reaction-diffusion',
      ...(e.id==='reaction-diffusion'?{reason:'Shared simulation cache; isolated worker required'}:typeof engine.renderEffect!=='function'?{reason:'Missing renderer export'}:{}),
      ...(e.id==='music-spectrum'?{sourceNote:'Procedural ambient animation, not music analysis'}:{})})));
  }
  function createGallerySession(input:GallerySelection,points:readonly Point[]){
    const selection=copy(input);
    allowedKeys(selection,['effectId','brightness','speed','density','color','secondary','white'],'gallery selection');
    const effect=galleryEffects().find(e=>e.id===selection.effectId);
    if(!effect?.standalone||!engine.renderEffect)throw Error('Standalone gallery effect unavailable: '+selection.effectId);
    number(selection.brightness,0,100,'gallery brightness');number(selection.speed,.1,2,'gallery speed');
    number(selection.density,0,1,'gallery density');number(selection.white,0,255,'gallery white');
    check([selection.color,selection.secondary].every(v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)),'Invalid gallery RGB');
    const settings:GallerySettings={effect:selection.effectId,color:selection.color,secondary:selection.secondary,
      white:selection.white,brightness:selection.brightness,speed:selection.speed,density:selection.density,
      colourStyle:'rich',fps:30,transitionMs:0};
    const mapping=geometry(points);
    const renderEffect=engine.renderEffect;
    let start:number|null=null,last=-1;
    return {paint(at:number):Frame{
      number(at,0,Number.MAX_SAFE_INTEGER,'gallery time');check(at>=last,'Gallery clock regressed; reset first');
      last=at;start??=at;
      const pixels=renderEffect(effect.id,[...mapping],settings,(at-start)/1000);
      engine.validateRenderedFrame(pixels,mapping.length);
      return {pixels,metadata:{effectId:effect.id,source:'ambient-gallery',provenance:effect.provenance}};
    },reset(){start=null;last=-1;}};
  }
  /** Rows accepted by Stage 2G normalizeCatalogue; retain richer capabilities. */
  function demoCatalogue(){
    return list('music').filter(e=>e.available).map(e=>({...e,palettes:lockedPalettesFor('music',e.id)}));
  }
  function controlsFor(compositionId:string){
    const {c,cat}=find('music',compositionId);
    return describe(c,'music',cat).fastAttacks?
      [{id:'fastAttacks',label:'Fast attack cues',type:'boolean' as const,default:true}]:[];
  }
  /** The current demo always sends neutral steering values, even for controls
   * not used by a selected renderer. Omit these neutrals; reject non-neutral
   * unsupported values rather than promising inert controls. */
  function fromDemoConfig(raw:DemoConfig):Selection{
    const cfg=copy(raw);
    allowedKeys(cfg,['compositionId','paletteId','intelligence','brightness','energy','movement','features'],'demo configuration');
    const {c,cat}=find('music',cfg.compositionId),entry=describe(c,'music',cat);
    number(cfg.brightness,entry.brightnessCapMin,100,'demo brightness cap');
    const selection:Selection={source:'music',compositionId:cfg.compositionId,brightness:cfg.brightness,
      ...(cfg.intelligence!==undefined?{intelligence:cfg.intelligence}:{}),
      ...(cfg.paletteId!==undefined?{colour:{kind:'locked' as const,paletteId:cfg.paletteId}}:{colour:{kind:'composition' as const}}),
      ...(cfg.energy!==undefined&&(cfg.energy!==0||entry.energy)?{energy:cfg.energy}:{}),
      ...(cfg.movement!==undefined&&(cfg.movement!==0||entry.movement)?{movement:cfg.movement}:{})};
    if(cfg.features!==undefined){
      allowedKeys(cfg.features,controlsFor(cfg.compositionId).map(f=>f.id),'demo feature');
      if(Object.hasOwn(cfg.features,'fastAttacks')){
        check(typeof cfg.features.fastAttacks==='boolean','Invalid demo feature value');selection.fastAttacks=cfg.features.fastAttacks;
      }
    }
    validateSelection(selection);
    return selection;
  }
  return {revision,list,provenance,palettesFor,lockedPalettesFor,validateSelection,demoCatalogue,controlsFor,fromDemoConfig,effects,recipes:()=>copy(engine.PERFORMANCE_TREATMENTS.map(r=>({...r,provenance:provenance('music')}))),defaultSelection,createMusicSession,createAmbientSession,
    reversiblePalettes:()=>copy(engine.MUSICAL_REVERSIBLE_PALETTE_IDS),galleryEffects,createGallerySession};
}
export type Repertoire=ReturnType<typeof createRepertoire>;
