# Stage 3 — laptop demonstration and consolidation

Stage 2E `c091a128686359b4aa176dfa6050b5067dc4212e`, Stage 2F `98950d268f362f29eb08c549550f9d9f781f6063` and Stage 2G `20e8bcec2648b5c03731e81e7706f8f0b1ed0774` were reviewed and consolidated without modifying upstream engines. Stage 1 audio, runtime, virtual lighting and native art remain intact. The root now mounts Stage 2G with the local service; the old lab has its own URL.

## Architecture and controls

- Engine host uses `createRepertoire` and native `Selection` at service ingress, rather than creating another composition catalogue. The compatibility projection remains for the old lab. Status carries source-specific catalogue, defaults, locked palettes, and supported parameters, recipes and modes. The palette and validation endpoints call the repertoire API; invalid selections are rejected before changing an active session.
- Every musical panel consumes the shared Music producer and presentation scheduler, with its own actual Performance adapter. The display's composition, Performance intelligence, palette policy/treatment, recipe and layout are distinct. Classic Music analysis remains default (no enhanced PCM authorisation needed); Enhanced Performance is available at the primary Performance pin. The ambient refinement pin is supported as a mutually exclusive local profile; no cross-build state or palettes are mixed.
- Ambient and raw gallery sessions have their own monotonic clock and no synthetic Music evidence. They may animate with no audio and continue after stopping a musical source. Raw effect settings are effect-dependent and not semantic palettes. The shared-cache reaction-diffusion entry stays unavailable.
- The primary profile exposes 33 musical works, 48 ambient compositions, 44 spatial voices recipes and 81 standalone gallery effects. It includes Classic Ensemble, Classic Expressive, Expressive, Expressive Flow, musical directors, Lyrical and Filigree. Catalogue labels, descriptions, recipes, pigment swatches and capability descriptors are read from the actual local module. Authored and locked colours, reversal, rotation, musical cast evolution, interwoven/dominant/alternating/monochrome, steering, composer-specific parameters, brightness and fast attacks are exposed subject to support and validation. Not all policy combinations are compatible; the editor rejects an incompatible combination without applying it. A locked palette preview represents device RGB, not calibrated screen/physical colour.
- Targeted service configuration serialises against the bounded PCM request pump, preconstructs changed sessions before removing old sessions, preserves IDs/revisions of unaffected sessions, and fences changed output mappings. A newly constructed interpretation has new creative history and observes the latest qualified presented Music evidence. Source boundaries, acquisition/transport drops and stale evidence still legitimately reset shared analysis. A slow reconfiguration can cause a bounded audio discontinuity; no promise of sample-seamless changes.
- Display-only transport drops score, detailed palette and analysis data from virtual-lighting frames when not needed, but retains exact RGBW bytes/order, mapping, revision, epoch and times. Full data remains available to other consumers. Base64 PCM decode no longer converts to/from a per-byte JS number array on the normal ingress path. CSP now permits same-origin styles (the integrated demo previously had its external CSS blocked). Perceptual view uses an optional hue-preserving display gain and capped screen DPR; technical view retains direct RGBW display. All such changes are display-only.

## Independent virtual lighting integration

The reusable renderer is still independent of capture, Music, engine loader and demo UI. A host supplies its own geometry and actual ordered Performance frames; no service dependency is required.

```js
import {VirtualLightingRenderer, defineLayout, performancePoints, wall}
  from './src/outputs/virtual-lighting/index.mjs';

// Use a built-in layout or a validated ordered layout from your installation.
const layout = defineLayout(wall);
const renderer = new VirtualLightingRenderer(canvas, layout, {mode:'perceptual'});
const orderedPoints = performancePoints(layout);
// Host constructs its actual Performance session with orderedPoints.
// When its actual frame arrives:
function present(frame, presentationAt, compositionId) {
  renderer.setFrame({
    at:presentationAt, effectId:compositionId,
    groupId:layout.id, mappingRevision:layout.revision,
    pixels:frame.pixels
  });
}
function clear() { renderer.frame = null; renderer.schedule(); }
// On mapping change: rebuild the Performance session with the new points,
// renderer.setLayout(newLayout), and fence any earlier callbacks.
// At unmount: renderer.dispose();
```

