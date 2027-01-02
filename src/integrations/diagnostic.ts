import type { MusicAdapter, OutputFrame, OutputTarget, PerformanceAdapter } from '../contracts/index.js';

/** Contract exercise only, deliberately no audio analysis or artistic rendering. */
export function fixtureMusic(): MusicAdapter {
  let epoch=0, sequence=0;
  return {
    identity:{name:'Contract fixture',kind:'fixture',execution:'local',provenance:'Lightworks test DTO'},
    get epoch(){return epoch;},
    ingest(chunk){
      const f={at:chunk.readEndMs,relativeEnergy:0,spectralFlux:0,beat:false};
      return {packets:[{version:1,epoch,sequence:++sequence,source:'pcm-s16le-stereo-48k',readEndMs:chunk.readEndMs,raw:f,projected:f,understanding:null,analysisError:null}],attacks:[]};
    },
    reset(){epoch++;sequence=0;}
  };
}
export function fixturePerformance(): PerformanceAdapter {
  let count=0;
  return {identity:{name:'Contract fixture',kind:'fixture',execution:'local',provenance:'No artistic interpretation'},
    observe(){count++;},paint(){return {metadata:{observations:count}};},reset(){count=0;}};
}
/** Minimal harness sink; no competing virtual-lighting or native-art implementation. */
export class DiagnosticTarget implements OutputTarget {
  private current:OutputFrame|null=null;
  sequence=0;
  constructor(private displayOnly=false){}
  submit(frame:OutputFrame){
    if(this.displayOnly){
      const {score:_score,metadata,...rest}=frame;
      const m=metadata as {compositionId?:string;paletteId?:string;recipeId?:string}|undefined;
      this.current=structuredClone({...rest,metadata:{compositionId:m?.compositionId,paletteId:m?.paletteId,recipeId:m?.recipeId}});
    }else this.current=structuredClone(frame);
    this.sequence++;
  }
  clear(){this.current=null;}
  get frame(){return this.current;}
  summary(details=true){
    const f=this.current;
    if(!f)return null;
    return {sessionId:f.sessionId,epoch:f.epoch,evidenceAt:f.evidenceAt,presentationAt:f.presentationAt,
      pixelCount:f.pixels?.length??0,peak:f.pixels?.reduce((max,p)=>Math.max(max,...p),0)??null,...(details?{metadata:f.metadata,score:f.score}:{})};
  }
}
