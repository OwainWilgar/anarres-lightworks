import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {physicalWall,physicalWallLayout,performancePoints,layouts,wall} from '../src/outputs/virtual-lighting/layout.mjs';
import {primaryMusicChoices} from '../src/demo/music-selector.mjs';
import {adaptPerformanceFrame} from '../src/outputs/virtual-lighting/frame.mjs';
test('recovered wall is default and ordered points survive display aspect changes',()=>{
  assert.equal(layouts[0],physicalWall);assert.equal(physicalWall.points.length,250);
  const pts=performancePoints(physicalWall);
  assert.equal(createHash('sha256').update(JSON.stringify(pts)).digest('hex'),'729f1fef9f5f4afcbd61276df6975df9b697022b0a9c4ddf87aba764574e34f7');
  assert.deepEqual(pts,performancePoints(physicalWallLayout({width:2.4,height:1.6})));
  assert.notDeepEqual(pts,performancePoints(wall));assert.ok(layouts.includes(wall));
  const pixels=pts.map((_,i)=>[i,0,0,0]);
  const f=adaptPerformanceFrame({at:0,effectId:'index',groupId:physicalWall.id,mappingRevision:physicalWall.revision,pixels},physicalWall);
  assert.deepEqual(f.pixels,pixels);
  assert.throws(()=>adaptPerformanceFrame({...f,groupId:wall.id},physicalWall),/mapping/);
});
test('primary selector is an ordered presentation-only filter of catalogue IDs',()=>{
  const data=['expressive-flow','unrelated','expressive-evolved','classic-ensemble','expressive-ensemble'].map(id=>({id,name:id}));
  assert.deepEqual(primaryMusicChoices(data).map(e=>e.id),['expressive-ensemble','expressive-evolved','expressive-flow']);
  assert.equal(data.length,5);
});
test('output brightness guard preserves hue and white ratios and leaves eligible pixels unchanged',async()=>{
  const {limitOutputBrightness}=await import('../dist/repertoire/index.js');
  const original=[[100,50,0,25]];
  assert.equal(limitOutputBrightness(original,100),original);
  assert.deepEqual(limitOutputBrightness([[200,100,50,25]],50),[[128,64,32,16]]);
});
