// Original deterministic synthetic musical passages. Not a real track or an
// analyser benchmark: explicit event times allow direct visual/audio comparison.
export const DURATION=16000;
const hz=n=>440*2**((n-69)/12);
const hit=(at,kind,strength)=>({at,kind,strength,x:kind==='kick'?.5:kind==='snare'?.28:.76,y:kind==='kick'?.78:kind==='snare'?.46:.16});
const note=(at,end,kind,midi,level)=>({at,end,kind,midi,hz:hz(midi),level});
const beats=()=>{
 const h=[];for(let t=0;t<7600;t+=500){h.push(hit(t,'kick',.92));h.push(hit(t+250,'snare',.77));}
 for(let t=0;t<7600;t+=125)h.push(hit(t,'hat',t%500===0?.5:.29));
 return h;
};
const bass=[];for(const [a,b,n] of [[0,1700,36],[1850,2350,36],[2500,3000,43],[3250,4750,39],[4900,5500,34],[5750,7400,36],[9000,11000,31],[11100,12300,38],[12600,14700,36]])bass.push(note(a,b,'bass',n,.82));
const melody=[];for(const [a,b,n] of [[0,600,64],[660,980,67],[1000,1650,71],[1750,2600,69],[2750,3100,62],[3200,4200,67],[4400,5700,74],[5850,7350,72],[9000,9800,60],[9900,10500,64],[10600,11900,67],[12100,13500,72],[13600,14700,69]])melody.push(note(a,b,'melody',n,.85));
const chords=[];for(const [a,b,ns] of [[0,3500,[48,55,64]],[3500,7500,[50,57,65]],[9000,12000,[45,52,60]],[12000,14700,[48,55,64]]])for(const n of ns)chords.push(note(a,b,'harmony',n,.56));
export const FIXTURES=[
 {id:'syncopation',name:'Syncopation / stop',lead:'rhythm',hits:[...beats(),hit(9000,'kick',.9),hit(9360,'snare',.8),hit(9980,'kick',.75),hit(10230,'hat',.65),hit(11200,'snare',.9)],notes:[]},
 {id:'bass',name:'Held bass / plucks',lead:'bass',hits:[hit(0,'kick',.8),hit(3250,'kick',.6),hit(9000,'kick',.8)],notes:bass},
 {id:'melody',name:'Melody / rests',lead:'melody',hits:[],notes:melody},
 {id:'harmony',name:'Harmonic changes',lead:'harmony',hits:[],notes:chords},
 {id:'ensemble',name:'Ensemble / handover',lead:'bass',hits:[...beats(),hit(9000,'kick',.85),hit(9500,'snare',.7),hit(10750,'hat',.6),hit(12600,'kick',.7)],notes:[...bass,...melody,...chords]}
];
export function fixtureAt(f,t){
 const at=Math.max(0,t), active=f.notes.filter(n=>n.at<=at&&n.end>at),
  recent=f.hits.filter(h=>h.at<=at&&at-h.at<3600).sort((a,b)=>a.at-b.at);
 const pitches=[];
 for(const n of f.notes){
  if(n.kind==='harmony')continue;
  for(let a=n.at;a<n.end&&a<=at;a+=120)if(at-a<2600)pitches.push({at:a,kind:n.kind,hz:n.hz,confidence:.94});
 }
 pitches.sort((a,b)=>a.at-b.at);
 const b=active.find(n=>n.kind==='bass'),m=active.find(n=>n.kind==='melody'),harm=active.filter(n=>n.kind==='harmony');
 const r=recent.some(h=>at-h.at<400)?.83:0;
 const salience={bass:b?.level??0,melody:m?.level??0,harmony:harm.length?.68:0,rhythm:r,texture:0};
 const certainty={bass:1,melody:1,harmony:1,rhythm:1,texture:0};
 const lead=f.id==='ensemble'&&at>=9000?'melody':f.lead;
 const blend=f.id==='ensemble'&&at>=9000?Math.min(1,(at-9000)/1600):1;
 const quiet=!active.length&&!recent.some(h=>at-h.at<({kick:1350,snare:950,hat:480}[h.kind]));
 const chroma=Array(12).fill(0);for(const n of harm)chroma[n.midi%12]=.9;
 const role=(n)=>({active:!!n,level:n?.level??0,confidence:1});
 return {score:{at,quiet,voices:{lead,previousLead:blend<1?'bass':null,support:lead==='bass'?'melody':'bass',blend,confidence:.95,salience,certainty},
  phrase:{character:'sustaining',strength:0,section:null},passage:{arrival:0},
  dynamics:{motionTime:at/1000*.6,motion:.6,tension:harm.length?.35:0},gestures:{bass:b?.level??0,harmony:harm.length?.7:0,rhythm:r,hits:recent,pitches:pitches.slice(-42),moments:[]}},
  evidence:{at,energy:quiet?0:.5,loudnessDb:quiet?-100:-24,roles:{bass:role(b),lead:role(m),harmony:{active:!!harm.length,level:.72,confidence:1}},
   lowEnd:{pressure:b?.level??0,confidence:.96},tonal:{chroma,tonalConfidence:harm.length?.95:0}}};
}


// Fixture-only passage controls, not a second analysis engine.
export function galleryFixtureAt(f,t){
 const frame=fixtureAt(f,t);
 const within=t<7600?t/7600:Math.max(0,(t-9000)/5700);
 frame.score.passage={build:Math.sin(Math.PI*Math.min(1,within))*.8,arrival:Math.max(0,1-Math.abs(within-.7)*4),release:Math.max(0,(within-.75)*4)};
 frame.score.phrase={...frame.score.phrase,strength:frame.score.quiet?0:.65};
 return frame;
}
