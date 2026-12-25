// Display-local paint adapter. Not a distributed DTO or a music analyser.
export const HIT_SLOTS=4, PITCH_WIDTH=128, HISTORY_MS=2600;
export const VOICES=['rhythm','bass','melody','harmony','texture'];
export const COMPOSITIONS=[
 {id:'shock-front',name:'Shock Front',desc:'Kick rings and snare fronts travel from their observed origins.'},
 {id:'sub-pressure',name:'Sub Pressure',desc:'Dense low-register body; real kick displacement and bass contour.'},
 {id:'gold-dust',name:'Gold Dust',desc:'Brief, fine amber particles at observed hat and snare attacks.'},
 {id:'luminous-contour',name:'Luminous Contour',desc:'A causal pitch ribbon with dark rests and fine note contact.'},
 {id:'boreal-veil',name:'Boreal Veil',desc:'Confidence-gated chroma curtains arranged by fifth relationships.'},
 {id:'counterweave',name:'Counterweave',desc:'Distinct low body, percussion, melody and harmony; leadership changes emphasis.'}
];
const clamp=(x)=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
const finite=(x,d=0)=>Number.isFinite(x)?x:d;
const midi=hz=>69+12*Math.log2(hz/440);
const pitchY=(hz,kind)=>kind==='bass'?.79-.23*clamp((midi(hz)-24)/36):.49-.34*clamp((midi(hz)-48)/36);
function validPitch(p,at,kind){
 return p?.kind===kind&&Number.isFinite(p.at)&&p.at<=at&&p.at>=at-HISTORY_MS&&
 Number.isFinite(p.hz)&&p.hz>=20&&p.hz<=5000&&p.confidence>=.52;
}
export function makeControls(){
 return {hits:new Float32Array(48),plucks:new Float32Array(16),pitch:new Uint8Array(PITCH_WIDTH*4),
  weights:new Float32Array(5),levels:new Float32Array(4),chroma:new Float32Array(12),
  tension:0,phase:0,gain:0,at:0};
}
// presentationAt and score.at must already be mapped to one host clock.
// Optional evidence is strictly aligned MusicFeatures, not required transport.
export function adaptScore(score,presentationAt,evidence=null,out=makeControls()){
 out.hits.fill(0);out.plucks.fill(0);out.pitch.fill(0);out.weights.fill(0);out.levels.fill(0);
 out.chroma.fill(0);out.gain=0;out.tension=0;out.phase=0;out.at=presentationAt;
 if(!score||!Number.isFinite(score.at)||!Number.isFinite(presentationAt)||
    presentationAt<score.at||presentationAt-score.at>=500||score.quiet)return out;
 if(evidence?.at!==score.at)evidence=null;
 if(evidence&&(evidence.loudnessDb<-84||evidence.energy<.012))return out;
 const age=presentationAt-score.at, v=score.voices??{},g=score.gestures??{},d=score.dynamics??{};
 out.gain=1-clamp((age-150)/350);
 out.tension=clamp(d.tension);
 out.phase=finite(d.motionTime)+Math.min(age,120)/1000*clamp(d.motion);
 for(let i=0;i<5;i++){
  const role=VOICES[i],from=v.previousLead===role?1.34:1,
   target=v.lead===role?1.34:v.support===role?1.12:.82;
  out.weights[i]=1+(from+(target-from)*clamp(v.blend??1)-1)*clamp(v.confidence);
 }
 const sal=role=>clamp(v.salience?.[role])*clamp(v.certainty?.[role]);
 const measured=(name,fallback)=>evidence?.roles?.[name]?
  (evidence.roles[name].active?clamp(evidence.roles[name].level)*clamp(evidence.roles[name].confidence):0):fallback;
 out.levels[0]=measured('bass',clamp(Math.max(sal('bass'),clamp(g.bass)*.75)));
 if(evidence?.lowEnd&&evidence.roles?.bass?.active!==false)
  out.levels[0]=Math.max(out.levels[0],clamp(evidence.lowEnd.pressure)*clamp(evidence.lowEnd.confidence));
 out.levels[1]=measured('lead',sal('melody'));
 out.levels[2]=measured('harmony',Math.max(sal('harmony'),clamp(g.harmony)*.65));
 out.levels[3]=clamp(score.passage?.arrival);
 const types=['kick','snare','hat'],life=[1.35,.95,.48];
 for(let k=0;k<3;k++){
  const recent=(Array.isArray(g.hits)?g.hits:[]).filter(h=>h?.kind===types[k]&&Number.isFinite(h.at)&&
    h.at<=score.at&&h.at<=presentationAt&&presentationAt-h.at<life[k]*1000&&h.strength>0)
    .sort((a,b)=>b.at-a.at).slice(0,HIT_SLOTS);
  for(let i=0;i<recent.length;i++){
   const h=recent[i],offset=(k*HIT_SLOTS+i)*4;
   out.hits.set([(presentationAt-h.at)/1000,clamp(h.strength),clamp(h.x),clamp(h.y)],offset);
  }
 }
 // Resample causal pitch observations into a tiny RGBA texture: confidence-weighted melody height,
 // melody certainty, confidence-weighted bass height, bass certainty. No invented gap bridging.
 for(const [kind,channel] of [['melody',0],['bass',2]]){
  const samples=(Array.isArray(g.pitches)?g.pitches:[]).filter(p=>validPitch(p,score.at,kind)).sort((a,b)=>a.at-b.at);
  if(kind==='bass'){
   const marks=[];
   for(let i=1;i<samples.length;i++){
    const a=samples[i-1],b=samples[i],age=(presentationAt-b.at)/1000;
    // A repeated sample is sustain, not a pluck. Only a measured pitch
    // change or a return after an evidence gap gives an articulation mark.
    if(age<0||age>.82||Math.abs(midi(b.hz)-midi(a.hz))<.8&&b.at-a.at<=225)continue;
    const y=pitchY(b.hz,kind);
    marks.push([age,clamp(b.confidence),.23+.54*clamp((.79-y)/.23),y]);
   }
   marks.slice(-4).reverse().forEach((mark,i)=>out.plucks.set(mark,i*4));
  }
  let j=0;
  for(let i=0;i<PITCH_WIDTH;i++){
   const t=presentationAt-HISTORY_MS*(1-i/(PITCH_WIDTH-1));
   while(j+1<samples.length&&samples[j+1].at<=t)j++;
   const a=samples[j],b=samples[j+1];
   if(!a||a.at>t||t-a.at>225)continue;
   const interpolate=b&&b.at-a.at<=225&&b.at>t;
   const f=interpolate?(t-a.at)/(b.at-a.at):0;
   const height=pitchY(a.hz,kind)+(interpolate?(pitchY(b.hz,kind)-pitchY(a.hz,kind))*f:0);
   const strength=interpolate?Math.min(a.confidence,b.confidence):a.confidence*(1-clamp((t-a.at-140)/85));
   out.pitch[i*4+channel]=Math.round(255*clamp(height)*clamp(strength));
   out.pitch[i*4+channel+1]=Math.round(255*clamp(strength));
  }
 }
 const tonal=evidence?.tonal;
 if(tonal&&(Array.isArray(tonal.chroma)||ArrayBuffer.isView(tonal.chroma))&&tonal.chroma.length===12&&tonal.tonalConfidence>=.45){
  for(let i=0;i<12;i++)out.chroma[i]=clamp(tonal.chroma[i])*clamp(tonal.tonalConfidence);
 }
 return out;
}

