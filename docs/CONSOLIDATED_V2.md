# Lightworks consolidated v2 — implementation and local acceptance

2 January 2027. The delivery scope is reconciliation, not deployment or further optimisation. No changes to upstream engines, physical Pi, device configuration or physical output authority. No private engine source or credentials are included in the application.

## Incorporation and precedence

All feature histories are incorporated, from the common laptop-demo commit `5a2ca04136eb4135152d82a4e28b2d255f392377`:

| Branch | Incorporated head | Authority |
|---|---|---|
| feat/lightworks-authoritative-parity | `d8e1eaf5638b87b1d63bcd122d2978004c9b8a6f` | Engines, Music/Performance semantics, repertoire, brightness and exact wall |
| feat/lightworks-perceptual-illumination | `3dac272bab2b26040bca956e240b080ba0a8349b` | Four-scale optical model, WebGL2, fallback and display-only controls |
| feat/lightworks-realtime-60fps | `576e36ee2179fbacece31b76cbcfe097801c558f` | Independent clocks, binary transport, bounded buffering and instrumentation |

Reference handoffs, tests and evidence retained: [authoritative parity](AUTHORITATIVE_PARITY.md), [perceptual illumination](virtual-lighting/PERCEPTUAL.md), [real-time execution](REALTIME.md). These are historical branch reports; in particular the real-time report predates the new engine pins, physical layout and zero-delay default.

### Reconciliation decisions

- Music `bd381e785d1e3420a0ef809f843bcc0748c9ffa1`, Performance `d7ef80e7c70e655d7a89dc68284e318429697112`, as selected from integrated Core release source. No additional upstream upgrade. Explicit Classic default, low-end analysis enabled, optional Enhanced capabilities remain qualified. The primary selection uses the actual StudioCreativeV2 path with authored parameter values; explicit overrides retain the upstream ports documented in the parity report.
- The runtime, harness and service demo all default to **zero** legacy visual delay; an explicit delay is still supported (less than the 250 ms freshness fence). The historical standalone Core output request of 30 Hz, reported physical-dispatch rate and Lightworks' up-to-60 Hz evaluation schedule are separate quantities. A 4 ms host tick advances a 60 Hz maximum evaluation deadline grid without catch-up painting; the upstream receives real observations at native Music cadence and actual paint time. No interpolation, fabricated attacks or new musical algorithms. The bridge's reference creative configuration remains the upstream 30 Hz constraint metadata, not an additional host-rate cap.
- One shared Music producer, independent creative state per panel. Changed sessions are replaced with a revision fence; unchanged sessions continue. The existing host's same-composition reconfiguration replacement remains a difference from Core's state-preserving edits.
- Real-time path: AudioWorklet recyclable pool (eight blocks) → bounded PCM POST (six queued blocks, 150 ms queue-age limit; 200 ms server ingress fence) → shared Music → independent Performance evaluations → compact latest-frame binary response (one outstanding frame poll, no frame history) → validated browser binding → one pending frame per virtual renderer, presented with rAF. Low-rate diagnostics are independent of the frame poll. Legacy full-evidence JSON path retained for analysis consumers.
- Physical default is `physical-wall/v1`: precisely 250 ordered RGBW emitters, original top-down normalized coordinates, measured 1.48 m × 1.13 m aspect and 0.10 m approximate strand spacing. Wall-coordinate hash remains `729f1fef9f5f4afcbd61276df6975df9b697022b0a9c4ddf87aba764574e34f7`. Performance receives exactly those points; the mapping ID/revision and ordered bytes survive transport and renderer validation. No normalization, flip, sorting, snapping or relabelling of rehearsal captures. Historical `wall`, alternatives and imports remain available.
- WebGL2 HDR optical rendering with intensity-dependent core, local, collective and reflection contributions; linear-light addition, tone mapping and display encoding. The renderer's existing rAF mailbox owns scheduling and coalescing; it also rejects pending evidence older than 250 ms at draw start. WebGL draws synchronously inside it, with fallback, technical inspection and context-restoration handling. Screen optics do not modify the accepted RGBW frame or engine brightness cap. No extra engine gamma, cap, temporal smoothing or autonomous motion. Display response assumptions remain adjustable, not a measured hardware calibration.
- Exact primary selection in both panels: Classic Expressive (`expressive-ensemble`), Expressive (`expressive-evolved`), Expressive Flow (`expressive-flow`). Ambient, raw effects, full underlying catalogue, single/comparison layouts, fullscreen, palette/creative controls, collapsed optical calibration and Diagnostics remain. Old recorded frames remain on their historical geometry. No UI redevelopment.
- Distinct counters: service evaluates frames; frame serial/sequence identifies newly delivered output; per-session receipt counts track accepted frames; renderer records unique draws, coalesces, CPU paint duration, stale-before-draw drops, available asynchronous GPU query durations and evidence-to-draw latency; browser rAF is a callback cadence, not GPU completion or scanout. Audio drops, queue high-water, epoch changes and service event-loop/GC counters remain separate. Benchmark defaults now exercise the physical wall, authoritative compositions and zero delay.

