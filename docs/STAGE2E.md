# Stage 2E — consolidated live execution

## What changed

All four Stage 1 histories are consolidated: runtime `7d6a27a`, browser audio `3be5b2f`, virtual lighting `a94544c`, native art `b520070`. The Stage 1 integration adapters are retained. The experimental screen-native gallery and all standalone labs remain available. No upstream source, engine binaries, privately authored media or local configuration is included.

The Node loopback service owns one Music producer, its independent attack lane and a single presentation scheduler. Each interpretation owns a Performance renderer, semantic colour resolver and immutable ordered target layout. The browser owns acquisition, monitoring, permission prompts, output delivery and paint. The integration lab at `/` is intentionally temporary and does not replace the Stage 2G demo. It defaults to real Music classic analysis, two independently selectable catalogue compositions/palettes, classic and enhanced Performance interpretation, and the existing 250-point rehearsal wall.

The two selected December engine commits already satisfy the actual contracts and passed real engine smokes, so there was no reason to change revisions. Upstream source graphs were obtained from the pinned repositories through authorised access, compiled with TypeScript 5.8.3 and executed separately from the public repository; this is source-only verification, not a full upstream build or test-suite assertion. Authorised developers should use the complete upstream checkouts and builds described in the README.

## Application API for Stage 2F and 2G

No files under `src/repertoire/` or `src/demo/` were edited. Stage 2G appeared during integration and was reviewed at `20e8bcec2648b5c03731e81e7706f8f0b1ed0774`; Stage 2F was not yet visible at final review. The stable integration entry is `src/application/live.mjs` (declarations alongside). Build Lightworks first. The existing `dist/index.js` contracts, adapters, and service client remain available.

```js
import {LiveLightworks} from '/src/application/live.mjs';
import {wall, VirtualLightingRenderer} from '/src/outputs/virtual-lighting/index.mjs';
import {virtualLightingTarget} from '/dist/index.js';

const live = new LiveLightworks({
  onStatus: status => updateAudioControls(status),
  onSnapshot: (snapshot, transport) => updateDiagnostics(snapshot, transport),
  onError: error => reportServiceFailure(error)
});
const status = await live.status(); // available, actual catalogue, revision labels

// Stage 2F chooses a catalogue composition and eligible palette per session.
const sessions = [
  {id:'A', compositionId:'classic-ensemble', intelligence:'classic', brightness:55},
  {id:'B', compositionId:'classic-ensemble', intelligence:'enhanced', brightness:55}
];
// Stage 2G creates and owns distinct renderers. Pass the same ordered layout to
// Performance via bindings as to each renderer. No re-indexing.
const renderers = [canvasA, canvasB].map(canvas => new VirtualLightingRenderer(canvas, wall));
const bindings = sessions.map((session, i) => ({
  id:session.id, layout:wall,
  target:virtualLightingTarget(renderers[i], wall, session.compositionId)
}));
await live.prepare({delayMs:60, enhancedMusic:false, authorisedPcm:false, sessions}, bindings);

// Call directly from a user gesture; do not await service preparation in this handler.
shareTabButton.onclick = () => live.startSource({kind:'tab'});
fileButton.onchange = async () => {
  const file = fileButton.files[0];
  if (file && await live.startSource({kind:'file',file})) await live.play();
};
// For browsers requiring a separate gesture, wire a Play button to live.play().
stopAudioButton.onclick = () => live.stopSource();
seekControl.onchange = () => live.seek(Number(seekControl.value));

// At teardown:
await live.dispose();
renderers.forEach(r => r.dispose());
```

**Stage 2F**: Use `status.catalogue` as the source of real composition IDs and palette eligibility rather than re-implementing interpretations. Each session accepts `compositionId`, optional `paletteId`, `intelligence` (classic/enhanced), `brightness` (1–100), optional `energy` and `movement` (-1 to +1). Keep repertoire selection independent of audio and rendering. For now, replace the local service session to change composition, palette or geometry; dynamic reconfiguration while retaining analysis history is not exposed over HTTP. In-process runtime supports individual session removal/addition.

