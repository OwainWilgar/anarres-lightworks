# Virtual lighting output

Dependency-free ES modules, Canvas 2D, no hardware, no audio capture, no musical inference. The host owns presentation timestamps, engine lifecycle, selection and routing. This output directory is independent of screen-native art and the main runtime.

## Run

From repository root:

```sh
python3 -m http.server 8080
# open http://localhost:8080/examples/virtual-lighting/
node --test tests/virtual-lighting/*.test.mjs
```

No package installation/build required for demo/tests (Node 22+ recommended). Browser ES modules, ResizeObserver, Canvas 2D, file import, fullscreen support. Pause/resume, source and layout selection, glow, geometry connections, indices, click-to-inspect original RGBW, isolated concurrent technical/perceptual views, and custom layout JSON import/export. Reduced-motion preference starts paused. Local server necessary for ES modules and JSON fetch.

## Upstream investigation (December 2026)

Checked branch listings in all four repositories, not only defaults. Relevant pinned sources:

- Performance `feat/enhanced-musical-expression-2026-12-11`, `1ee5309705b711c59cf27888cff22c4d9832543e`: `src/composition.ts` defines FrameIntent; `src/twinkly.ts` defines RGB + dedicated warm-white Pixel and normalized Point; `src/music-next/room/evaluation.ts` defines the 250-point diagrammatic 25 × 10 serpentine rehearsal mapping; `tests/frames.test.cjs` asserts deterministic mapped output in point order and 250 pixels; `src/room-topology.ts` gives nominal 2.4 × 1.6 wall dimensions, floor and surround coordinates; `integration/lighting-capability-sink.mjs` validates identity/revision/count and byte range, and consumes output.frame rather than room.score. The physical capability lease/freshness/brightness policies are deliberately NOT part of the virtual output.
- Performance `feat/ambient-gallery-refinement-2026-12`, `a401ab9fbfa866befbbcb07b57d5d783fd6d1e2d`: inspected tree and ambient renderer locations; December 11 branch supplies the actual captured execution.
- Performance `feat/screen-native-art-repertoire-2026-12-11`, `0d801240c5bfe16845c371b38fcbf4ea90dfdb3d`: inspected display renderer; host-owned rendering clock is consistent with this adapter. Screen-native art is out of scope.
- Studio `review/studio-authoritative-migration-20261204`, `d06c82b004b730c053d6436dec07951b464a404c`: `web/PerformancePreview.tsx` uses ordered Canvas LEDs, unique SVG filters and distinct RENDER / STUDY provenance. `web/mock-api.ts` supplies percentage-space example floor, line and surround fixtures, not an actual calibrated 250 wall. `src/preview.ts` explicitly returns synthetic colour blocks. The new implementation borrows the ordered geometry and glow-vs-data distinction, but avoids SVG filter DOM overhead and illustrative musical heuristics.
- Music `integration/enhanced-musical-intelligence`, `62f6ca15be0de6d9fad8727a10b80b29b70ab973`: inspected tree; upstream analysis remains separate. No Music code or analysis duplicated here.

No calibrated physical mapping located in the inspected preview/renderer sources. The wall preserves exactly the upstream demoPoints coordinate formula and index order; nominal physical dimensions are from the room topology, not measurements of the actual installation. Other layouts are examples, not claims about hardware.

## Layout v1

JSON coordinates are normalized independently on x and y, origin top-left, y down. Width and height use any consistent units (nominal metres recommended); their ratio determines visual aspect. Each ordered point is one emitter with stable unique ID; group is an optional fixture/connection identifier, default 'default'. **Array index is the frame pixel index.** Never sort by x/y or ID. Change revision when mapping or orientation changes. Group membership does not establish pixel order; geometry overlay connects adjacent points only within a group. No hardware IDs are needed.

```json
{
  "version": 1,
  "id": "my-strip",
  "name": "Two emitter strip",
  "revision": "measured-1",
  "width": 2,
  "height": 0.3,
  "provenance": "Illustrative example",
  "points": [
    {"id": "first", "x": 0, "y": 0.5, "group": "strip"},
    {"id": "second", "x": 1, "y": 0.5, "group": "strip"}
  ]
}
```

`defineLayout`, `parseLayout` validate/copy/freeze; 1–10,000 points, finite normalized coordinates, positive dimensions, unique IDs. `gridPoints`, `stripPoints` construct ordered positions; combine with unique groups/IDs for curtains, mixed or irregular installations. `fromStudioCanvas(canvas,{revision,width,height})` converts percentage units (requires caller to assert LED order). `performancePoints(layout)` returns normalized ordered x/y for upstream rendering. Version 1 is a flat surface; future 3D or multi-plane models should add a new version/projection rather than silently changing meaning.

