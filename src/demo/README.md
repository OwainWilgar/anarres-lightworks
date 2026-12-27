# Lightworks — Stage 2G demonstration
A small, presentation-first browser UI for the virtual lighting output. The UI lives entirely in this directory; it does not change the audio acquisition, runtime, repertoire or output owners' files.

## Run before consolidation

Clone the repository, fetch all branch objects and check out the demo branch:
```sh
git clone https://github.com/OwainWilgar/anarres-lightworks.git
cd anarres-lightworks
git fetch origin
git switch feat/lightworks-stage2-demo
bash src/demo/run-standalone.sh
```
Open **http://127.0.0.1:8765/src/demo/** in a modern desktop browser. Localhost is necessary for browser secure-context features; no network deployment is required. If using a shallow checkout, fetch the Stage 1 refs before running. The script archives the pinned audio and virtual-lighting branches into a temporary directory, copies the demo, optionally adds the native-art gallery, and serves it on loopback; it never changes the checkout or merges branches. Ctrl+C stops the server. Use `PORT=...` to change the port. Run `bash src/demo/run-standalone.sh --test` for the adapter/capture tests.

Once Stage 2E has consolidated the source paths, simply serve the repository root on localhost (e.g. `python3 -m http.server 8765 --bind 127.0.0.1`) and open the same URL. Root app routing and service execution belong to 2E.

## Experience
- A single large Stage 1 renderer by default with the representative 25 × 10, 250-emitter wall. The prerecorded Colour Tides effect opens by default because it makes the visible wall readily understandable. Aurora is also available.
- Source chooser: Stage 1 BrowserAudio captures or plays browser tabs, system audio when supported, microphone, local files, or the existing generated stereo diagnostic loop. Permission/cancellation/missing-track/ended/suspended status comes from BrowserAudio. Capture is unmonitored; demo/file playback is monitored. Spotify Web Player may be shared as a browser tab only if the browser permits its audio track; no login, scraping, audio download or Spotify-specific integration.
- Fullscreen covers the stage, not the controls. Pause/freeze display remains available outside fullscreen. Reduced-motion preference starts with a static preview or frozen live display and permits explicit resumption. Exit fullscreen using Escape or the exit button. Stage 1 renderer owns DPR resizing, pointer selection and pixel/display conversion.
- Experiment mode adds a second panel with an independent source/composition, palette (live only), mode, and presentation, plus brightness, energy, movement and optional supported feature toggles (live only). Technical presentation bypasses illustrative exposure and glow. The local live port shares one Music adapter/runtime and supplies independent Performance adapters; fixture/capture panels share only the preview clock. Diagnostics are collapsed by default.
- Layout chooser: wall, curtain, room/grouped strips, irregular constellation, plus a simple illustrative 100-point linear strip. Import validated v1 ordered JSON (example: `example-layout.json`), with unique layout ID and file size limit. Captures cannot be stretched or remapped to unrelated layouts. On another geometry the preview selects explicitly labelled diagnostic output. Live sessions are recreated using the exact ordered `performancePoints(layout)` before accepting pixels.
- Native gallery link is shown only when the Stage 1 gallery is present. It opens separately, with no new screen-native artwork.

## Actual vs fixture
The independent harness deliberately **does not** claim live musical interpretation. The recorded Stage 1 RGBW frames come from Performance `renderEffect` at the source revision listed in the capture JSON, on the wall geometry, sampled at 12 fps for six seconds. These are effects on a prerecorded loop, not current musical compositions, and are never changed by captured audio. Stage 1 diagnostic wave, channel and index fixtures are explicit non-musical tests. If capture loading fails an error is shown; fixtures are distinct options. All visual output is painted by the existing Stage 1 virtual renderer. The audio controller really acquires normalized PCM but the standalone harness has no real Music consumer.

## Integrate the real runtime
Import `mountDemo(root, {backend, nativeGallery})` from `src/demo/main.mjs`, and import `style.css` in the host. No auto-mount takes place from that module. The returned handle has `dispose()`; the host must call it when unmounting. The standalone HTML uses `standalone.mjs`.