**Stage 2G**: The reviewed UI owns BrowserAudio and expects a synchronous nonblocking port. Use the dedicated compatible host below rather than constructing a second BrowserAudio. Other UIs should prepare before requesting capture, call `startSource` directly on a user gesture, and represent `BrowserAudio.status` (requesting/paused/running/muted/ended/error and signal health). Choices are demo, file (File/Blob), microphone (optional deviceId), tab, and system. `play`, `pause`, `seek`, `stopSource`, and `stop` are separate. `live.audio` exposes device monitoring, resume, capabilities via the audio module. A target clear is synchronous as a state change, with actual canvas repaint on the next animation frame. UI owns target disposal. Native art can optionally consume the same score/evidence through `nativeArtTarget`, but virtual lighting is the normal repertoire. Live native-art GPU painting was not part of Stage 2E acceptance.

A service session supports 1–4 interpretations, up to 1,000 ordered virtual points per interpretation, 30 fps per interpretation. The existing local runtime can operate with injected native adapters independently of the service. Optional Enhanced Music requires explicit session authorisation and source-by-source authorisation for non-demo captures; the integrated lab does not enable it by default. Enhanced Performance is independent and tested.

### Stage 2G service port (reviewed and browser-verified)

The actual Stage 2G `mountDemo` and `runtime-port.mjs` expect `kind:'real'`, catalogue, provenance, intelligence and an `open({onError})` with nonblocking configure/ingest/tick/reset/diagnostics/close. `src/application/demo-backend.mjs` implements this exact port using the shared Stage 2E bounded transport in external-audio mode. No private browser engine build, second capture controller or independent Music analysis is needed.

Once Stage 2G files are consolidated, use **http://127.0.0.1:4173/examples/stage2-demo/** after normal `npm start`. This host uses the existing `mountDemo` without edits to its owned directory, and reports an explicit error if that branch is not present.

```js
import {mountDemo} from '/src/demo/main.mjs';
import {createServiceRuntimeBackend} from '/src/application/demo-backend.mjs';
const backend = await createServiceRuntimeBackend();
const view = await mountDemo(document.querySelector('#mount'), {backend,nativeGallery:true});
// Host owns view disposal.
```

`configure` validates the exact ordered layout and requested FPS, clears/fences immediately, and asynchronously recreates a service session on changed revision. Only the latest configuration is prepared; PCM arriving while it is being prepared is deliberately discarded, not queued or replayed. This is a short full-analysis reset rather than the in-process Stage 2G bridge's individual-session replacement. `diagnostics().servicePhase` reports preparing/ready/error, with dropped-reconfiguration-block count. Stage 2G can use it to display readiness. Classic Music (with independent classic/enhanced Performance) is the default and only external-capture mode for this adapter; no unapproved enhanced audio path. Asynchronous teardown releases the local session before another can open.

Tested using a **temporary checkout overlay** of the exact Stage 2G source, without merging or modifying its branch: all six Stage 2G runtime-port tests passed. Actual Chromium mounted the unmodified UI with the Stage 2E service backend, enabled comparison mode, played generated Web Audio, rendered both 250-point walls, switched live to two 156-point room layouts, and stopped with both sessions cleared. No page errors. Reproduce after Stage 2G consolidation with `node tools/demo-browser-smoke.mjs` (requires Playwright and built engines). Stage 2F still needs review when its remote branch appears.

## Timing, transport and failure semantics

- The browser runs the existing 48 kHz stereo PCM worklet and correlates its AudioContext frame index with monotonic read-end time. The service clock is its own session-relative monotonic clock. After session creation three clock probes choose the lowest round trip; the receipt-side bound avoids future evidence and supplies a conservative uncertainty interval. This is a same-machine estimate, not a sample-accurate acoustic clock. A fresh session refreshes the estimate.
- One in-flight HTTP request, at most six queued 1,024-frame blocks, no retries of stateful ingress. PCM is base64 rather than number-per-byte JSON; legacy ingress for the Stage 1 smoke remains supported. Each request is capped; numeric typed arrays are tagged and revived, not treated as unordered object keys. Geometry and output carry mapping ID/revision, plus session and epoch.
- Source switch, stop, pause, seek, capture ending/interruption, transport backlog or stale-batch rejection immediately fence the browser mailbox, clear targets and request an ordered service reset before new evidence. An in-flight pre-boundary reply cannot paint. The runtime independently fences gaps and resets Music after input age exceeds 250 ms. Frames older than 250 ms (including clock uncertainty) are not painted. Hidden browser documents are fenced and do not submit audio until visible again to avoid replaying throttled history. Physical acoustic-to-display lag is not measured.
- Renderers are independent. A target error is diagnosed and quarantined until reset; other targets remain usable. A service/transport failure stops acquisition and clears all output. No automatic replay, fixture substitution, recording or PCM data sent off-device.
- The service validates exact Host, Origin, token, bounded PCM size, timestamps, sample index and mapping. It binds only to 127.0.0.1; the operator must not expose it on a LAN/internet. Static serving uses explicit public directories and does not follow paths outside those directories. The local config is never served. One active session, 30-second idle reaping; no persistent state.
- `onSnapshot` exposes runtime counters, engine provenance, input/analysis latency, per-session paint/FPS/drop/error state, browser queue/drop/clock uncertainty, approximate evidence-to-browser latency, and Node RSS / interval CPU utilisation. These are software measurements, not optical timing, whole-machine CPU or calibrated hardware transfer.

