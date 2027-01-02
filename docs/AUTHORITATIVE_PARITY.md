# Authoritative integration — 2 January 2027

## Source authority and scope

The public demonstration consumes separately installed, authorized local builds of
Music and Performance. This review follows Core's integrated **release/pi** source
at `3904cbc95236ef0c7d52605d8c19d10d702a87aa`, not an inference that this is
currently running on the Pi. No upstream repository has been edited, and no private
engine source, operational settings or device identifiers are included here.

Core's release history moved through the 26 December reconciliation, 1 January
live Enhanced wiring, its owner-role guard, the minimal and combined music looks,
then adoption of the native Classic-family gesture painter. The package
manifests and `vendor/remaining-domains/*-source-pin.json` establish these
integrated dependencies (rather than the latest independent feature branches):

| Repository | Integrated source revision | Evidence / role |
|---|---|---|
| [Core](https://github.com/OwainWilgar/annares-core/tree/3904cbc95236ef0c7d52605d8c19d10d702a87aa) | `3904cbc95236ef0c7d52605d8c19d10d702a87aa` | release/pi = review/classic-family-gesture-paint-20270102; server and web package manifests |
| [Music](https://github.com/OwainWilgar/annares-music/tree/bd381e785d1e3420a0ef809f843bcc0748c9ffa1) | `bd381e785d1e3420a0ef809f843bcc0748c9ffa1` | review/music-reconciliation-20261226, source-linked |
| [Performance](https://github.com/OwainWilgar/annares-performance/tree/d7ef80e7c70e655d7a89dc68284e318429697112) | `d7ef80e7c70e655d7a89dc68284e318429697112` | review/classic-family-gesture-paint-20270102, source-linked; native family painter |
| [Lighting](https://github.com/OwainWilgar/annares-lighting/tree/7c3c1c0435ee30aa31f688a54d9b7bd8f4bcaa89) | `7c3c1c0435ee30aa31f688a54d9b7bd8f4bcaa89` | output authority package; physical capability/lease |
| [Twinkly](https://github.com/OwainWilgar/annares-twinkly/tree/620ae24509ed6569319ee675393c85a3b05230a3) | `620ae24509ed6569319ee675393c85a3b05230a3` | Core vendored source pin; not the latest independent branch |
| [Studio](https://github.com/OwainWilgar/annares-studio/tree/b8219778a3a7c7a3c31dd114e00aab56dfecfbf9) | `b8219778a3a7c7a3c31dd114e00aab56dfecfbf9` | Core web manifest; combined music looks, authoring consumer |

Historical Studio migration `d06c82b004b730c053d6436dec07951b464a404c` and its
integration handoff trace to MyHome release/pi
`f5b4a859a0fedf57ebf02e2d27d8e751c2dd90d5` and
`a3fdaba862d13d6838e8e24e39e52f2b89d05a99`. The earlier standalone Studio
synthetic UI is superseded; authoring, preview and palette contracts do not
own the live renderer. The December 10 Core music-follow review had Music bc37b0c
and Performance d33e6e6; the December 11 enhanced branches used by laptop-demo
were subsequent candidates, not the current assembled pins. The new default
setup uses the integrated Music and Performance above. Old Performance
profiles remain explicit compatibility options, not the parity reference.

## Physical execution path (source evidence)

1. Core `apps/server/src/music-runtime.ts` normalizes local or TV capture using
   its PCM gate/source adapters and Music PCM normalization, then sends ordered
   stereo 48 kHz signed little-endian PCM to `music-analysis.ts`. The inline
   OrderedAnalyser and optional worker both call Music's `MusicAnalyser.ingest`
   at one 1024-sample hop (4096 bytes); fast attacks are a separate ordered lane.
   Worker default is off (requires `ANNARES_AUDIO_WORKER=1`), low end is on
   unless `ANNARES_LOW_END_ENABLED=0`. The standard strategy is legacy;
   ExperimentalMusicEngine is installed only for an explicit analysis strategy
   or an understanding consumer. Legacy can publish supplemental understanding
   without substituting the projected features. The FFT, low-end analysis, beat,
   phrase, roles, etc. belong to Music, not the visualizer.
2. Core's LiveMusicIntelligence is classic by default. Explicit eligible Enhanced
   mode consumes accepted PCM using Music's MusicalIntelligenceRuntime and the
   optional tonal worker, not a second feature analyzer. Presented envelopes are
   qualified by epoch, sequence, evidence/receipt/presentation time and tonal
   expiration; the Core paint-time guard rejects expired evidence. Native track
   memory is host-dependent, not automatically substituted for live evidence.
   Neither the source setting nor the saved user's actual mode is attested.
3. MusicRuntime updates its director, queues projected features and drains
   MusicPresentationQueue at presentation. Legacy visual delay defaults to zero
   in MUSIC_DEFAULTS; scheduled source packets use their own deadlines. The
   provider in `performance/runtime.ts` passes the presented feature, song scope
   and eligible intelligence to Performance. PresentationClock buffers at most
   16 real observations, drops stale music beyond 250 ms, and limits extrapolation
   to 120 ms. Paint time is distinct from feature evidence. Do not manufacture
   attacks from beat flags or replay obsolete frames.
4. **Critically, Core's active `performance/runtime.ts` imports StudioCreativeV2
   from @annares/performance** (not its historical local creative-v2 bridge).
   Its persistent instance selects, resolves and paints a saved Studio creative
   configuration through upstream createCompositionDirector, SemanticColourResolver
   with authored preferences, and CreativeCompositionRenderer. The native family
   delegates to the current shared gesture painter where the selected palette
   and treatment qualify; other cases retain upstream fallbacks. The conductor
   is composition-specific, with section/cue history driven by real evidence.
   A held composition does not mean a synthetic director decision. Locked,
   rotating, directed and authored palettes use upstream eligibility/resolution.
   Core keeps creative state on same-look colour/feel edits and resets on
   source/repertoire/song changes as appropriate. V1 non-creative policies and
   old experiments remain distinct paths, not the chosen three compositions.
5. Core validates ordered RGBW bytes and applies a final per-pixel proportional
   ceiling if any channel exceeds the configured maximum brightness. Its
   DevicePerformanceOutput uses the exact Twinkly state mapping, requests 30 Hz
   output, and pulls the next frame inside the sole realtime writer. Lighting
   provides the physical authority/lease; Twinkly handles token, packet deadlines,
   W/R/G/B wire byte order and hardware output controls. No additional artistic
   transform is required in the virtual target. Device brightness and saturation
   can independently affect the emitted light; they are not recoverable from a
   source tree. The screen must not treat screen exposure as engine brightness.

## Implementation and known gaps

* Replaced laptop-demo's Dec 11 pins with the Core release dependency pins.
  Explicit low-end enabled, classic/unprojected Music by default, no redundant
  analysis. The primary service uses a zero default visual delay rather than
  its previous 60 ms. Optional tempo-bank, interval, fusion and qualified Enhanced Music still exist
  at the service/harness boundary. External browser capture remains Classic:
  do not silently authorize the tonal worker on captured PCM. Performance's
  Enhanced interpretation is independently selectable; without fresh Music
  attention it uses the upstream fallback rather than manufacturing evidence.
* The three held native selections with authored parameters (including the UI's
  unchanged parameter values) go through the **same** StudioCreativeV2 class as
  Core. Per-session bridge, shared Music producer, independent evidence histories
  and the real upstream conductor, palette and paint. Attention qualification is
  rechecked at paint for this path. Neutral brightness cap defaults to 100% for
  music, not the previous 55%; it is not a claim about the saved wall setting.
  The reusable output ceiling is a minimal host adaptation of Core's final
  RGBW validation/limiting guard, not a creative transform.
* Explicit non-authored parameter overrides remain supported through the
  upstream director, renderer and resolver ports because StudioCreativeV2 does
  not accept arbitrary composition parameter overrides. This branch adapts
  the same steering and palette preferences for those paths; they are not part
  of the direct-bridge equivalence claim. Ambient and gallery remain available,
  including the historical optional ambient profile. No catalogue entries
  are removed at the service boundary.
* Selector is a presentation-only filter shared by both panels: `expressive-ensemble`
  (Classic Expressive), `expressive-evolved` (Expressive),
  `expressive-flow` (Expressive Flow). A starts with Classic Expressive and B
  with Expressive, both Classic mode unless changed. Ambient/raw effects retain
  their respective lists; no composition/recipe/engine assets are deleted. Actual pinned catalogue inspection: 37 available music entries, 48 ambient, 44 spatial recipes and 82 raw gallery entries (the shared-cache exclusion remains).
* The host's scheduling model is not the Pi scheduling model: the laptop
  runtime admits causal packets and paints on host ticks with its bounded queue
  rather than Core's Twinkly pull clock. Explicit reset and reconfiguration
  fences remain, but changing creative controls currently replaces the session
  in Lightworks instead of preserving same-composition history as Core does.
  Browser source lacks Core's song token/progress, scheduled PCM source handling,
  room accompaniments and deployment-specific audio tuning. These are material
  remaining differences; do not infer live equivalence from the renderer pin.

## Exact physical wall

User supplied a sanitized device-state export with ledCount=250, profile=RGBW,
mapping.source=device, columns=16, serpentine=true. The coordinates are the
already normalized ordered points, not raw Twinkly camera coordinates. In the
pinned Twinkly source, `refreshLayout` takes min/max of raw camera coordinates and
inverts Y once to produce a top-down Canvas mapping; persisted migration also
checks cameraYDown. DevicePerformanceOutput reads these normalized points
directly. No second normalization, Y flip, grid snapping, sorting or jitter.
The original supplied export is checked in verbatim as `src/outputs/virtual-lighting/twinkly-wall-mapping.json` and loaded as the canonical mapping; emitter IDs are sequential index labels.
SHA-256 of JSON.stringify of the ordered x/y pairs:
`729f1fef9f5f4afcbd61276df6975df9b697022b0a9c4ddf87aba764574e34f7`.

`physicalWall` is the default in the primary demo; `wall` continues to mean the
old 25x10 rehearsal layout for recorded captures and diagnostics. Historical
capture frames cannot be displayed using the new mapping identity. The owner subsequently supplied physical dimensions: **148 cm wide × 113 cm
high, with 10 cm between verticals**. The default uses a 1.48 m × 1.13 m
display surface, with spacing recorded as 0.10 m metadata. The actual points
remain unchanged; spacing is descriptive and never used to generate a grid.
`physicalWallLayout({width,height})` supplies a different display aspect in
metres without transforming normalized Performance points. Both Performance and the renderer use the same
ordered points. Ensure renderer layers maintain that mapping and age contract.

## Reproducible evidence

Build the pinned local engines (see README), then run:

```sh
npm test
npm run smoke:engines
npm run smoke:service
node tools/authoritative-parity.mjs
```

Source snapshot builds were retrieved through authorized repository access,
compiled separately with TypeScript 5.8.3, Node 24.24.0; no full upstream
test suites or Pi deployment were run. The test uses deterministic broadband
PCM, not music or a reconstruction, with separate direct MusicAnalyser and
Lightworks PcmFeatureProducer states; then compares three independent adapters
to three direct upstream StudioCreativeV2 instances. Exact same coordinates,
config, initial state, intermediate observations and paint evaluation timestamps.
This compares the physical host's numerical Music and creative module calls,
not an invocation of the complete Core host, OS capture or device network.
At zero experimental projection the understanding packet is explicitly null.
Enhanced worker timing and fusion understanding are not covered by equivalence.

Results: 69 automated tests passed; real pinned-engine dual-session smoke
passed. HTTP service smoke passed on retry (128 analyzed, 58 frames per session, zero analysis/Performance errors); first run ended without a valid current frame, so sustained scheduling is not certified. Diagnostic parity: 239 feature packets, 16 attacks, 357 frames
(119 per composition); exact raw and projected features, attack payloads,
director choice/cause/evidence, palette ID and resolved colours, expressive
score and all ordered RGBW pixels equal. Concatenated frame byte hashes:

| Composition | SHA-256 |
|---|---|
| Classic Expressive | 29c5595f50afb4069e42cfa6835a58b59d44967eca682cda98f4ea68d0d592b2 |
| Expressive | 4e54ab49a85f8dab06ad673df69f714b917f5eb383968cad2617a2e09080bd25 |
| Expressive Flow | 0c4fd924a011ae24419be6c842741d2c8e28c52d0e3115d53e9f23359fc229db |

The browser smoke now asserts the default physical layout, exact three musical IDs in both panels, ambient options and return to music. It was not executed here: the Chromium wrapper has no installed browser binary. The automated selector/geometry tests passed; no screenshot or visual acceptance is claimed.

No authorized recording was supplied for this exercise; no actual musical
material was generated or retrieved. Real track/physical wall acceptance is
outstanding. For next verification capture authorized PCM and run identical
replay through actual Core capture-independent provider and standalone, recording
actual active revision, low-end, analysis strategy, mode/worker, structure
method, delay/timestamp model, song scope, saved composition+steering+palette,
brightness cap, device controls, geometry, and paint deadlines. Compare envelope
and attention freshness as well as final RGBW before considering optical
calibration. Live deployment should be inspected only for these unknowns.

## Integration handoff

* Perceptual branch: take physicalWall first in the layout inventory, keep
  `wall` for captures, preserve exact point order and camera-down coordinates.
  Use width/height solely for screen projection; preserve RGBW bytes; screen
  exposure cannot correct engine configuration. No automatic geometry flip.
* Real-time branch: preserve shared analysis, per-session Studio bridge, source
  and mapping fences, max 250 ms evidence age, independent render timestamp,
  and ordered real preceding observations. Core's reference is 30 Hz pull, zero
  legacy delay by default, 120 ms extrapolation cap and 16 pending observations;
  actual transport latency is separate. Enhanced optional intelligence needs
  paint-time qualification and explicit permission. Do not reset upstream
  composition state simply to skip a frame. Reconcile one-line zero-delay
  default in demo-backend and host creation changes in tools/engines; no
  transport algorithm or optical paint changes were made here.
* Merge only after reconciling shared demo/layout files. No changes to Core,
  Music, Performance, Lighting, Twinkly or Studio branches. No merge to main.
