import type { AnalysisBatch, CaptureChunk, EngineIdentity, MusicAdapter, MusicPacket } from '../contracts/index.js';

export interface ProducerPort {
  readonly currentEpoch: number;
  pushPcmWithAttacks(bytes: Uint8Array, end: number): AnalysisBatch;
  reset(): void;
  presentedIntelligence?(packet: MusicPacket, now: number): unknown;
  setIntelligenceMode?(mode: 'classic'|'enhanced', authorised: boolean): void;
  closeIntelligence?(): void;
}
export interface MusicModule {
  PcmFeatureProducer: new (options: Record<string, unknown>) => ProducerPort;
}
export interface MusicOptions {
  strategy?: 'legacy'|'tempo-bank'|'interval'|'fusion';
  lowEnd?: boolean;
  enhanced?: boolean;
  authorisedPcm?: boolean;
  clock: () => number;
  /** Node Buffer.from, or an approved browser-compatible upstream byte adapter. */
  bytes: (data: Uint8Array) => Uint8Array;
  provenance: string;
}
export function createMusicAdapter(module: MusicModule, opts: MusicOptions): MusicAdapter {
  if(opts.strategy!==undefined&&!['legacy','tempo-bank','interval','fusion'].includes(opts.strategy))throw Error('Invalid Music analysis strategy');
  const producer = new module.PcmFeatureProducer({
    lowEnd:opts.lowEnd??true,
    ...(opts.strategy&&opts.strategy!=='legacy' ? {analysis:{strategy:opts.strategy}} : {}),
    ...(opts.enhanced ? {intelligenceClock:opts.clock} : {})
  });
  if(typeof producer.pushPcmWithAttacks !== 'function') throw Error('Music lacks the December attack-lane contract');
  if(opts.enhanced) {
    if(!opts.authorisedPcm || !producer.setIntelligenceMode || !producer.presentedIntelligence)
      throw Error('Enhanced Music requires an approved PCM source and compatible engine');
    producer.setIntelligenceMode('enhanced',true);
  }
  const identity: EngineIdentity = {name:'Annares Music',kind:'real',execution:'local',provenance:opts.provenance};
  return {
    identity, get epoch(){return producer.currentEpoch;},
    ingest(chunk:CaptureChunk){return producer.pushPcmWithAttacks(opts.bytes(chunk.bytes),chunk.readEndMs);},
    present(packet, now){return producer.presentedIntelligence?.(packet,now);},
    reset(){producer.reset();}, close(){producer.closeIntelligence?.();}
  };
}
