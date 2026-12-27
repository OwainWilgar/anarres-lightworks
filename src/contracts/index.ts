/** All times are milliseconds in one monotonically advancing capture clock.
 * Audio is normalised by the acquisition owner, never by the musical engine. */
export interface CaptureChunk {
  readonly bytes: Uint8Array;
  readonly readEndMs: number;
  readonly streamId: string;
  /** Optional exact capture sample index; avoids treating delivery jitter as a gap. */
  readonly firstFrame?: number;
}
export interface MusicFeature {
  readonly at: number;
  readonly relativeEnergy: number;
  readonly spectralFlux: number;
  readonly beat: boolean;
}
export interface MusicPacket {
  readonly version: 1;
  readonly epoch: number;
  readonly sequence: number;
  readonly source: 'pcm-s16le-stereo-48k';
  readonly readEndMs: number;
  readonly raw: MusicFeature;
  readonly projected: MusicFeature;
  readonly understanding: unknown;
  readonly analysisError: string | null;
}
export interface AttackPacket {
  readonly epoch: number;
  readonly sequence: number;
  readonly readEndMs: number;
  readonly estimatedAt: number;
  readonly observedAt: number;
  readonly strength: number;
}
export interface AnalysisBatch {
  readonly packets: readonly MusicPacket[];
  readonly attacks: readonly AttackPacket[];
}
export interface PresentedEvidence {
  readonly packet: MusicPacket;
  /** Actual time the runtime admitted this observation, not a rewritten feature timestamp. */
  readonly availableAt: number;
  readonly presentedAt: number;
  readonly intelligence?: unknown;
}
export interface PaintContext {
  readonly epoch: number;
  readonly presentationAt: number;
  readonly now: number;
  readonly evidence: PresentedEvidence;
  readonly attacks: readonly AttackPacket[];
}
export interface EngineIdentity {
  readonly name: string;
  readonly provenance: string;
  readonly kind: 'real' | 'fixture';
  readonly execution: 'local' | 'service';
}
export interface MusicAdapter {
  readonly identity: EngineIdentity;
  readonly epoch: number;
  ingest(chunk: CaptureChunk): AnalysisBatch;
  /** Optional Music-owned sidecar; called once, in order, at actual presentation. */
  present?(packet: MusicPacket, now: number): unknown;
  reset(): void;
  close?(): void;
}
export interface Point { readonly x: number; readonly y: number }
export type Pixel = readonly [number, number, number, number];
export interface InterpretationConfig {
  readonly compositionId: string;
  readonly intelligence: 'classic' | 'enhanced';
  readonly paletteId?: string;
  readonly brightness: number;
  readonly energy?: number;
  readonly movement?: number;
}
export interface Frame {
  readonly pixels?: readonly Pixel[];
  readonly score?: unknown;
  readonly metadata?: unknown;
}
export interface PerformanceAdapter {
  readonly identity: EngineIdentity;
  observe(evidence: PresentedEvidence): void;
  paint(context: PaintContext): Frame;
  reset(): void;
  close?(): void;
}
export interface OutputFrame extends Frame {
  readonly sessionId: string;
  readonly epoch: number;
  readonly evidenceAt: number;
  readonly evidence: MusicFeature;
  readonly presentationAt: number;
  readonly submittedAt: number;
  readonly mapping?: {readonly id:string;readonly revision:string};
}
/** Synchronous, nonblocking handoff. Async implementations own their bounded
 * mailbox and must fence epoch/session at dispatch; never retain mutable arrays. */
export interface OutputTarget {
  submit(frame: OutputFrame): void;
  clear(epoch: number): void;
  close?(): void;
}
export interface SessionSpec {
  readonly id: string;
  readonly performance: PerformanceAdapter;
  readonly target: OutputTarget;
  readonly maxFps?: number;
}
