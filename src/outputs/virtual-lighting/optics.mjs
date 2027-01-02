// Display-only optical response. Incoming RGBW bytes are assumed to represent
// relative emitted power (not sRGB image samples); calibrate response if needed.
export const DEFAULT_OPTICS=Object.freeze({
  exposure:1, emitterScale:1, glow:1, collective:1, reflection:1,
  response:1, white:Object.freeze([255,183,115]),
  channelGain:Object.freeze([1.35,1,1.55])
});
const bounded=(v,d,lo,hi)=>Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):d;
const triple=(v,d,hi)=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite)
  ?v.map(x=>bounded(x,0,0,hi)):d;
export function opticalProfile(options={}){
  const d=DEFAULT_OPTICS;
  return {exposure:bounded(options.exposure,d.exposure,.1,8),
    emitterScale:bounded(options.emitterScale,d.emitterScale,.25,3),
    glow:bounded(options.glow,d.glow,0,3),collective:bounded(options.collective,d.collective,0,3),
    reflection:bounded(options.reflection,d.reflection,0,3),response:bounded(options.response,d.response,.5,2.5),
    white:triple(options.white,d.white,255),channelGain:triple(options.channelGain,d.channelGain,4)};
}
// Interleaved instance: centre(2), radiance(3), support radii(4),
// scale amplitudes(4), core sharpness(1). No artificial light floor.
export const OPTICAL_STRIDE=14;
export function writeEmitter(out,o,pixel,x,y,pitch,p){
  const r=(pixel[0]/255)**p.response,g=(pixel[1]/255)**p.response,
    b=(pixel[2]/255)**p.response,w=(pixel[3]/255)**p.response;
  const intensity=Math.min(1,Math.max(r,g,b,w));
  const t=Math.sqrt(intensity), footprint=intensity**.7;
  out[o]=x;out[o+1]=y;
  out[o+2]=(r+w*p.white[0]/255)*p.channelGain[0];
  out[o+3]=(g+w*p.white[1]/255)*p.channelGain[1];
  out[o+4]=(b+w*p.white[2]/255)*p.channelGain[2];
  out[o+5]=pitch*p.emitterScale*(.048+.14*footprint);
  out[o+6]=pitch*p.emitterScale*(.19+.87*t);
  out[o+7]=pitch*(.65+2.0*t);
  out[o+8]=pitch*(1.6+5.8*t);
  out[o+9]=3.8+2*t;
  out[o+10]=p.glow*(.065+.48*t);
  out[o+11]=p.collective*.075*footprint;
  out[o+12]=p.reflection*.012*footprint;
  out[o+13]=5.8-2.8*t;
  return intensity;
}
export function encodeSRGB(v){return v<=.0031308?12.92*v:1.055*v**(1/2.4)-.055;}
// Common peak compression preserves radiance ratios and does not clip RGBW
// channels independently. Display encoding occurs after light summation.
export function toneMap(rgb,exposure=1){
  const peak=Math.max(...rgb)*exposure;
  return rgb.map(v=>encodeSRGB(Math.max(0,v*exposure)/(1+peak)));
}
// Truncated, edge-zero Gaussian support, continuous at the quad boundary.
export function opticalKernel(distance,sharpness){
  if(distance>=1)return 0;
  const edge=Math.exp(-sharpness);
  return (Math.exp(-sharpness*distance*distance)-edge)/(1-edge);
}