## Verification

- Strict TS build and all Stage 1 suites plus controller integration tests. The browser controller tests cover reset vs in-flight response, bounded queue, stale suppression/watchdog and target failure isolation.
- Real pinned Music and Performance smoke: 32-point diagnostic geometry, two real independent renderers from one stream; separate Enhanced Music worker smoke; actual loopback HTTP smoke tests same-origin restrictions and real rendering.
- Actual headless Chromium obtained as a temporary test dependency after the system Chromium executable was missing. Web Audio generated signal, local WAV file, AudioWorklet, real local HTTP/engines, two live 250-point Canvas views, pause/clear, resume, seek, file-to-mic source switch and stop/clear all tested. Microphone API used Chromium's fake device supplied with a generated WAV; physical microphone hardware was not available. Track-ended cleanup exercised with a stopped track and an explicit ended event (not an OS-initiated interruption).
- Tab capture was attempted with a second browser tab playing the authorised local diagnostic audio. The headless browser returned `Not supported`; no captured PCM and no lit output were correctly reported. Actual browser-tab capture, OS system audio and Spotify Web Player capture require a supported headed browser/user-selected share surface; no attempt was made to circumvent DRM, authenticate to Spotify or test protected content. No provider approval claimed.

See README for launch and test commands. The reference service is intentionally not a production/public deployment.

### Recorded integration run (26–27 December 2026)

Final sustained-run revision verification: 53 tests passed (54 after adding the Stage 2G adapter test), real-engine smokes passed in classic and Enhanced Music worker modes, and service smoke passed. A missing config produced `available:false` with a clear terminal error; local configuration returned HTTP 404. Chromium 158.0.8127.0 ran the browser smoke with `LIGHTWORKS_BROWSER_SUSTAIN_MS=60000` and the original generated diagnostic WAV.

| Observation | Final headless run |
|---|---|
| Concurrent mapped compositions | Classic Ensemble (classic) and Horizon (enhanced), 250 pixels each, independent palettes |
| File replay after seek | 60 seconds, 2,772 admitted Music features cumulatively; 1,170 frames per interpretation cumulatively |
| Errors | Zero invalid evidence, zero Music analysis errors, zero Performance/target errors |
| Responsiveness | 25 fps per session at the end of the file phase; 585 missed paint slots cumulatively; 35 acquisition drops in file phase and 48 transport blocks dropped cumulatively |
| Timing | ~66 ms evidence-to-service submission; ~94 ms evidence-to-browser at the file checkpoint; 4.5 ms clock uncertainty; ~1–2 ms canvas draw CPU at that checkpoint |
| Resources | Node RSS ~167 MB, sampled interval CPU ~9% of one core at the file checkpoint (other intervals higher); browser JS heap estimate ~13 MB, not total browser memory |

The earlier lightly loaded short browser run reached ~30 fps, with ~77 ms evidence-to-browser and no transport drops. The minute run did **not** sustain 30 fps in the constrained headless environment. Bounded drops and resets prevented stale visual replay; a headed laptop run and performance profiling remain needed. The lab now updates textual diagnostics at 4 Hz and avoids duplicated score/palette data in service summary objects while retaining full frame data.

A second attempt to obtain the full Playwright Chromium distribution failed due to a CDN download connection reset. The actual browser-tab attempt used the working headless Chromium build, not a mocked display API; its unsupported capture result is documented above. Physical microphone and system audio remain unverified.
