import test from 'node:test';
import assert from 'node:assert/strict';
import {surfaceSize,stageRegion,semanticPalette,repertoire,createNativeArtRenderer} from './index.mjs';
import {createReplay} from './replay.mjs';
import {fixtureAt,FIXTURES} from './fixtures.mjs';
import {adaptScore} from './controls.mjs';
import {readFileSync} from 'node:fs';
test('catalogue exposes twenty independent works',()=>{assert.equal(repertoire.length,20);assert.equal(new Set(repertoire.map(x=>x.id)).size,20);});
test('resolution budget and isotropic reference stage',()=>{
 assert.deepEqual(surfaceSize(1920,1080,{dpr:2}),[3840,2160]);
 const [w,h]=surfaceSize(1920,1080,{dpr:3,maxPixels:1_000_000});assert.ok(w*h<=1_000_000);
 for(const [x,y] of [[1920,1080],[500,900],[3440,1440]]){const r=stageRegion(x,y);assert.ok(Math.abs(r[2]/r[3]-x/y)<1e-8);assert.ok(r[0]<=0&&r[1]<=0);}
});
test('semantic resolution follows selected ids, missing roles retain explicit anchor',()=>{
 const palette={id:'a',pigments:[{id:'p',hex:'#102030'},{id:'q',hex:'#AABBCC'}]};
 assert.deepEqual(semanticPalette(palette,{paletteId:'a',rolePigments:{lead:'q',body:'p'}}),['#102030','#AABBCC','#AABBCC','#AABBCC']);
 assert.throws(()=>semanticPalette(palette,{paletteId:'wrong'}));assert.throws(()=>semanticPalette(palette,{paletteId:'a',rolePigments:{lead:'missing'}}));
});
test('replay uses last causal frame, rejects reordering and stale frames black out',()=>{
 const f1={at:1000,...fixtureAt(FIXTURES[2],1000)},f2={at:2000,...fixtureAt(FIXTURES[2],2000)};
 const r=createReplay({version:1,frames:[f1,f2]});assert.equal(r.at(999).score,null);assert.equal(r.at(1501).score.at,1000);assert.equal(adaptScore(r.at(1501).score,1501).gain,0);
 assert.throws(()=>createReplay({version:1,frames:[f2,f1]}));
});
test('actual upstream score capture has causal frames, multiple voices and black rest',()=>{
 const doc=JSON.parse(readFileSync(new URL('../../../examples/native-art/engine-replay.json',import.meta.url)));
 const r=createReplay(doc);assert.equal(r.end,12000);assert.ok(new Set(doc.frames.map(f=>f.score.voices.lead)).size>=3);
 for(const f of doc.frames){for(const h of f.score.gestures.hits)assert.ok(h.at<=f.at);for(const p of f.score.gestures.pitches)assert.ok(p.at<=f.at);}
 const f=r.at(8200);assert.equal(adaptScore(f.score,f.at,f.evidence).gain,0);
});
test('clear and disposal are per instance; no WebGL context fails clearly',()=>{
 const calls=[];const gl={FRAMEBUFFER:1,SCISSOR_TEST:2,COLOR_BUFFER_BIT:3,bindFramebuffer(){},disable(){},colorMask(){},clearColor(){},clear(){calls.push(1);}};
 const a=createNativeArtRenderer({},{gl}),b=createNativeArtRenderer({},{gl});a.clear();b.clear();a.dispose();a.dispose();assert.throws(()=>a.clear());b.clear();assert.equal(calls.length,3);
 assert.throws(()=>createNativeArtRenderer({getContext:()=>null}),/WebGL2/);
});
