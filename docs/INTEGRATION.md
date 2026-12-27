# Runtime integration and consolidation

> Historical Stage 1 architecture and upstream review. Stage 2E supersedes its browser/service limitations, transport and launch instructions; see [Stage 2E integration guide](STAGE2E.md).

## Architecture and ownership

```text
Normalised PCM / capture stream ID   (src/audio/ owner)
            |
       CaptureChunk  --> one MusicAdapter / PcmFeatureProducer
            |                     | raw + projected + understanding
            |                     | ordered attack lane
            v                     v
         LightworksRuntime (bounded, causal presentation queue)
            |    Music.present once per actually presented packet
            +-----------------------+
            |                       |
      PerformanceAdapter A      PerformanceAdapter B
      independent config        independent config
      observation + paint       observation + paint
            |                       |
        OutputTarget A          OutputTarget B
        (virtual lighting)      (native art / other)
```

This is deliberately not a second analysis or interpretation engine. Adapter interfaces are structural integration ports around existing upstream contracts, not a competing shared Music DTO. The runtime carries full raw/projected feature objects and understanding unchanged; the minimal TypeScript shape permits new fields without defining them twice. No physical writer, real room calibration, Media/Spotify metadata, personal authoring library or upstream dependencies are shipped. The caller can supply browser-native adapters, and the same runtime operates in the Node loopback service.

### Timing and lifecycle

| Clock / identity | Rule |
|---|---|
| PCM sample clock | 48 kHz stereo signed 16-bit little endian, complete interleaved sample frames, max 32 KiB per ingress; host supplies actual read-end in monotonically increasing milliseconds. No capture or resampling in runtime. |
| Receipt clock | Same epoch as PCM. Runtime rejects read-end in the future; retains receipt separately; does not overwrite evidence `at`. |
| Producer epoch / sequence | Use upstream producer epoch, independent feature and attack sequence. Invalid ordering is rejected; a producer reset fences all pending state. |
| Evidence | Presented only when feature time <= now - delay and actual receipt/read-end <= now. Maximum evidence age measured against **actual now**, capped at 250 ms. |
| Attack | Estimated time <= observed time; bounded producer estimate can lie after read-end during delivery jitter. Both observation and availability must mature before paint. Retained within freshness window as cue history, not re-emitted triggers. Never manufacture attacks from beat or transients. |
| Presentation / paint | One shared target = now - delay (default 60 ms). Each session observes every admitted hop in order, paints on independent deadlines, and skips missed paint slots rather than replaying obsolete frames. Paint time is separate from evidence time. |
| Reset | Source switch, explicit reset, sample-index gap (or >5 ms delivery-time gap without index), producer epoch change or queue overflow clears all pending evidence and attacks, resets every Performance adapter, and clears sinks. Duplicate/regressive chunks on same stream are rejected. |
| Seek | Use fresh stream ID or explicit reset while keeping host clock monotonic. If the clock itself changes domain, create a new runtime. |
| Stop / stale / failure | A stale stream clears output and interpretation state; one renderer/target failure clears and quarantines only that session until reset. Music failure fences all sessions, explicit reset required. Close releases adapters and sinks. |

No wall-clock (`Date.now()`) is used to retime Music. A capture discontinuity does not preserve gesture/track state. Queue cap defaults to 128 packets plus 128 attacks; overflow fences rather than dropping an arbitrary intermediate observation from a stateful stream. Delay never exceeds age. Runtime deliberately refuses scheduled future audio in this first live contract. The application must not drive a second scheduler on a separately sampled clock.

Performance adapter uses the existing `CreativeCompositionRenderer.prepareObservation` on each admitted packet and passes preceding prepared observations into `render`. It calls `SemanticColourResolver` with the selected catalogue composition and an eligible palette. It uses the upstream independent `presentationAt` field and forwards one fast-attack history lane. Enhanced mode forwards only matching Music-owned attention snapshots (epoch, sequence, evidence and presentation timestamp), otherwise upstream performs its documented fallback; no invented confidence/contour data. The score and RGBW pixels are outputs of Performance, not Lightworks. An attack before the first complete Music feature is retained if fresh but cannot independently produce a frame until a feature exists.

