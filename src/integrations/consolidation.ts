import type {OutputFrame, OutputTarget, Pixel} from '../contracts/index.js';
import type {LightworksRuntime} from '../runtime/runtime.js';

/** Structural handoff to the independently built BrowserAudio module. */
export function browserAudioCallbacks(runtime:LightworksRuntime, controllerId:string, clock=()=>performance.now()) {
  return {
    onPcm(block:{format:string;sampleRate:number;channels:number;epoch:number;firstFrame:number;readEndMs:number;pcm:Uint8Array}){
      if(block.format!=='pcm-s16le-stereo-48k'||block.sampleRate!==48000||block.channels!==2)throw Error('Incompatible BrowserAudio format');
      runtime.ingest({streamId:controllerId+':'+block.epoch,bytes:block.pcm,firstFrame:block.firstFrame,readEndMs:block.readEndMs},clock());
    },
    onDiscontinuity(){runtime.reset();}
  };
}

interface Layout {readonly id:string;readonly revision:string;readonly points:readonly unknown[]}
interface VirtualRenderer {
  setFrame(frame:{at:number;groupId:string;mappingRevision:string;effectId:string;pixels:readonly Pixel[]}):unknown;
  setLayout(layout:Layout):void;
  dispose():void;
}
/** Host supplies a renderer constructed for this exact layout; resets clear
 * its pending snapshot by reapplying the same immutable mapping. */
export function virtualLightingTarget(renderer:VirtualRenderer,layout:Layout,effectId:string):OutputTarget {
  return {
    submit(frame){
      if(!frame.pixels||frame.pixels.length!==layout.points.length)throw Error('Virtual lighting mapping mismatch');
      renderer.setFrame({at:frame.presentationAt,groupId:layout.id,mappingRevision:layout.revision,effectId,pixels:frame.pixels});
    },
    clear(){renderer.setLayout(layout);},close(){renderer.dispose();}
  };
}
interface NativeRenderer {
  render(input:{score:unknown;evidence:unknown;at:number},options:Record<string,unknown>):boolean;
  clear():void;
  dispose():void;
}
/** Native art owns painting and GPU lifecycle, not evidence interpretation.
 * Palette resolution is delegated to its own semanticPalette helper. */
export function nativeArtTarget(renderer:NativeRenderer,semanticPalette:(palette:unknown,plan:unknown)=>readonly string[],
    options:Record<string,unknown>):OutputTarget {
  return {
    submit(frame:OutputFrame){
      if(!frame.score){renderer.clear();return;}
      const metadata=frame.metadata as {resolvedPalette?:unknown;colourPlan?:unknown}|undefined;
      const palette=semanticPalette(metadata?.resolvedPalette,metadata?.colourPlan);
      if(!renderer.render({score:frame.score,evidence:frame.evidence,at:frame.presentationAt},{...options,palette}))
        throw Error('Native art renderer unavailable');
    },
    clear(){renderer.clear();},close(){renderer.dispose();}
  };
}
