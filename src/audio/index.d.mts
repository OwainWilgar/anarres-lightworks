export type AudioSource = {kind:'tab'|'system'|'demo'} | {kind:'microphone';deviceId?:string} | {kind:'file';file:File|Blob};
export type AudioPhase = 'idle'|'requesting'|'running'|'paused'|'buffering'|'suspended'|'muted'|'ended'|'error';
export type Discontinuity = {epoch:number;reason:string;at:number};
export type PcmBlock = {format:'pcm-s16le-stereo-48k';sampleRate:48000;channels:2;
  frames:1024;epoch:number;sequence:number;firstFrame:number;estimatedStartMs:number;
  estimatedEndMs:number;readEndMs:number;pcm:Uint8Array};
export interface AudioStatus {
  kind:AudioSource['kind']|null;phase:AudioPhase;label:string;surface:string|null;error:string|null;
  epoch:number;blocks:number;dropped:number;rms:[number,number];peak:[number,number];clippedSamples:number;
  lastReadEndMs:number|null;deliveryLagMs:number|null;baseLatencyMs:number|null;outputLatencyMs:number|null;
  position:number|null;duration:number|null;monitor:boolean;deviceRevision:number;consumerErrors:number;
  signal:'inactive'|'stalled'|'waiting'|'silent'|'clipping'|'healthy';
}
export const FORMAT:'pcm-s16le-stereo-48k';
export const SAMPLE_RATE:48000;
export const BLOCK_FRAMES:1024;
export function audioInputs():Promise<MediaDeviceInfo[]>;
export function capabilities():{secure:boolean;audioContext:boolean;worklet:boolean;display:boolean;microphone:boolean;devices:boolean};
export class BrowserAudio {
  constructor(options?:{onPcm?:(block:PcmBlock)=>void;onStatus?:(status:AudioStatus)=>void;
    onDiscontinuity?:(event:Discontinuity)=>void;maxDeliveryLagMs?:number});
  get status():AudioStatus;
  timings():{deliveryLagMs?:Record<string,number>;receiveMs?:Record<string,number>};
  start(source:AudioSource):Promise<boolean>;
  stop(reason?:string):void;
  dispose():void;
  play():Promise<boolean>;
  pause():void;
  seek(seconds:number):boolean;
  resumeContext():Promise<boolean>;
  setMonitor(enabled:boolean,volume?:number):boolean;
}