### Interfaces for parallel work

- **Browser audio**: construct `CaptureChunk` per contiguous, converted block; choose a source ID that changes on restart/seek. Keep capture, browser permission, AudioContext lifecycle, conversion and monitoring under `src/audio/`. Call `runtime.ingest(chunk, receiptMs)` then `runtime.tick(nowMs)` from the owning clock. A local host may correlate AudioContext and monotonic time with its measured offset; never use mixed epochs. Do not pass microphone data to Enhanced Music unless independently authorised.
- **Virtual lighting**: supply immutable normalised points in target order to `createPerformanceAdapter`, consume `OutputFrame.pixels` (RGBW bytes; display conversion is not physical calibration) through `OutputTarget.submit`, and blank on `clear(epoch)`. Target owns layout/mapping identity and mapping edits require a fresh session. Screen RGB conversion policy is output-specific.
- **Native art**: consume `OutputFrame.score` and evidence/presentation timestamps from the existing score boundary; use the upstream Phase 2D / screen-native art adapter for actual WebGL paint. For a target needing score without LED rendering, introduce a Performance score-only adapter using the same upstream `StudioExpressiveScore` contract rather than inventing new intelligence. The current adapter returns both for convenience; score-only path remains follow-up.
- **Output targets**: `submit` is synchronous/nonblocking; if GPU/transport is asynchronous, own a latest-frame mailbox and enforce generation, session and mapping identity, and freshness at dispatch. `clear` must invalidate queued work. A target must not throw from clear/close unless it cannot recover. Use distinct target/adapter instances per session. Do not mutate an engine's DTO; runtime clones for session isolation. To reconfigure, remove/recreate the affected interpretation and target; the shared Music stream need not reset. Changing Music strategy is a new runtime (and fresh presentation epoch), not multiple analyses in one runtime.
- **Audio-clock scheduling**: browser host controls calls, e.g. animation frame for paint and ordered block delivery for ingress, not one request per sample. Use local execution for synchronous adapters, a Worker-facing host/transport or the loopback service for external engines. A client must await service calls in order. No automatic resubmission of a failed stateful ingest.
- **Service boundary**: the optional Node host runs the exact same scheduler and adapter factories, returning complete output frames and summary diagnostics. `ServiceRuntimeClient` sends validated bounded PCM bytes with timestamps, one token per experiment. Service records its actual elapsed receipt time, with client capture clock relative to the start response (handshake skew is not calibrated). The harness is same-origin loopback only, one active experiment (30 s idle expiry), no persistence, no auth credentials or hardware. JSON PCM is a deliberately inefficient reference transport; a production service needs binary frames, measured clock correlation, authenticated explicit opt-in, backpressure and per-client isolation. Do not expose this host on a LAN or internet.

## Upstream review (25 December 2026)

Repositories are under OwainWilgar; their default branches are not the most advanced. Music, Performance and Studio repositories are private; destination Lightworks is public. No private dependency code, build artifacts, native addons, private infrastructure data, authored artwork, or assets are committed. The references below are for authorised developers to reproduce review and pin implementations.

