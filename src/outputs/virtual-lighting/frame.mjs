/** Adapter for Performance FrameIntent or {frame: FrameIntent}. No interpretation. */
export function adaptPerformanceFrame(output, layout) {
  const frame=output?.frame ?? output;
  if(!frame || frame.groupId!==layout.id || frame.mappingRevision!==layout.revision)
    throw new Error('Frame group or mapping revision does not match layout');
  if(!Number.isFinite(frame.at)||frame.at<0 || typeof frame.effectId!=='string')
    throw new Error('Invalid frame metadata');
  if(!Array.isArray(frame.pixels)||frame.pixels.length!==layout.points.length)
    throw new Error('Pixel count does not match ordered layout');
  const pixels=Array.from(frame.pixels,(p,i)=>{
    if(!Array.isArray(p)||p.length!==4||Array.from(p).some(n=>!Number.isInteger(n)||n<0||n>255))
      throw new Error('Invalid RGBW pixel at '+i);
    return Object.freeze([...p]);
  });
  return Object.freeze({at:frame.at,groupId:frame.groupId,mappingRevision:frame.mappingRevision,
    effectId:frame.effectId,pixels:Object.freeze(pixels)});
}
/** Explicit alternate native room RGB contract; caller supplies identity/timing. */
export function adaptRoomRGB(projected, layout, {at,effectId,surface}) {
  if(projected?.surface!==surface || !Array.isArray(projected.rgb)||
    projected.rgb.some(p=>!Array.isArray(p)||p.length!==3)) throw new Error('Invalid native RGB surface');
  return adaptPerformanceFrame({at,effectId,groupId:layout.id,mappingRevision:layout.revision,
    pixels:projected.rgb.map(p=>[...p,0])},layout);
}
export const DEFAULT_WHITE=Object.freeze([255,183,115]);
export function displayRGB(pixel,white=DEFAULT_WHITE) {
  // Dedicated warm white contributes proportionally; we clip only the preview RGB.
  return [0,1,2].map(i=>Math.min(255,Math.round(pixel[i]+pixel[3]*white[i]/255)));
}
/** Illustrative exposure curve: preserves hue ratios, exact black and full-scale.
 * Hardware transfer is unknown; technical mode bypasses this display-only curve. */
export function perceptualRGB(rgb) {
  const peak=Math.max(...rgb);
  if(!peak)return [0,0,0];
  const gain=(peak/255)**(-.48);
  return rgb.map(n=>Math.min(255,Math.round(n*gain)));
}
export function inspectFrame(frame) {
  let lit=0,peak=0,sum=0,white=0;
  for(const p of frame.pixels){const max=Math.max(...p);if(max)lit++;peak=Math.max(peak,max);sum+=max;white+=p[3];}
  return {count:frame.pixels.length,lit,peak,mean:sum/frame.pixels.length,meanWhite:white/frame.pixels.length};
}
