import test from 'node:test';
import assert from 'node:assert/strict';
import { BrowserAudio } from '../../src/audio/index.mjs';
class Node extends EventTarget {
  constructor(){super();this.gain={value:0,setTargetAtTime:v=>this.gain.value=v};}
  connect(next){return next;} disconnect(){}
}
class Context extends EventTarget {
  constructor(){super();this.sampleRate=48000;this.state='running';this.currentTime=0;this.destination=new Node();this.audioWorklet={addModule:async()=>{}};}
  resume(){this.state='running';return Promise.resolve();}
  close(){this.state='closed';return Promise.resolve();}
  createGain(){return new Node();}
  createMediaStreamSource(){return new Node();}
}
class Worklet extends Node {
  constructor(){super();this.sent=[];this.port={postMessage:m=>this.sent.push(m),close(){},onmessage:null};}
}
class Track extends EventTarget {
  constructor(kind,surface){super();this.kind=kind;this.surface=surface;this.readyState='live';this.muted=false;this.label=kind;}
  stop(){this.readyState='ended';}
  getSettings(){return {displaySurface:this.surface};}
  end(){this.stop();this.dispatchEvent(new Event('ended'));}
}
class Stream {
  constructor(tracks){this.tracks=tracks;}
  getTracks(){return this.tracks;} getAudioTracks(){return this.tracks.filter(t=>t.kind==='audio');}
  getVideoTracks(){return this.tracks.filter(t=>t.kind==='video');}
}
class Media extends EventTarget {
  getUserMedia(){return this.promise;} getDisplayMedia(){return this.promise;}
}
const media=new Media();
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{mediaDevices:media}});
globalThis.AudioContext=Context;globalThis.AudioWorkletNode=Worklet;globalThis.MediaStream=Stream;
const audioTrack=()=>new Track('audio');
test('late grants after stop are immediately released',async()=>{
  let resolve; media.promise=new Promise(r=>resolve=r);
  const owner=new BrowserAudio();
  const start=owner.start({kind:'microphone'});
  owner.stop();const track=audioTrack();resolve(new Stream([track]));
  assert.equal(await start,false);assert.equal(track.readyState,'ended');assert.equal(owner.status.phase,'idle');
  owner.dispose();
});
test('display missing audio fails; valid tab mute, resume, end and cleanup',async()=>{
  const events=[];const owner=new BrowserAudio({onDiscontinuity:e=>events.push(e.reason)});
  const v=new Track('video','browser');media.promise=Promise.resolve(new Stream([v]));
  assert.equal(await owner.start({kind:'tab'}),false);assert.equal(v.readyState,'ended');assert.equal(owner.status.phase,'error');
  const v2=new Track('video','browser'),a=audioTrack();media.promise=Promise.resolve(new Stream([v2,a]));
  assert.equal(await owner.start({kind:'tab'}),true);assert.equal(owner.status.phase,'running');
  assert.equal(owner.setMonitor(true),false);
  a.muted=true;a.dispatchEvent(new Event('mute'));assert.equal(owner.status.phase,'muted');
  a.muted=false;a.dispatchEvent(new Event('unmute'));assert.equal(owner.status.phase,'running');
  media.dispatchEvent(new Event('devicechange'));assert.equal(owner.status.deviceRevision,1);
  v2.end();assert.equal(a.readyState,'ended');assert.equal(owner.status.phase,'ended');
  assert.ok(events.includes('capture-ended'));owner.dispose();
});
test('PCM delivery, gap, stale epoch, observer failure and recycling',async()=>{
  const output=[];const owner=new BrowserAudio({onPcm:b=>output.push(b),onStatus:()=>{throw Error('observer');}});
  media.promise=Promise.resolve(new Stream([audioTrack()]));
  assert.equal(await owner.start({kind:'microphone'}),true);
  const s=owner.session;
  let first=0;const push=(sequence,epoch=s.epoch)=>{s.anchor=performance.now()-(first+1024)/48;
    owner.receive(s,{type:'pcm',sequence,epoch,firstFrame:first,buffer:new ArrayBuffer(4096)});first+=1024;};
  push(1);assert.equal(output.length,1);assert.equal(output[0].pcm.byteLength,4096);assert.equal(owner.status.signal,'silent');
  const old=s.epoch;push(3);assert.equal(output.length,1);assert.ok(s.epoch>old);assert.equal(owner.status.dropped,2);
  push(4,old);assert.equal(output.length,1);
  push(1);assert.equal(output.length,2);
  assert.equal(s.node.sent.filter(m=>m.type==='recycle').length,4);
  owner.dispose();assert.equal(s.stream.getAudioTracks()[0].readyState,'ended');
});