## Verification

Tests ran on Node 24 / TypeScript 5.8.3. Private upstream Git clone required authentication unavailable in this executor, so build-required source files were fetched by the authorised GitHub connector at the exact pinned commits. All 218 fetched source/build/test files were checked against their Git blob SHA (zero mismatches) and built locally with TypeScript; no upstream source was modified. Their full independent upstream suites were not run.

| Check | Result |
|---|---|
| Combined regression suite | 77 passed, zero failed |
| Real pinned engine smoke | PASS, shared Music/two independent Performance renderers |
| Legacy HTTP service smoke | PASS, 135 analysed packets, 59 frames per session, cross-origin rejected |
| Direct authoritative module parity, now including binary-to-renderer RGBW | PASS: 239 feature packets, 16 attacks, 357 frames (119/composition); exact raw/projection, attacks, director decision, resolved colours, score and ordered RGBW |
| Controlled real-engine execution transport equivalence at up to 60 evaluations/s | PASS: 139 analysed packets, 178 evaluations per composition (534 total), same timestamps, epoch, revision, mapping and RGBW in full and compact binary paths, every accepted renderer-bound frame equal |
| Actual browser optical lifecycle | PASS: physical map, display-only calibration preserves pixels, technical fallback and WebGL context loss → Canvas2D → restored WebGL2, with unchanged frame. |
| Browser file acquisition with WebGL2 | PASS in actual headless Chromium using software SwiftShader, original wall, one panel, 5 s benchmark; no page errors. Full browser smoke also passed file, comparison, palette and creative updates, alternative/custom layouts, ambient/raw and return to music, pause/seek, fullscreen, fake microphone diagnostic acquisition and generated diagnostic source. Not hardware GPU or desktop acceptance. |

The direct parity hashes exactly match the earlier authoritative report:

| Selection | SHA-256 of concatenated ordered RGBW |
|---|---|
| Classic Expressive | `29c5595f50afb4069e42cfa6835a58b59d44967eca682cda98f4ea68d0d592b2` |
| Expressive | `4e54ab49a85f8dab06ad673df69f714b917f5eb383968cad2617a2e09080bd25` |
| Expressive Flow | `0c4fd924a011ae24419be6c842741d2c8e28c52d0e3115d53e9f23359fc229db` |

The direct test compares the actual upstream modules at equivalent controlled instants, not the whole physical installation. The additional pipeline test compares compact/legacy host execution on the exact same PCM, event times and geometry. Both use deterministic diagnostic PCM, not real songs.

### Short remote benchmarks

A 10 s dual-wall real-service client run (2 s warm-up): ~48.2 evaluations/s and ~48.6 accepted receipts/s per wall; receipt interval p50/p95/p99 17.6/40.5/72.6 ms; evidence-to-receipt approximately 33.9/93.5/121.3 ms. No analysis/Performance errors; no timed-window transport or source drops (six transport drops before the timed window); epoch 4→4; targeted B reconfiguration retained epoch and A delivered eight frames during the recovery; lease release confirmed. Rates are approximate because diagnostics are sampled at low frequency and receipt counts have their own clock. Different pins, geometry, host load, timing and composition configuration mean this is not a controlled comparison with the previous branch's benchmark. A shorter concurrent check was noisier (~42 evaluation/s, drops); no sustained acceptance claim.

Initial actual headless browser at 960×640, single wall, software WebGL2: ~54.6 evaluations/s, 31.7 accepted receipts/s, 14.4 rAF callbacks/s, 10.2 unique draws/s; GPU query p50/p95 43.3/57.4 ms (7 samples), 0 acquisition drops, 6 transport drops. Final rerun after the mailbox freshness guard: 57.4 evaluations/s, 36.4 accepted receipts/s, 13.5 rAF callbacks/s, 9.9 unique draws/s; GPU query p50/p95 55.1/86.1 ms (9 samples), 1 acquisition drop, zero transport drops and no page errors. Clear-on-stop verified. GPU query measures an asynchronous rendering interval, not scanout. The standard packaged browser was missing and Playwright download failed; a temporary npm-supplied standalone Chromium with software WebGL was used instead. No package manifest or lockfile changes, temporary binary, report with local paths or diagnostic audio are published.

