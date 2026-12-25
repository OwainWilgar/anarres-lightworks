# Native art output

A standalone, screen-native browser presentation layer, not an LED renderer,
audio input, analyser, or director. No packages, network services or device
dependencies. The renderer consumes one existing expressive score and optional
aligned evidence, using the same host clock.

## Run the gallery

From the Lightworks root:

    python3 -m http.server 8080 --bind 127.0.0.1

Open http://127.0.0.1:8080/examples/native-art/ (WebGL2 browser).
Starts paused at 4.10 s with Ink Tide; select a work, play, scrub, choose
a passage, or load a score replay. Compare two independent canvases on one
playhead, change quality, frame limit, palette, brightness and presentation role,
or make the composition fullscreen. No audio playback or capture; the parallel
runtime/audio task owns that boundary.

## Integration

```js
import { createNativeArtRenderer, semanticPalette } from
  './src/outputs/native-art/index.mjs';

const renderer = createNativeArtRenderer(canvas);
renderer.resize(canvas.clientWidth, canvas.clientHeight, {
  dpr: window.devicePixelRatio, scale: 0.75, maxPixels: 8294400
});
// On your presentation clock, NOT at reception wall time:
renderer.render({ score, evidence, at: presentationAt }, {
  look: 'filigree',
  palette: semanticPalette(resolvedPalette, colourPlan),
  brightness: 0.8,
  roomRole: 'lead'
});
// On seek, stop, epoch change, or disconnect:
renderer.clear(); // host must also drop its old upstream score
// On teardown:
renderer.dispose();
```

- Input: Performance's ExpressiveControlFrame (score.at, quiet, voices,
  dynamics.motionTime, gesture hits/pitches, phrase and passage). Evidence is
  optional MusicFeatures subset timestamped exactly at score.at: energy,
  loudnessDb, roles, lowEnd, tonal.chroma/tonalConfidence. Typed chroma arrays
  are supported. The caller owns epoch, transport, ordering and clock mapping.
- Frames from the future or >=500 ms old are black. Gain fades from 150 to 500 ms.
  Quiet/breakdown or aligned explicit silence is black, and explicit inactive
  evidence suppresses its role. No timer-generated attacks or melody.
- One canvas/context per instance, no shared mutable GL state, no scheduler.
  Default region fits the whole 16:9 reference stage without stretching; extra
  space can be used by continuous analytic fields. For tiled surfaces, pass
  region [left,top,width,height] in room-height units. The host manages resize,
  rAF, visibility, fullscreen and context restoration (gallery is an example).
- Brightness is display-referred scalar 0–1; lead/shared/accompany scale
  1/.76/.48. Upstream source candidate capped intensity at .55; here we
  deliberately permit foreground screen artwork up to 1, never a calibrated
  luminance or physical-light setting. Quality is pixel budget only; time,
  gesture lifetime and world position are invariant with resolution.
- Palette slots are body, lead, rhythm/response, support; host resolves semantic
  pigment IDs first. Unspecified roles use an explicit resolved anchor.
  Screen RGB choices are candidates, not calibrated Studio RGBW values.
  Optional paletteDestination + evolution (0–1) supply a resolved journey
  within roles; analytic shader phase/gesture age samples it before painting.
  Journey endpoints are host-authorized: no palette selector, hue remap,
  automatic addition of white, or new musical intelligence. Not all works
  use journey parameters; fixed palettes remain fixed.
- createReplay({version:1,frames:[{at,score,evidence},...]}) provides causal
  latest-frame lookup. Strict increasing timestamps, aligned score, explicit
  quiet. It is a local gallery interchange, not a distributed engine DTO.
  Seek blanks before first frame; upstream staleness governs gaps.

## Repertoire

| Work family | Works | Musical ownership |
|---|---|---|
| Fine line | Silk Cantata, Nocturne, Canopy, Luminous Contour, Lyrical Filigree | Pitch history, confidence, gaps, lead versus bass |
| Pigment / relief | Estuary, Vellum, Obsidian Choir, Boreal Veil, Ink Tide | Harmonic sustain and chroma where available, tension, bass and passage |
| Percussive engraving | Tessera, Kinetic Script, Shock Front, Gold Dust, Spore Garden | Actual typed attacks, spatial origins, age and separate decay |
| Low-register sculpture | Orbital Chamber, Sub Pressure | Bass pressure, actual articulation, kick |
| Ensemble / structure | Confluence, Palimpsest, Counterweave | Independent role levels, handovers, passage arc |

Lyrical Filigree and Ink Tide are new Lightworks treatments: braided fine
pitch traces with luminous thread accents, and layered domain-warped pigment
currents with restrained engraved grain. Both preserve original evidence and
fit the continuous stage. Estuary and Ink Tide are analytic fields, not fluids.
Spore Garden and Gold Dust have bounded, event-gated seeded detail rather than
arbitrary persistent particles. Restrained Nocturne is deliberately sparse.

## Provenance and discovery

Performance default was d86fbd443aca5d14a3ccd336409fa7e40e562d4e. The
following branches were not necessarily merged; reviewed actual trees and
selected files, not only branch names.