| Repository / branch reviewed | Head | Integration relevance |
|---|---|---|
| Music `integration/enhanced-musical-intelligence` (Dec 11) | `62f6ca15be0de6d9fad8727a10b80b29b70ab973` | Selected. Real PcmFeatureProducer, separate fast-attack lane and optional presented Music-owned attention. Worker owns optional tonal analysis; presentation checks causality. |
| Music `feat/high-performance-audio-engine` (Dec 1) | `b0f0d233e1919a7497a096fdc9a968504e88d5d8` | Optimised TS FFT, PCM ring, fast attack contract; native Rust prototype not required or enabled. |
| Music `feat/persistent-musical-intelligence-v2` (Dec 11) | `0207bc17331a87a4d690ab5e00ed3009c5aaa782` | Qualified session, presented feature envelope, local authorised memory / WAV import. Not assumed merged with enhanced intelligence. Memory imports not appropriate by default for public demo. |
| Music `codex/live-audio-presentation-profile` (Dec 1) | `bdcd6c046f8322f2ecfbb0c5fc0ce36581acfe0c` | Profiling investigation, not selected as source baseline. |
| Performance `feat/enhanced-musical-expression-2026-12-11` | `1ee5309705b711c59cf27888cff22c4d9832543e` | Selected. Existing renderer, score, enhanced mode, semantic colour, preceding observations and independent presentation time. |
| Performance `feat/independent-presentation-clock` (Dec 1) | `9d16c9b8263019494cf8028bc194cdb49ca61bbe` | Explicit render clock separate from feature clock, bounded extrapolation. Confirmed matching paint field on selected branch. |
| Performance `feat/screen-native-art-repertoire-2026-12-11` | `0d801240c5bfe16845c371b38fcbf4ea90dfdb3d` | Browser WebGL2 renderer contract: score/at/evidence/region, palette/role/brightness. Separate output team's remit. Gallery tests are not full live engine integration. |
| Performance `research/memory-assisted-conductor-20261211` | `cdae85c6aa5da1f385812e90407964405ded4c27` | Located branch and commit metadata; future qualified memory handoff, not integrated or fully reviewed. |
| Studio `review/studio-authoritative-migration-20261204` (Dec 10) | `d06c82b004b730c053d6436dec07951b464a404c` | Reviewed browser previews, authored resources and live controls. Preview DTO can carry actual backend RGBW pixels; fallback is explicitly illustrative; no reuse of private room geometry. Composition/colour/feel remain independent concepts. |

Other December Performance experiments (expressive flow, gesture lifetimes, pigment families, evolving palettes, ambient gallery) are visible in branch inventory; not assumed consolidated or ported. Upstream documentation used includes Music `docs/HIGH_PERFORMANCE_AUDIO.md`, `src/producer.ts`, `src/enhanced-intelligence.ts`; Performance `docs/ENHANCED_MUSICAL_EXPRESSION.md`, `src/performance/creative-v2/{contracts,render,expressive-score}.ts`, `tools/audition-enhanced.cjs`; Studio `web/README.md`, `web/PerformancePreview.tsx`, `src/preview.ts`; screen-native art `display/art/README.md`.

### Browser compatibility / provenance decision

Music is private Node 22+ ESM, uses Node Buffer in the PCM analyser and optional `node:worker_threads` in Enhanced's producer dependency graph. Performance is private Node 22+ CommonJS with a mostly computational render path. Its separate screen-native display branch has actual browser modules. Neither private package has a confirmed redistributable browser build. No private source is bundled, copied to public Git history, or fetched by npm. Local smoke uses authorised source snapshots fetched via repository API outside the Lightworks directory; both selected TypeScript source trees compiled with TypeScript 5.8.3. These were source-only builds, not full upstream repository tests. Engine loading uses local built entrypoints and structural compatibility, not npm packages pinned to a private registry.

Recommended public path: obtain explicit distribution/license review, then publish narrow browser-friendly engine packages (PCM typed arrays, browser Worker for Enhanced, ESM Performance renderer/score), verify against Node reference, bundle locally with explicit module imports, and move analysis off the UI thread. The adapter's byte conversion and module injection permit that transition without replacing the runtime. Real public browser-only engine execution is **not yet shipped**. Do not silently fall back to fixtures when the real engine is unavailable.

## Diagnostics and verification

