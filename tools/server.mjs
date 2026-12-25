import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {randomUUID} from 'node:crypto';
import {loadEngines,createEngineHarness} from './engines.mjs';
const root=resolve(import.meta.dirname,'..');
const port=Number(process.env.PORT??4173);
let engines=null;
try{engines=await loadEngines();console.log('Local engine modules loaded');}
catch{console.log('Real engines unavailable; browser fixture remains available. See README.');}
let active=null;
const reply=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(body));};
const close=()=>{active?.harness.close();active=null;};
const body=async req=>{
  let size=0,parts=[];
  for await(const part of req){
    size+=part.length;if(size>1_500_000)throw Error('Request too large');parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString('utf8'));
};
const reap=setInterval(()=>{if(active&&performance.now()-active.lastRequest>30000)close();},5000);reap.unref();
const server=createServer(async(req,res)=>{
  const expected='127.0.0.1:'+port;
  if(req.headers.host!==expected){reply(res,403,{error:'Loopback Host required'});return;}
  const url=new URL(req.url,'http://'+expected);
  try{
    if(req.method==='GET'&&url.pathname==='/api/status'){
      reply(res,200,{available:!!engines,catalogue:engines?.catalogue??[]});return;
    }
    if(url.pathname.startsWith('/api/')){
      if(req.method!=='POST'||req.headers.origin!=='http://'+expected||!req.headers['content-type']?.startsWith('application/json')){
        reply(res,403,{error:'Same-origin JSON POST required'});return;
      }
      if(!engines){reply(res,503,{error:'Real engines unavailable'});return;}
      const data=await body(req);
      if(url.pathname==='/api/session'){
        if(active){reply(res,409,{error:'Another local session is active; stop it or wait for 30s idle expiry'});return;}
        const origin=performance.now();
        const harness=createEngineHarness(engines,{...data,clock:()=>performance.now()-origin});
        active={harness,origin,token:randomUUID(),lastRequest:performance.now()};
        reply(res,200,{token:active.token});return;
      }
      if(!active||data.token!==active.token){reply(res,409,{error:'No matching active session'});return;}
      active.lastRequest=performance.now();
      if(url.pathname==='/api/stop'){close();reply(res,200,{ok:true});return;}
      if(url.pathname==='/api/reset'){active.harness.reset();reply(res,200,{ok:true});return;}
      if(url.pathname==='/api/step'){
        if(!Array.isArray(data.chunks)||data.chunks.length>8||!Number.isFinite(data.now)||data.now<0)throw Error('Invalid step');
        const now=performance.now()-active.origin;
        if(data.now>now+5)throw Error('Client clock ahead of service; restart session');
        // Validate the whole batch before mutation. Receipt is stamped by the service.
        for(const c of data.chunks){
          if(!Array.isArray(c.bytes)||c.bytes.length>32768||!c.bytes.length||c.bytes.length%4!==0||
            !c.bytes.every(b=>Number.isInteger(b)&&b>=0&&b<=255)||typeof c.streamId!=='string'||!c.streamId||
            !Number.isFinite(c.readEndMs)||c.readEndMs>now||c.readEndMs<c.bytes.length/192)throw Error('Invalid capture chunk');
        }
        for(const c of data.chunks)active.harness.ingest(Uint8Array.from(c.bytes),c.readEndMs,now,c.streamId,c.firstFrame);
        reply(res,200,active.harness.tick(now));return;
      }
      reply(res,404,{error:'Unknown service route'});return;
    }
    if(req.method!=='GET'){reply(res,405,{error:'Method not allowed'});return;}
    const path=url.pathname==='/'?resolve(root,'index.html'):resolve(root,'.'+url.pathname);
    if(path!==resolve(root,'index.html')&&(!path.startsWith(resolve(root,'dist')+sep)||!path.endsWith('.js'))){
      reply(res,404,{error:'Not found'});return;
    }
    const content=await readFile(path);
    res.writeHead(200,{'Content-Type':path.endsWith('.html')?'text/html; charset=utf-8':'text/javascript; charset=utf-8',
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; style-src 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'"});
    res.end(content);
  }catch(e){
    // Do not leak local paths, stack traces, credentials or raw PCM to the browser.
    console.error('Local harness request failed:',e instanceof Error?e.message:'Unknown error');
    reply(res,400,{error:'Request rejected; check configuration, clock, and local server diagnostics'});
  }
});
server.listen(port,'127.0.0.1',()=>console.log('Lightworks: http://127.0.0.1:'+port));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>{close();server.close(()=>process.exit(0));});
