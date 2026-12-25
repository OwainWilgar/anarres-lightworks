import type { Frame, InterpretationConfig, PaintContext, PerformanceAdapter, Pixel, Point, PresentedEvidence } from '../contracts/index.js';

interface Composition {id:string; sources:readonly string[]}
interface Palette {id:string}
interface Catalogue {compositions:readonly Composition[]}
interface Observation {at:number;music:unknown;attentionSnapshot?:unknown}
interface Renderer {
  reset():void;
  prepareObservation(observation:Observation):unknown;
  render(request:Record<string,unknown>):readonly Pixel[];
  readonly expressiveControl:unknown;
}
interface Resolver {
  reset():void;
  resolve(performance:unknown, composition:Composition, catalogue:Catalogue, at:number, observation:Observation):unknown;
}
export interface PerformanceModule {
  MUSICAL_CREATIVE_CATALOGUE:Catalogue;
  eligiblePalettes(composition:Composition,catalogue:Catalogue,intent:{kind:'composition'},source:'music'):readonly Palette[];
  CreativeCompositionRenderer:new(mode:'classic'|'enhanced')=>Renderer;
  SemanticColourResolver:new()=>Resolver;
}
export function listCompositions(module:PerformanceModule) {
  const catalogue=module.MUSICAL_CREATIVE_CATALOGUE;
  return catalogue.compositions.filter(c=>c.sources.includes('music')).map(c=>({id:c.id,
    palettes:module.eligiblePalettes(c,catalogue,{kind:'composition'},'music').map(p=>p.id)})).filter(c=>c.palettes.length);
}
/** The renderer and palette resolver are the original upstream implementation.
 * One instance per interpretation; no generated or reclassified musical cues. */
export function createPerformanceAdapter(module:PerformanceModule, config:InterpretationConfig, points:readonly Point[], provenance:string):PerformanceAdapter {
  const catalogue=module.MUSICAL_CREATIVE_CATALOGUE;
  const composition=catalogue.compositions.find(c=>c.id===config.compositionId && c.sources.includes('music'));
  if(!composition) throw Error('Unknown musical composition '+config.compositionId);
  const palettes=module.eligiblePalettes(composition,catalogue,{kind:'composition'},'music');
  const palette=config.paletteId===undefined?palettes[0]:palettes.find(p=>p.id===config.paletteId);
  if(!palette) throw Error('No eligible palette');
  if(!Number.isFinite(config.brightness)||config.brightness<1||config.brightness>100 ||
    !['classic','enhanced'].includes(config.intelligence) ||
    [config.energy??0,config.movement??0].some(v=>!Number.isFinite(v)||Math.abs(v)>1) ||
    !points.length || points.length>16384 || points.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>1||p.y>1))
    throw Error('Invalid interpretation configuration');
  const geometry=structuredClone(points);
  const renderer=new module.CreativeCompositionRenderer(config.intelligence);
  const resolver=new module.SemanticColourResolver();
  const transition={kind:'cut',durationMs:0};
  const performance={schemaVersion:2,id:'lightworks',name:'Lightworks',source:'music',
    director:{kind:'hold',compositionId:composition.id},repertoire:[{compositionId:composition.id,weight:1}],
    colour:{kind:'locked',paletteId:palette.id},steering:{energy:config.energy??0,movement:config.movement??0,responsiveness:1,variation:0},
    transition,constraints:{maxBrightness:config.brightness,maxFps:30,power:'respect-existing'},canvasGroupId:'virtual'};
  let pending:{observation:Observation;score:unknown}[]=[];
  let latest:Observation|null=null;
  const observation=(e:PresentedEvidence):Observation=>{
    // Only accept an exact matching, already-presented snapshot from the Music owner.
    const v=e.intelligence as {audioAt?:number;presentedAt?:number;epoch?:number;sequence?:number;attention?:unknown}|undefined;
    const attention=v && v.audioAt===e.packet.projected.at && v.epoch===e.packet.epoch &&
      v.sequence===e.packet.sequence && typeof v.presentedAt==='number' && v.presentedAt<=e.presentedAt ? v.attention : undefined;
    return {at:e.packet.projected.at,music:e.packet.projected,...(attention && config.intelligence==='enhanced'?{attentionSnapshot:attention}:{})};
  };
  return {
    identity:{name:'Annares Performance',kind:'real',execution:'local',provenance},
    observe(e){latest=observation(e); pending.push({observation:latest,score:renderer.prepareObservation(latest)});
      if(pending.length>64) throw Error('Performance observation backlog exceeded');},
    paint(ctx:PaintContext):Frame{
      if(!latest || latest.at!==ctx.evidence.packet.projected.at) throw Error('Performance observation mismatch');
      const colours=resolver.resolve(performance,composition,catalogue,latest.at,latest);
      const fastAttacks=ctx.attacks.map(a=>({at:a.estimatedAt,strength:a.strength}));
      const pixels=renderer.render({composition,performance,observation:latest,points:geometry,colours,
        decision:{at:latest.at,compositionId:composition.id,cause:'initial',evidence:[],transition},
        presentationAt:ctx.presentationAt,fastAttacks,preceding:pending.slice(0,-1)});
      pending=[];
      return {pixels,score:renderer.expressiveControl,metadata:{compositionId:composition.id,paletteId:palette.id,intelligence:config.intelligence,colourPlan:colours,resolvedPalette:palette}};
    },
    reset(){pending=[];latest=null;renderer.reset();resolver.reset();}
  };
}
