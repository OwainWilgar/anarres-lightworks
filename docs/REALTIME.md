# Realtime execution branch — preliminary validation, desktop acceptance pending

## Scope and baseline

Starting commit: `5a2ca04136eb4135152d82a4e28b2d255f392377`.
Pinned engines unchanged: Music `62f6ca15be0de6d9fad8727a10b80b29b70ab973`;
Performance `1ee5309705b711c59cf27888cff22c4d9832543e`. No new creative
algorithms, musical interpolation, downsampling, geometry, palette or optical changes.
The demo uses the existing classic Music path and independent classic/enhanced
Performance modes, not newly enabled enhanced Music intelligence.

Previous Stage 3 recorded two-wall browser results: 19–25 FPS, 79–177 ms
evidence-to-browser at checkpoints, canvas CPU about 0.6–2 ms, and acquisition/
transport drops. See [Stage 3 evidence](STAGE3.md). The starting code has two
directly observed structural limits: service configuration capped evaluation at
30 FPS and the 25 ms browser step timer serialized PCM, analysis, painting,
snapshot construction, JSON serialization, network completion and browser
submission. A busy request skipped the next pump. The existing worklet's four
buffers covered only ~85 ms of main-thread stalls. JSON size had already been
reduced by Stage 3, so its remaining cost was not assumed to be the sole cause.

## Architecture

- The service now advances the existing runtime with a 4 ms host timer; its
  deadline scheduler maintains a 60 Hz maximum evaluation grid, drops missed
  slots instead of catch-up painting, and retains the original 60 ms evidence
  delay, 250 ms stale fence, native PCM analysis cadence, observation ordering,
  and independent interpretation state. Ambient scheduling also advances
  its deadline grid instead of accumulating interval drift. The old caller-driven
  JSON step path remains for legacy/full-evidence consumers.
- Display-only clients use three independent same-origin, token-authenticated
  paths: binary PCM POST (/api/audio), one outstanding latest-frame long poll
  (/api/frame), and low-rate diagnostics (/api/diagnostics). HTTP keep-alive
  is used naturally by the browser; this is **not** a WebSocket or an unbounded
  streaming queue. An immediate frame is returned if the serial changed;
  otherwise the service holds the request for at most 100 ms (subject to event
  loop scheduling). There is no frame history queue to accumulate latency.
  The PCM pump initiates upload on arrival, with one in-flight request, six
  queued blocks maximum and a 150 ms queue-age fence. Stale service ingress
  is rejected/reset at 200 ms. No non-idempotent automatic PCM retries.
- Wire format: uint32 little-endian header size, UTF-8 JSON header, ordered
  packed bytes. PCM is unchanged signed 16-bit LE 48 kHz stereo, with stream
  ID, exact first sample index and original read-end timestamp. Frame bytes are
  exact ordered RGBW uint8 values, with point count, geometry ID/revision,
  interpretation ID/revision, epoch, sequence, evidence/presentation/submission
  times and source. The request's token retains session identity. Missing frames
  are explicit nulls; browser epochs and freshness checks reject old replies.
  The decoder validates counts and trailing lengths; the server checks Host,
  Origin, content type, session token, and bounded request size. No new exposed
  port, remote binding or CORS permission.
- The worklet's recyclable pool is eight complete blocks (~171 ms maximum
  outstanding storage, no intentional buffering delay). A single copy remains
  on accepted worklet messages so existing PCM callbacks own their bytes and
  the worklet can immediately recycle the transferable buffer. Node uses a
  bounded Buffer view over the decoded PCM, not a redundant copy. Sequence gaps
  and lag still reset the stream; the pool does not hide dropped blocks.
- Display-only target avoids cloning score and large palette/creative trace
  metadata into display frames. Full diagnostics/score remain available on the
  existing full-evidence legacy path. Runtime timing and queue/resource counters
  are fetched independently at low frequency; they do not ride on every frame.
- Browser rAF remains the presentation clock. The existing renderer coalesces
  submissions to its next draw, tracks unique draws, coalesces, CPU paint time,
  interval and estimated evidence-to-draw latency. Browser rAF cadence measures
  callback intervals, not physical scanout or GPU completion.
- Reconfiguration is targeted; unchanged sessions continue with shared Music.
  No performance algorithm or native Music worker implementation was changed.
  Music and Performance evaluation still execute serially in one service
  process for the tested branch; this is the key remaining isolation limit.

