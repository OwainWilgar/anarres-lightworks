import test from 'node:test';
import assert from 'node:assert/strict';
import {works,shaderSources,paletteRGB,prepare} from './art-renderer.mjs';
import {FIXTURES,fixtureAt} from './fixtures.mjs';
test('fourteen unique executable shader bodies',()=>{assert.equal(works.length,14);assert.equal(new Set(works.map(w=>w.id)).size,14);assert.equal(new Set(shaderSources).size,14);});
test('manual colour ratios and monochrome selection survive',()=>{const a=paletteRGB(['#804020']);for(let i=0;i<4;i++){assert.ok(Math.abs(a[i*3]-128/255)<1e-6);assert.ok(Math.abs(a[i*3+1]-64/255)<1e-6);assert.ok(Math.abs(a[i*3+2]-32/255)<1e-6);}assert.throws(()=>paletteRGB(['red']));});
test('causal freshness and silence',()=>{const f=fixtureAt(FIXTURES.at(-1),4200);assert.equal(prepare(f.score,4199,f.evidence).c.gain,0);assert.equal(prepare(f.score,4700,f.evidence).c.gain,0);assert.equal(prepare(null,4200,null).c.gain,0);assert.equal(prepare({...f.score,quiet:true},4200,f.evidence).c.gain,0);assert.equal(prepare(f.score,4200,f.evidence).c.gain,1);});
test('fixture and passage controls deterministic',()=>{const f=fixtureAt(FIXTURES.at(-1),4200);const s={...f.score,passage:{build:.6,arrival:.4,release:.2},phrase:{strength:.7}};const a=prepare(s,4200,f.evidence),b=prepare(s,4200,f.evidence);assert.deepEqual(a,b);assert.deepEqual(a.arc,[.6,.4,.2,.7]);assert.ok(a.c.pitch.some(x=>x>0));});

