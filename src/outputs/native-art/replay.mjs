// Local replay adapter for already-produced score/evidence, not audio analysis.
export function createReplay(document){
 if(document?.version!==1||!Array.isArray(document.frames)||!document.frames.length||document.frames.length>100000)throw Error('Expected version 1 with 1–100000 frames');
 let previous=-Infinity;
 for(const f of document.frames){
  if(!Number.isFinite(f?.at)||f.at<=previous||f.at<0||!f.score||f.score.at!==f.at||typeof f.score.quiet!=='boolean')throw Error('Replay needs ordered, aligned expressive frames');
  previous=f.at;
 }
 const start=document.frames[0].at,end=document.frames.at(-1).at;
 return {start,end,at(at){
  let lo=0,hi=document.frames.length;
  while(lo<hi){const m=(lo+hi)>>>1;if(document.frames[m].at<=at)lo=m+1;else hi=m;}
  const f=document.frames[lo-1];
  return {at,score:f?.score??null,evidence:f?.evidence??null};
 }};
}
