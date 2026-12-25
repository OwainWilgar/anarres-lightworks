import {adaptScore,makeControls,PITCH_WIDTH} from './controls.mjs';
export const works=[
['silk','Silk Cantata','melody','ribbons with bass counterline'],
['obsidian','Obsidian Choir','harmony','sculptural lit folds'],
['tessera','Tessera','rhythm','geometric percussion relief'],
['estuary','Estuary','harmony','warped pigment currents'],
['spores','Spore Garden','texture','seeded rhythmic organisms'],
['nocturne','Nocturne','melody','sparse call and response'],
['orbital','Orbital Chamber','bass','elliptical spatial sculpture'],
['palimpsest','Palimpsest','structure','layered phrase engraving'],
['vellum','Vellum','harmony','soft translucent tonal islands'],
['kinetic','Kinetic Script','rhythm','angular gesture calligraphy'],
['canopy','Canopy','melody','branching sustained threads'],
['confluence','Confluence','ensemble','independent musical roles'],
['filigree','Lyrical Filigree','melody','woven fine lines and luminous articulation'],
['tide','Ink Tide','ensemble','slow pigment currents, tension and release']
].map(([id,name,focus,description])=>({id,name,focus,description}));
export const defaultPalette=['#c98948','#488eae','#6957a6','#348777'];
const clamp=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
export function paletteRGB(p=defaultPalette){
 if(!Array.isArray(p)||!p.length||p.length>12||p.some(x=>typeof x!=='string'||!/^#[0-9a-f]{6}$/i.test(x)))throw Error('Invalid screen palette');
 return new Float32Array(Array.from({length:4},(_,i)=>[1,3,5].map(j=>parseInt(p[i%p.length].slice(j,j+2),16)/255)).flat());
}
export function prepare(score,at,evidence,controls=makeControls()){
 const c=adaptScore(score,at,evidence,controls);
 return {c,arc: c.gain? [clamp(score.passage?.build),clamp(score.passage?.arrival),clamp(score.passage?.release),clamp(score.phrase?.strength)]:[0,0,0,0]};
}
export const vertex='#version 300 es\nvoid main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}';
const common=`#version 300 es
precision highp float;
uniform vec2 res;
uniform vec4 region,levels,arc,hits[12];
uniform float weights[5],chroma[12],phase,tension,gain,brightness;
uniform vec3 pigment[4],destination[4];
uniform float evolution,detail;
uniform sampler2D pitch;
out vec4 frag;
float aa;
float bell(float d,float w){return exp(-pow(d/max(w,aa),2.));}
float line(float d,float w){return 1.-smoothstep(w,w+aa,abs(d));}
float hash(float n){return fract(sin(n*127.1)*43758.5453);}
vec2 rot(vec2 p,float a){return mat2(cos(a),-sin(a),sin(a),cos(a))*p;}
void ink(inout vec3 c,vec3 p,float a){c=mix(c,p,clamp(a,0.,1.));}
vec4 note(float x){return texture(pitch,vec2(clamp(x,0.,1.),.5));}
float voice(vec4 n,bool bass){return bass?n.b/max(n.a,.001):n.r/max(n.g,.001);}
float contour(vec2 p,bool bass,float width,float bend){
 float x=p.x/1.77778+.5;vec4 n=note(x);
 float y=voice(n,bass)-.5+bend;
 return bell(p.y-y,width)*(bass?n.a:n.g)*smoothstep(0.,.18,x)*(1.-smoothstep(.91,1.,x));
}
float hit(int k){float age=hits[k].x;float life=k<4?1.35:k<8?.95:.48;return hits[k].y*exp(-age*3.5)*(1.-smoothstep(life*.7,life,age));}
vec3 paint(int role,float journey){return mix(pigment[role],destination[role],clamp(evolution*journey,0.,1.));}
float melody(){return levels.y*weights[2];}
float bass(){return levels.x*weights[1];}
float harmony(){return levels.z*weights[3];}
vec3 compose(vec2 p);
void main(){aa=max(region.z/res.x,region.w/res.y)*1.15;
 if(gain<=0.||brightness<=0.){frag=vec4(0,0,0,1);return;}
 vec2 uv=vec2(gl_FragCoord.x/res.x,1.-gl_FragCoord.y/res.y);
 vec2 p=region.xy+uv*region.zw-vec2(.888889,.5);
 vec3 col=compose(p);
 frag=vec4(clamp(col*gain*brightness,0.,1.),1.);
}
`;
const bodies=[
`vec3 compose(vec2 p){vec3 c=vec3(0);float b=.035*sin(p.x*5.+phase*.4);for(int i=0;i<7;i++){float j=float(i)-3.;float a=contour(p,false,.004+abs(j)*.001,b+j*.012*(1.+arc.x));ink(c,paint(1,clamp(.3+abs(j)*.16+arc.x*.35,0.,1.)),a*melody()*(.24+.5*bell(j,2.)));}ink(c,pigment[0],contour(p,true,.013,-b)*bass()*.72);return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);vec2 q=rot(p,.14*sin(phase*.08));for(int i=0;i<6;i++){float j=float(i)-2.5;float x=q.x-j*.16-.07*sin(q.y*6.+j+phase*.15);float w=.08+.04*arc.x;float z=x/w;float face=sqrt(max(0.,1.-z*z));float a=(1.-smoothstep(.9,1.,abs(z)))*bell(q.y,.30)*harmony();ink(c,pigment[i%2+2],a*(.15+.65*face)*(.6+.4*chroma[(i*7)%12]));}return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);for(int i=0;i<12;i++){vec4 h=hits[i];float k=float(i/4);vec2 q=rot(p-vec2((h.z-.5)*.8,(h.w-.5)*.5),.6*k+h.x*.35);float r=max(abs(q.x),abs(q.y)*1.4);float size=.045+h.x*(.37+k*.13);float a=line(r-size,.009)*hit(i)*bell(length(q),.55);ink(c,paint((i/4)%4,h.x),a*weights[0]);}return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);vec2 q=p;for(int i=0;i<3;i++){float j=float(i)+1.;q+=.065*vec2(sin(q.y*6.*j+phase*.13+j),cos(q.x*5.*j-phase*.1));}float edge=bell(length(p*vec2(.85,1.5)),.52);float f=sin(q.x*7.+q.y*3.+arc.x*2.);ink(c,paint(3,.5+.5*f),smoothstep(-.5,.9,f)*edge*harmony()*.64);ink(c,paint(2,.5-.5*f),smoothstep(.2,.9,-f)*edge*harmony()*.55);ink(c,pigment[0],contour(p,true,.025,.04*sin(q.x*6.))*bass()*.4);return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);for(int k=0;k<4;k++){vec4 h=hits[k+8];vec2 origin=vec2((h.z-.5)*1.1,(h.w-.5)*.7);vec2 q=(p-origin)*24.;vec2 cell=floor(q);float seed=hash(dot(cell,vec2(37.,79.))+float(k)*13.);vec2 center=vec2(hash(seed*71.),hash(seed*193.));float d=length(fract(q)-center);float r=length(p-origin);float a=bell(d,.07+.08*seed)*bell(r-.04-h.x*.55,.11)*hit(k+8)*step(.45,seed);ink(c,pigment[0],a*weights[0]);}float v=bell(length(p)-.24-.05*sin(atan(p.y,p.x)*5.+phase*.2),.016);ink(c,pigment[3],v*harmony()*.38);return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);float aperture=bell(p.x,.42);ink(c,pigment[1],contour(p,false,.003,.05)*melody()*aperture*.85);ink(c,pigment[0],contour(p,true,.004,-.07)*bass()*aperture*.52);return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);vec2 q=rot(p,phase*.12);for(int i=0;i<5;i++){float j=float(i);vec2 v=rot(q,j*.56);float r=length(v*vec2(1.,2.4));float a=bell(r-.15-j*.063,.012+.009*bass())*bass();float shade=.35+.65*smoothstep(-.2,.2,v.y);ink(c,pigment[i%2],a*shade*.65);}for(int i=0;i<4;i++){float a=bell(length(p)-hits[i].x*.55-.05,.009)*hit(i);ink(c,pigment[2],a*.65);}return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);float a=atan(p.y,p.x);float r=length(p*vec2(.75,1.));for(int i=0;i<9;i++){float j=float(i);float radius=.08+j*.038+arc.x*.05;float d=r-radius-.018*sin(a*3.+j*.7+phase*.11);float gate=smoothstep(-.5,.6,sin(a*2.+j*.45+arc.y*2.));ink(c,pigment[i%2+2],line(d,.0025)*gate*harmony()*(.35+.35*arc.w));}ink(c,pigment[1],contour(p,false,.006,.0)*melody()*.58);return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);for(int i=0;i<12;i++){float j=float(i);float a=j*2.39996+phase*.06;vec2 center=vec2(cos(a)*.48,sin(a)*.24);float d=length((p-center)*vec2(1.,1.45));float z=bell(d,.10+.055*(1.-tension))*chroma[(i*7)%12]*harmony();ink(c,pigment[i%2+2],z*.65);}if(harmony()>0.)ink(c,pigment[3],bell(length(p*vec2(1.,1.7)),.32)*harmony()*.17);return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);for(int i=4;i<12;i++){vec4 h=hits[i];vec2 q=rot(p-vec2((h.z-.5)*.95,(h.w-.5)*.6),float(i)*.71);float along=q.x+h.x*.22;float d=abs(q.y-.22*abs(along));float a=line(d,.004)*bell(along,.08+h.x*.25)*hit(i);ink(c,pigment[i/4],a*weights[0]);}return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);for(int i=0;i<7;i++){float j=float(i)-3.;float bend=j*.045*(.2+abs(p.x))+.025*sin(p.x*7.+phase*.2+j);float a=contour(p,false,.004,bend);ink(c,paint(1+i%2,abs(j)/3.),a*melody()*(.7-.13*abs(j)));}ink(c,pigment[0],contour(p,true,.012,.02)*bass()*.55);return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);float q=length(p*vec2(.8,1.4));ink(c,pigment[3],bell(q,.42)*harmony()*.25);ink(c,pigment[0],contour(p,true,.022,.04)*bass()*.65);ink(c,pigment[1],contour(p,false,.008,-.04)*melody()*.9);for(int i=0;i<12;i++){vec4 h=hits[i];vec2 v=p-vec2((h.z-.5)*1.3,(h.w-.5)*.7);float a=bell(length(v)-h.x*.7,.006)*hit(i)*bell(length(v),.45);ink(c,pigment[2],a*weights[0]*.6);}return c;}`
, 
`vec3 compose(vec2 p){vec3 c=vec3(0);float x=p.x/1.77778+.5;float sweep=.035*sin(p.x*8.+phase*.25);float aperture=bell(p.x,.72);
for(int i=0;i<11;i++){float j=float(i)-5.;float spread=.011+j*.004;float twist=sin(p.x*12.+j*.53+phase*.35)*(.015+.015*arc.x);float a=contour(p,false,.0018+aa*.3,sweep+j*spread+twist);float strength=(.28+.55*bell(j,2.8))*melody()*aperture;ink(c,paint(1,abs(j)/5.),a*strength);if(detail>.5)ink(c,paint(1,.8),contour(p,false,.0009,sweep+j*spread+twist+.003)*strength*.45);}
ink(c,paint(0,arc.y),contour(p,true,.015,-sweep)*bass()*.75);
for(int i=8;i<12;i++){vec4 h=hits[i];vec2 q=p-vec2((h.z-.5)*1.55,(h.w-.5)*.8);float r=length(q*vec2(1.,1.9));ink(c,paint(2,h.x),bell(r-h.x*.4,.004)*bell(q.x,.17)*hit(i)*.63);}
return c;}`,
`vec3 compose(vec2 p){vec3 c=vec3(0);vec2 q=p;float flow=phase*.13;for(int i=0;i<4;i++){float j=float(i)+1.;q+=vec2(sin(q.y*6.*j+flow+j),cos(q.x*4.*j-flow*.7))*.065/j;}
float envelope=bell(length(p*vec2(.76,1.6)),.65);float f=q.y+.15*sin(q.x*5.+flow)+.06*sin(q.x*13.-flow*.5);float density=harmony()*.92+bass()*.27;
for(int i=0;i<6;i++){float j=float(i)-2.5;float d=f-j*.072;float width=.036+.02*(1.-tension)+.014*arc.y;float body=bell(d,width)*envelope*density;float grain=.88+.12*sin(q.x*115.+q.y*43.+j*2.);ink(c,paint(3,.5+.17*j),body*.79*grain);ink(c,paint(3,.9),bell(d-width*.5,.002+aa)*body*(.35+.48*detail));ink(c,paint(3,.1),bell(d+width*.8,.006)*body*.22);}
ink(c,paint(0,.3+arc.x*.7),bell(q.y+.09,.12)*envelope*bass()*.63);
ink(c,paint(1,arc.y),contour(p,false,.008,.035*sin(q.x*6.))*melody()*.5);
return c;}`
];
export const shaderSources=bodies.map(b=>common+b);
function compile(gl,type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(s);gl.deleteShader(s);throw Error(e);}return s;}
export function createArtRenderer(gl){
 if(!gl||typeof gl.createVertexArray!=='function')throw Error('WebGL2 required');
 const vao=gl.createVertexArray(),tex=gl.createTexture(),controls=makeControls(),programs=new Map();
 gl.bindTexture(gl.TEXTURE_2D,tex);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,PITCH_WIDTH,1,0,gl.RGBA,gl.UNSIGNED_BYTE,controls.pitch);
 function get(i){if(programs.has(i))return programs.get(i);const v=compile(gl,gl.VERTEX_SHADER,vertex);let f,p;try{f=compile(gl,gl.FRAGMENT_SHADER,shaderSources[i]);p=gl.createProgram();gl.attachShader(p,v);gl.attachShader(p,f);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));const u={};for(const n of ['res','region','levels','arc','hits[0]','weights[0]','chroma[0]','phase','tension','gain','brightness','pigment[0]','destination[0]','evolution','detail','pitch'])u[n]=gl.getUniformLocation(p,n);const result={p,u};programs.set(i,result);return result;}catch(e){if(p)gl.deleteProgram(p);throw e;}finally{gl.deleteShader(v);if(f)gl.deleteShader(f);}}
 return {render({score,at,evidence=null,look='silk',region=[0,0,16/9,1],brightness=.55,palette=defaultPalette,paletteDestination=palette,evolution=0,detail=1,roomRole='shared'}){
 const i=works.findIndex(w=>w.id===look);if(i<0)throw Error('Unknown art work');if(region.length!==4||!region.every(Number.isFinite)||region[2]<=0||region[3]<=0)throw Error('Invalid region');
 const colors=paletteRGB(palette),dest=paletteRGB(paletteDestination),{c,arc}=prepare(score,at,evidence,controls),{p,u}=get(i);
 const role=roomRole==='accompany'?.48:roomRole==='lead'?1:.76;
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
 for(const flag of [gl.BLEND,gl.DEPTH_TEST,gl.SCISSOR_TEST,gl.CULL_FACE])gl.disable(flag);
 gl.colorMask(true,true,true,true);gl.useProgram(p);gl.bindVertexArray(vao);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,PITCH_WIDTH,1,gl.RGBA,gl.UNSIGNED_BYTE,c.pitch);
 gl.uniform1i(u.pitch,0);gl.uniform2f(u.res,gl.drawingBufferWidth,gl.drawingBufferHeight);gl.uniform4fv(u.region,region);gl.uniform4fv(u.levels,c.levels);gl.uniform4fv(u.arc,arc);gl.uniform4fv(u['hits[0]'],c.hits);gl.uniform1fv(u['weights[0]'],c.weights);gl.uniform1fv(u['chroma[0]'],c.chroma);gl.uniform1f(u.phase,c.phase);gl.uniform1f(u.tension,c.tension);gl.uniform1f(u.gain,c.gain);gl.uniform1f(u.brightness,clamp(brightness)*role);gl.uniform3fv(u['pigment[0]'],colors);gl.uniform3fv(u['destination[0]'],dest);gl.uniform1f(u.evolution,clamp(evolution));gl.uniform1f(u.detail,clamp(detail));gl.drawArrays(gl.TRIANGLES,0,3);
 },dispose(){for(const {p} of programs.values())gl.deleteProgram(p);programs.clear();gl.deleteTexture(tex);gl.deleteVertexArray(vao);}};
}

