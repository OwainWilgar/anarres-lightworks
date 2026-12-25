import test from 'node:test';
import assert from 'node:assert/strict';
import {quantize, encodeStereo, measurePcm, BLOCK_FRAMES, FORMAT} from '../../src/audio/pcm.mjs';
import {displayOptions, validateDisplay, microphoneOptions, describeError} from '../../src/audio/sources.mjs';
import {musicAdapter} from '../../src/audio/music-adapter.mjs';
test('PCM signed LE, clipping, mono duplication and invalid samples', () => {
  assert.equal(quantize(-1), -32768); assert.equal(quantize(1), 32767);
  assert.equal(quantize(NaN), 0); assert.equal(quantize(Infinity), 0);
  const data = new Uint8Array(16);
  encodeStereo([-1,1,NaN,2], undefined, 0, 4, new DataView(data.buffer));
  assert.deepEqual([...data], [0,128,0,128,255,127,255,127,0,0,0,0,255,127,255,127]);
  assert.equal(measurePcm(data).clippedSamples, 6);
});
test('stereo isolation, partial writes and RMS', () => {
  const data = new Uint8Array(8);
  encodeStereo([0,.5], [0,-.5], 1, 1, new DataView(data.buffer), 1);
  assert.deepEqual([...data], [0,0,0,0,0,64,0,192]);
  assert.deepEqual(measurePcm(data).peak, [.5,.5]);
  assert.ok(Math.abs(measurePcm(data).rms[0] - Math.sqrt(.125)) < 1e-9);
});
test('picker preferences and microphone constraints', () => {
  assert.equal(displayOptions('tab').systemAudio,'exclude');
  assert.equal(displayOptions('system').systemAudio,'include');
  assert.equal(displayOptions('tab').audio.suppressLocalAudioPlayback,false);
  assert.equal(microphoneOptions('mic1').audio.deviceId.exact,'mic1');
  assert.equal(microphoneOptions().audio.autoGainControl,false);
  assert.match(describeError({name:'NotAllowedError'}), /cancelled/);
});
test('missing audio / wrong surface shuts down all tracks', () => {
  let stopped = 0;
  const video = {getSettings:()=>({displaySurface:'monitor'}),stop:()=>stopped++};
  const audio = {stop:()=>stopped++};
  const stream = {getVideoTracks:()=>[video],getAudioTracks:()=>[audio],getTracks:()=>[video,audio]};
  assert.throws(()=>validateDisplay(stream,'tab'),/Wrong capture surface/);
  assert.equal(stopped,2);
  assert.throws(()=>validateDisplay({...stream,getAudioTracks:()=>[]},'system'),/No shareable audio/);
  assert.equal(stopped,4);
  assert.equal(validateDisplay(stream,'system'),'monitor');
});
test('Music adapter resets, preserves timestamp, uses exact byte payload and attack lane', () => {
  const calls = [];
  const producer = {reset:()=>calls.push('reset'),pushPcmWithAttacks:(bytes,t)=>{calls.push([Buffer.isBuffer(bytes),bytes.length,t]);return 'batch';}};
  const adapter = musicAdapter({producer,createBytes:b=>Buffer.from(b),withAttacks:true,
    onResult:r=>calls.push(r),clearPresentation:e=>calls.push(e.reason)});
  const block = {format:FORMAT,sampleRate:48000,channels:2,frames:BLOCK_FRAMES,
    pcm:new Uint8Array(4096),readEndMs:100,epoch:2,sequence:1};
  adapter.onDiscontinuity({epoch:2,reason:'start'});
  adapter.onPcm(block);
  adapter.onPcm({...block,sequence:3,readEndMs:143});
  adapter.onPcm({...block,epoch:1});
  assert.deepEqual(calls,['reset','start',[true,4096,100],'batch','reset','adapter-gap',[true,4096,143],'batch']);
  assert.throws(()=>adapter.onPcm({...block,sampleRate:44100}),/Invalid Music PCM/);
});
