import {SampleWindow} from '../application/metrics.mjs';
import { BLOCK_FRAMES, FORMAT, SAMPLE_RATE, measurePcm, encodeStereo } from './pcm.mjs';
import { audioInputs, capabilities, describeError, requestCapture, stopStream, validateDisplay } from './sources.mjs';
import { createDemoBuffer } from './demo.mjs';
export { audioInputs, capabilities, FORMAT, SAMPLE_RATE, BLOCK_FRAMES };

const workletUrl = new URL('./pcm-worklet.mjs', import.meta.url);
const now = () => performance.now();
const initial = () => ({kind: null, phase: 'idle', label: '', surface: null, error: null,
  epoch: 0, blocks: 0, dropped: 0, rms: [0, 0], peak: [0, 0], clippedSamples: 0,
  lastReadEndMs: null, deliveryLagMs: null, baseLatencyMs: null, outputLatencyMs: null,
  position: null, duration: null, monitor: false, deviceRevision: 0, consumerErrors: 0});

function demoBlob(context) {
  const audio = createDemoBuffer(context);
  const frames = audio.length;
  const data = new ArrayBuffer(44 + frames * 4);
  const v = new DataView(data);
  const tag = (offset, str) => [...str].forEach((c, i) => v.setUint8(offset + i, c.charCodeAt(0)));
  tag(0, 'RIFF'); v.setUint32(4, data.byteLength - 8, true); tag(8, 'WAVE');
  tag(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
  v.setUint16(22, 2, true); v.setUint32(24, SAMPLE_RATE, true);
  v.setUint32(28, SAMPLE_RATE * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true);
  tag(36, 'data'); v.setUint32(40, frames * 4, true);
  encodeStereo(audio.getChannelData(0), audio.getChannelData(1), 0, frames, new DataView(data, 44));
  return new Blob([data], {type: 'audio/wav'});
}

/**
 * One controller, one source at a time. No automatic permission requests.
 * onPcm is synchronous; its bytes are owned by the callback and safe to keep
 * if the host explicitly chooses (the subsystem itself never retains PCM).
 * onDiscontinuity is emitted before further PCM; reset analyser and clear stale
 * feature/presentation queues even if no subsequent block arrives.
 */
export class BrowserAudio {
  constructor({onPcm = () => {}, onStatus = () => {}, onDiscontinuity = () => {},
    maxDeliveryLagMs = 250} = {}) {
    if (!Number.isFinite(maxDeliveryLagMs) || maxDeliveryLagMs < 40) throw new RangeError('Invalid delivery lag limit');
    this.onPcm = onPcm; this.onStatus = onStatus; this.onDiscontinuity = onDiscontinuity;
    this.maxDeliveryLagMs = maxDeliveryLagMs;
    this.state = initial(); this.serial = 0; this.epoch = 0; this.session = null; this.disposed = false;
    this.devices = globalThis.navigator?.mediaDevices;
    this.deviceChanged = () => this.patch({deviceRevision: this.state.deviceRevision + 1});
    this.devices?.addEventListener?.('devicechange', this.deviceChanged);
  }
  timings(){return {deliveryLagMs:this.deliveryTimes?.summary(),receiveMs:this.receiveTimes?.summary()};}
  get status() {
    const state = {...this.state, rms: [...this.state.rms], peak: [...this.state.peak]};
    if (state.phase === 'running') {
      const age = state.lastReadEndMs === null ? now() - (this.session?.startedAt ?? now()) : now() - state.lastReadEndMs;
      state.signal = age > 500 ? 'stalled' : state.lastReadEndMs === null ? 'waiting' :
        Math.max(...state.peak) < 0.001 ? 'silent' : state.clippedSamples ? 'clipping' : 'healthy';
    } else state.signal = 'inactive';
    return state;
  }
  patch(partial, notify = true) {
    Object.assign(this.state, partial);
    if (notify) { try { this.onStatus(this.status); } catch { /* observer isolation */ } }
  }
  active(s) { return this.session === s && !this.disposed; }
  listen(s, target, event, handler) {
    const fn = e => { if (this.active(s)) handler(e); };
    target.addEventListener(event, fn);
    s.cleanups.push(() => target.removeEventListener(event, fn));
  }
  boundary(s, reason, active = false) {
    const epoch = ++this.epoch;
    if (s) {
      s.epoch = epoch; s.gated = active; s.lastSequence = 0; s.lastFrame = null;
      s.anchor = now() - s.context.currentTime * 1000;
      s.startedAt = now();
      s.node?.port.postMessage({type: 'gate', epoch, active});
    }
    this.patch({epoch, lastReadEndMs: null, deliveryLagMs: null, rms: [0, 0], peak: [0, 0], clippedSamples: 0}, false);
    try { this.onDiscontinuity({epoch, reason, at: now()}); } catch { this.state.consumerErrors++; }
  }
  release(s) {
    if (!s) return;
    for (const cleanup of s.cleanups.splice(0)) cleanup();
    stopStream(s.stream);
    if (s.node) { s.node.port.onmessage = null; s.node.port.close(); }
    for (const node of [s.source, s.node, s.gain]) { try { node?.disconnect(); } catch {} }
    if (s.element) { s.element.pause(); s.element.removeAttribute('src'); s.element.load(); }
    if (s.url) URL.revokeObjectURL(s.url);
    if (s.context.state !== 'closed') void s.context.close().catch(() => {});
  }
  stop(reason = 'stop') {
    ++this.serial;
    const s = this.session;
    this.session = null;
    this.release(s);
    this.boundary(null, reason);
    this.state = {...initial(), epoch: this.epoch, deviceRevision: this.state.deviceRevision};
    this.patch({});
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.stop('dispose');
    this.devices?.removeEventListener?.('devicechange', this.deviceChanged);
  }
  fail(s, error) {
    if (!this.active(s)) return;
    this.session = null; this.release(s); this.boundary(null, 'error');
    this.patch({phase: 'error', error: describeError(error), monitor: false});
  }
  /** spec: {kind:'tab'|'system'|'microphone'|'file'|'demo', file?, deviceId?}.
   * Call directly from a user activation. Switching stops the old source first,
   * even if the new permission request fails or is cancelled. */
  async start(spec) {
    if (this.disposed) throw new Error('BrowserAudio disposed');
    if (!['tab', 'system', 'microphone', 'file', 'demo'].includes(spec?.kind)) throw new TypeError('Unknown audio source');
    if (spec.kind === 'file' && !(spec.file instanceof Blob)) throw new TypeError('Select a local audio file');
    this.stop('source-switch');
    const serial = this.serial;
    this.patch({kind: spec.kind, phase: 'requesting', label: spec.kind === 'file' ? spec.file.name ?? 'Local file' : spec.kind});
    let context, pending;
    // All activation-sensitive calls happen before the first await.
    try {
      const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
      if (!Context || !globalThis.AudioWorkletNode) throw new Error('Web Audio with AudioWorklet is required (HTTPS or localhost).');
      context = new Context({sampleRate: SAMPLE_RATE, latencyHint: 'interactive'});
      if (context.sampleRate !== SAMPLE_RATE || !context.audioWorklet) throw new Error('This browser cannot provide the required 48 kHz AudioWorklet context.');
      pending = requestCapture(spec, this.devices);
    } catch (error) {
      if (context) void context.close().catch(() => {});
      this.patch({phase: 'error', error: describeError(error)});
      return false;
    }
    const s = {context, cleanups: [], spec, gated: false, startedAt: now(), epoch: this.epoch,
      lastSequence: 0, lastFrame: null, monitor: ['file','demo'].includes(spec.kind)};
    this.session = s;
    // Attach rejection handling immediately, including cancellation while initializing.
    const capture = Promise.resolve(pending).then(stream => {
      if (!this.active(s)) { stopStream(stream); return null; }
      s.stream = stream; return stream;
    });
    const resume = context.resume();
    try {
      const [stream] = await Promise.all([capture, resume, context.audioWorklet.addModule(workletUrl)]);
      if (!this.active(s) || serial !== this.serial) return false;
      s.node = new AudioWorkletNode(context, 'lightworks-pcm-tap', {numberOfInputs: 1,
        numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2,
        channelCountMode: 'explicit', channelInterpretation: 'speakers'});
      s.gain = context.createGain();
      s.gain.gain.value = s.monitor ? 0.65 : 0;
      s.node.connect(s.gain).connect(context.destination);
      s.node.port.onmessage = e => this.receive(s, e.data);
      this.listen(s, s.node, 'processorerror', () => this.fail(s, new Error('Audio processor failed. Start the source again.')));
      this.listen(s, context, 'statechange', () => this.sync(s, 'audio-context-' + context.state));
      this.patch({baseLatencyMs: Number.isFinite(context.baseLatency) ? context.baseLatency * 1000 : null,
        outputLatencyMs: Number.isFinite(context.outputLatency) ? context.outputLatency * 1000 : null, monitor: s.monitor});
      if (stream) this.attachStream(s, stream);
      else this.attachPlayback(s);
      s.ready = true;
      this.sync(s, 'source-ready');
      return true;
    } catch (error) {
      this.fail(s, error);
      return false;
    }
  }
  attachStream(s, stream) {
    const {kind} = s.spec;
    const surface = kind === 'microphone' ? null : validateDisplay(stream, kind);
    const tracks = stream.getAudioTracks();
    if (tracks.length !== 1) throw new Error('Expected one audio track.');
    const track = tracks[0];
    if (track.readyState === 'ended') throw new Error('Capture already ended.');
    s.track = track;
    // Only the audio track is connected. Keep display video track alive to retain
    // the browser's share indicator/session; never read, render or send its frames.
    s.source = s.context.createMediaStreamSource(new MediaStream([track]));
    s.source.connect(s.node);
    this.patch({label: track.label || kind, surface});
    for (const t of stream.getTracks()) {
      this.listen(s, t, 'ended', () => {
        this.session = null; this.release(s); this.boundary(null, 'capture-ended');
        this.patch({phase: 'ended', monitor: false});
      });
    }
    this.listen(s, track, 'mute', () => this.sync(s, 'track-muted'));
    this.listen(s, track, 'unmute', () => this.sync(s, 'track-unmuted'));
  }
  attachPlayback(s) {
    const element = new Audio();
    s.element = element;
    s.url = URL.createObjectURL(s.spec.kind === 'demo' ? demoBlob(s.context) : s.spec.file);
    // Do not retain user File after creating its object URL.
    s.spec = {kind: s.spec.kind};
    element.preload = 'metadata'; element.loop = s.spec.kind === 'demo';
    element.src = s.url;
    s.source = s.context.createMediaElementSource(element);
    s.source.connect(s.node);
    for (const name of ['playing','pause','waiting','seeking','seeked','ended','emptied']) {
      this.listen(s, element, name, () => {
        if (name === 'waiting' || name === 'seeking' || name === 'pause' || name === 'ended' || name === 'emptied')
          s.playing = false;
        if (name === 'playing' || (name === 'seeked' && !element.paused && element.readyState >= 3))
          s.playing = true;
        this.sync(s, name);
      });
    }
    for (const name of ['timeupdate','durationchange','loadedmetadata']) this.listen(s, element, name, () => {
      // Some engines do not emit seeking on a native loop wrap.
      if (s.lastPosition !== undefined && element.currentTime + 0.25 < s.lastPosition && s.gated)
        this.boundary(s, 'playback-wrap', true);
      s.lastPosition = element.currentTime;
      this.patch({position: element.currentTime, duration: Number.isFinite(element.duration) ? element.duration : null});
    });
    this.listen(s, element, 'error', () => this.fail(s, new Error('Local audio could not be decoded by this browser. Try WAV, MP3 or another supported format.')));
    this.patch({label: s.spec.kind === 'demo' ? 'Generated stereo diagnostic loop' : this.state.label});
  }
  sync(s, reason) {
    if (!this.active(s) || !s.ready) return;
    const contextRunning = s.context.state === 'running';
    const phase = !contextRunning ? 'suspended' : s.track?.muted ? 'muted' :
      s.element ? (s.element.ended ? 'ended' : s.playing && !s.element.paused && !s.element.seeking ? 'running' :
        s.element.paused ? 'paused' : 'buffering') : 'running';
    const running = phase === 'running';
    if (running !== s.gated) this.boundary(s, reason, running);
    this.patch({phase});
  }
  async play() {
    const s = this.session;
    if (!s?.element) return false;
    try {
      // Both calls before await preserve gesture permissions.
      await Promise.all([s.context.resume(), s.element.play()]);
      return this.active(s);
    } catch (error) {
      if (this.active(s)) this.patch({error: describeError(error)});
      return false;
    }
  }
  pause() {
    const s = this.session;
    if (s?.element) { s.playing = false; s.element.pause(); this.sync(s, 'pause'); }
  }
  seek(seconds) {
    const s = this.session;
    if (!s?.element || !Number.isFinite(seconds) || !Number.isFinite(s.element.duration)) return false;
    const target = Math.max(0, Math.min(seconds, s.element.duration));
    if (Math.abs(s.element.currentTime - target) < 0.001) return true;
    s.playing = false; s.lastPosition = target; this.boundary(s, 'seek'); s.element.currentTime = target;
    this.sync(s, 'seek'); return true;
  }
  async resumeContext() {
    const s = this.session;
    if (!s) return false;
    try { await s.context.resume(); this.sync(s, 'resume'); return this.active(s); }
    catch (error) { if (this.active(s)) this.patch({error: describeError(error)}); return false; }
  }
  /** Explicit opt-in monitoring for capture; use headphones, never loop back system audio. */
  setMonitor(enabled, volume = 0.65) {
    const s = this.session;
    if (!s?.gain || !Number.isFinite(volume)) return false;
    // Do not permit system/table capture loopback: captured playback is audible at source.
    if (enabled && ['system','tab'].includes(s.spec.kind)) return false;
    s.monitor = Boolean(enabled);
    s.gain.gain.setTargetAtTime(s.monitor ? Math.max(0, Math.min(1, volume)) : 0, s.context.currentTime, 0.01);
    this.patch({monitor: s.monitor}); return true;
  }
  receive(s, data) {
    if (data?.type !== 'pcm' || !(data.buffer instanceof ArrayBuffer)) return;
    const buffer = data.buffer;
    const started=now();
    this.deliveryTimes??=new SampleWindow(2048);this.receiveTimes??=new SampleWindow(2048);
    try {
      if (!this.active(s) || !s.gated || data.epoch !== s.epoch || buffer.byteLength !== BLOCK_FRAMES * 4) return;
      const readEndMs = now();
      const durationMs = BLOCK_FRAMES * 1000 / SAMPLE_RATE;
      const estimatedEndMs = s.anchor + (data.firstFrame + BLOCK_FRAMES) * 1000 / SAMPLE_RATE;
      // Relative context clock estimate, not physical source-to-speaker latency.
      const deliveryLagMs = Math.max(0, readEndMs - estimatedEndMs);
      this.deliveryTimes.add(deliveryLagMs);
      const missed = Math.max(0, data.sequence - s.lastSequence - 1);
      const gap = missed > 0 || (s.lastFrame !== null && data.firstFrame !== s.lastFrame + BLOCK_FRAMES);
      s.lastSequence = data.sequence; s.lastFrame = data.firstFrame;
      if (gap || deliveryLagMs > this.maxDeliveryLagMs) {
        this.state.dropped += missed + 1;
        this.boundary(s, gap ? 'pcm-gap' : 'stale-pcm', true);
        this.patch({});
        return;
      }
      const pcm = new Uint8Array(buffer).slice();
      const metrics = measurePcm(pcm);
      this.patch({...metrics, blocks: this.state.blocks + 1, lastReadEndMs: readEndMs, deliveryLagMs}, false);
      try { this.onPcm({format: FORMAT, sampleRate: SAMPLE_RATE, channels: 2, frames: BLOCK_FRAMES,
        epoch: s.epoch, sequence: data.sequence, firstFrame: data.firstFrame,
        estimatedStartMs: estimatedEndMs - durationMs, estimatedEndMs, readEndMs, pcm}); }
      catch { this.state.consumerErrors++; this.boundary(s, 'consumer-error', true); }
    } finally {
      // The worklet holds only eight blocks; recycle even rejected messages.
      this.receiveTimes.add(now()-started);
      if (this.active(s)) s.node.port.postMessage({type: 'recycle', buffer}, [buffer]);
    }
  }
}
