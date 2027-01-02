import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {wall,layouts,defineLayout,parseLayout,gridPoints,stripPoints,fromStudioCanvas,performancePoints,adaptPerformanceFrame,adaptRoomRGB,displayRGB,perceptualRGB,inspectFrame,project,paint,VirtualLightingRenderer} from '../../src/outputs/virtual-lighting/index.mjs';
import {decodeCapture,diagnosticFrame} from '../../examples/virtual-lighting/fixtures.mjs';
test('rehearsal geometry exactly matches pinned 25×10 serpentine formula',()=>{
  assert.equal(wall.points.length,250);
  for(let i=0;i<250;i++){const row=Math.floor(i/25),col=i%25;assert.deepEqual(performancePoints(wall)[i],{x:(row%2?24-col:col)/24,y:row/9});}
});
test('layouts serialize, preserve groups and reject malformed geometry',()=>{
  for(const l of layouts)assert.deepEqual(parseLayout(JSON.stringify(l)),l);
  assert.throws(()=>defineLayout({...wall,points:[wall.points[0],wall.points[0]]}),/Duplicate/);
  assert.throws(()=>defineLayout({...wall,points:[{id:'x',x:NaN,y:0}]}),/Invalid point/);
  assert.throws(()=>defineLayout({...wall,points:Array(1)}),/Invalid point/);
  assert.throws(()=>gridPoints(0,1));assert.throws(()=>stripPoints(1,{x:2,y:0},{x:1,y:1}));
  assert.equal(gridPoints(1,1)[0].x,.5);
  assert.equal(fromStudioCanvas({id:'c',name:'canvas',leds:[{id:'p',x:25,y:75,fixtureId:'f'}]},{revision:'r',width:2,height:1}).points[0].x,.25);
});
test('frame adapter preserves raw bytes and metadata, rejects incompatible frames',()=>{
  const f=diagnosticFrame(wall,0,'channels'),a=adaptPerformanceFrame({frame:f},wall);
  assert.deepEqual(a.pixels,f.pixels);f.pixels[0][0]=0;assert.equal(a.pixels[0][0],255);
  assert.throws(()=>adaptPerformanceFrame({...f,mappingRevision:'wrong'},wall),/revision/);
  assert.throws(()=>adaptPerformanceFrame({...f,pixels:[]},wall),/count/);
  assert.throws(()=>adaptPerformanceFrame({...f,pixels:Array(250)},wall),/RGBW/);
  assert.throws(()=>adaptPerformanceFrame({...f,pixels:f.pixels.map(()=>[0,0,0,256])},wall),/RGBW/);
  assert.deepEqual(displayRGB([0,0,0,255]),[255,183,115]);
  assert.deepEqual(displayRGB([255,200,200,255]),[255,255,255]);
  assert.equal(inspectFrame(a).count,250);assert.deepEqual(perceptualRGB([0,0,0]),[0,0,0]);assert.deepEqual(perceptualRGB([255,0,0]),[255,0,0]);assert.ok(perceptualRGB([16,0,0])[0]>16);
});
test('native RGB is explicit, zero-white and ordered',()=>{
  const f=adaptRoomRGB({surface:'twinkly-wall',rgb:wall.points.map(()=>[1,2,3])},wall,{at:10,effectId:'test',surface:'twinkly-wall'});
  assert.deepEqual(f.pixels[249],[1,2,3,0]);
  assert.throws(()=>adaptRoomRGB({surface:'floor14',rgb:[]},wall,{at:0,effectId:'test',surface:'twinkly-wall'}));
});
test('aspect ratio preserved on landscape, portrait and alternate layouts',()=>{
  for(const l of layouts)for(const [w,h] of [[1200,600],[350,700],[200,200]]){const p=project(l,w,h);assert.ok(Math.abs(p.width/p.height-l.width/l.height)<1e-9);assert.ok(p.points.every(q=>q.x>=0&&q.x<=w&&q.y>=0&&q.y<=h));}
});
test('captured upstream frames validate, move, and loop without remapping',()=>{
  for(const id of ['aurora','colour-tides']){const c=JSON.parse(readFileSync(new URL('../../examples/virtual-lighting/'+id+'.json',import.meta.url)));const fn=decodeCapture(c);
    const a=adaptPerformanceFrame(fn(0),wall),b=adaptPerformanceFrame(fn(1),wall);
    assert.notDeepEqual(a.pixels,b.pixels);assert.deepEqual(fn(0),fn(c.frames/c.fps));assert.ok(inspectFrame(a).lit>0);}
});
test('two instances coalesce frames, resize, select and dispose independently',()=>{
  let counter=0;const callbacks=new Map();
  globalThis.requestAnimationFrame=fn=>{callbacks.set(++counter,fn);return counter;};
  globalThis.cancelAnimationFrame=id=>callbacks.delete(id);
  globalThis.ResizeObserver=class{observe(){}disconnect(){this.disconnected=true;}};
  globalThis.window={devicePixelRatio:3,addEventListener(){},removeEventListener(){}};
  const ctx=new Proxy({createLinearGradient:()=>({addColorStop(){}}),createRadialGradient:()=>({addColorStop(){}})},{get(t,k){return t[k]??(()=>{});}});
  const canvas=()=>({width:0,height:0,getContext:()=>ctx,getBoundingClientRect:()=>({width:500,height:300}),addEventListener(){},removeEventListener(){}});
  const a=new VirtualLightingRenderer(canvas(),wall),b=new VirtualLightingRenderer(canvas(),layouts[1],{mode:'technical'});
  a.setFrame(diagnosticFrame(wall,1));a.setFrame(diagnosticFrame(wall,2));assert.equal(callbacks.size,2);assert.equal(a.frame.at,2000);assert.equal(b.frame,null);
  for(const [id,fn] of [...callbacks]){callbacks.delete(id);fn();}
  assert.equal(a.canvas.width,1000);assert.equal(a.canvas.height,600);
  assert.equal(a.diagnostics().uniqueFrames,1);assert.equal(a.diagnostics().coalesced,1);
  a.setFrame({...diagnosticFrame(wall,3),browserEvidenceAt:performance.now()-300,browserReceivedAt:performance.now()});
  for(const [id,fn] of [...callbacks]){callbacks.delete(id);fn();}
  assert.equal(a.frame,null);assert.equal(a.diagnostics().staleBeforeDraw,1);assert.equal(a.diagnostics().uniqueFrames,1);
  const p=project(wall,500,300).points[0];assert.equal(a.hitTest(p.x,p.y,500,300),0);
  a.setLayout(layouts[1]);assert.equal(a.frame,null);a.dispose();assert.equal(callbacks.size,0);b.dispose();
});
