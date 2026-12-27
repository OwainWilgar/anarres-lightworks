// Run with a local Performance build (CJS entry exporting renderEffect).
// node capture-upstream.mjs /path/to/annares-performance/dist/index.js
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {wall,performancePoints} from '../../src/outputs/virtual-lighting/layout.mjs';
const modulePath=process.argv[2];
if(!modulePath)throw Error('Provide local Performance dist/index.js or compatible module');
const mod=await import(pathToFileURL(resolve(modulePath)));
const renderEffect=mod.renderEffect??mod.default?.renderEffect;
if(typeof renderEffect!=='function')throw Error('Missing renderEffect');
const settings={effect:'aurora',color:'#31d8b6',secondary:'#6549df',white:0,colourStyle:'rich',brightness:45,speed:1,density:.5,fps:20,transitionMs:850};
for(const [effect,start] of [['aurora',12.25],['colour-tides',7.5]]){
  const fps=12,frames=72,bytes=[];
  for(let i=0;i<frames;i++)bytes.push(...renderEffect(effect,performancePoints(wall),{...settings,effect},start+i/fps).flat());
  if(bytes.length!==frames*wall.points.length*4||bytes.some(n=>!Number.isInteger(n)||n<0||n>255))throw Error('Unexpected capture');
  const data={effect,start,fps,frames,points:250,groupId:wall.id,mappingRevision:wall.revision,source:'Performance renderEffect, 1ee5309705b711c59cf27888cff22c4d9832543e',settings:{...settings,effect},bytes:Buffer.from(bytes).toString('base64')};
  writeFileSync(new URL(effect+'.json',import.meta.url),JSON.stringify(data)+'\n');
}
