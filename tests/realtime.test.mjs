import test from 'node:test';
import assert from 'node:assert/strict';
import {encodeWire,decodeWire,encodeFrames,decodeFrames} from '../dist/integrations/wire.js';
import {LightworksRuntime,fixtureMusic,fixturePerformance,DiagnosticTarget} from '../dist/index.js';

test('binary envelope preserves exact ordered PCM and frame metadata/RGBW',()=>{
  const pcm=new Uint8Array([0,255,128,42,255,0,7,8]);
  const packet=decodeWire(encodeWire({chunks:[{length:pcm.length,firstFrame:4096,readEndMs:88,streamId:'epoch'}]},[pcm]));
  assert.deepEqual(packet.payload,pcm);assert.equal(packet.header.chunks[0].firstFrame,4096);
  const original={sessionId:'a',revision:4,epoch:5,sequence:6,mapping:{id:'wall',revision:'v1'},submittedAt:90,evidenceAt:20,presentationAt:30,pixels:[[0,255,128,1],[255,0,2,127]]};
  const decoded=decodeFrames(encodeFrames([original,null],22,100));
  assert.equal(decoded.serial,22);assert.equal(decoded.serviceNow,100);
  const {rgbw,...frame}=decoded.frames[0];assert.deepEqual(frame,original);
  assert.deepEqual([...rgbw],original.pixels.flat());assert.equal(decoded.frames[1],null);
  assert.throws(()=>decodeWire(new Uint8Array(3)),/Invalid/);
  assert.throws(()=>encodeFrames([{...original,pixels:[[1,2,3,256]]}],1,0),/Invalid RGBW/);
  assert.throws(()=>decodeFrames(encodeWire({frames:[{count:2}]},[pcm.subarray(0,4)])),/Invalid pixel span/);
  assert.throws(()=>decodeFrames(encodeWire({frames:[]},[pcm])),/trailing/);
});
test('60 Hz evaluation is independent of 1024-sample evidence cadence and shared by two targets',()=>{
  const runtime=new LightworksRuntime(fixtureMusic());
  assert.equal(runtime.delayMs,0);
  const targets=[new DiagnosticTarget(),new DiagnosticTarget()];
  targets.forEach((target,i)=>runtime.addSession({id:String(i),target,performance:fixturePerformance(),maxFps:60}));
  let sample=0;
  for(let now=0;now<=10000;now+=4){
    while((sample+1024)/48<=now){const first=sample;sample+=1024;runtime.ingest({bytes:new Uint8Array(4096),readEndMs:sample/48,firstFrame:first,streamId:'source'},now);}
    runtime.tick(now);
  }
  const d=runtime.diagnostics();assert.ok(d.analysed>460&&d.analysed<480);
  for(const session of d.sessions){assert.ok(session.frames>=590&&session.frames<=600);assert.equal(session.dropped,0);}
  assert.equal(targets[0].sequence,targets[1].sequence);
  runtime.reset();assert.equal(targets[0].frame,null);runtime.close();
});

test('frame delivery and ingress are separate and delayed replies cannot cross a source reset',async()=>{
  const {LiveLightworks}=await import('../src/application/live.mjs');
  const layout={id:'wall',revision:'v1'},frames=[],audio=[];
  let pending,now=1000,releaseAudio;
  const client={clockUncertaintyMs:0,serviceTime:t=>t??now,start:async()=>{},stop:async()=>{},reset:async()=>{},
    diagnostics:async()=>({diagnostics:{}}),audio:chunks=>{audio.push(chunks);return new Promise(r=>{releaseAudio=r;});},
    frame:()=>new Promise(r=>{pending=r;})};
  const live=new LiveLightworks({client,externalAudio:true});
  await live.prepare({displayOnly:true,sessions:[{id:'A'}]},[{id:'A',layout,target:{submit:f=>frames.push(f),clear(){}}}]);
  clearInterval(live.timer);
  live.ingest({epoch:1,firstFrame:0,pcm:new Uint8Array(4096),readEndMs:990});
  await Promise.resolve();await Promise.resolve();
  assert.equal(audio.length,1);
  live.fence();
  pending({serial:1,frames:[{sessionId:'A',epoch:1,evidenceAt:950,submittedAt:980,mapping:layout,pixels:[[1,2,3,4]]}]});
  await Promise.resolve();await Promise.resolve();
  assert.equal(frames.length,0);
  releaseAudio({});await live.job;
  // Complete pending reset, then fresh output is eligible independently of PCM.
  live.pump();await live.job;
  pending({serial:2,frames:[]});await Promise.resolve();await Promise.resolve();
  pending({serial:3,frames:[{sessionId:'A',epoch:2,evidenceAt:960,submittedAt:990,mapping:layout,pixels:[[1,2,3,4]]}]});
  await Promise.resolve();await Promise.resolve();
  assert.equal(frames.length,1);
  const stop=live.dispose();pending({serial:3,frames:[]});await stop;
});