## Integration contracts

```js
import {VirtualLightingRenderer, defineLayout, performancePoints}
  from './src/outputs/virtual-lighting/index.mjs';

const layout = defineLayout(customLayout);
const a = new VirtualLightingRenderer(canvasA, layout);
const b = new VirtualLightingRenderer(canvasB, layout, {mode:'technical'});
// Host passes performancePoints(layout) and layout.revision to Performance.
// config.canvasGroupId must equal layout.id.
function onPerformanceOutput(output) {
  a.setFrame(output); // FrameIntent or {frame: FrameIntent}
  b.setFrame(output);
}
// When switching mapping: both.setLayout(newLayout), then submit new frames.
// On unmount: a.dispose(); b.dispose();
```

FrameIntent shape: {at: nonnegative number (ms in host epoch), groupId, mappingRevision, effectId, pixels: Array of [r,g,b,w] integers 0..255}. Mapping identity and length must match exactly; rejected frames do not replace prior accepted snapshot. No automatic brightness cap or remapping (already output-stage data). Adapter copies/freezes bytes, ignores extra decision and creative data. Native room projection is separate: `adaptRoomRGB(projected,layout,{at,effectId,surface})` requires a matching surface and maps RGB to RGBW with W=0; caller asserts ordered mapping. Studio preview arrays without mapping identity require explicit caller wrapping. No timestamp ordering imposed: host may seek or replay. No ingestion connection or device writes. `setOptions({mode,glow,geometry,ids,maxDpr,white,onSelect})`; `selection()`, `hitTest()`, `fullscreen()`, `lastPaintMs`. `paint` also accepts a standard CanvasRenderingContext2D for non-DOM export. One scheduled paint per rAF per instance, most recent frame wins; no animation interpolation. Hidden comparison incurs validation but no actual drawing when collapsed. Zero size skipped, DPR capped at 2 by default. Dispose on unmount.

## Presentation and fidelity

Technical mode paints channel values as display RGB and shows unlit housings with no halo or exposure curve. Both modes approximate W with [255,183,115] (unmeasured warm emitter additive RGB, clipped to display range; configurable). Perceptual mode applies hue-ratio-preserving brightness exposure (scale peak by power 0.52), additive bounded radial halos and neutral wall framing, not changes to frame bytes. No fake points, motion smoothing, fixture animation or music interpretation. RGB-to-screen transfer, emitter radius, optical glow, wall background and warm-white colour are illustrative; no photometric/spectral calibration or real room reconstruction. Raw inspection always shows original RGBW. Technical mode is not a calibrated photometer.

Canvas 2D chosen for dependency-free 250-point workloads; only O(N) point passes, capped DPR, no per-emitter DOM, latest-frame rAF scheduling. For thousands of points or high refresh/DPR, consider a batched WebGL sprite renderer behind the same layout/frame contract; not benchmarked.

## Captures and visual evidence

Two real upstream ambient renderEffect captures (`aurora`, `colour-tides`) from pinned December 11 code executed locally with Node type stripping (only relative import extension resolution adjusted outside this repo). Each contains 72 frames at 12 fps on demo geometry, 45% upstream brightness setting, with lossless base64 RGBA-like **RGBW** bytes; six-second loops may jump at seams. These are actual Performance effect-kernel output, not a connected live musical performance or CompositionProgram transaction. No upstream engine source is vendored. Recreate using `capture-upstream.mjs` and local built Performance module. Diagnostic waves/primary channels/chase are explicitly illustrative and can run on arbitrary layouts. Captures are only selectable on matching wall geometry.

[Render evidence](render-evidence.jpg) uses the actual shared Canvas paint implementation via native Canvas 2D, with an upstream Colour Tides frame, technical reference and illustrative curtain. It is not a browser screenshot. Browser executable unavailable in test environment, so interactive browser/Fullscreen/mobile behavior remains unverified. Optional `render-evidence.mjs` accepts installed @napi-rs/canvas module path and regenerates image/benchmark.

Local 100-paint warm benchmark at 1000×650, 250 points, native Canvas 2D, one renderer; p50/p95 technical 1.46/3.13 ms, perceptual 6.46/8.42 ms. Not browser FPS/GPU performance; timings environment-dependent. Node test suite: 7 tests passed (geometry, layout validation, strict pixel contract, native RGB adapter, aspect ratios, real capture/loop, simulated multi-instance lifecycle/DPR). No hardware or private runtime infrastructure required.