class MediaElement extends EventTarget {
  constructor(){super();this.paused=true;this.ended=false;this.seeking=false;this.currentTime=0;this.duration=8;this.readyState=4;}
  play(){this.paused=false;this.dispatchEvent(new Event('playing'));return Promise.resolve();}
  pause(){this.paused=true;this.dispatchEvent(new Event('pause'));}
  removeAttribute(){this.src='';}
  load(){}
}
globalThis.Audio=MediaElement;
Context.prototype.createMediaElementSource=function(){return new Node();};
Context.prototype.createBuffer=function(ch,length,rate){
  const data=Array.from({length:ch},()=>new Float32Array(length));
  return {length,sampleRate:rate,getChannelData:i=>data[i]};
};
test('file transport, seek, pause/resume, decode failure and switch release URL',async()=>{
  const owner=new BrowserAudio();
  const file=new Blob(['fixture'],{type:'audio/wav'});
  assert.equal(await owner.start({kind:'file',file}),true);
  const s=owner.session;
  assert.equal(owner.status.phase,'paused');assert.equal(owner.status.monitor,true);
  s.element.dispatchEvent(new Event('loadedmetadata'));
  assert.equal(owner.status.duration,8);
  assert.equal(await owner.play(),true);assert.equal(owner.status.phase,'running');
  const epoch=owner.status.epoch;owner.pause();assert.equal(owner.status.phase,'paused');assert.ok(owner.status.epoch>epoch);
  await owner.play();assert.equal(owner.seek(4),true);assert.equal(owner.status.phase,'buffering');
  s.element.dispatchEvent(new Event('seeked'));assert.equal(owner.status.phase,'running');
  s.element.dispatchEvent(new Event('error'));assert.equal(owner.status.phase,'error');assert.equal(s.context.state,'closed');
  assert.equal(s.element.src,'');assert.equal(owner.session,null);
  owner.dispose();
});
test('generated demo WAV is stereo 48k with real non-zero samples; switching cleans media',async()=>{
  const owner=new BrowserAudio();
  assert.equal(await owner.start({kind:'demo'}),true);
  const s=owner.session,url=s.url;
  const data=await (await fetch(url)).arrayBuffer(),v=new DataView(data);
  assert.equal(new TextDecoder().decode(data.slice(0,4)),'RIFF');
  assert.equal(v.getUint16(22,true),2);assert.equal(v.getUint32(24,true),48000);
  assert.equal(v.getUint16(34,true),16);assert.equal(data.byteLength,44+8*48000*4);
  assert.ok(new Uint8Array(data,44).some(x=>x!==0));
  assert.equal(s.element.loop,true);
  media.promise=Promise.resolve(new Stream([audioTrack()]));
  assert.equal(await owner.start({kind:'microphone'}),true);
  assert.equal(s.context.state,'closed');await assert.rejects(fetch(url));
  assert.equal(owner.status.monitor,false);owner.dispose();
});
test('permission denial and stale PCM after a stalled main thread',async()=>{
  const owner=new BrowserAudio();
  const rejected=Promise.reject(Object.assign(new Error('cancelled'),{name:'NotAllowedError'}));
  media.promise=rejected;
  assert.equal(await owner.start({kind:'tab'}),false);assert.match(owner.status.error,/cancelled/);
  media.promise=Promise.resolve(new Stream([audioTrack()]));
  await owner.start({kind:'microphone'});
  const s=owner.session,epoch=s.epoch;
  s.anchor=performance.now()-1000;
  owner.receive(s,{type:'pcm',epoch,sequence:1,firstFrame:0,buffer:new ArrayBuffer(4096)});
  assert.equal(owner.status.blocks,0);assert.equal(owner.status.dropped,1);assert.ok(s.epoch>epoch);
  owner.dispose();
});