Or use `virtualLightingTarget` from `dist/index.js` with a LightworksRuntime session. See the virtual-lighting README for frame validation, technical rendering, layout definitions and lifecycle. Future extraction boundary: geometry/frame/paint/renderer module and tests can become a separately versioned package; keep host and UI separate. No repository restructuring now.

## Verification and evidence (27 December 2026)

Test environment: Node 24.24.0, TypeScript 5.8.3, headless Chromium 158.0.8127.0. Private engine source was retrieved through authorised repository access at exact pins, compiled separately outside the public checkout and executed. These are source-only builds of the relevant engine graphs, not complete upstream checkout/test suites. Neither source nor binaries nor raw generated frame data are committed. Actual laptop setup with full private Git clones requires operator Git credentials; direct private clone was not available in the executor.

- All **66** automated tests passed (including the previously omitted 2G runtime-port suite, Stage 2F catalogue fixture tests, and new targeted reconfiguration test).
- Real pinned-engine classic and opt-in Enhanced Music worker smoke passed; real HTTP service smoke passed (cross-origin rejected). Real repertoire host smoke passed: two music sessions, invalid replacement leaves shared producer intact, targeted replacement by ambient and gallery, exact room mapping, and reset. All-repertoire audition ran against the real primary pin: 33 music / 48 ambient / 44 recipes / 81 gallery. Synthetic inputs made 31/33 musical, 48/48 ambient, 44/44 recipes, and 78/81 gallery entries visibly nonzero on that exercise; zero output in some cases is not artistic failure or proof of correct behaviour on music.
- Actual Chromium browser root: local diagnostic WAV, two independent live mapped walls, palette and composition changes, source changes to ambient/gallery and back, room and custom five-point layout, pause/resume, seek, fullscreen, stop/clear, generated audio (separate Stage 2G smoke), and Chromium fake-device microphone API. No physical microphone or genuine operating system audio capture verified. Browser smoke uses a synthetic diagnostic waveform, **not** an authorised existing recording, and no real music was available in this workspace.
- Headed attempt: system Chromium wrapper points to a missing executable; no active display/Xvfb. Full Playwright Chromium download returned site unavailable. A distinct real headless API attempt (no fake-device/UI flags) opened an authorised diagnostic tone in another tab and invoked display capture: unsupported, zero blocks and zero analysed features. Fake-device capture success is not evidence of real tab sharing. Run the manual picker procedure below on a normal desktop browser.
- No recording has been committed. Browser screenshots are separately labelled as live real-engine output driven by synthetic input; no human artistic validation or physical lamp calibration.

### Performance

Prior Stage 2E 60-second run was ~25 fps per interpretation, 48 cumulative transport drops, ~94 ms evidence-to-browser and ~1–2 ms canvas CPU at checkpoint. Stage 3 performed a 60-second two-panel sustained local file run during integration (25 fps each, 2,822 admitted features cumulatively, no invalid/analysis/Performance errors, 24 acquisition drops, 64 transport drops, ~177 ms browser evidence age at the checkpoint; application CSS was not yet fixed). Final styled, display-only 12-second run after switching and seeking: 25 fps per wall, 842 cumulative analysed features, 0 invalid, 0 analysis or Performance errors, 9 acquisition drops, 59 cumulative transport drops, ~79 ms evidence-to-browser at checkpoint, 1.1/1.3 ms canvas draw CPU and ~191 MB Node RSS. These runs have different workloads, so are not an FPS improvement assertion. The ordinary laptop sustained test is still important. Full stats include all preceding operations, not just the timed phase.

