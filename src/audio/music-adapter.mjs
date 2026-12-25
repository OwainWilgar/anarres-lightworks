import { FORMAT, BLOCK_FRAMES } from './pcm.mjs';

/** Adapter boundary, no dependency on Node or the Music implementation.
 * Supply createBytes (e.g. bytes => Buffer.from(bytes)) in the runtime.
 * Consumer must be synchronous and own its producer/feature lifecycle. */
export function musicAdapter({producer, createBytes = bytes => bytes, onResult = () => {},
  clearPresentation = () => {}, withAttacks = false}) {
  let epoch = null;
  let sequence = 0;
  return {
    onDiscontinuity(event) {
      epoch = event.epoch; sequence = 0;
      try { producer.reset(); } finally { clearPresentation(event); }
    },
    onPcm(block) {
      if (block.format !== FORMAT || block.sampleRate !== 48000 || block.channels !== 2 ||
          block.frames !== BLOCK_FRAMES || !(block.pcm instanceof Uint8Array) ||
          block.pcm.byteLength !== BLOCK_FRAMES * 4 || !Number.isFinite(block.readEndMs) ||
          block.readEndMs < BLOCK_FRAMES / 48) throw new Error('Invalid Music PCM block');
      if (epoch !== null && (block.epoch < epoch || (block.epoch === epoch && block.sequence <= sequence))) return;
      if (epoch !== block.epoch || block.sequence !== sequence + 1) {
        epoch = block.epoch; sequence = 0;
        try { producer.reset(); } finally { clearPresentation({epoch, reason: 'adapter-gap', at: block.readEndMs}); }
      }
      sequence = block.sequence;
      const bytes = createBytes(block.pcm);
      const result = withAttacks ? producer.pushPcmWithAttacks(bytes, block.readEndMs) :
        producer.pushPcm(bytes, block.readEndMs);
      onResult(result, block);
    }
  };
}
