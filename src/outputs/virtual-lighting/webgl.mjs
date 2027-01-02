import {OPTICAL_STRIDE,writeEmitter,opticalProfile} from './optics.mjs';
import {project} from './paint.mjs';

const spriteVertex=`#version 300 es
precision highp float;
layout(location=0) in vec2 centre;
layout(location=1) in vec3 radiance;
layout(location=2) in vec4 radii;
layout(location=3) in vec4 strengths;
layout(location=4) in float sharpness;
uniform vec2 view;
uniform bool broad;
out vec2 offset;
flat out vec3 light;
flat out vec4 sizes;
flat out vec4 gains;
flat out float coreSharpness;
void main(){
  vec2 corner=vec2((gl_VertexID==1||gl_VertexID==3)?1.:-1.,gl_VertexID>=2?1.:-1.);
  float radius=broad?max(strengths.z>0.?radii.z:0.,strengths.w>0.?radii.w:0.):max(radii.x,strengths.y>0.?radii.y:0.);
  offset=corner*radius;
  vec2 p=(centre+offset)/view;
  gl_Position=vec4(p.x*2.-1.,1.-p.y*2.,0.,1.);
  light=radiance;sizes=radii;gains=strengths;coreSharpness=sharpness;
}`;
const spriteFragment=`#version 300 es
precision highp float;
in vec2 offset;
flat in vec3 light;
flat in vec4 sizes;
flat in vec4 gains;
flat in float coreSharpness;
uniform bool broad;
out vec4 colour;
float kernel(float d,float k){
  if(d>=1.)return 0.;
  float e=exp(-k);
  return (exp(-k*d*d)-e)/(1.-e);
}
void main(){
  float d=length(offset);
  float power=broad
    ? gains.z*kernel(d/sizes.z,3.5)+gains.w*kernel(d/sizes.w,3.)
    : gains.x*kernel(d/sizes.x,coreSharpness)+gains.y*kernel(d/sizes.y,4.);
  // A restrained, intensity-dependent achromatic source highlight, not a white halo.
  float peak=max(light.r,max(light.g,light.b));
  float highlight=broad?0.:.12*smoothstep(.35,1.2,peak)*peak*gains.x*kernel(d/sizes.x,coreSharpness);
  colour=vec4(light*power+vec3(highlight),0.);
}`;
const screenVertex=`#version 300 es
precision highp float;
out vec2 uv;
void main(){
  vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));
  uv=p;gl_Position=vec4(p*2.-1.,0.,1.);
}`;
const screenFragment=`#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D fine;
uniform sampler2D diffuse;
uniform float exposure;
out vec4 colour;
vec3 srgb(vec3 x){
  return mix(12.92*x,1.055*pow(x,vec3(1./2.4))-.055,step(vec3(.0031308),x));
}
void main(){
  vec3 rgb=max(vec3(0.),(texture(fine,uv).rgb+texture(diffuse,uv).rgb)*exposure);
  float peak=max(rgb.r,max(rgb.g,rgb.b));
  colour=vec4(srgb(rgb/(1.+peak)),1.);
}`;
export const opticalShaders=Object.freeze({spriteVertex,spriteFragment,screenVertex,screenFragment});
function program(gl,vs,fs){
  const shaders=[];let result;
  try{
    for(const [kind,source] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){
      const s=gl.createShader(kind);shaders.push(s);gl.shaderSource(s,source);gl.compileShader(s);
      if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
    }
    result=gl.createProgram();shaders.forEach(s=>gl.attachShader(result,s));gl.linkProgram(result);
    if(!gl.getProgramParameter(result,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(result));
    return result;
  }catch(e){if(result)gl.deleteProgram(result);throw e;}
  finally{shaders.forEach(s=>gl.deleteShader(s));}
}
function target(gl){
  const texture=gl.createTexture(),fbo=gl.createFramebuffer();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  for(const key of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,key,gl.LINEAR);
  for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
  return {texture,fbo,w:0,h:0};
}
function sizeTarget(gl,t,w,h){
  if(t.w===w&&t.h===h)return;
  gl.bindTexture(gl.TEXTURE_2D,t.texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA16F,w,h,0,gl.RGBA,gl.HALF_FLOAT,null);
  gl.bindFramebuffer(gl.FRAMEBUFFER,t.fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t.texture,0);
  if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('RGBA16F framebuffer unavailable');
  t.w=w;t.h=h;
}
/** Offscreen WebGL2 optical surface; the host keeps its original Canvas2D
 * context for exact technical mode, inspection overlays and fallback. */
export class OpticalGL {
  constructor(canvas,onState=()=>{}){
    this.canvas=canvas;this.onState=onState;
    this.lost=e=>{e.preventDefault();this.ready=false;onState('WebGL context lost');};
    this.restored=()=>{try{this.init();onState(null);}catch(e){this.ready=false;this.release();onState(e.message);}};
    const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,depth:false,stencil:false,premultipliedAlpha:false});
    if(!gl)throw Error('WebGL2 unavailable');
    this.gl=gl;
    try{this.init();}catch(e){this.release();throw e;}
    canvas.addEventListener('webglcontextlost',this.lost);canvas.addEventListener('webglcontextrestored',this.restored);
  }
  init(){
    const gl=this.gl;
    if(!gl.getExtension('EXT_color_buffer_float'))throw Error('Floating-point render targets unavailable');
    this.sprite=program(gl,spriteVertex,spriteFragment);this.screen=program(gl,screenVertex,screenFragment);
    this.spriteUniforms=['view','broad'].map(n=>gl.getUniformLocation(this.sprite,n));
    this.screenUniforms=['fine','diffuse','exposure'].map(n=>gl.getUniformLocation(this.screen,n));
    this.buffer=gl.createBuffer();this.vao=gl.createVertexArray();gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    let offset=0;
    [2,3,4,4,1].forEach((n,i)=>{gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,n,gl.FLOAT,false,OPTICAL_STRIDE*4,offset*4);gl.vertexAttribDivisor(i,1);offset+=n;});
    this.fine=target(gl);this.diffuse=target(gl);this.instances=new Float32Array(0);this.capacity=undefined;this.geometry=null;
    this.timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');this.query=null;this.lastGpuMs=null;this.gpuSamples=0;
    gl.disable(gl.DEPTH_TEST);gl.disable(gl.DITHER);gl.clearColor(0,0,0,0);this.ready=true;
  }
  draw(w,h,bw,bh,layout,frame,options){
    if(!this.ready||this.gl.isContextLost())return false;
    const gl=this.gl,p=opticalProfile(options);
    if(this.canvas.width!==bw)this.canvas.width=bw;if(this.canvas.height!==bh)this.canvas.height=bh;
    sizeTarget(gl,this.fine,bw,bh);
    if(!this.geometry||this.geometry.layout!==layout||this.geometry.w!==w||this.geometry.h!==h){
      const projected=project(layout,w,h);
      this.geometry={layout,w,h,projected,pitch:Math.sqrt(projected.width*projected.height/layout.points.length)};
    }
    const {projected,pitch}=this.geometry,n=layout.points.length;
    const divisor=Math.max(1,Math.min(8,Math.floor(pitch*Math.min(bw/w,bh/h)/5)));
    sizeTarget(gl,this.diffuse,Math.max(1,Math.ceil(bw/divisor)),Math.max(1,Math.ceil(bh/divisor)));
    if(this.instances.length!==n*OPTICAL_STRIDE)this.instances=new Float32Array(n*OPTICAL_STRIDE);
    let active=0;
    if(frame)for(let i=0;i<n;i++){
      const pixel=frame.pixels[i];if(!(pixel[0]||pixel[1]||pixel[2]||pixel[3]))continue;
      const q=projected.points[i];writeEmitter(this.instances,active++*OPTICAL_STRIDE,pixel,q.x,q.y,pitch,p);
    }
    if(this.timer&&this.query&&gl.getQueryParameter(this.query,gl.QUERY_RESULT_AVAILABLE)){
      if(!gl.getParameter(this.timer.GPU_DISJOINT_EXT)){this.lastGpuMs=gl.getQueryParameter(this.query,gl.QUERY_RESULT)/1e6;this.gpuSamples++;}
      else this.lastGpuMs=null;
      gl.deleteQuery(this.query);this.query=null;
    }
    let timing=false;
    if(this.timer&&!this.query){this.query=gl.createQuery();gl.beginQuery(this.timer.TIME_ELAPSED_EXT,this.query);timing=true;}
    gl.bindVertexArray(this.vao);gl.bindBuffer(gl.ARRAY_BUFFER,this.buffer);
    // Reuse allocation until point capacity changes.
    if(this.capacity!==this.instances.length){gl.bufferData(gl.ARRAY_BUFFER,this.instances.byteLength,gl.DYNAMIC_DRAW);this.capacity=this.instances.length;}
    if(active)gl.bufferSubData(gl.ARRAY_BUFFER,0,this.instances,0,active*OPTICAL_STRIDE);
    gl.useProgram(this.sprite);gl.uniform2f(this.spriteUniforms[0],w,h);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    for(const [target,broad] of [[this.fine,false],[this.diffuse,true]]){
      gl.bindFramebuffer(gl.FRAMEBUFFER,target.fbo);gl.viewport(0,0,target.w,target.h);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1i(this.spriteUniforms[1],broad?1:0);
      if(active)gl.drawArraysInstanced(gl.TRIANGLE_STRIP,0,4,active);
    }
    gl.disable(gl.BLEND);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,bw,bh);
    gl.useProgram(this.screen);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,this.fine.texture);
    gl.uniform1i(this.screenUniforms[0],0);gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,this.diffuse.texture);
    gl.uniform1i(this.screenUniforms[1],1);gl.uniform1f(this.screenUniforms[2],p.exposure);
    gl.drawArrays(gl.TRIANGLES,0,3);
    if(timing)gl.endQuery(this.timer.TIME_ELAPSED_EXT);
    return true;
  }
  release(){
    const gl=this.gl;this.ready=false;this.capacity=undefined;
    if(gl.isContextLost())return;
    for(const t of [this.fine,this.diffuse])if(t){gl.deleteTexture(t.texture);gl.deleteFramebuffer(t.fbo);}
    if(this.buffer)gl.deleteBuffer(this.buffer);if(this.vao)gl.deleteVertexArray(this.vao);
    if(this.sprite)gl.deleteProgram(this.sprite);if(this.screen)gl.deleteProgram(this.screen);
    if(this.query)gl.deleteQuery(this.query);
  }
  dispose(){this.canvas.removeEventListener('webglcontextlost',this.lost);this.canvas.removeEventListener('webglcontextrestored',this.restored);this.release();}
}