Controlled isolated transport comparison (`node tools/transport-size-smoke.mjs`, same 250-point pair and generated PCM): full response averaged 23,105 bytes / 0.955 ms JSON serialisation vs display-only 6,786 bytes / 0.425 ms (about 71% fewer bytes). No additional analyser or rendering algorithm introduced. The browser continues to bound backlog and clear stale frames rather than replay delayed material. High-DPI fill cost is bounded in the demo; the standalone renderer retains its normal default.

## Laptop acceptance checklist

- [ ] Install on a fresh clone with authorised Git credentials and pinned separate worktrees. `npm run smoke:engines`, `npm start`, open loopback URL; missing engine config produces actionable help.
- [ ] Start an authorised local music file. Compare Classic Ensemble, Classic Expressive, Expressive, Expressive Flow; look/listen for meaningful correspondence and continuity, including quiet sections and attacks. Pause, seek, resume, stop and switch source. Avoid treating diagnostic signals as artistic evidence.
- [ ] In Chrome/Edge on the laptop, open a separate normal tab playing an authorised local audio file (or use `HEADED=1 node tools/tab-capture-smoke.mjs` with full Playwright Chromium installed). Prepare Lightworks in its own visible tab; choose Browser tab directly from the source chooser; select the intended tab and check Share tab audio; return to Lightworks. Verify healthy signal, real frames, audible playback without echo, and stop-sharing clears the musical output. Repeat cancel/no-audio picker tests. If supported and permitted, repeat with Spotify Web Player. If the browser does not supply an audio track, use local files; do not bypass protection. Test system capture on supported OS, microphone without monitoring, OS permission denial, ending/interruption.
- [ ] Change palette, reverse an eligible cast, rotate, use directed evolution and eligible treatments, adjust brightness/responsiveness/variation and fast attacks; verify changes against real passages. Try a spatial-voices recipe. Check unsupported controls are absent and rejected selections leave the running interpretation intact.
- [ ] Compare two musical interpretations, then music/ambient; change B alone and inspect that A continues. Select distinct layouts, import sample JSON, test fullscreen and exit; inspect screen exposure versus technical view and reduced-motion behaviour.
- [ ] Run two 250-point walls for at least ten minutes with authorised music. Observe responsiveness, temperature/CPU, frame drops and any discontinuities under normal laptop load. Stop/close/relaunch; verify no remaining capture indicator and session releases.
- [ ] Confirm creative feel personally before sharing widely. No public deployment or authorization to redistribute private engine source, authored tables, raw frames or audio is implied.

## Remaining boundaries

Blocking for final personal acceptance: laptop capture compatibility and audition with actual authorised music; clean installation using user's private Git credentials. Full public distribution of engines/pigments/assets requires explicit owner authorisation. Optional follow-up: test alternate ambient build end-to-end, improve transport scheduling under load, visual/user feedback from audition, optional richer colour policy presets and additional accessibility tests. No new intelligence, artwork, music directors or permanent repository restructuring.

### Browser evidence

Captured with the final styled application, real pinned engines and synthetic local file input; none are mockups or renderer-only evidence. Screenshots are display captures requested for review, not distributable raw engine assets. The expanded final browser smoke exercised brightness and fast attacks and passed; its 12-second checkpoint had 19 fps per wall, 975 cumulative analysed features, 0 invalid/analysis/Performance errors, 13 acquisition drops and 50 cumulative transport drops, ~100 ms evidence-to-browser and 0.7/0.6 ms canvas draw CPU. The lower FPS emphasises the need for laptop sustained acceptance, notwithstanding the reduced response size.

- [Primary immersive demonstration](stage3-evidence/primary.png)
- [Locked palette selection](stage3-evidence/palette.png)
- [Independent interpretations](stage3-evidence/comparison.png)
- [Advanced creative controls](stage3-evidence/creative-controls.png)
- [Alternative layouts](stage3-evidence/alternative-layouts.png)
- [Fullscreen presentation](stage3-evidence/fullscreen.png)
