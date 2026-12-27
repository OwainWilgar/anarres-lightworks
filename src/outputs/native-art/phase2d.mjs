import {paletteRGB,defaultPalette} from './art-renderer.mjs';
import {adaptScore,makeControls,COMPOSITIONS,PITCH_WIDTH} from './controls.mjs';
export const vertexSource='#version 300 es\nvoid main(){ vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2)); gl_Position=vec4(p*2.0-1.0,0.0,1.0); }';
export const fragmentSource=`#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform vec4 uRegion; // left, top, width, height in common room-height units
uniform vec4 uHits[12],uPlucks[4];
uniform vec4 uLevels;
uniform vec3 uPigment[4],uDestination[4];
uniform float uEvolution;
uniform float uWeights[5],uChroma[12],uGain,uPhase,uTension,uBrightness;
uniform int uLook;
uniform sampler2D uPitch;
out vec4 frag;
vec3 pigment(int i,float t){return mix(uPigment[i],uDestination[i],clamp(t*uEvolution,0.,1.));}
float bell(float x,float w){float q=x/max(w,.001);return exp(-q*q);}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float segment(vec2 p,vec2 a,vec2 b){vec2 d=b-a;return length(p-a-d*clamp(dot(p-a,d)/max(dot(d,d),.000001),0.,1.));}
// Pigment ownership, not additive RGB. A narrow soft boundary prevents hard
// seams while complementary fields never accumulate into a white fog.
void paint(inout vec3 col,inout float best,vec3 pigment,float strength){
 strength=clamp(strength,0.,1.);
 float m=max(best,strength);
 float blend=smoothstep(-.035,.035,strength-best);
 col=mix(col,pigment*strength,blend);
 best=m;
}
void main(){
 if(uGain<=0.||uBrightness<=0.){frag=vec4(0.,0.,0.,1.);return;}
 vec2 uv=vec2(gl_FragCoord.x/uResolution.x,1.-gl_FragCoord.y/uResolution.y);
 vec2 p=uRegion.xy+uv*uRegion.zw;
 // Reference stage is 16:9, top-left, room-height units. Host can crop it.
 vec2 s=vec2(p.x/1.7777778,p.y);
 float aa=max(uRegion.z/uResolution.x,uRegion.w/uResolution.y)*1.1;
 bool rhythm=uLook==0||uLook==1||uLook==2||uLook==5;
 bool bass=uLook==1||uLook==5;
 bool melody=uLook==3||uLook==5;
 bool harmony=uLook==4||uLook==5;
 float kick=0.,snare=0.,dust=0.,deform=0.;
 if(rhythm){
  for(int i=0;i<4;i++){
   vec4 h=uHits[i];
   if(h.y>0.){
    float a=h.x, r=length(p-vec2(h.z*1.7777778,h.w));
    float front=.025+a*1.12;
    float w=.014+.018*a+aa;
    float envelope=h.y*exp(-a*2.65);
    float wave=bell(r-front,w);
    float tail=bell(r-front,.075+.05*a)*.24;
    float contact=bell(r,.067)*exp(-a*22.);
    kick=max(kick,max(wave+tail,contact)*envelope);
    deform=max(deform,wave*envelope*.09);
   }
   h=uHits[i+4];
   if(h.y>0.){
    float a=h.x;
    vec2 q=p-vec2(h.z*1.7777778,h.w);
    float distance=abs(q.x+.43*q.y);
    float front=bell(distance-a*1.72,.013+.025*a+aa);
    float wing=bell(q.y,.19+.25*a);
    snare=max(snare,h.y*exp(-a*4.)*wing*(front+.22*bell(distance-a*1.72,.065)));
   }
   h=uHits[i+8];
   if(h.y>0.){
    float a=h.x;
    vec2 q=p-vec2(h.z*1.7777778,h.w);
    vec2 grid=(q-vec2(a*.12,-a*.19))*30.;
    vec2 cell=floor(grid);
    float seed=hash(cell+floor(h.zw*37.));
    vec2 center=vec2(hash(cell+17.),hash(cell-9.))*.74+.13;
    float point=bell(length(fract(grid)-center),max(.065,aa*30.));
    float area=bell(length(q),.12+a*.72);
    dust=max(dust,step(.75,seed)*point*area*h.y*exp(-a*7.)*2.3);
   }
  }
 }
 // Fixed pigment identities remain distinct through leadership handover.
 vec3 col=vec3(0.);float best=0.;
 if(harmony){
  float veil=0.;vec3 tint=pigment(3,.2);
  float tonalMax=0., tonalEvidence=0., pigmentMass=0.;vec3 pigmentSum=vec3(0.);
  for(int i=0;i<12;i++){
   // Adjacent vertical folds are fifth-neighbours, not arbitrary rainbow bins.
   int k=(i*7)%12;float x=.13+float(i)*.067;
   float curve=x+.055*sin(s.y*5.+float(i)*.43+uPhase*.23);
   float width=.023+.036*(1.-uTension);
   float z=bell(s.x-curve,width)*bell(s.y-.47,.36)*uChroma[k];
   tonalMax=max(tonalMax,z);tonalEvidence=max(tonalEvidence,uChroma[k]);
   float pigmentWeight=z*z*z;
   pigmentSum+=mix(pigment(3,0.),pigment(3,1.),float(i)/11.)*pigmentWeight;
   pigmentMass+=pigmentWeight;
  }
  // Score-only fallback communicates harmonic sustain, not unobserved pitches.
  if(tonalEvidence>.001){veil=tonalMax;tint=pigmentSum/max(pigmentMass,1e-12);}
  else veil=bell(s.x-.5-.12*sin(s.y*4.+uPhase*.18),.23)*.18;
  paint(col,best,tint,veil*uLevels.z*uWeights[3]*(uLook==5?.60:1.));
 }
 if(bass){
  vec4 latest=texture(uPitch,vec2(.996,.5));
  float pressure=uLevels.x;
  float center=mix(.74,latest.b/max(latest.a,.001),latest.a);
  vec2 q=vec2(p.x-.89,(p.y-center)*1.35);
  float radius=length(q);float reach=.075+(.38+.035*uLevels.w)*pressure;
  float inside=1.-smoothstep(reach-.08,reach+.06,radius-deform);
  float body=inside*pressure*(.36+.43*bell(radius,.28));
  float edge=bell(radius-reach,.017+aa)*pressure*.29;
  paint(col,best,pigment(0,.25),max(body,edge)*uWeights[1]);
  vec4 note=texture(uPitch,vec2(clamp(s.x,.004,.996),.5));
  float trail=bell(s.y-note.b/max(note.a,.001),.014+aa)*note.a*pressure*smoothstep(.0,.32,s.x);
  paint(col,best,pigment(0,.65),trail*.66*uWeights[1]);
  float stroke=0.;
  for(int i=0;i<4;i++){
   vec4 n=uPlucks[i];
   if(n.y>0.){
    vec2 q=p-vec2(n.z*1.7777778,n.w-n.x*.29);
    stroke=max(stroke,bell(q.x,.018+.04*n.x+aa)*bell(q.y,.07+.08*n.x)*n.y*exp(-n.x*4.));
   }
  }
  paint(col,best,pigment(0,1.),stroke*pressure*uWeights[1]);
 }
 if(melody){
  vec4 note=texture(uPitch,vec2(clamp(s.x,.004,.996),.5));
  float fresh=smoothstep(.02,.27,s.x);
  float dist=s.y-note.r/max(note.g,.001);
  float thread=(bell(dist,.006+aa)+.25*bell(dist,.027))*note.g*fresh;
  paint(col,best,pigment(1,.5),thread*uLevels.y*uWeights[2]);
 }
 if(rhythm){
  if(uLook!=2){
   paint(col,best,pigment(2,.15),kick*uWeights[0]*(uLook==1?.68:1.));
   paint(col,best,pigment(2,.6),snare*uWeights[0]);
  }
  if(uLook==2){
   // Snare is a short violet incision rather than a second broad wave.
   paint(col,best,pigment(2,.65),snare*.58*uWeights[0]);
  }
  paint(col,best,pigment(2,1.),dust*uWeights[0]*(uLook==2?1.8:.76));
 }
 // Scalar brightness and hard silence preserve black and pigment ratios.
 frag=vec4(clamp(col*uGain*uBrightness,0.,1.),1.);
}
`;
function compile(gl,type,source){
 const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);
 if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS)){const error=gl.getShaderInfoLog(sh);gl.deleteShader(sh);throw Error(error);}
 return sh;
}
// No animation loop, network, capture, or host clock. Caller owns presentation.
export function createDisplayRenderer(gl){
 if(!gl||typeof gl.createVertexArray!=='function')throw Error('WebGL2 required');
 const vs=compile(gl,gl.VERTEX_SHADER,vertexSource),fs=compile(gl,gl.FRAGMENT_SHADER,fragmentSource);
 const program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
 gl.deleteShader(vs);gl.deleteShader(fs);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS)){const e=gl.getProgramInfoLog(program);gl.deleteProgram(program);throw Error(e);}
 const vao=gl.createVertexArray(),texture=gl.createTexture(),c=makeControls();
 const loc={};for(const n of ['uResolution','uRegion','uHits[0]','uPlucks[0]','uLevels','uWeights[0]','uChroma[0]','uGain','uPhase','uTension','uBrightness','uLook','uPitch','uPigment[0]','uDestination[0]','uEvolution'])loc[n]=gl.getUniformLocation(program,n);
 gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,PITCH_WIDTH,1,0,gl.RGBA,gl.UNSIGNED_BYTE,c.pitch);
 return {
  render({score,at,evidence=null,look='counterweave',region=[0,0,1.7777778,1],brightness=.55,palette=defaultPalette,paletteDestination=palette,evolution=0,roomRole='shared'}){
   const index=COMPOSITIONS.findIndex(x=>x.id===look);
   if(index<0)throw Error('Unknown display composition: '+look);
   if(region.length!==4||!region.every(Number.isFinite)||region[2]<=0||region[3]<=0)throw Error('Invalid region');
   adaptScore(score,at,evidence,c);
   gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
   gl.disable(gl.BLEND);gl.disable(gl.DEPTH_TEST);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.CULL_FACE);
   gl.colorMask(true,true,true,true);gl.useProgram(program);gl.bindVertexArray(vao);
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,PITCH_WIDTH,1,gl.RGBA,gl.UNSIGNED_BYTE,c.pitch);
   gl.uniform1i(loc.uPitch,0);gl.uniform2f(loc.uResolution,gl.drawingBufferWidth,gl.drawingBufferHeight);
   gl.uniform4fv(loc.uRegion,region);gl.uniform4fv(loc['uHits[0]'],c.hits);
   gl.uniform4fv(loc['uPlucks[0]'],c.plucks);gl.uniform4fv(loc.uLevels,c.levels);gl.uniform1fv(loc['uWeights[0]'],c.weights);
   gl.uniform1fv(loc['uChroma[0]'],c.chroma);gl.uniform1f(loc.uGain,c.gain);
   gl.uniform1f(loc.uPhase,c.phase);gl.uniform1f(loc.uTension,c.tension);
   gl.uniform1f(loc.uBrightness,Number.isFinite(brightness)?Math.max(0,Math.min(1,brightness)):0);
   gl.uniform3fv(loc['uPigment[0]'],paletteRGB(palette));gl.uniform3fv(loc['uDestination[0]'],paletteRGB(paletteDestination));gl.uniform1f(loc.uEvolution,Number.isFinite(evolution)?Math.max(0,Math.min(1,evolution)):0);gl.uniform1f(loc.uBrightness,Math.min(1,Math.max(0,Number.isFinite(brightness)?brightness:0))*(roomRole==='lead'?1:roomRole==='accompany'?.48:.76));gl.uniform1i(loc.uLook,index);gl.drawArrays(gl.TRIANGLES,0,3);
  },
  dispose(){gl.deleteTexture(texture);gl.deleteVertexArray(vao);gl.deleteProgram(program);}
 };
}

