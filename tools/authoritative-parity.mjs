// Compare the standalone adapter against direct calls to the pinned source modules.
// Diagnostic input only; no audio or upstream source is redistributed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {loadEngines} from './engines.mjs';
import {createMusicAdapter} from '../dist/integrations/music.js';
import {physicalWall,performancePoints} from '../src/outputs/virtual-lighting/layout.mjs';
import {encodeFrames,decodeFrames} from '../dist/integrations/wire.js';
import {frameForLayout} from '../src/demo/runtime-port.mjs';
import {adaptPerformanceFrame} from '../src/outputs/virtual-lighting/frame.mjs';
import {primaryMusicChoices} from '../src/demo/music-selector.mjs';
const {music,performance,repertoire,musicProvenance,performanceProvenance}=await loadEngines();
const points=performancePoints(physicalWall), ids=primaryMusicChoices(repertoire.demoCatalogue()).map(x=>x.id);
assert.equal(ids.length,3);
const analyser=new music.MusicAnalyser({lowEnd:true});
const adapter=createMusicAdapter(music,{clock:()=>now,bytes:b=>Buffer.from(b),lowEnd:true,provenance:musicProvenance});
let now=0,seed=1234,frames=0,features=0,attacks=0;
const sessions=ids.map(id=>{
  const selection={source:'music',compositionId:id,intelligence:'classic',brightness:100};
  return {id,actual:repertoire.createMusicSession(selection,points),expected:new performance.StudioCreativeV2('classic'),
    draft:{id:'lightworks',name:'Lightworks',input:{kind:'music'},creative:{director:{kind:'hold',compositionId:id},
      repertoire:[{compositionId:id,weight:1}],colour:{kind:'composition'},treatment:{kind:'interwoven'},
      intelligence:'classic',responsiveness:.7,variation:.5},steering:{energy:0,motion:0},
      constraints:{maxBrightness:100,maxFps:30,power:'respect-existing'},transition:{kind:'cut',durationMs:0},canvasGroupId:'virtual'},
    pending:[],hash:createHash('sha256')};
});
const cueHistory=[];
let cursor=0;
try{
  for(let hop=0;hop<240;hop++){
    const data=Buffer.alloc(4096);
    for(let i=0;i<1024;i++,cursor++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      const v=Math.round((seed/4294967296*2-1)*(cursor%16000<2500?18000:900));
      data.writeInt16LE(v,i*4);data.writeInt16LE(v,i*4+2);
    }
    const start=hop*1024/48;now=(hop+1)*1024/48;
    const rawAttacks=[];
    const expected=analyser.ingest(data,start,a=>rawAttacks.push(a));
    const batch=adapter.ingest({bytes:data,readEndMs:now,streamId:'diagnostic'});
    assert.deepEqual(batch.attacks.map(({epoch,sequence,readEndMs,...a})=>a),rawAttacks);
    attacks+=rawAttacks.length;cueHistory.push(...batch.attacks);
    while(cueHistory.length&&now-cueHistory[0].estimatedAt>250)cueHistory.shift();
    if(!expected){assert.equal(batch.packets.length,0);continue;}
    const p=batch.packets[0];if(!p)continue;
    assert.deepEqual(p.raw,expected);
    assert.deepEqual(p.projected,expected);
    assert.equal(p.understanding,null); // legacy mode has no experimental projection
    features++;
    const evidence={packet:p,availableAt:now,presentedAt:now};
    const observation={at:expected.at,music:expected};
    for(const session of sessions){session.actual.observe(evidence);session.pending.push(observation);}
    // Equivalent evaluation ticks, with real intermediate observations.
    if(hop%2)continue;
    const paintAt=Math.max(now,expected.at);
    const cues=cueHistory.filter(a=>a.estimatedAt<=paintAt&&a.observedAt<=paintAt&&a.readEndMs<=paintAt);
    for(const session of sessions){
      const a=session.actual.paint({epoch:0,presentationAt:paintAt,now:paintAt,evidence,attacks:cues});
      const b=session.expected.render(session.draft,observation,points,false,{at:paintAt,
        preceding:session.pending.filter(o=>o.at<observation.at),
        fastAttacks:cues.map(a=>({at:a.estimatedAt,strength:a.strength}))},'classic');
      assert.deepEqual(a.pixels,b.pixels,session.id+' RGBW');
      assert.equal(a.metadata.paletteId,b.paletteId);
      assert.deepEqual(a.metadata.resolvedColours,b.colours);
      assert.deepEqual(a.metadata.decision,{cause:b.cause,evidence:b.evidence});
      assert.deepEqual(a.score,session.expected.expressiveControl);
      // Follow the exact display-only wire and layout contract before optical conversion.
      const wire={sessionId:session.id,revision:1,epoch:0,sequence:frames+1,presentationAt:paintAt,
        evidenceAt:p.raw.at,submittedAt:paintAt,mapping:{id:physicalWall.id,revision:physicalWall.revision},pixels:a.pixels};
      const delivered=decodeFrames(encodeFrames([wire],frames+1,paintAt)).frames[0];
      const accepted=adaptPerformanceFrame(frameForLayout(delivered,physicalWall,session.id),physicalWall);
      assert.deepEqual(accepted.pixels,b.pixels,session.id+' binary-to-optical RGBW');
      assert.deepEqual([...delivered.rgbw],a.pixels.flat());
      session.hash.update(Buffer.from(accepted.pixels.flat()));
      session.pending=[];frames++;
    }
  }
  assert.ok(features>200&&frames>200);
  console.log(JSON.stringify({musicProvenance,performanceProvenance,features,attacks,frames,geometry:points.length,
    comparisons:['raw feature packets','legacy projection','attack events','composition decision','palette ID and resolved colours','expressive score','ordered RGBW pixels','binary transport and renderer-bound RGBW'],
    hashes:Object.fromEntries(sessions.map(s=>[s.id,s.hash.digest('hex')]))},null,2));
}finally{adapter.close();for(const s of sessions){s.actual.reset();s.expected.reset();}}
