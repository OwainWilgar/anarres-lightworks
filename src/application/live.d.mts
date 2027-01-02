import type {AudioSource,AudioStatus,BrowserAudio} from '../audio/index.mjs';
import type {OutputTarget,ServiceConfig,ServiceSnapshot,ServiceStatus,ServiceRuntimeClient} from '../../dist/index.js';

export interface LiveLayout {
  readonly id:string;
  readonly revision:string;
  readonly version:1;
  readonly name:string;
  readonly width:number;
  readonly height:number;
  /** Physical display dimensions and spacing are in metres when specified. */
  readonly dimensionUnit?:'m';
  readonly verticalSpacing?:number;
  readonly points:readonly {id:string;x:number;y:number;group?:string}[];
  readonly provenance?:string;
}
export interface LiveBinding {
  readonly id:string;
  readonly layout:LiveLayout;
  readonly revision?:number|string;
  readonly target:OutputTarget;
}
export interface LiveTransport {
  readonly transportDrops:number;
  readonly clockUncertaintyMs:number;
  readonly queued:number;
  readonly queueHighWater?:number;
  readonly received?:number;
  readonly receivedBySession?:Readonly<Record<string,number>>;
  readonly missed?:number;
  readonly duplicate?:number;
  readonly stale?:number;
  readonly targetErrors:Readonly<Record<string,string>>;
  readonly evidenceToBrowserMs:readonly number[];
}
export class LiveLightworks {
  constructor(options?:{client?:ServiceRuntimeClient;onStatus?:(status:AudioStatus)=>void;
    onSnapshot?:(snapshot:ServiceSnapshot,transport:LiveTransport)=>void;onError?:(error:Error)=>void;externalAudio?:boolean});
  readonly audio:BrowserAudio|null;
  /** External capture host supplies the existing PcmBlock envelope. */
  ingest(block:import('../audio/index.mjs').PcmBlock):void;
  fence():void;
  status():Promise<ServiceStatus>;
  prepare(config:ServiceConfig,bindings:readonly LiveBinding[]):Promise<void>;
  configure(config:ServiceConfig,bindings:readonly LiveBinding[]):Promise<void>;
  startSource(spec:AudioSource,options?:{authorisedPcm?:boolean}):Promise<boolean>;
  play():Promise<boolean>;
  pause():void;
  seek(seconds:number):boolean;
  stopSource():void;
  stop():Promise<void>;
  dispose():Promise<void>;
}
