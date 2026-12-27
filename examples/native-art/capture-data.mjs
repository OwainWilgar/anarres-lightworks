// Export exact shader source and paint uniforms for the optional headless EGL verifier.
import {vertex,shaderSources,works,prepare,paletteRGB} from '../../src/outputs/native-art/art-renderer.mjs';
import {vertexSource,fragmentSource} from '../../src/outputs/native-art/phase2d.mjs';
import {COMPOSITIONS} from '../../src/outputs/native-art/controls.mjs';
import {galleryFixtureAt,FIXTURES} from '../../src/outputs/native-art/fixtures.mjs';
import {screenPalettes} from '../../src/outputs/native-art/index.mjs';
import {readFileSync} from 'node:fs';
const p=Array.from(paletteRGB(screenPalettes['Copper / tide'])),dest=Array.from(paletteRGB(['#f3bd83','#9be2ea','#d0b2ed','#69c2ac']));
const data=(frame,at)=>{const {c,arc}=prepare(frame.score,at,frame.evidence);return {...Object.fromEntries(Object.entries(c).map(([k,v])=>[k,ArrayBuffer.isView(v)?Array.from(v):v])),arc,p,dest};};
const cases=[...works.map((w,i)=>({id:w.id,name:w.name,mode:'art',index:i,at:4100})),...COMPOSITIONS.map((w,i)=>({id:w.id,name:w.name,mode:'study',index:i,at:4100})),{id:'rest',name:'Silence',mode:'art',index:0,at:8900},{id:'engine',name:'Engine score · Confluence',mode:'art',index:11,at:6800}];
const doc=JSON.parse(readFileSync(new URL('./engine-replay.json',import.meta.url)));
console.log(JSON.stringify({vertex,shaderSources,vertexSource,fragmentSource,cases:cases.map(c=>({...c,uniforms:data(c.id==='engine'?doc.frames.find(f=>f.at===c.at):galleryFixtureAt(FIXTURES.at(-1),c.at),c.at)}))}));