- Health and last engine error, producer/runtime epoch, counts for ingress, features, attacks, invalid packets, stale/overflow drops, analysis errors, sidecar frames, queue depth and last analysis duration.
- Per session: frames, missed scheduled paint slots, errors, last error, submission CPU cost, evidence age at submit, output-cleared state, rolling one-second frame count. This FPS estimate is not physical display FPS; latency is evidence-to-submission, not acoustic-to-photon or measured optical lag. No GPU timings.
- Verified strict TypeScript build and focused Node runtime tests; real-engine smoke used committed source snapshots at the two selected revisions, deterministic noise and two independently configured real renderers. Pixel counts and timing alignment were asserted, as was reset clearing. Optional Enhanced worker mode exercised separately; synthetic broadband signal cannot validate tonal-contour artistry. The loopback smoke tests actual HTTP service, static paths, same-origin checks, real engine output and lifecycle.
- No user audio, public deployment, hardware, full upstream test suites, performance benchmark on target devices or physical output acceptance. Chromium headless DevTools startup was unavailable in the test environment; browser UI interaction/visual verification remains outstanding (compiled HTML/JS served successfully via the HTTP smoke). No upstream repository modifications.

## Subsequent updates

1. Review the upstream branch/commit and relevant docs; do not assume branch heads are compatible. Build and run upstream suites in authorised checkouts.
2. Update the adapter's precise structural interface only for actual upstream changes; document timestamp, queue, reset and sidecar changes. Maintain support for exact source capabilities rather than claiming compatibility with unknown commits.
3. Run Lightworks unit tests and both real-engine smokes at the new pins. Verify upstream contracts with real authorised PCM and compare identical input/configuration across sessions; verify no stale evidence, independent reset and visual quality. Record actual revisions in the experiment.
4. Integrate audio and output owners via the ports above. Reconcile native art score and palette contracts, display lifecycle and mapping revisions. Add worker transport, measured clock correlation, audio-to-paint profiling and browser-specific tests before any public browser-native release.
5. Obtain distribution permission before packaging any private implementation or asset; verify public deployment has no personal configuration, private identifiers/data, local hardware routes, or authenticated engine access.


## Consolidation snapshot (parallel branches)

The three sibling branches appeared during this task. Their public interface documents were inspected without modifying or merging any of them:

- `feat/lightworks-audio` at `3be5b2f0f7ba281144f87377ab68b7affd7c4a95`: `BrowserAudio` callbacks deliver 1024-frame `PcmBlock` with firstFrame, epoch, PCM and actual readEndMs; `browserAudioCallbacks(runtime, controllerId)` connects that contract directly. Sample-index continuity takes precedence over wall-clock delivery jitter when available. Bounded producer estimates can be slightly later than read-end; runtime gates presentation on both timestamps and rejects estimates exceeding the freshness window. Reset on every discontinuity, even without new PCM. Do not also invoke the audio branch's direct producer adapter (would duplicate ownership).
- `feat/lightworks-virtual-lighting` at `a94544c8965aa9b27251105534cb64fb5569db68`: `virtualLightingTarget(renderer, layout, effectId)` adapts the runtime's RGBW frame to the existing FrameIntent shape with explicit mapping ID/revision; clear reapplies layout to discard the old snapshot. Supply the same ordered `performancePoints(layout)` to Performance. Change layout via new session/target, never re-index existing pixels.
- `feat/lightworks-native-art` at `b5200705ea7b6857ed935d8cde9ebe37f5914272`: `nativeArtTarget(renderer, semanticPalette, options)` forwards upstream score, exact projected evidence and presentation time, delegating palette resolution to the output branch's helper. Performance metadata now includes the real local palette and resolved colour plan. No new artistic renderer is implemented here.

These are structural adapters, not imports of the sibling modules; full branch consolidation and browser/GPU verification remain separate. Native art and virtual lighting receive frame snapshots immediately in local mode; remote clients must fence old tokens and map service time to the output clock. Explicit typed-array wire formats and mapping identity over distributed transport are follow-up.
