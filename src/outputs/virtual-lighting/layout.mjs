import {wallCoordinates,wallDimensions} from './physical-wall.mjs';
/** Ordered surface coordinates; frame index is never inferred from position. */
const fail = message => { throw new TypeError(message); };
const validId = v => typeof v === 'string' && v.length > 0 && v.length <= 120;
const norm = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const unique = (xs, label) => { if (new Set(xs).size !== xs.length) fail('Duplicate '+label); };
export function defineLayout(raw) {
  if (!raw || raw.version !== 1 || !validId(raw.id) || !validId(raw.revision) ||
      !validId(raw.name) || !Number.isFinite(raw.width) || raw.width <= 0 ||
      !Number.isFinite(raw.height) || raw.height <= 0 ||
      !Array.isArray(raw.points) || raw.points.length < 1 || raw.points.length > 10000)
    fail('Expected v1 layout, IDs, positive dimensions and 1–10000 points');
  if(raw.dimensionUnit!==undefined&&raw.dimensionUnit!=='m')fail('Expected physical dimensions in metres');
  if(raw.verticalSpacing!==undefined&&(!Number.isFinite(raw.verticalSpacing)||raw.verticalSpacing<=0||raw.dimensionUnit!=='m'))
    fail('Expected positive vertical spacing in metres');
  const points = Array.from(raw.points,(p,i) => {
    if (!p || !validId(p.id) || !norm(p.x) || !norm(p.y) ||
        (p.group !== undefined && !validId(p.group))) fail('Invalid point at index '+i);
    return Object.freeze({id:p.id,x:p.x,y:p.y,group:p.group ?? 'default'});
  });
  unique(points.map(p=>p.id),'point ID');
  return Object.freeze({version:1,id:raw.id,name:raw.name,revision:raw.revision,width:raw.width,
    height:raw.height, ...(raw.dimensionUnit?{dimensionUnit:raw.dimensionUnit}:{}),
    ...(raw.verticalSpacing!==undefined?{verticalSpacing:raw.verticalSpacing}:{}), provenance:typeof raw.provenance==='string'?raw.provenance:'Custom; calibration not asserted',
    points:Object.freeze(points)});
}
export const parseLayout = json => defineLayout(JSON.parse(json));
const base = (id,name,width,height,points,provenance) => defineLayout({version:1,id,name,revision:'v1',width,height,points,provenance});
export function gridPoints(columns,rows,{serpentine=true,group='wall'}={}) {
  if (!Number.isSafeInteger(columns)||!Number.isSafeInteger(rows)||columns<1||rows<1||columns*rows>10000) fail('Invalid grid dimensions');
  return Array.from({length:columns*rows},(_,i)=>{
    const row=Math.floor(i/columns),col=i%columns;
    return {id:String(i), x:columns===1?.5:(serpentine&&row%2?columns-1-col:col)/(columns-1),
      y:rows===1?.5:row/(rows-1),group};
  });
}
export function stripPoints(count, start, end, group='strip') {
  if(!Number.isSafeInteger(count)||count<1||count>10000||!start||!end||![start.x,start.y,end.x,end.y].every(norm)) fail('Invalid strip');
  return Array.from({length:count},(_,i)=>{const t=count===1?.5:i/(count-1);return {id:group+'-'+i,x:start.x+(end.x-start.x)*t,y:start.y+(end.y-start.y)*t,group};});
}
export const wall = base('wall','Twinkly rehearsal wall',2.4,1.6,gridPoints(25,10),
  'Performance demoPoints(), 25 × 10 serpentine; representative only. 2.4 × 1.6 nominal topology.');
export const curtain = base('curtain','Suspended curtain',1.5,2.1,
  Array.from({length:12},(_,i)=>stripPoints(18,{x:i/11,y:0},{x:i/11,y:1},'drop-'+i)).flat(),
  'Illustrative 12 drops × 18 emitters, top-to-bottom order.');
export const room = base('room','Architectural studies',3.2,2,
  [...stripPoints(32,{x:.08,y:.16},{x:.08,y:.85},'floor'),
   ...stripPoints(48,{x:.25,y:.10},{x:.94,y:.10},'rail'),
   ...stripPoints(24,{x:.40,y:.36},{x:.88,y:.36},'screen-top'),
   ...stripPoints(14,{x:.88,y:.39},{x:.88,y:.70},'screen-right'),
   ...stripPoints(24,{x:.88,y:.73},{x:.40,y:.73},'screen-bottom'),
   ...stripPoints(14,{x:.40,y:.70},{x:.40,y:.39},'screen-left')],
  'Illustrative grouped strips; inspired by Studio room mock, not its physical Canvas.');
const random = i => {const v=Math.sin(i*127.1+311.7)*43758.5453;return v-Math.floor(v);};
export const constellation=base('constellation','Irregular constellation',2,1.35,
  Array.from({length:180},(_,i)=>({id:'star-'+i,x:.04+.92*random(i*2),y:.04+.92*random(i*2+1),group:'stars'})),
  'Seeded irregular point study; no measured coordinates.');
// Dimensions are display metadata only; Performance always receives the exact normalized points.
export function physicalWallLayout({width=wallDimensions.width,height=wallDimensions.height}={}) {
  return defineLayout({version:1,id:'physical-wall',name:'Twinkly physical wall',revision:'v1',width,height,
    dimensionUnit:wallDimensions.dimensionUnit,verticalSpacing:wallDimensions.verticalSpacing,
    points:wallCoordinates.map((p,i)=>({...p,id:String(i),group:'wall'})),
    provenance:'Supplied 250 RGBW device-state mapping, ordered; 16 approximate columns, serpentine; wall measured 148 × 113 cm with 10 cm between verticals.'});
}
export const physicalWall=physicalWallLayout();
export const layouts=Object.freeze([physicalWall,wall,curtain,room,constellation]);
/** Studio CanvasLed uses percentages (0..100). The array order must match pixels. */
export function fromStudioCanvas(canvas,{revision,width,height}) {
  if(!canvas || !Array.isArray(canvas.leds)) fail('Expected ordered Canvas LEDs');
  return defineLayout({version:1,id:canvas.id,name:canvas.name,revision,width,height,
    provenance:'Caller-supplied Studio Canvas; calibration status supplied by caller',
    points:canvas.leds.map(p=>({id:p.id,x:p.x/100,y:p.y/100,group:p.fixtureId}))});
}
export const performancePoints = layout => layout.points.map(({x,y})=>({x,y}));
