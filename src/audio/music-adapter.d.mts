import type {PcmBlock, Discontinuity} from './index.mjs';
export function musicAdapter<Bytes=Uint8Array, Result=unknown>(options:{
  producer:{reset():void;pushPcm(bytes:Bytes,readEndMs:number):Result;
    pushPcmWithAttacks?(bytes:Bytes,readEndMs:number):Result};
  createBytes?:(bytes:Uint8Array)=>Bytes;
  onResult?:(result:Result,block:PcmBlock)=>void;
  clearPresentation?:(event:Discontinuity)=>void;
  withAttacks?:boolean;
}):{onPcm:(block:PcmBlock)=>void;onDiscontinuity:(event:Discontinuity)=>void};
