import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
// Point at a locally built Performance checkout at the pinned commit.
if(!process.argv[2])throw Error('Pass the built Performance repository path');
const root=resolve(process.argv[2]);
const {StudioExpressiveScore}=await import(pathToFileURL(resolve(root,'dist/performance/creative-v2/expressive-score.js')));
const {musicalFixture}=await import(pathToFileURL(resolve(root,'dist/upstream-tests/fixtures/director-music.js')));
import {writeFileSync} from 'node:fs';
const engine=new StudioExpressiveScore(),frames=[];
for(let at=0;at<=12000;at+=200){
 const profile=at<1600?'harmony':at<3600?'melody':at<5600?'build':at<7800?'chorus':at<9000?'breakdown':'bass';
 const music=musicalFixture(profile,at);
 if(profile!=='breakdown'){
  const bass=profile==='bass'||profile==='build'||profile==='chorus';
  const melody=profile==='melody'||profile==='chorus';
  const harmony=profile==='harmony'||profile==='chorus'||profile==='build';
  music.tonal={...music.tonal,bassHz:bass?55*(at>=10000?1.5:1):0,bassConfidence:bass?.93:0,melodyHz:melody?[329.63,392,440,493.88][Math.floor(at/800)%4]:0,melodyConfidence:melody?.94:0,tonalConfidence:harmony?.9:.5,harmonicity:harmony?.9:.4,chroma:Array.from({length:12},(_,i)=>harmony&&[0,4,7].includes(i)?.9:0)};
  const kick=bass&&at%800===0?.85:0,snare=profile==='chorus'&&at%800===400?.77:0,hat=profile==='chorus'&&at%400===200?.5:0;
  music.transients={kick,snare,hat};music.beat=kick>0;music.onset=Math.max(kick,snare,hat);
 }
 const score=engine.prepare({at,music});
 // Only the public score and aligned presentation subset; no audio, private implementation or provider data.
 frames.push({at,score,evidence:{at,energy:music.energy,loudnessDb:music.loudnessDb,tonal:{chroma:music.tonal?.chroma??Array(12).fill(0),tonalConfidence:music.tonal?.tonalConfidence??0}}});
}
writeFileSync(new URL('./engine-replay.json',import.meta.url),JSON.stringify({version:1,source:'Performance StudioExpressiveScore at 0d801240c5bfe16845c371b38fcbf4ea90dfdb3d; synthetic MusicFeatures, not listened audio',frames}));
console.log(frames.length,frames.filter(x=>x.score.quiet).length,frames.map(x=>x.score.voices.lead).filter((x,i,a)=>i===0||a[i-1]!==x));
