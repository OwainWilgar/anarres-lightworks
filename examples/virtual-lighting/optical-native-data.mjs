// Emits the exact renderer shader source and instance data for native GLES verification.
import {readFileSync} from 'node:fs';
import {wall,project,defineLayout,opticalProfile,writeEmitter,OPTICAL_STRIDE} from '../../src/outputs/virtual-lighting/index.mjs';
import {opticalShaders} from '../../src/outputs/virtual-lighting/webgl.mjs';
import {decodeCapture,diagnosticFrame} from './fixtures.mjs';
const [w=1280,h=720]=process.argv.slice(2).map(Number);
const data=id=>decodeCapture(JSON.parse(readFileSync(new URL(id+'.json',import.meta.url))));
const p=opticalProfile(),cases=[];
function add(name,layout,frame,scale=1){
  const projection=project(layout,w,h),pitch=Math.sqrt(projection.width*projection.height/layout.points.length),instances=new Float32Array(layout.points.length*OPTICAL_STRIDE);
  let count=0;
  for(let i=0;i<layout.points.length;i++){
    const pixel=frame.pixels[i].map(v=>Math.min(255,Math.round(v*scale)));
    if(!pixel.some(Boolean))continue;
    const {x,y}=projection.points[i];writeEmitter(instances,count++*OPTICAL_STRIDE,pixel,x,y,pitch,p);
  }
  cases.push({name,count,instances:[...instances.subarray(0,count*OPTICAL_STRIDE)]});
}
add('low-aurora-diagnostic',wall,data('aurora')(41/12+.01),.12);
add('aurora-recorded',wall,data('aurora')(41/12+.01));
add('colour-tides-recorded',wall,data('colour-tides')(1.5));
add('high-colour-tides-diagnostic',wall,data('colour-tides')(1.5),3.3);
add('mixed-diagnostic',wall,diagnosticFrame(wall,0,'channels'));
add('inactive',wall,diagnosticFrame(wall,0,'channels'),0);
const irregular=defineLayout({...wall,id:'irregular-test',revision:'illustrative',points:wall.points.map((q,i)=>({...q,x:Math.max(0,Math.min(1,q.x+.025*Math.sin(i*3))),y:Math.max(0,Math.min(1,q.y+.035*Math.cos(i*5)))}))});
add('irregular-diagnostic',irregular,diagnosticFrame(irregular,1));
if(process.env.PRIVATE_TWINKLY_MAPPING){
  const raw=JSON.parse(readFileSync(process.env.PRIVATE_TWINKLY_MAPPING,'utf8'));
  if(raw.ledCount!==raw.mapping.points.length||raw.profile!=='RGBW')throw Error('Unexpected private mapping');
  const layout=defineLayout({...wall,id:'private-wall-test',revision:'local',name:'Private layout test',points:raw.mapping.points.map((q,i)=>({id:String(i),x:q.x,y:q.y}))});
  add('private-local-diagnostic',layout,diagnosticFrame(layout,1));
}
const pitch=Math.sqrt(project(wall,w,h).width*project(wall,w,h).height/wall.points.length);
console.log(JSON.stringify({w,h,divisor:Math.max(1,Math.min(8,Math.floor(pitch/5))),shaders:opticalShaders,cases}));
