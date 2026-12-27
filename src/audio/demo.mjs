/** Original deterministic diagnostic signal, generated locally; no recording,
 * external service, existing melody or third-party musical material.
 * Alternating stereo sweeps and transient pulses exercise analysis and meters. */
export function createDemoBuffer(context) {
  const duration = 8, rate = context.sampleRate;
  const buffer = context.createBuffer(2, duration * rate, rate);
  for (let c = 0; c < 2; c++) {
    const samples = buffer.getChannelData(c);
    for (let i = 0; i < samples.length; i++) {
      const t = i / rate;
      const beat = (t + c * 0.125) % 0.5;
      const transient = 0.18 * Math.sin(2 * Math.PI * (95 * beat - 25 * beat * beat)) * Math.exp(-beat * 22);
      const sweep = 0.09 * Math.sin(2 * Math.PI * (140 * t + (c + 1) * 8 * t * t));
      const fade = Math.min(1, t * 20, (duration - t) * 20);
      samples[i] = (transient + sweep) * fade;
    }
  }
  return buffer;
}
