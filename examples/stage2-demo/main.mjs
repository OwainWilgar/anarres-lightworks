import {createServiceRuntimeBackend} from '/src/application/demo-backend.mjs';
const root=document.querySelector('#mount');
try{
  const {mountDemo}=await import('/src/demo/main.mjs').catch(()=>{throw Error('Stage 2G source is not present. Consolidate its branch first, or use the Stage 2E integration lab.');});
  const backend=await createServiceRuntimeBackend();
  await mountDemo(root,{backend,nativeGallery:true});
}catch(error){
  const message=document.createElement('p');message.textContent=error.message;
  const link=document.createElement('a');link.href='/examples/live-lab/';link.textContent='Open integration lab';
  root.replaceChildren(message,link);
}
