import {mountDemo} from './main.mjs';
const root=document.querySelector('#demo');
const nativeGallery=await fetch('../../examples/native-art/index.html',{method:'HEAD'}).then(r=>r.ok).catch(()=>false);
mountDemo(root,{nativeGallery}).catch(e=>{root.textContent='Lightworks unavailable: '+e.message;});
