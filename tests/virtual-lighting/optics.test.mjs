import test from 'node:test';
import assert from 'node:assert/strict';
import {opticalProfile,writeEmitter,OPTICAL_STRIDE,toneMap,opticalKernel,DEFAULT_OPTICS} from '../../src/outputs/virtual-lighting/optics.mjs';
const p=opticalProfile();
const emitter=pixel=>{const data=new Float32Array(OPTICAL_STRIDE);writeEmitter(data,0,pixel,10,20,35,p);return data;};
test('zero RGBW contributes no radiance; no intensity floor or artificial animation',()=>{
  const dark=emitter([0,0,0,0]);assert.deepEqual([...dark.slice(2,5)],[0,0,0]);
  assert.deepEqual(toneMap([0,0,0]),[0,0,0]);
  assert.deepEqual(emitter([12,3,100,4]),emitter([12,3,100,4]));
});
test('nonlinear intensity expands all four supports and strengthens illumination',()=>{
  const levels=[1,4,16,64,128,255].map(v=>emitter([v,0,0,0]));
  for(let i=1;i<levels.length;i++){
    for(let j=5;j<=12;j++)assert.ok(levels[i][j]>levels[i-1][j],`level ${i}, attribute ${j}`);
    assert.ok(levels[i][13]<levels[i-1][13]);
  }
});
test('white contribution is additive without clipping; channel response configurable',()=>{
  const mixed=emitter([255,0,0,255]);assert.ok(mixed[2]>2);assert.ok(mixed[3]>0);assert.ok(mixed[4]>0);
  const custom=opticalProfile({white:[0,0,255],channelGain:[1,1,1]});
  const data=new Float32Array(OPTICAL_STRIDE);writeEmitter(data,0,[0,0,0,255],0,0,1,custom);
  assert.deepEqual([...data.slice(2,5)],[0,0,1]);
  assert.deepEqual(DEFAULT_OPTICS.white,[255,183,115]);
});
test('display encoding is monotonic, saturates smoothly, and preserves primary identity',()=>{
  const levels=[0,.001,.01,.1,1,10,100].map(v=>toneMap([v,0,0]));
  for(let i=1;i<levels.length;i++){assert.ok(levels[i][0]>levels[i-1][0]);assert.ok(levels[i][0]<1);assert.equal(levels[i][1],0);}
  assert.ok(toneMap([1,.1,0])[0]>toneMap([1,.1,0])[1]);
  assert.equal(opticalKernel(0,4),1);assert.equal(opticalKernel(1,4),0);
  assert.ok(opticalKernel(.5,3)>opticalKernel(.5,6));
});
test('malformed calibration falls back or clamps; explicitly disabling scales works',()=>{
  const q=opticalProfile({exposure:NaN,response:99,glow:-1,collective:0,reflection:0,white:[NaN,0,0]});
  assert.equal(q.exposure,1);assert.equal(q.response,2.5);assert.equal(q.glow,0);assert.deepEqual(q.white,DEFAULT_OPTICS.white);
  const data=new Float32Array(OPTICAL_STRIDE);writeEmitter(data,0,[255,255,255,0],0,0,1,q);
  assert.deepEqual([...data.slice(10,13)],[0,0,0]);
});
