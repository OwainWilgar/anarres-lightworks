import { BLOCK_FRAMES, encodeStereo } from './pcm.mjs';

const POOL_BLOCKS=8;

/** Eight transferable buffers bound outstanding main-thread messages. A stalled
 * consumer drops complete blocks rather than growing a queue. No audio logging. */
class PcmTap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.pool = Array.from({length: POOL_BLOCKS}, () => new ArrayBuffer(BLOCK_FRAMES * 4));
    this.active = false; this.epoch = 0; this.sequence = 0;
    this.offset = 0; this.view = null; this.firstFrame = 0;
    this.port.onmessage = ({data}) => {
      if (data.type === 'recycle' && data.buffer?.byteLength === BLOCK_FRAMES * 4 && this.pool.length < POOL_BLOCKS)
        this.pool.push(data.buffer);
      if (data.type === 'gate') {
        if (this.view) this.pool.push(this.view.buffer);
        this.view = null; this.offset = 0; this.active = data.active;
        this.epoch = data.epoch; this.sequence = 0;
      }
    };
  }
  process(inputs, outputs) {
    const input = inputs[0] ?? [];
    const output = outputs[0] ?? [];
    // Pass through only to the separately controlled monitoring gain.
    for (let ch = 0; ch < output.length; ch++) {
      const source = input[ch] ?? input[0];
      if (source) output[ch].set(source); else output[ch].fill(0);
    }
    if (!this.active) return true;
    const frames = output[0]?.length ?? input[0]?.length ?? 128;
    for (let i = 0; i < frames;) {
      if (!this.offset) {
        this.firstFrame = currentFrame + i;
        const buffer = this.pool.pop();
        this.view = buffer ? new DataView(buffer) : null;
      }
      const count = Math.min(frames - i, BLOCK_FRAMES - this.offset);
      if (this.view) encodeStereo(input[0], input[1], i, count, this.view, this.offset);
      this.offset += count; i += count;
      if (this.offset === BLOCK_FRAMES) {
        const sequence = ++this.sequence;
        if (this.view) {
          const buffer = this.view.buffer;
          this.port.postMessage({type: 'pcm', epoch: this.epoch, sequence,
            firstFrame: this.firstFrame, buffer}, [buffer]);
        }
        this.view = null; this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor('lightworks-pcm-tap', PcmTap);
