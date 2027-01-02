// Separate, operator-authorised checkouts. Never switch/reset existing worktrees.
import {spawnSync} from 'node:child_process';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,relative} from 'node:path';
const root=resolve(import.meta.dirname,'..'),dir=resolve(root,process.env.LIGHTWORKS_ENGINE_DIR??'upstream');
const configFile=resolve(root,'lightworks.local.json');
const revisions={music:'bd381e785d1e3420a0ef809f843bcc0748c9ffa1',performance:process.env.LIGHTWORKS_PERFORMANCE_PROFILE==='ambient-refinement'?'a401ab9fbfa866befbbcb07b57d5d783fd6d1e2d':'d7ef80e7c70e655d7a89dc68284e318429697112'};
function run(cmd,args,cwd,capture=false){const r=spawnSync(cmd,args,{cwd,encoding:'utf8',stdio:capture?['ignore','pipe','inherit']:'inherit',shell:process.platform==='win32'&&cmd==='npm'});if(r.status!==0)throw Error(cmd+' failed; check the preceding output and authorised access.');return r.stdout?.trim();}
try{
  if(Number(process.versions.node.split('.')[0])<22)throw Error('Node 22 or newer is required.');
  if(existsSync(configFile))throw Error('lightworks.local.json already exists; preserve it or move it aside explicitly before running setup.');
  mkdirSync(dir,{recursive:true});
  const entries={};
  for(const [engine,pin] of Object.entries(revisions)){
    const path=resolve(dir,'annares-'+engine+'-'+pin.slice(0,8));
    if(!existsSync(path)){
      run('git',['clone','--no-checkout','https://github.com/OwainWilgar/annares-'+engine+'.git',path],root);
      run('git',['checkout','--detach',pin],path);
    }else if(run('git',['rev-parse','HEAD'],path,true)!==pin||run('git',['status','--porcelain'],path,true))throw Error('Existing engine checkout differs from the pinned clean checkout: '+path);
    run('npm',existsSync(resolve(path,'package-lock.json'))?['ci']:['install','--no-package-lock'],path);
    run('npm',['run','build'],path);
    const entry=resolve(path,engine==='music'?'dist/src/index.js':'dist/index.js');
    if(!existsSync(entry))throw Error('Missing built engine entry: '+entry);
    entries[engine+'Entry']=relative(root,entry);entries[engine+'Revision']=pin;
  }
  run('npm',['ci'],root);
  writeFileSync(configFile,JSON.stringify(entries,null,2)+'\n',{flag:'wx'});
  console.log('Setup complete. Run npm test, npm run smoke:engines, npm run smoke:service and npm start, then open http://127.0.0.1:4173/');
}catch(e){console.error(e.message);process.exitCode=1;}