| Performance branch | Tip at audit | Contribution |
|---|---|---|
| feat/screen-native-art-repertoire-2026-12-11 | 0d801240c5bfe16845c371b38fcbf4ea90dfdb3d | Direct adaptation of display/art/renderer.mjs, controls, tests and fixture schedules; 12 shader works |
| feat/native-musical-displays-phase-2d | 1a2dfec3daf421707a36e69eecec35a0b392c558 | Six native musical surfaces and causal adapter; ported display/renderer.mjs from the later repertoire branch |
| feat/enhanced-musical-expression-2026-12-11 | 1ee5309705b711c59cf27888cff22c4d9832543e | Inspected ExpressiveControlFrame and StudioExpressiveScore; retains shared score boundary |
| feat/ambient-gallery-refinement-2026-12 | a401ab9fbfa866befbbcb07b57d5d783fd6d1e2d | Inspected creative-v2/render.ts role-bound lyrical/filigree and field/gallery integration |
| feat/lyrical-filigree-2026-12-03 | 25d257cb43cee073227cf2dbabc673595816f805 | Studied music-spatial-fields and expressive evolution; thin gestures, confidence and independent masks |
| feat/expressive-flow-2026-12-04 | d33e6e600c71432d66f15da21e89381fdb65a6d9 | Studied expressive evolution and music-director; age-driven spatial lifetimes and phase |
| feat/evolving-musical-palettes-2026-12-03 | 9f72bf7d2f68521bcd024b9cac90f73a13312b26 | Studied musical-palettes authored per-role journeys |
| feat/family-paint-library-2026-12-03 | 3960a65687e4fe02f2502567e99df6c5570b987c | Studied FamilyBrush and gesture ownership; role-specific destination paint |
| feat/shared-pigment-families-2026-12-03 | 6d3b11b05fa301705f83d4d41a9bda6c7e1ddee5 | Studied resolve-by-anchor and family ramp semantics |
| feat/expressive-gesture-lifetimes-2026-12-03 | f56b4a3e8cd595a1e7f0c24e6f4b14bb5db08796 | Related tree inspected |
| feat/independent-presentation-clock | 9d16c9b8263019494cf8028bc194cdb49ca61bbe | Related tree inspected; clock ownership stays external |

Music integration/enhanced-musical-intelligence at 62f6ca15be0de6d9fad8727a10b80b29b70ab973:
inspected src/enhanced-intelligence.ts attention/contours, timestamps and expiry.
Studio review/studio-authoritative-migration-20261204 at
d06c82b004b730c053d6436dec07951b464a404c: inspected STUDIO_WALL_COLOURS.md.
Studio main only contains README. No physical-wall palette copied or modified;
screen choices intentionally use different display RGB calibration.

## Engine replay versus fixtures

- Five controlled deterministic fixture families (syncopation, bass, melody,
  harmony, ensemble) use explicit note/attack schedules from the repertoire
  branch. Gallery adds fixture-only passage progression; no synthesized audio.
- engine-replay.json is actual output of StudioExpressiveScore at
  0d801240c5bfe16845c371b38fcbf4ea90dfdb3d. The 61 frames span 12 seconds of
  synthetic MusicFeatures profiles with typed observations, not recordings.
  Executed upstream source locally via Node 24 transform-types and the
  original runtime dependency closure (no copied engine in Lightworks).
  The score includes observed leadership changes harmony → melody → harmony
  → bass and six quiet frames. Reproduce with a built local checkout of that
  Performance commit using:
  `node examples/native-art/generate-engine-replay.mjs /path/to/annares-performance`.
  The script consumes the upstream test feature vocabulary and score, not a
  new director. Real PCM, analyser accuracy and live timing are untested.

## Verification and performance

- Run `node --test src/outputs/native-art/*.test.mjs`: 14 passing tests.
- All modules pass Node syntax checks. Optional native shader verification:
  `python examples/native-art/capture-egl.py` (Linux Mesa EGL/GLES3 + Pillow).
  Verified 15 programs linked, 20 distinct works, one all-zero rest and one
  actual engine replay rendering. See examples/native-art/evidence/repertoire.jpg
  and individual PNGs. These are real GLSL pixel captures, not mockups or
  browser UI screenshots. 640×360 at lead brightness .9, 4.10 s fixture;
  engine frame 6.8 s. Single warmed software draw + glFinish measured about
  2.9–12.3 ms per case on Mesa llvmpipe; cold compile/first draw much slower.
  Not benchmark statistics, not browser FPS, not representative of 4K or a TV.
- One fullscreen triangle, one 128×1 RGBA8 pitch texture, fixed bounded hit
  loops, no feedback/readbacks in browser, lazy program compilation per art
  work and one program for six Phase 2D studies. Independent instances double
  work. Gallery only paints when dirty or playing; caps requested frame cadence
  and drawing-buffer pixels. Its CPU submission p90 includes fixture prep and
  synchronous submission, not GPU latency.
- Local Chromium launcher exists but its executable was absent, so browser
  interactive responsiveness, fullscreen and context restore have not been
  exercised end-to-end in this environment. No claim of target GPU FPS.

## Boundaries and gaps

- Direct musical attention IDs/long contours in enhanced Music intelligence
  require a stable presenter-aligned mapping into role/gesture identity,
  confidence, availability and expiration. Current score has mixed-audio pitch
  histories; no independent stems. Missing chroma uses abstract harmonic forms
  rather than inventing chord labels. Some tonal-specific works are sparse
  without chroma; rest is black.
- Family journeys take resolved endpoints in screen RGB, not full upstream
  multistop FamilyBrush or physical RGBW ramps. Host should resolve plans and
  expose authored role-specific family phase and stops; no inference from
  finished pixel hue. Current palette progression is explicit host control.
- UV geometry is fixed compositional space, not actual room calibration.
  No long form scene director, feedback fluid solver, calibrated HDR, panel
  burn-in protection, audio capture, deployment or changes to virtual lighting.
  Browser and live engine integration remain future runtime tasks.
