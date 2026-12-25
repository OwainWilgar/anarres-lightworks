/** Browser/engine wire format; no Node Buffer or platform-endian assumptions. */
export const SAMPLE_RATE = 48000;
export const CHANNELS = 2;
export const BLOCK_FRAMES = 1024;
export const BYTES_PER_FRAME = 4;
export const FORMAT = 'pcm-s16le-stereo-48k';

/** NaN/Infinity are silence; saturation avoids signed wrap. */
export function quantize(sample) {
  const x = Number.isFinite(sample) ? Math.max(-1, Math.min(1, sample)) : 0;
  return Math.round(x * (x < 0 ? 32768 : 32767));
}

/** Convert a render quantum into the caller-owned block; duplicate mono.
 * Web Audio's speaker interpretation performs multichannel downmix upstream. */
export function encodeStereo(left, right, offset, count, view, frameOffset = 0) {
  for (let i = 0; i < count; i++) {
    const l = left?.[offset + i] ?? 0;
    const r = right?.[offset + i] ?? l;
    view.setInt16((frameOffset + i) * 4, quantize(l), true);
    view.setInt16((frameOffset + i) * 4 + 2, quantize(r), true);
  }
}

/** Compute diagnostics from exact delivered PCM, independently of monitor volume. */
export function measurePcm(pcm) {
  const v = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  let sumL = 0, sumR = 0, peakL = 0, peakR = 0, clipped = 0;
  const frames = pcm.byteLength / 4;
  for (let i = 0; i < frames; i++) {
    const l = Math.abs(v.getInt16(i * 4, true) / 32768);
    const r = Math.abs(v.getInt16(i * 4 + 2, true) / 32768);
    sumL += l * l; sumR += r * r;
    peakL = Math.max(peakL, l); peakR = Math.max(peakR, r);
    clipped += Number(l >= 32767 / 32768) + Number(r >= 32767 / 32768);
  }
  return { rms: [Math.sqrt(sumL / (frames || 1)), Math.sqrt(sumR / (frames || 1))],
    peak: [peakL, peakR], clippedSamples: clipped };
}
