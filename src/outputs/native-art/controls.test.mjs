import test from 'node:test';
import assert from 'node:assert/strict';
import {adaptScore,makeControls,PITCH_WIDTH} from './controls.mjs';
import {FIXTURES,fixtureAt} from './fixtures.mjs';
const get=(id,t)=>fixtureAt(FIXTURES.find(f=>f.id===id),t);
test('causal hits, stable origins, no future or repeated synthetic attacks',()=>{
 const {score,evidence}=get('syncopation',250);
 const c=adaptScore(score,250,evidence);assert.equal(c.hits[0],.25);assert.ok(c.hits[1]>.8);
 assert.equal(c.hits[16],0);assert.ok(c.hits[17]>.7);
 assert.equal(adaptScore(score,249,evidence).gain,0);
 const later=adaptScore(score,330,evidence);assert.ok(Math.abs(later.hits[0]-.33)<1e-6);
 score.gestures.hits.push({at:300,kind:'kick',strength:1,x:0,y:0});
 assert.equal(adaptScore(score,330,evidence).hits[0],later.hits[0]);
});
test('held pitch, distinct voices, actual rests and stale frames clear reusable buffers',()=>{
 const {score,evidence}=get('bass',1000),c=makeControls();
 adaptScore(score,1000,evidence,c);assert.ok(c.levels[0]>.7);assert.equal(c.levels[1],0);
 assert.ok(c.pitch[(PITCH_WIDTH-1)*4+3]>0);assert.equal(c.pitch[(PITCH_WIDTH-1)*4+1],0);
 adaptScore(score,1500,evidence,c);assert.equal(c.gain,0);assert.ok(c.pitch.every(x=>!x));assert.ok(c.hits.every(x=>!x));
 const r=get('ensemble',8900);assert.equal(adaptScore(r.score,8900,r.evidence).gain,0);
});
test('chroma requires aligned, confident evidence; leadership is not a new voice',()=>{
 const {score,evidence}=get('harmony',1000);
 const c=adaptScore(score,1000,evidence);assert.ok(c.chroma[0]>.8);assert.equal(c.chroma[1],0);
 assert.ok(adaptScore(score,1000,{...evidence,at:999}).chroma.every(x=>!x));
 const x=get('ensemble',9000),y=get('ensemble',10600);
 assert.ok(adaptScore(x.score,9000,x.evidence).weights[1]>adaptScore(y.score,10600,y.evidence).weights[1]);
 assert.ok(adaptScore(y.score,10600,y.evidence).weights[2]>adaptScore(x.score,9000,x.evidence).weights[2]);
});

test('repeated bass samples sustain; a measured register change articulates once',()=>{
 const held=get('bass',1000);assert.ok(adaptScore(held.score,1000,held.evidence).plucks.every(x=>!x));
 const change=get('bass',2530);const c=adaptScore(change.score,2530,change.evidence);
 assert.ok(c.plucks[1]>.8);assert.ok(Math.abs(c.plucks[0]-.03)<1e-6);
});

