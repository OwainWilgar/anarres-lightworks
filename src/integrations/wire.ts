/** Bounded binary envelope: uint32 LE JSON header length, UTF-8 metadata, raw bytes.
 * No PCM or RGBW number-array serialization. Header defines ordered byte spans. */
const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
export function encodeWire(header:unknown,parts:readonly Uint8Array[]):Uint8Array<ArrayBuffer>{
  const meta=encoder.encode(JSON.stringify(header));
  const size=4+meta.length+parts.reduce((n,p)=>n+p.length,0);
  if(meta.length>65536||size>300000)throw Error('Wire envelope too large');
  const result=new Uint8Array(size);
  new DataView(result.buffer).setUint32(0,meta.length,true);
  result.set(meta,4);let at=4+meta.length;
  for(const p of parts){result.set(p,at);at+=p.length;}
  return result;
}
export function decodeWire(bytes:Uint8Array){
  if(bytes.length<4||bytes.length>300000)throw Error('Invalid wire envelope');
  const size=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0,true);
  if(size>65536||4+size>bytes.length)throw Error('Invalid wire header');
  return {header:JSON.parse(decoder.decode(bytes.subarray(4,4+size))),payload:bytes.subarray(4+size)};
}
export function encodeFrames(frames:readonly any[], serial:number,serviceNow:number){
  const parts:Uint8Array[]=[];
  const metadata=frames.map(f=>{
    if(!f)return null;
    const {pixels,...meta}=f;
    if(!Array.isArray(pixels)||pixels.length>1000)throw Error('Invalid pixel array');
    const data=new Uint8Array(pixels.length*4);
    for(let i=0;i<pixels.length;i++){
      const p=pixels[i];if(!Array.isArray(p)||p.length!==4||p.some((v:unknown)=>!Number.isInteger(v)||Number(v)<0||Number(v)>255))throw Error('Invalid RGBW');
      data.set(p,i*4);
    }
    parts.push(data);return {...meta,count:pixels.length};
  });
  return encodeWire({frames:metadata,serial,serviceNow},parts);
}
export function decodeFrames(bytes:Uint8Array){
  const {header,payload}=decodeWire(bytes);let at=0;
  if(!Array.isArray(header.frames)||header.frames.length>4)throw Error('Invalid frame list');
  const frames=header.frames.map((f:any)=>{
    if(f===null)return null;
    const {count,...meta}=f;
    if(!Number.isInteger(count)||count<0||count>1000||at+count*4>payload.length)throw Error('Invalid pixel span');
    const rgbw=payload.subarray(at,at+count*4);at+=count*4;
    // Compatibility port for existing Canvas renderer; packed view is available to GPU consumers.
    const pixels=Array.from({length:count},(_,i)=>[rgbw[i*4],rgbw[i*4+1],rgbw[i*4+2],rgbw[i*4+3]]);
    return {...meta,pixels,rgbw};
  });
  if(at!==payload.length)throw Error('Unexpected trailing frame bytes');
  return {...header,frames};
}
