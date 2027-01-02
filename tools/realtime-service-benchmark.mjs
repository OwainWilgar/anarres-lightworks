// Measures real pinned engines + loopback transport, NOT browser presentation or AudioWorklet.
import {spawn} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {ServiceRuntimeClient} from '../dist/integrations/service.js';
import {LiveLightworks} from '../src/application/live.mjs';
import {physicalWall as wall} from '../src/outputs/virtual-lighting/index.mjs';
import {SampleWindow} from '../src/application/metrics.mjs';
import assert from 'node:assert/strict';
const port=Number(process.env.PORT??4199),base='http://127.0.0.1:'+port,count=Number(process.env.BENCH_WALLS??1),duration=Number(process.env.BENCH_DURATION_MS??600000);
assert.ok([1,2].includes(count)&&duration>=1000);
const server=spawn(process.execPath,['tools/server.mjs'],{env:{...process.env,PORT:String(port),NODE_USE_ENV_PROXY:'0'},stdio:['ignore','pipe','inherit']});
let live,timer;
try{
  await new Promise((ok,fail)=>{const t=setTimeout(()=>fail(Error('Server startup timeout')),15000);server.stdout.on('data',b=>{if(b.toString().includes('Lightworks:')){clearTimeout(t);ok();}});server.once('exit',fail);});
  const originalFetch=globalThis.fetch;globalThis.fetch=(url,opts={})=>originalFetch(url,{...opts,headers:{...opts.headers,origin:base}});
  const client=new ServiceRuntimeClient(base),status=await client.status();assert.ok(status.available);
  const records=Array.from({length:count},()=>({count:0,interval:new SampleWindow(),latency:new SampleWindow(),last:null,clears:0}));
  const delayMs=Number(process.env.BENCH_DELAY_MS??0);
  const sessions=records.map((_,i)=>({id:'wall-'+i,revision:1,selection:{source:'music',compositionId:i?'expressive-evolved':'expressive-ensemble',intelligence:'classic',brightness:100},maxFps:Number(process.env.BENCH_FPS??60)}));
  const bindings=records.map((record,i)=>({id:sessions[i].id,revision:1,layout:wall,target:{submit(f){const at=performance.now();record.count++;if(record.last!==null)record.interval.add(at-record.last);record.last=at;record.latency.add(client.serviceTime()-f.evidenceAt);},clear(){record.clears++;}}}));
  let latest=null,error=null;live=new LiveLightworks({client,externalAudio:true,onSnapshot:(s,t)=>{latest={...s.diagnostics,transport:t};},onError:e=>{error=e;}});
  await live.prepare({delayMs,displayOnly:true,enhancedMusic:false,authorisedPcm:false,sessions},bindings);
  let sample=0,sourceDrops=0;const blockMs=1024/48,origin=performance.now();
  const acquisition=new SampleWindow();
  timer=setInterval(()=>{
    const now=performance.now(),due=Math.floor((now-origin)/blockMs);
    if(due-sample/1024>6){sourceDrops+=due-sample/1024;sample=due*1024;live.fence();return;}
    while(sample/1024<due){
      const first=sample,pcm=new Uint8Array(4096),v=new DataView(pcm.buffer);
      for(let j=0;j<1024;j++){const t=(sample+j)/48000,env=.25+.75*Math.exp(-(t%.5)*18);v.setInt16(j*4,Math.round(9000*Math.sin(2*Math.PI*120*t)*env),true);v.setInt16(j*4+2,Math.round(8000*Math.sin(2*Math.PI*187*t)*env),true);}
      sample+=1024;
      const readEndMs=origin+sample/48;acquisition.add(now-readEndMs);
      live.ingest({epoch:1,firstFrame:first,readEndMs,pcm});
    }
  },4);
  await new Promise(r=>setTimeout(r,2000));if(error)throw error;
  assert.ok(latest?.sessions.every(s=>s.frames>0),'No evaluated frames');
  const start=latest,counts=records.map(r=>r.count),sourceAtStart=sourceDrops,at=performance.now(),samples=[];
  do{
    await new Promise(r=>setTimeout(r,Math.min(5000,Math.max(1,duration-(performance.now()-at)))));
    if(error)throw error;const elapsedMs=performance.now()-at;
    samples.push({elapsedMs,...latest});
    console.log(JSON.stringify({elapsedMs:Math.round(elapsedMs),fps:latest.sessions.map(s=>s.fps),drops:latest.transport.transportDrops,sourceDrops}));
  }while(performance.now()-at<duration);
  const end=samples.at(-1),seconds=end.elapsedMs/1000;
  const report={kind:'service-client-only',revisions:status.revisions,geometry:{id:wall.id,revision:wall.revision,count:wall.points.length},delayMs,count,seconds,start,end,samples,sourceDrops:sourceDrops-sourceAtStart,sourceJitterMs:acquisition.summary(),
    evaluationFps:end.sessions.map((s,i)=>(s.frames-start.sessions[i].frames)/seconds),
    receiveFps:records.map((r,i)=>(r.count-counts[i])/seconds),receipt:records.map(r=>({intervalMs:r.interval.summary(),latencyMs:r.latency.summary(),clears:r.clears}))};
  if(process.env.BENCH_RECONFIGURE==='1'&&count===2){
    const before=latest,at=performance.now(),framesBefore=records.map(r=>r.count);
    sessions[1]={...sessions[1],revision:2};bindings[1]={...bindings[1],revision:2};
    await live.configure({sessions},bindings);
    const configuredMs=performance.now()-at;
    while(performance.now()-at<5000&&!(latest.sessions[1].frames>3&&latest.sessions[1].frames<before.sessions[1].frames&&records[1].count>framesBefore[1]))await new Promise(r=>setTimeout(r,50));
    report.reconfigure={configuredMs,recoveryMs:performance.now()-at,beforeEpoch:before.epoch,afterEpoch:latest.epoch,aFramesDelivered:records[0].count-framesBefore[0],bFramesDelivered:records[1].count-framesBefore[1],before:before.sessions,after:latest.sessions};
  }
  clearInterval(timer);await live.dispose();live=null;
  // Lease release must be observable, not merely local disposal.
  await client.start({delayMs,displayOnly:true,enhancedMusic:false,authorisedPcm:false,sessions:sessions.map((s,i)=>({...s,layout:bindings[i].layout}))});
  await client.stop();report.leaseReleased=true;
  const dir=resolve(process.env.BENCH_OUTPUT??'browser-evidence-service');await mkdir(dir,{recursive:true});
  await writeFile(resolve(dir,'report-'+count+'.json'),JSON.stringify(report,null,2));
  console.log(JSON.stringify({evaluationFps:report.evaluationFps,receiveFps:report.receiveFps,sourceDrops:report.sourceDrops,receipt:report.receipt}));
}finally{clearInterval(timer);await live?.dispose();server.kill();}