**Acceptance remains local:** sustained 60 FPS, audio continuity, unexplained epochs, event-loop tail latency, unique delivery, real GPU timing and artistic calibration need desktop evidence. No claims of physical installation parity, full photometric calibration, actual scanout rate, or sustained 60 FPS. No speculative major concurrency or transport redesign undertaken.

## Safe local upgrade and rollback

Keep the working laptop-demo directory, configuration and engine builds intact. Stop its service (Ctrl-C). In the parent directory, create a separate checkout:

```sh
git clone --branch feat/lightworks-consolidated-v2 https://github.com/OwainWilgar/anarres-lightworks.git anarres-lightworks-v2
cd anarres-lightworks-v2
node tools/setup-laptop.mjs
npm test
npm run smoke:engines
npm run smoke:service
node tools/authoritative-parity.mjs
node tools/consolidated-pipeline-parity.mjs
npm start
```

The helper uses revision-specific ignored engine directories, checks an existing checkout's exact Git HEAD and cleanliness, and refuses to overwrite existing local config. Authenticate with your normal authorised Git tooling. Do not switch/reset active or dirty engine checkouts. If setup fails partway, inspect the reported directory; preserve local changes and choose a separate empty engine directory with `LIGHTWORKS_ENGINE_DIR` rather than deleting work. If using previously built pinned engine entries, configure a new `lightworks.local.json` using the example and verify actual Git HEAD for both; its revision fields are operator declarations. Do not copy a legacy configuration pointing at the December 11 builds. Rollback is simply stopping v2 and restarting the untouched original installation with its original engine config. No external port or physical output is required.

Open http://127.0.0.1:4173/ in a current desktop Chromium browser. Confirm the physical wall (250 emitters, 148 × 113 cm), the three music selections, visible ambient/raw repertoire and original layout options. Choose an authorised local file, leave both interpretations Classic/Authored initially, and try low and high brightness passages. Enable Experiment to compare and open Runtime diagnostics; verify each panel reports `renderer: "webgl2"` and `opticalError: null` in Perceptual mode. If it reports canvas2d, check browser graphics acceleration and `chrome://gpu`, then restart the browser. Technical mode intentionally uses Canvas2D. GPU timer support varies; a missing query is not proof of inactive WebGL2. Check output with optical calibration changes and Technical mode to separate display response from creative brightness.

### Desktop acceptance

From the consolidated checkout after build, install a local Playwright test runner separately (without editing tracked manifests):

```sh
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node tools/laptop-browser-smoke.mjs
node tools/optical-browser-smoke.mjs
BENCH_DURATION_MS=600000 BENCH_WALLS=1 BENCH_HEADED=1 node tools/realtime-benchmark.mjs
BENCH_DURATION_MS=600000 BENCH_WALLS=2 BENCH_HEADED=1 BENCH_FULLSCREEN=1 BENCH_RECONFIGURE=1 node tools/realtime-benchmark.mjs
BENCH_DURATION_MS=600000 BENCH_WALLS=2 BENCH_RECONFIGURE=1 node tools/realtime-service-benchmark.mjs
```

Each command runs separately (no concurrent service). Optionally set `CHROMIUM_EXECUTABLE` to a working desktop Chrome/Chromium. `BENCH_AUDIO_FILE` may point to an authorised local WAV at least 10 minutes plus warm-up. The service benchmark uses zero delay unless `BENCH_DELAY_MS` is provided. Reports remain local under ignored browser-evidence directories; record actual hardware, browser, monitor refresh, resolution, WebGL backend and GPU-timer support. Examine evaluation/receipt/unique-draw rates independently, audio acquisition and transport drops, epoch changes, queue age, p95/p99 latency, GPU timing and resources. Try file, tab, source switching, pause/seek, fullscreen and targeted B reconfiguration while A continues. Test browser context loss/restoration (WebGL lose-context extension where supported) and technical view, then compare optical exposure, emitter visibility and overlapping fields against the real wall. See the real-time and perceptual historical reports for further diagnostics. A later evidence-led local investigation should focus on continuity and tail latency rather than changing creative semantics.

All substantive implementation features of the three branches are retained. No old optical baseline is provided; the requested perceptual model is the default. The direct bridge's known limitations, Canvas2D approximation, and lack of physical/desktop acceptance remain explicitly documented.
