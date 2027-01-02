/** Browser-local host adapter over Stage 1 contracts, not an analysis engine.
 * A host provides authorised Music and Performance factories and a fresh runtime.
 * Catalogue entries: {id, name?, palettes: [{id,name?}] or string[]}.
 */
export function createLocalRuntimeBackend({catalogue, createRuntime, createPerformance, intelligence=['classic'], controlsFor, provenance='Host-provided engines'}) {
  return {
    kind:'real', provenance, catalogue, intelligence, controlsFor,
    open() {
      const runtime=createRuntime();
      if(runtime.diagnostics().music?.kind!=='real'){runtime.close();throw Error('Host did not provide a real Music adapter');}
      const sessions=new Map();
      let closed=false;
      return {
        configure(specs) {
          if(closed)throw Error('Runtime closed');
          const incoming=new Map(specs.map(s=>[s.id,s]));
          for(const [id,old] of sessions) {
            if(!incoming.has(id)||incoming.get(id).revision!==old.revision) {
              runtime.removeSession(id); sessions.delete(id);
            }
          }
          for(const s of specs) {
            if(sessions.has(s.id))continue;
            const adapter=createPerformance(s.config,s.points);
            if(adapter.identity?.kind!=='real'){adapter.close?.();throw Error('Host did not provide a real Performance adapter');}
            try{runtime.addSession({id:s.id,performance:adapter,target:{submit:s.submit,clear:s.clear},maxFps:s.maxFps});}
            catch(e){adapter.close?.();throw e;}
            sessions.set(s.id,s);
          }
        },
        ingest(block) {
          if(closed)return;
          runtime.ingest({bytes:block.pcm,readEndMs:block.readEndMs,firstFrame:block.firstFrame,streamId:'audio-'+block.epoch},performance.now());
        },
        tick(now) {if(!closed)runtime.tick(now);},
        reset(){if(!closed)runtime.reset();},
        diagnostics(){return runtime.diagnostics();},
        close(){if(!closed){closed=true;runtime.close();sessions.clear();}}
      };
    }
  };
}
/** Maps runtime OutputFrame to the Stage 1 virtual renderer's explicit ordered layout identity.
 * The host must have configured Performance with these exact ordered points.
 */
export function frameForLayout(frame,layout,effectId) {
  if(!frame?.pixels || frame.pixels.length!==layout.points.length)throw Error('Engine output does not match configured layout');
  if(frame.mapping && (frame.mapping.id!==layout.id||frame.mapping.revision!==layout.revision))throw Error('Engine output mapping does not match configured layout');
  return {at:frame.presentationAt,effectId,groupId:layout.id,mappingRevision:layout.revision,pixels:frame.pixels,rgbw:frame.rgbw,sequence:frame.sequence,browserEvidenceAt:frame.browserEvidenceAt,browserReceivedAt:frame.browserReceivedAt};
}
export function normalizeCatalogue(entries) {
  return entries.filter(e=>typeof e.id==='string'&&Array.isArray(e.palettes)&&e.palettes.length)
    .map(e=>({...e,name:e.name??e.id,palettes:e.palettes.map(p=>typeof p==='string'?{id:p,name:p}:{...p,name:p.name??p.id})}));
}
