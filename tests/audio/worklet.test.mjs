import test from 'node:test';
import assert from 'node:assert/strict';
let Processor;
globalThis.AudioWorkletProcessor = class {
  constructor() { this.messages=[]; this.port={postMessage:(message,transfer)=>this.messages.push(structuredClone(message,{transfer}))}; }
};
globalThis.registerProcessor = (_, ctor) => { Processor=ctor; };
globalThis.currentFrame=0;
await import('../../src/audio/pcm-worklet.mjs');
function gate(p,epoch,active=true) { p.port.onmessage({data:{type:'gate',epoch,active}}); }
function quantum(p,frames=128) {
  const l=new Float32Array(frames).fill(.5),r=new Float32Array(frames).fill(-.25);
  const out=[new Float32Array(frames),new Float32Array(frames)];
  p.process([[l,r]],[out]);
  assert.equal(out[0][0],.5); assert.equal(out[1][0],-.25);
  globalThis.currentFrame+=frames;
}
test('worklet real processor module: exact blocks, transfer pool, dropped sequence, gate flush',()=>{
  const p=new Processor();
  gate(p,1);
  for(let i=0;i<8*10;i++) quantum(p);
  assert.equal(p.messages.length,8);
  assert.equal(p.messages[0].firstFrame,0);
  assert.equal(p.messages[1].firstFrame,1024);
  assert.equal(p.messages[0].buffer.byteLength,4096);
  assert.equal(new DataView(p.messages[0].buffer).getInt16(0,true),16384);
  const buffer=p.messages[0].buffer;
  p.port.onmessage({data:{type:'recycle',buffer}});
  for(let i=0;i<8;i++) quantum(p);
  assert.equal(p.messages.at(-1).sequence,11);
  p.port.onmessage({data:{type:'recycle',buffer:p.messages.at(-1).buffer}});
  quantum(p,127); gate(p,2,false); quantum(p,129);
  gate(p,3); for(let i=0;i<4;i++) quantum(p,256);
  assert.equal(p.messages.at(-1).epoch,3);
  assert.equal(p.messages.at(-1).sequence,1);
  assert.equal(p.messages.at(-1).firstFrame,11*1024+256);
});
