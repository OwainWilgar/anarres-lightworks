import type {InterpretationConfig,OutputFrame,Point,ServiceRuntimeClient,ServiceStatus} from '../../dist/index.js';
import type {Selection,GallerySelection,ColourTreatment,Palette} from '../../dist/repertoire/index.js';
import type {PcmBlock} from '../audio/index.mjs';
import type {LiveLayout} from './live.mjs';
export interface DemoRuntimeSpec {
  id:string;
  revision:number|string;
  points:readonly Point[];
  layout:LiveLayout;
  config:InterpretationConfig|{selection:Selection}|{gallery:GallerySelection};
  maxFps?:number;
  submit(frame:OutputFrame):void;
  clear():void;
}
export interface DemoRuntimePort {
  configure(specs:readonly DemoRuntimeSpec[]):void;
  ingest(block:PcmBlock):void;
  tick(now:number):void;
  reset():void;
  diagnostics():Record<string,unknown>;
  close():void;
}
export function createServiceRuntimeBackend(options?:{client?:ServiceRuntimeClient;delayMs?:number}):Promise<{
  kind:'real';
  catalogue:ServiceStatus['catalogue'];
  intelligence:readonly ('classic'|'enhanced')[];
  capabilities?:ServiceStatus['capabilities'];
  palettesFor(source:'music'|'ambient',compositionId:string,treatment:ColourTreatment):Promise<Palette[]>;
  validateSelection(selection:Selection):Promise<unknown>;
  provenance:string;
  open(options?:{onError?:(error:Error)=>void;onConfigurationError?:(error:Error)=>void}):DemoRuntimePort;
}>;