## Measured evidence (real engines, service-client benchmark only)

The executor could build both exact pinned engines and run Node 24.24.0.
A Chromium launch failed because the packaged browser wrapper lacks its
executable; downloading the Playwright browser was blocked. No actual GPU,
AudioWorklet/browser main-thread, fullscreen or real music result is claimed.
All runs below use deterministic 48 kHz stereo diagnostic PCM from a Node
client at 1024-frame cadence, ordered 250-point wall geometry, localhost
HTTP, and no rendering. They are sequential but not controlled hardware
laboratory runs; system scheduling varied. Report windows include warm-up
for timing percentiles, while rates and drop deltas exclude the ~2 s warm-up.
The baseline uses the original branch with the same benchmark script and 30 FPS cap.

| Metric | Baseline dual (20 s) | Realtime single (30 s) | Realtime dual (60 s) |
|---|---:|---:|---:|
| Performance evaluations/s per wall | 23.70 | 52.73 | 53.85 / 53.85 |
| Unique frame receipts/s per wall | 23.60 | 51.43 | 52.80 / 52.80 |
| Receipt interval p50 / p95 / p99 (ms) | 34.8 / 78.5 / 112.9 | 16.9 / 32.2 / 109.8 | 16.7 / 32.1 / 86.4 |
| Evidence-to-receipt p50 / p95 / p99 (ms) | 85.6 / 118.1 / 142.1 | 75.0 / 96.7 / 145.1 | 77.0 / 97.7 / 148.1 |
| Synthetic source blocks dropped | 7 | 38 | 21 |
| Transport blocks dropped (delta) | 12 | 24 | 43 |
| Client queue high-water (blocks) | Not instrumented | 6 | 6 |
| Analysis / Performance errors | 0 / 0 | 0 / 0 | 0 / 0 |
| Browser displayed FPS / GPU time | Not measured | Not measured | Not measured |

Dual median binary response: 2638 bytes, encoding p50/p95/p99 0.144 /
0.961 / 2.945 ms (single 1347 bytes, 0.083 / 0.723 / 2.051 ms).
The earlier Stage 3 isolated display-only JSON mean was 6786 bytes, not a
strict paired mean/median comparison. The actual tested dual engine work:
Music ingress p50/p95/p99 0.741/3.829/9.817 ms; Music intelligence present
0.002/0.007/0.030 ms (classic mode); per-wall Performance paint including
target handoff 1.776/6.902/17.807 and 1.455/6.528/14.949 ms; service tick
0.422/10.118/28.719 ms. Tail events exceeded the 16.67 ms deadline: maximum
Music ingress 124.7 ms, tick 173.5 ms; event loop p95/p99 27.0/71.4 ms with
10 ms sampling resolution. GC observed 157 events, 440 ms aggregate since
service startup; not all stalls can be attributed to GC. Client observed
synthetic scheduling jitter p95/p99 13.2/58.3 ms. A high source-drop count in
this synthetic clock is not a real AudioWorklet drop measurement.

Dual RSS range among periodic samples 169.7–242.5 MB, heap used at start/end
59.6/59.8 MB, array buffers 1.19/1.81 MB; median sampled service CPU 50.2%
(one logical core = 100%). Neither a short RSS increase nor flat heap
endpoints establish a leak-free ten-minute steady state. Source reset epoch
5→29, queue saturated at six blocks, and 70 skipped received sequence
numbers across both targets. There was no uncontrolled queue growth but
the continuity gate is not met.

A separate 15 s dual run had 57.33 evaluation FPS and 57.00 receipt FPS per
wall, zero transport drops in its timed window, eight synthetic source drops.
Changing B's revision/configuration completed the request in 19.2 ms and
was observed recovered after 287 ms (diagnostic sampling limits resolution);
Music epoch stayed 4. A delivered 16 frames while B was being reconfigured
and returning. Session stop/dispose released the server lease; a new session
could immediately be opened and closed. Raw reports are in
[realtime-evidence](realtime-evidence/). The runs are checkpoints of the
development branch (single before compact target and worklet instrumentation,
dual before final diagnostic-frequency refinement; latter changes lack a
matched sustained rerun).

