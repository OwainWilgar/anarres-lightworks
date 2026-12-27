export function decodeCapture(capture) {
  const data=Uint8Array.from(atob(capture.bytes),s=>s.charCodeAt(0));
  if(data.length!==capture.frames*capture.points*4)throw Error('Corrupt capture');
  return t=>{
    const i=Math.floor(Math.max(0,t)*capture.fps)%capture.frames,offset=i*capture.points*4;
    return {at:Math.round((capture.start+i/capture.fps)*1000),effectId:capture.effect,groupId:capture.groupId,
      mappingRevision:capture.mappingRevision,pixels:Array.from({length:capture.points},(_,j)=>Array.from(data.subarray(offset+j*4,offset+j*4+4)))};
  };
}
const clamp=x=>Math.max(0,Math.min(255,Math.round(x)));
/** Diagnostic motion and channel fixtures, NOT musical interpretation. */
export function diagnosticFrame(layout,t,kind='wave') {
  return {at:Math.round(t*1000),groupId:layout.id,mappingRevision:layout.revision,effectId:kind,
    pixels:layout.points.map((p,i)=>{
      if(kind==='channels')return [[255,0,0,0],[0,255,0,0],[0,0,255,0],[0,0,0,255],[0,0,0,0]][Math.floor(p.x*4.999)];
      if(kind==='index')return i===Math.floor(t*12)%layout.points.length?[0,0,0,255]:[0,0,0,0];
      const a=Math.max(0,Math.sin(p.x*8+p.y*4-t*1.6)),b=Math.max(0,Math.sin(p.y*9-p.x*3+t*1.1)),m=.16+.84*a*a;
      return [clamp(220*m*b*b),clamp(145*m*(1-b)),clamp(230*m),0];
    })};
}
