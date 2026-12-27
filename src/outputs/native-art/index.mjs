// Public presentation-only API. No timers, capture, device IO or musical inference.
import {works,createArtRenderer,defaultPalette,paletteRGB} from './art-renderer.mjs';
import {COMPOSITIONS} from './controls.mjs';
import {createDisplayRenderer} from './phase2d.mjs';
export {defaultPalette};
export const repertoire=Object.freeze([
 ...works.map(w=>({...w,renderer:'art',description:w.description})),
 ...COMPOSITIONS.map(w=>({...w,renderer:'phase2d',focus:'study',description:w.desc}))
].map(Object.freeze));
export const screenPalettes=Object.freeze({
 'Copper / tide':Object.freeze(['#e3a05c','#69c8df','#b89af0','#3eab9c']),
 'Ember / silk':Object.freeze(['#dd6434','#f1bd7e','#ed8b62','#93436e']),
 'Glacial':Object.freeze(['#4c9faf','#b7dde8','#8e93ed','#346baf']),
 'Orchard':Object.freeze(['#c69249','#a9d787','#df8867','#358f72']),
 'Monochrome':Object.freeze(['#d5b58b'])
});
const bounded=(v,lo,hi,d)=>Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):d;

/** The order is body, lead, rhythm/response, support. Host resolves creative
 * pigments; this function does not choose palette, resolve intent or infer hue. */
export function semanticPalette(palette,plan){
 if(!palette||!plan||palette.id!==plan.paletteId)throw Error('Palette plan mismatch');
 const get=role=>palette.pigments.find(p=>p.id===plan.rolePigments?.[role])?.hex;
 const anchor=get('lead')??get('body')??get('support')??get('rhythm');
 if(!anchor)throw Error('No resolved pigment');
 const colors=[get('body')??anchor,get('lead')??anchor,get('rhythm')??get('response')??anchor,get('support')??anchor];
 paletteRGB(colors);
 return colors;
}
export function surfaceSize(width,height,{scale=1,dpr=1,maxPixels=8_294_400}={}){
 const w=bounded(width,1,16384,1),h=bounded(height,1,16384,1);
 const factor=bounded(scale,.25,1,1)*bounded(dpr,1,3,1);
 const cap=Math.sqrt(bounded(maxPixels,1,16_777_216,8_294_400)/(w*h));
 const f=Math.min(factor,cap,16384/w,16384/h);
 return [Math.max(1,Math.floor(w*f)),Math.max(1,Math.floor(h*f))];
}
export function stageRegion(width,height){
 const aspect=width/Math.max(1,height);
 return aspect>=16/9?[(16/9-aspect)/2,0,aspect,1]:[0,(1-(16/9)/aspect)/2,16/9,(16/9)/aspect];
}
export function createNativeArtRenderer(canvas,{gl=canvas?.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false})}={}){
 if(!canvas||!gl)throw Error('Native art requires a WebGL2 canvas');
 let art,study,disposed=false;
 const ensure=()=>{if(disposed)throw Error('Renderer disposed');};
 return {
  resize(width,height,options){ensure();const [w,h]=surfaceSize(width,height,options);if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;return [w,h];},
  render(input,options={}){
   ensure();if(gl.isContextLost?.())return false;
   const look=options.look??'tide',work=repertoire.find(w=>w.id===look);
   if(!work)throw Error('Unknown native work: '+look);
   const region=options.region??stageRegion(gl.drawingBufferWidth,gl.drawingBufferHeight);
   const brightness=bounded(options.brightness,0,1,.75);
   const data={score:input?.score??null,evidence:input?.evidence??null,at:input?.at,...options,look,region,brightness};
   if(work.renderer==='art'){art??=createArtRenderer(gl);art.render(data);}
   else{study??=createDisplayRenderer(gl);study.render(data);}
   return true;
  },
  clear(){ensure();if(gl.isContextLost?.())return;gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.disable(gl.SCISSOR_TEST);gl.colorMask(true,true,true,true);gl.clearColor(0,0,0,1);gl.clear(gl.COLOR_BUFFER_BIT);},
  dispose(){if(disposed)return;disposed=true;art?.dispose();study?.dispose();}
 };
}