**Result: substantial rate improvement, but the definition of done is not
yet met.** One-second checkpoints reached 60 FPS, but aggregate evaluations,
receipts, p99, and continuity fall short; no genuine desktop display cadence
has been measured. A desktop may perform much better than this executor,
but that is an unverified hypothesis. The next profiling step is an
isolated service runtime/transport worker and, if needed, parallel independent
Performance workers using the exact same evidence and presentation instants.
Do not assume worker isolation will fix all spikes; qualify actual CPU, GC,
copy and ordering costs first.

## Repeatable local acceptance

1. Check out this branch, run `node tools/setup-laptop.mjs` only if the pinned
   engines are not already configured; otherwise preserve the existing local
   configuration. Run `npm ci && npm test && npm run smoke:engines` and
   `npm run smoke:service`.
2. Install a local Playwright runner without modifying the tracked package
   manifest: `npm install --no-save --package-lock=false playwright`, then
   `npx playwright install chromium` (or set CHROMIUM_EXECUTABLE to a working
   desktop Chromium). Use a normal foreground desktop, 60 Hz or higher
   display, native GPU acceleration, no background throttling and record
   your GPU/CPU, browser version, refresh rate and resolution.
3. Run each command separately (no other benchmark processes):

   ```sh
   BENCH_DURATION_MS=600000 BENCH_WALLS=1 BENCH_HEADED=1 node tools/realtime-benchmark.mjs
   BENCH_DURATION_MS=600000 BENCH_WALLS=2 BENCH_HEADED=1 BENCH_FULLSCREEN=1 BENCH_RECONFIGURE=1 node tools/realtime-benchmark.mjs
   BENCH_DURATION_MS=600000 BENCH_WALLS=2 BENCH_RECONFIGURE=1 node tools/realtime-service-benchmark.mjs
   ```

   For authorised local audio use BENCH_AUDIO_FILE=/path/to/authorised-file.wav
   (at least 10 min plus warm-up). The browser benchmark generates diagnostic
   signals by default, keeps PCM on loopback and writes JSON reports under
   browser-evidence-realtime; the service-only benchmark writes
   browser-evidence-service. Headless runs are not desktop acceptance.
4. Compare actual evaluation and unique receipt/draw count deltas divided by
   elapsed time; target ~60 each per wall (vs measured display refresh),
   not 60 repeated frames. Browser rAF count minus unique draw count is a
   rough count of refresh callbacks without a new draw, not physical dropped
   scanout. Aim for no sustained sequence misses, zero acquisition/transport
   drops, no queue growth, no unexplained source epoch changes, stable RSS/
   heap, acceptable p95/p99 evidence-to-draw relative to retained 60 ms
   policy, and no regression handling attacks, flicker, rhythms or colours.
   Capture actual GPU timing with browser developer tools/new renderer GPU
   timer query, and use a hardware high-speed camera/photodiode if actual
   scanout-to-light timing is required. The current Canvas instrumentation
   stops at draw completion. Repeat with file, authorised tab audio, source
   switches, pause/seek, fullscreen and reconfiguration; verify capture
   indicator and monitor stop. Use browser Performance/Memory recording to
   investigate AudioWorklet and browser GC separately if drops persist.

## Integration contracts

- Authoritative execution: retain `LightworksRuntime`'s native ingress,
  evidence gating, observe/paint order, epoch and clear semantics. The
  service's 60 Hz maximum is a host schedule, not an upstream creative
  constraint override. Validate the authoritative Performance clock and
  constraints with the engine ownership branch before merging. Replace
  engine selections/geometry only in that branch.
- Perceptual renderer: virtual lighting remains independent. The service
  decoder provides both existing `pixels` and packed `rgbw: Uint8Array`,
  passed through `frameForLayout` with sequence and browser receipt/evidence
  timestamps. GPU code can upload the packed view directly (current Canvas
  path still creates validated pixel arrays). Use one rAF mailbox, retain
  geometry/revision and clear fences, and instrument actual draw and GPU
  time. Coordinate conflicts in src/demo/main.mjs and
  src/outputs/virtual-lighting/renderer.mjs; retain the new telemetry contract
  or provide equivalent metrics. No interpolation or fabricated frames.
- Full evidence / score consumers opt out of display-only to retain the
  JSON snapshots. The new runtime diagnostics endpoint is intentionally
  separate; its percentile buffers are bounded to 4096 observations.
