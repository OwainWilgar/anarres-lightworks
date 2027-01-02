import {TimingWindow} from './timing.js';
import type { AttackPacket, CaptureChunk, MusicAdapter, MusicPacket, PresentedEvidence, SessionSpec } from '../contracts/index.js';

type Counters = { ingested: number; analysed: number; invalid: number; dropped: number; attacks: number; analysisErrors: number; intelligenceFrames: number; analysisMs: number; queueDepth: number };
type Session = SessionSpec & { lastPaint: number; nextPaint: number; lastEvidence: number; frames: number; dropped: number; errors: number; lastError: string | null; paintMs: number; latencyMs: number | null; cleared: boolean; recent: number[]; paintTimes:TimingWindow; observeTimes:TimingWindow; latencyTimes:TimingWindow; intervalTimes:TimingWindow };
type Queued<T> = { value: T; received: number };
const validTime = (n: number) => Number.isFinite(n) && n >= 0;
const validSeq = (n: number) => Number.isSafeInteger(n) && n >= 1;
const message = (e: unknown) => e instanceof Error ? e.message : String(e);
export interface RuntimeOptions { delayMs?: number; maxAgeMs?: number; queueCapacity?: number; gapToleranceMs?: number; measure?: () => number }

/** Caller-clocked orchestration. No timers, audio capture, engine internals or IO. */
export class LightworksRuntime {
  private sessions = new Map<string, Session>();
  private packets: Queued<MusicPacket>[] = [];
  private attacks: Queued<AttackPacket>[] = [];
  private latest: PresentedEvidence | null = null;
  private stream: string | null = null;
  private lastEnd: number | null = null;
  private nextFrame: number | null = null;
  private lastSequence = 0;
  private lastAt = -1;
  private lastAttackSequence = 0;
  private lastAttackAt = -1;
  private lastNow = -1;
  private producerEpoch: number;
  private generation = 0;
  private closed = false;
  private health: 'ready' | 'error' | 'closed' = 'ready';
  private lastError: string | null = null;
  private counters: Counters = { ingested: 0, analysed: 0, invalid: 0, dropped: 0, attacks: 0, analysisErrors: 0, intelligenceFrames: 0, analysisMs: 0, queueDepth: 0 };
  private analysisTimes=new TimingWindow();
  private intelligenceTimes=new TimingWindow();
  private tickTimes=new TimingWindow();
  private queueHighWater=0;
  get epoch(){return this.generation;}
  readonly delayMs: number;
  readonly maxAgeMs: number;
  private capacity: number;
  private tolerance: number;
  private measure: () => number;
  constructor(private music: MusicAdapter, options: RuntimeOptions = {}) {
    this.delayMs = options.delayMs ?? 60;
    this.maxAgeMs = options.maxAgeMs ?? 250;
    this.capacity = options.queueCapacity ?? 128;
    this.tolerance = options.gapToleranceMs ?? 5;
    this.measure = options.measure ?? (() => performance.now());
    if (!validTime(this.delayMs) || !validTime(this.maxAgeMs) || this.maxAgeMs > 250 || this.delayMs >= this.maxAgeMs ||
        !Number.isSafeInteger(this.capacity) || this.capacity < 1 || this.capacity > 1024 || !validTime(this.tolerance))
      throw Error('Invalid runtime timing policy');
    this.producerEpoch = music.epoch;
  }
  private ensureOpen() { if (this.closed) throw Error('Runtime is closed'); }
  private clock(now: number) {
    this.ensureOpen();
    if (!validTime(now) || now < this.lastNow) throw Error('Capture clock regressed');
    this.lastNow = now;
  }
  addSession(spec: SessionSpec) {
    this.ensureOpen();
    if (!spec.id || this.sessions.has(spec.id) || [...this.sessions.values()].some(s => s.performance === spec.performance || s.target === spec.target))
      throw Error('Session, adapter and target must be unique');
    const fps = spec.maxFps ?? 30;
    if (!Number.isFinite(fps) || fps <= 0 || fps > 60) throw Error('Invalid FPS');
    spec.performance.reset(); spec.target.clear(this.generation);
    this.sessions.set(spec.id, {...spec, maxFps: fps, lastPaint: -Infinity, nextPaint: -Infinity, lastEvidence: -1, frames: 0, dropped: 0, errors: 0, lastError: null, paintMs: 0, latencyMs: null, cleared: true, recent: [],paintTimes:new TimingWindow(),observeTimes:new TimingWindow(),latencyTimes:new TimingWindow(),intervalTimes:new TimingWindow()});
  }
  removeSession(id: string) {
    const s = this.sessions.get(id); if (!s) return;
    this.sessions.delete(id);
    try { s.target.clear(this.generation); } finally {
      try { s.performance.close?.(); } finally { s.target.close?.(); }
    }
  }
  private clearSession(s: Session) {
    s.lastPaint = -Infinity; s.nextPaint = -Infinity; s.lastEvidence = -1; s.cleared = true; s.recent = [];
    try { s.performance.reset(); } catch(e) { s.errors++; s.lastError = message(e); }
    try { s.target.clear(this.generation); } catch(e) { s.errors++; s.lastError = message(e); }
  }
  private fence() {
    this.generation++; this.counters.dropped += this.packets.length + this.attacks.length;
    this.packets = []; this.attacks = []; this.latest = null;
    this.lastSequence = 0; this.lastAt = -1; this.lastAttackSequence = 0; this.lastAttackAt = -1;
    for (const s of this.sessions.values()) { s.lastError = null; this.clearSession(s); }
  }
  reset() {
    this.ensureOpen(); this.fence(); this.stream = null; this.lastEnd = null; this.nextFrame = null;
    try { this.music.reset(); this.producerEpoch = this.music.epoch; this.health = 'ready'; this.lastError = null; }
    catch(e) { this.health = 'error'; this.lastError = message(e); throw e; }
  }
  /** A seek may restart sample time but must use a new runtime clock domain.
   * Normal discontinuities keep the host monotonic clock. */
  ingest(chunk: CaptureChunk, receivedAt: number) {
    this.clock(receivedAt);
    if (!chunk.streamId || !validTime(chunk.readEndMs) || chunk.readEndMs > receivedAt ||
      chunk.bytes.length === 0 || chunk.bytes.length % 4 !== 0 || chunk.bytes.length > 32768 ||
      chunk.readEndMs < chunk.bytes.length / 192 ||
      (chunk.firstFrame !== undefined && (!Number.isSafeInteger(chunk.firstFrame) || chunk.firstFrame < 0))) { this.counters.invalid++; throw Error('Invalid PCM ingress'); }
    const start = chunk.readEndMs - chunk.bytes.length / 192;
    if (this.stream === chunk.streamId && this.lastEnd !== null && (chunk.readEndMs < this.lastEnd || (chunk.firstFrame === undefined && chunk.readEndMs === this.lastEnd) ||
      (chunk.firstFrame !== undefined && this.nextFrame !== null && chunk.firstFrame < this.nextFrame))) {
      this.counters.invalid++; throw Error('Duplicate or regressing PCM chunk; use a new streamId on seek');
    }
    if (this.stream !== chunk.streamId || (this.lastEnd !== null && (chunk.firstFrame !== undefined && this.nextFrame !== null
      ? chunk.firstFrame !== this.nextFrame : Math.abs(start - this.lastEnd) > this.tolerance))) this.reset();
    if (this.health !== 'ready') throw Error('Music unavailable; reset required');
    this.stream = chunk.streamId; this.lastEnd = chunk.readEndMs;
    this.nextFrame = chunk.firstFrame === undefined ? null : chunk.firstFrame + chunk.bytes.length / 4;
    const before = this.measure();
    try {
      const batch = this.music.ingest(chunk);
      this.counters.ingested++;
      if (this.music.epoch !== this.producerEpoch) { this.fence(); this.producerEpoch = this.music.epoch; }
      for (const p of batch.packets) {
        if (p.version !== 1 || p.source !== 'pcm-s16le-stereo-48k' || p.epoch !== this.producerEpoch ||
          !validSeq(p.sequence) || p.sequence <= this.lastSequence || !validTime(p.raw.at) ||
          p.raw.at !== p.projected.at || p.raw.at <= this.lastAt || !validTime(p.readEndMs) ||
          p.readEndMs > chunk.readEndMs || p.raw.at > p.readEndMs + this.maxAgeMs ||
          !Number.isFinite(p.projected.relativeEnergy) || !Number.isFinite(p.projected.spectralFlux) || typeof p.projected.beat !== 'boolean') {
          this.counters.invalid++; continue;
        }
        this.lastSequence = p.sequence; this.lastAt = p.raw.at;
        this.counters.analysed++; if(p.analysisError) this.counters.analysisErrors++;
        this.packets.push({value: structuredClone(p), received: receivedAt});
      }
      for (const a of batch.attacks) {
        if (a.epoch !== this.producerEpoch || !validSeq(a.sequence) || a.sequence <= this.lastAttackSequence ||
          !validTime(a.estimatedAt) || a.estimatedAt < this.lastAttackAt || !validTime(a.observedAt) ||
          a.observedAt < a.estimatedAt || !validTime(a.readEndMs) || a.readEndMs > chunk.readEndMs ||
          a.observedAt > a.readEndMs + this.maxAgeMs || !Number.isFinite(a.strength) || a.strength < 0 || a.strength > 1) {
          this.counters.invalid++; continue;
        }
        this.lastAttackSequence = a.sequence; this.lastAttackAt = a.estimatedAt;
        this.counters.attacks++; this.attacks.push({value: structuredClone(a), received: receivedAt});
      }
      this.queueHighWater=Math.max(this.queueHighWater,this.packets.length);
      if (this.packets.length > this.capacity || this.attacks.length > this.capacity) this.reset();
    } catch(e) { this.fence(); this.health = 'error'; this.lastError = message(e); throw e; }
    finally { this.counters.analysisMs = this.measure() - before;this.analysisTimes.add(this.counters.analysisMs); }
  }
  /** Advance evidence at its own cadence, then paint every independent session
   * against the same presentation instant. A slow sink must not block here. */
  tick(now: number) {
    const tickStart=this.measure();
    this.clock(now);
    // A disappeared source must not retain Music history into resumed audio.
    if (this.health === 'ready' && this.lastEnd !== null && now - this.lastEnd > this.maxAgeMs) this.reset();
    const target = now - this.delayMs;
    if (target < 0 || this.health !== 'ready') return;
    while (this.packets.length) {
      const q = this.packets[0]!;
      const p = q.value; if (p.raw.at > target || Math.max(q.received, p.readEndMs) > now) break;
      this.packets.shift();
      if (now - p.raw.at > this.maxAgeMs) { this.counters.dropped++; continue; }
      let intelligence: unknown;
      const intelligenceStart=this.measure();
      try { intelligence = this.music.present?.(p, now); }
      catch { this.counters.analysisErrors++; }
      finally{this.intelligenceTimes.add(this.measure()-intelligenceStart);}
      if(intelligence !== undefined) this.counters.intelligenceFrames++;
      const evidence = {packet:p, availableAt:Math.max(q.received, p.readEndMs, p.raw.at), presentedAt:now, intelligence};
      this.latest = evidence;
      for (const s of this.sessions.values()) {
        if(s.lastError) continue;
        const observeStart=this.measure();
        try { s.performance.observe(structuredClone(evidence)); s.lastEvidence = p.raw.at; }
        catch(e) { this.failSession(s,e); }
        finally{s.observeTimes.add(this.measure()-observeStart);}
      }
    }
    this.attacks = this.attacks.filter(q => now - q.value.estimatedAt <= this.maxAgeMs);
    const attacks = this.attacks.filter(q => q.received <= now && q.value.readEndMs <= now && q.value.observedAt <= target).map(q => q.value);
    for (const s of this.sessions.values()) {
      if(s.lastError) continue;
      const p = this.latest;
      if (!p || now - p.packet.raw.at > this.maxAgeMs) {
        if (!s.cleared || s.lastEvidence >= 0) this.clearSession(s);
        continue;
      }
      if(s.lastEvidence !== p.packet.raw.at) {
        try { s.performance.observe(structuredClone(p)); s.lastEvidence = p.packet.raw.at; } catch(e) { this.failSession(s,e); continue; }
      }
      const interval = 1000 / s.maxFps!;
      if (target + .01 < s.nextPaint) continue;
      if (!Number.isFinite(s.nextPaint)) s.nextPaint = target;
      const slots = Math.max(1, Math.floor((target - s.nextPaint + .01) / interval) + 1);
      s.dropped += slots - 1;
      s.nextPaint += slots * interval;
      const before = this.measure();
      try {
        const frame = s.performance.paint({epoch:this.generation, presentationAt:target, now, evidence:structuredClone(p), attacks:structuredClone(attacks)});
        s.target.submit({...frame, sessionId:s.id, epoch:this.generation, evidenceAt:p.packet.raw.at, evidence:structuredClone(p.packet.projected), presentationAt:target, submittedAt:now});
        if(Number.isFinite(s.lastPaint))s.intervalTimes.add(target-s.lastPaint);
        s.lastPaint = target; s.frames++; s.cleared = false; s.latencyMs = now - p.packet.raw.at;s.latencyTimes.add(s.latencyMs);
        s.recent.push(now); s.recent = s.recent.filter(t => t >= now - 1000);
      } catch(e) { this.failSession(s,e); }
      finally { s.paintMs = this.measure() - before;s.paintTimes.add(s.paintMs); }
    }
    this.tickTimes.add(this.measure()-tickStart);
  }
  private failSession(s:Session,e:unknown) { s.errors++; this.clearSession(s); s.lastError = message(e); }
  diagnostics(includeTimings=true) {
    return {epoch:this.generation, producerEpoch:this.producerEpoch, health:this.health, lastError:this.lastError,
      music:this.music.identity, ...this.counters, ...(includeTimings?{timing:{analysisMs:this.analysisTimes.summary(),intelligenceMs:this.intelligenceTimes.summary(),tickMs:this.tickTimes.summary(),queueHighWater:this.queueHighWater}}:{}), queueDepth:this.packets.length, attackDepth:this.attacks.length,
      sessions:[...this.sessions.values()].map(s=>({id:s.id, performance:s.performance.identity, frames:s.frames,
        dropped:s.dropped, errors:s.errors, lastError:s.lastError, paintMs:s.paintMs, latencyMs:s.latencyMs,
        fps:s.recent.filter(t=>t>=this.lastNow-1000).length, cleared:s.cleared,...(includeTimings?{timing:{paintMs:s.paintTimes.summary(),observeMs:s.observeTimes.summary(),latencyMs:s.latencyTimes.summary(),intervalMs:s.intervalTimes.summary()}}:{})}))};
  }
  close() {
    if(this.closed) return;
    this.fence(); this.closed = true; this.health = 'closed';
    try { for(const id of [...this.sessions.keys()]) { try { this.removeSession(id); } catch { /* continue teardown */ } } }
    finally { this.music.close?.(); }
  }
}