The local runtime bridge expects the existing Stage 1 adapter factories, not a replacement analysis or rendering algorithm. An authorized browser-compatible host can use:
```js
import {mountDemo} from './src/demo/main.mjs';
import {createLocalRuntimeBackend} from './src/demo/runtime-port.mjs';
// Supplied by the integrated host (Stage 2E / 2F):
// LightworksRuntime, createMusicAdapter, createPerformanceAdapter,
// listCompositions, authorisedMusicModule, authorisedPerformanceModule

const backend = createLocalRuntimeBackend({
  catalogue: listCompositions(authorisedPerformanceModule),
  provenance: 'Authorised local Music + Performance',
  intelligence: ['classic'], // Add enhanced only when supported/authorized.
  createRuntime: () => new LightworksRuntime(createMusicAdapter(authorisedMusicModule, {
    clock: () => performance.now(),
    bytes: bytes => bytes, // Only if supported by the authorised browser build.
    provenance: 'Authorised Music'
  })),
  createPerformance: (config, points) =>
    createPerformanceAdapter(authorisedPerformanceModule, config, points, 'Authorised Performance')
});
const view = await mountDemo(document.querySelector('#mount'), {backend});
```
No claim is made that the private Stage 1 upstream Node modules can be directly loaded in a browser. They need approved browser builds or an integrated service host. The Stage 1 loopback reference service has fixed 32-point diagnostic geometry and no reconfiguration endpoint, so it is NOT treated as live demo-compatible. 2E must supply a layout-aware host with lifecycle, ordering and reset/fencing. 2F must provide the real repertoire list, eligible palettes, human-readable labels and supported configuration options. Do not expose private engine code or PCM to an unapproved remote service.

### Port contract
- Backend: `kind: 'real'`, `provenance`, `catalogue` entries with `id,name?,palettes` (strings or objects with `id,name?`), `intelligence` supported IDs. Optional `controlsFor(compositionId)` returns supported boolean descriptors `{id,label,type:'boolean',default}`; the UI passes only those values in `config.features`. Stage 1 does not expose feature toggles, so default is none.
- `open({onError})` returns a handle implementing `configure(specs), ingest(block), tick(now), reset(), diagnostics(), close()`. Calls must be synchronous/nonblocking; an asynchronous host must own the bounded transport and fence queued work, and surface errors through onError. Each spec carries id, revision, exact ordered points, original layout, config, maxFps, submit(OutputFrame), clear(). A new revision replaces that session rather than remapping pixels; stale callbacks are rejected by the UI. PCM arrives once per audio block. The local bridge invokes Stage 1 runtime using a monotonically advancing browser performance clock. OutputFrame's pixels must be real RGBW and match current geometry; epoch/session fencing remains the runtime host's responsibility.
- There is no fallback to invented frames in the real-engine path. Runtime or individual session failures clear output and report the failure. A local host must disclose real adapter identity and provenance; fixture Music/Performance identities are rejected by the bridge.
- For service integration, use an explicitly authorized local-only transport owned by 2E. Never silently enable enhanced Music or supply microphone PCM to an enhanced process without authorization.

## Verification
- `node --test src/demo/runtime-port.test.mjs` after assembling Stage 1 dependencies: six tests passed (catalogue, every frame of both captures, geometry, exact output pixels, shared runtime/independent configurations and layout reset, fixture refusal).
- JavaScript syntax check passed. Local HTTP serving of demo HTML verified. Browser testing attempted using Chromium (missing executable), a cloud browser (local port inaccessible), and WebKitGTK (no accessible display). No laptop or fullscreen browser screenshot, recording, actual audio picker or sustained browser FPS result is claimed. Browser smoke script is supplied for an environment with Playwright/Chromium available. Install Playwright in an untracked local directory or use your existing test tooling, then run `node src/demo/browser-smoke.mjs` while the harness is running; it saves real laptop, chooser, comparison, fullscreen and mobile screenshots to `browser-evidence/`. Permission/cancellation and platform-specific system audio remain manual tests.
- **Renderer-only evidence** is included in `evidence/`: actual Stage 1 paint on Node Canvas using unmodified recorded Colour Tides pixels, not a browser screenshot or app mockup. The first image is perceptual; the comparison image shows the same exact frame in perceptual (left) and technical (right) modes. An illustrative CPU paint experiment on two 640×640 panels, 132 measured frames after 12 warmup frames: median 12.93 ms, p95 21.05 ms, max 31.12 ms. This includes frame adaptation and CPU painting, not browser compositing, high-DPI, audio analysis, or display FPS; target laptop performance is unverified. Reproduce with `node src/demo/render-evidence.mjs` and optional `@napi-rs/canvas`.
- Stage 2E and 2F branches were not present on the remote at review time. The Stage 1 branch heads were runtime `7d6a27a`, audio `3be5b2f`, virtual lighting `a94544c`, native artwork `b520070`. No Stage 1 files were modified.

Before calling the integrated demonstration showcase-ready: exercise real engine configuration and expressive modes on authorized PCM, test browser capture on actual supported OS/browser combinations, verify mapping changes and independent panel isolation against the real Performance renderer, measure sustained rendering and audio delivery on target laptop, capture actual screenshots/recording, review consent/provenance and reduced-motion behaviour.

## Stage 3 default

The consolidated application is served at the root via the real local engine host; see the repository README and docs/STAGE3.md. This standalone recorded/diagnostic preview remains intentionally separate.
