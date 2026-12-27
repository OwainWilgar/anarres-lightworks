# Stage 2F — existing repertoire and configuration

The public Lightworks module integrates **existing Annares Performance** compositions. It is a catalogue, configuration validator and per-interpretation adapter around the real upstream renderer; it is not a new renderer, analyzer, authoring store or display. Nothing from the private engines (source, built packages, authored pigment tables, captured frames or audio) is bundled. Authorised operators supply local built entrypoints.

Base: Stage 1 runtime `7d6a27ace1b09c7312b69eff2cb1aaebb8229747`. Reviewed virtual-lighting `a94544c8965aa9b27251105534cb64fb5569db68`; its geometry, frame and paint contracts are unchanged. Stage 2E owns runtime/transport; Stage 2G owns the UI. This branch adds only `src/repertoire/`, its focused tests, opt-in examples and this documentation.

## Quick start for consumers

```ts
import { createRepertoire, PERFORMANCE_REVISIONS } from './dist/repertoire/index.js';

// Import an authorised, locally built Performance entrypoint; CJS or ESM.
const repertoire = createRepertoire(performanceModule, PERFORMANCE_REVISIONS.enhanced);
const music = repertoire.list('music');
const ambient = repertoire.list('ambient');
const initial = repertoire.defaultSelection('music'); // Classic Ensemble / authored colour / 55% cap
const options = repertoire.lockedPalettesFor('music', initial.compositionId);
const selection = { ...initial, colour: { kind: 'locked' as const, paletteId: options[0].id } };
const validated = repertoire.validateSelection(selection); // throws on incompatible options
const adapter = repertoire.createMusicSession(selection, normalizedPoints);
runtime.addSession({ id: 'A', performance: adapter, target, maxFps: 30 });
```

Use separate instances for each interpretation. The same runtime Music producer and presentation clock drive A, B, etc.; no extra capture/analysis. Edit by removing and recreating just the affected session/target, with the same ordered mapping. A new session reconstructs interpretation history; it is not a seamless within-session authoring edit. Upstream current feature evidence, section observations and fast-attack history are passed through the actual Performance ports. Only matching already-presented Music-owned attention snapshots enter Enhanced. No fabricated section/beat, inferred track identity, wall-time substitution or cross-session mutable configuration.

Ambient is independent of the Music producer:

```ts
const s = repertoire.createAmbientSession(repertoire.defaultSelection('ambient'), normalizedPoints);
const frame = s.paint(monotonicMs); // optional observed generator energy and motion in [-1,1]
// Pass frame.pixels to virtual renderer with the host's mapping identity and timestamp.
s.reset(); // on seek / stop / mapping change; host clears the target as well
```

Default ambient: Northern Current, drift observation, authored colour and 55% cap. `paint(at, energy, motion)` accepts genuine non-audio generator observations. Static/drift/circadian are upstream observation labels; this module does not implement a time-of-day scheduler or promise a static clock freezes all live curtain kernels. Ambient and raw gallery frames should go to the existing FrameIntent/output contract directly, **not** into a fake Music packet or the Music runtime.

### API and UI contract (2G)

| Call / field | Meaning |
|---|---|
| `list('music'|'ambient')` | Source-specific composition entries: IDs, names, descriptions (upstream legacy description or renderer/category label), family/category, status, renderer reference, available flag/reason, authored colour contract, suggested palettes, parameter schemas, intelligence modes, capability flags, provenance. |
| `palettesFor(source,id,intent,treatment)` | Upstream eligibility for the proposed semantic colour intent and treatment; no recolouring. Default intent is authored composition. |
| `lockedPalettesFor(source,id,treatment)` | All explicitly eligible named palettes, including historic choices not automatically selected; each has a reversible flag, semantic roles, authored pigment families, white permission and optional music metadata. |
| `validateSelection(selection)` | Preflight without a stateful session. Returns effective authored parameters, eligible palette IDs, recipe/mode and provenance, or throws. No silent repair of invalid selections. |
| `entry.controls` | Numeric upstream-rendered parameter IDs, bounds, units and actual composition defaults. Use a slider only for entries that declare the parameter. Separate `brightnessCapMin` for output cap. |
| `entry.treatments`, `intelligence`, `energy`, `movement`, `responsiveness`, `variation`, `fastAttacks` | Available option types/flags, not universal controls. A treatment may be possible with some palette but not the current one; query eligibility then validate full selection. |
| `effects(source)` | Primitive renderer/layer/study inventory with referenced composition IDs and renderer availability. A layer, research study or unbound renderer is not a standalone composition. |
| `recipes()`, `entry.recipes`, `defaultRecipeId` | Existing 44 named spatial-voices recipes, selectable by `recipeId` only with a `performance:voices` composition. The rendered Composition ID remains the selected container; frame metadata records the effective Recipe ID separately. |
| `galleryEffects()`, `createGallerySession(selection,points)` | Separate raw legacy ambient gallery using the engine's `EFFECTS`/ `renderEffect` exports. Explicit raw RGBW and timing settings, no semantic colour promises. |
| `demoCatalogue()`, `controlsFor(id)`, `fromDemoConfig(config)` | Current 2G music-only port projection: labelled locked palettes, genuine boolean fast-attack descriptor, and strictly validated conversion from its existing config shape. |
| `provenance(source)`, `revision` | Exact operator-supplied reviewed revision, repository and catalogue export. Profile structural check, **not** a cryptographic attestation of a local build. |

For a catalogue-driven UI, send the serialisable lists from the engine host, not a hard-coded list in the browser. Show source and engine profile selectors separately from the composition card; do not conflate Classic **composition**, Classic **intelligence**, semantic colour treatment, recipe, and display option. Preserve `{revision,source,compositionId,recipeId?,selection}` in experiment presets. Ask the host for eligible palettes whenever intent/treatment changes; use `validateSelection` at ingress and leave the current running session intact if validation fails.

Display RGBW swatches as preview-only. Palettes are device RGB plus role and W permissions, not calibrated sRGB colours. Brightness here is an upstream renderer setting/cap; screen exposure, virtual halo, layout, technical/perceptual switch, native rendering and GPU options belong to output/UI teams. Frame metadata carries composition ID, recipe ID if selected, palette ID, **actual** resolved plan/palette, intelligence, provenance, and optional upstream treatment/gesture diagnostics. Do not fabricate diagnostics on branches/paths that do not produce them. `score` is the upstream expressive score; native art is a **separate experimental output**, not a substitute for compositions.

### Experiment controls

- Authored colour (engine resolver), locked eligible palette, reversible lead/response only for registered reversible IDs, restricted hues/saturation/W, independent or composition-coupled palette rotation, music-directed solo/voices/evolve with hue family and dwell. A held composition will not trigger composition-coupled rotation; select independent for timed rotation. Directed cast evolution and phrase/section changes need actual qualified evidence, not arbitrary musical time. Query `palettesFor` for proposed policies; do not offer impossible combinations.
- Source/colour treatment: interwoven; dominant balance .55–.98; alternating phrase/section/cycle, dwell 5–120 s, cut/wipe; monochrome lead/response. Only eligible two-role, W-off musical casts can use non-interwoven treatments. The upstream renderer's family treatment / gesture-local pigment ramps are used automatically where suitable. Monochrome and restrictive colour choices may disable family mixing; no newly invented universal on/off switch.
- `energy` and `movement` [-1,1]; `responsiveness` and `variation` [0,1] on the consumers identified by the parameter set. The held-composition steering transforms authored brightness/intensity, speed and native sensitivity using the matched Studio bridge semantics before rendering. Defaults neutral (energy/movement 0, responsiveness .7, variation .5). Upstream clamps effective ranges; native sensitivity's actual lower bound is .3 and brightness's is 5. Native Classic sceneMotion/sceneSpace exist in the outer authoring model but are not consumed on Classic's active paint path; **do not expose movement or space sliders for these native compositions**. Other source/effect-specific spatial extent, speed, density, intensity, brightness and restraint are read from effect parameter contracts.
- Native minimum brightness cap 5%, others 0%; blank/stop is an output lifecycle operation. `parameters.brightness` sets authored brightness; `brightness` is the Performance constraint. Native sensitivity / brightness are saturated at their underlying valid minimum after steering. Capability does not mean every setting produces a visible change for all music evidence.
- Fast-attack A/B: for native Classic renderers only, `fastAttacks:false` omits the qualified fast onset lane; default includes it. Classified events and all other input stay unchanged. It is not a disable-all-percussion switch. Enhanced expression is an intelligence selection, not a separate Composition. Classic Expressive, Expressive, and Expressive Flow are actual separate native siblings with their own renderer grammar; choose them to compare evolution and flow rather than transmuting one composition invisibly.
- Raw gallery: explicit `{effectId,brightness:45,speed:1,density:.5,color:'#31d8b6',secondary:'#6549df',white:0}` (example settings used in Stage 1). Bounds brightness 0–100, speed .1–2, density 0–1, RGB hex and W 0–255. Different legacy kernels use different settings; signature/procedural kernels may ignore RGB picks, and some W-only kernels are black at W=0. Prefer semantic catalogue compositions for palette selection and authored warm-white permissions. Raw music-spectrum is **ambient procedural animation**, not audio analysis. Reaction Diffusion is visible but disabled: shared upstream simulation cache prevents reliable simultaneous independent sessions. Interactive events/physics controls are not exposed by this adapter.

### 2E: service and runtime integration

Use the existing `PerformanceAdapter` port (`observe`, `paint`, `reset`) and `createMusicSession` instead of Stage 1's narrower `createPerformanceAdapter` for repertoire selections. Keep `createMusicAdapter`, `LightworksRuntime`, PCM consent, bounded scheduling, clock separation, reset propagation and output ownership unchanged. Stage 1's service/engine loader is **not** rewritten by Stage 2F; the consolidated host should use `createRepertoire` for each approved engine, expose validated source-scoped catalogue endpoints, build the requested adapter, and report validation errors instead of silently falling back.

**Late sibling review (27 December):** 2E `feat/lightworks-stage2-integration` @ `c091a128686359b4aa176dfa6050b5067dc4212e` and 2G `feat/lightworks-stage2-demo` @ `20e8bcec2648b5c03731e81e7706f8f0b1ed0774` were fetched and reviewed. In 2E `tools/engines.mjs`, create a repertoire beside the loaded Performance module (using the confirmed SHA), return `repertoire.demoCatalogue()` on the existing `status.catalogue` for the old UI, optionally add full music/ambient/gallery metadata, and in `createEngineHarness` convert each selection before constructing the adapter:

```js
// spec also contains id/layout/maxFps; these remain runtime-owned.
const {compositionId, paletteId, intelligence, brightness, energy, movement, features} = spec;
const selection = repertoire.fromDemoConfig({compositionId, paletteId, intelligence,
  brightness, energy, movement, features});
const performance = repertoire.createMusicSession(selection, geometry);
// Supply performance to the existing runtime.addSession call with target and maxFps.
```

For the expanded UI/host, pass the new native `Selection` payload through validated service ingress instead (do not drop colour intent/treatment/recipe fields). In 2E's `src/application/demo-backend.mjs`, advertise the loaded profile's actual modes (do not hard-code Enhanced for the alternate profile), forward repertoire capabilities and wire `controlsFor` to source-qualified boolean descriptors returned by the host. Existing service reconfigure replaces the whole service session; the in-process runtime can replace individual sessions. In 2G's `src/demo/main.mjs` and `runtime-port.mjs`, `normalizeCatalogue` already accepts palette objects. Use `demoCatalogue()`, `controlsFor(id)`, and `createPerformance: (config,points)=>repertoire.createMusicSession(repertoire.fromDemoConfig(config),points)` in its local backend. In the service backend use the host translation above. The current UI unconditionally emits energy/movement and a 1–100 cap; use capability flags to disable unavailable nonzero controls and set min from `brightnessCapMin`. Neutral unsupported steering is accepted by the compatibility mapping, non-neutral is rejected. Rename the Enhanced intelligence label from “Expressive” to “Enhanced” to distinguish the actual composition. The legacy port has no ambient/recipe/directed treatment picker; add these using the native repertoire interface when extending the UI. No sibling application files were modified and no unsupported control was silently ignored.

For virtual lighting, use Stage 1's `performancePoints(layout)` and `virtualLightingTarget(renderer,layout,compositionId)` on music sessions; it validates mapping and resets. Ambient and raw gallery use the same FrameIntent with `groupId`, `mappingRevision`, `at`, `effectId` and ordered `pixels` from the independent host clock. Stage 2E owns ambient scheduling and clearing on stop. Load both Performance builds side by side if desired and key catalogues/sessions on revision. No source tree merge or cross-version renderer/palette mixing. Music intelligence mode at producer level remains a runtime choice (requires appropriate PCM consent); per-interpretation Enhanced chooses Performance's existing qualified/fallback path, never starts another analyzer. An engine label without exact local source access is not a real implementation.

## December source review and compatibility

Reviewed actual Performance code at both pins: `src/performance/creative-v2/{catalogue,contracts,validation,render,bridge,colour-resolver,colour-choreography,expressive-score,gesture-orchestra,musical-palettes,pigment-families,delicate-music,music-spatial-fields,fast-attack-cues}.ts`, `src/music-director.ts`, `src/music-expressive-evolution.ts`, `src/music-performance.ts`, `src/twinkly-effects.ts`, `src/twinkly-ambient-fields.ts` and upstream tests. Studio authoritative migration `review/studio-authoritative-migration-20261204` @ `d06c82b004b730c053d6436dec07951b464a404c`: `src/authoring/{catalogue,creative-contracts,selection}.ts`, `web/{CreativeWorkbench,CanvasPerformanceControls}.tsx`. Studio validates v2 composition+repertoire, colour, feel separately at ingress. Its full authoring persistence, favourites, directed composition switching, saved palette authoring and hardware/device control are out of scope; the Performance engine is the authority for what actually renders.

| Performance branch | Reviewed revision | Access / compatibility |
|---|---|---|
| feat/enhanced-musical-expression-2026-12-11 | `1ee5309705b711c59cf27888cff22c4d9832543e` | Primary Stage 1-compatible profile; actual Classic and Enhanced intelligence, qualified presented attention/fallback. |
| feat/expressive-evolution-2026-12-02 | `bc930c361bcda6ba51d008e3154d895a11c2dc02` | Ancestor of primary; select Expressive. |
| feat/expressive-flow-2026-12-04 | `d33e6e600c71432d66f15da21e89381fdb65a6d9` | Ancestor; select Expressive Flow (controlled mix sibling). |
| feat/expressive-gesture-lifetimes-2026-12-03 | `f56b4a3e8cd595a1e7f0c24e6f4b14bb5db08796` | Ancestor; retained in evolved native and colour choreography, not an independent exposed toggle. |
| feat/evolving-musical-palettes-2026-12-03 | `9f72bf7d2f68521bcd024b9cac90f73a13312b26` | Ancestor; named musical palette discovery, directed cast and compatible dominant/alternating/monochrome controls. |
| feat/family-paint-library-2026-12-03 | `3960a65687e4fe02f2502567e99df6c5570b987c` | Ancestor; actual family paint integration in supported native/effect paths. |
| feat/shared-pigment-families-2026-12-03 | `6d3b11b05fa301705f83d4d41a9bda6c7e1ddee5` | Ancestor; palette role families and provenance populated dynamically. |
| feat/lyrical-filigree-2026-12-03 | `25d257cb43cee073227cf2dbabc673595816f805` | Ancestor; Lyrical and Filigree, existing quiet-detail restraint. |
| feat/fast-attack-classic-2026-12-01 | `e5a76323c459f042eb9ae4940cbc9a804cbf85c2` | Ancestor; native lane A/B, actual Music onset input. |
| feat/ambient-gallery-refinement-2026-12 | `a401ab9fbfa866befbbcb07b57d5d783fd6d1e2d` | **Diverged** after Expressive Flow (primary +61 commits, ambient +1); separate `ambientRefinement` profile. Organic gallery lifetimes and phase-preserving movement in four files (lighting-art, creative renderer, twinkly ambient fields/effects). Same catalogue identity, different behaviour; Classic intelligence only. |
| feat/presentation-hot-path-2026-12-01 | `46b948141e1b8ff249c957078bdf439859631325` | Ancestor of primary; no alternate artistic mechanism to toggle. |
| feat/screen-native-art-repertoire-2026-12-11 | `0d801240c5bfe16845c371b38fcbf4ea90dfdb3d` | Divergent native art; Stage 1 gallery/output owner, not imported as part of 2F. |
| research/memory-assisted-conductor-20261211 | `cdae85c6aa5da1f385812e90407964405ded4c27` | Research branch identified; not asserted compatible or exposed. Qualified memory is a separate upstream Music/Performance integration concern. |

The ancestry relationships were checked with GitHub compare (not inferred from branch names). The primary includes requested ancestors, but does not include the ambient-only commit. Both profile source trees were built independently and real rendering tested. Music `integration/enhanced-musical-intelligence` @ `62f6ca15be0de6d9fad8727a10b80b29b70ab973` is the Stage 1 PCM producer/attention contract used for tests on both. Music memory and other Music branches remain owned upstream. We do not claim the private branches are consolidated onto their defaults or that these engines can be bundled publicly.

### Catalogue evidence (at both reviewed revisions; dynamic, not baked in)

- 33 musical compositions, 48 ambient compositions (some IDs deliberately support both sources); all resolve to registered renderers and default eligible palettes. Music includes Classic Ensemble, Classic Expressive, Expressive, Expressive Flow, Expressive/Atmospheric/Structural Director, Lyrical, Filigree, Bassline, Counterpoint, Dual Counterpoint, Harmonic Bloom, Attack & Sustain, Riff Rails, Groove Memory, Overture, Kinetic Grid, Voltage, Bassquake, spectrum/waterfall/build-release, and music-specific Deep Current, Boreal Veil and Ink Tide. Ambient includes the 26 authored spatial/quiet-warm fields, colour curtains/scanner, gentle fairy lights, warm whites, candles and numerous shared art compositions. Exact IDs/names/families come from the loaded catalogue.
- 314 musical catalogue palette definitions, 294 ambient catalogue definitions, filtered per composition/intent/treatment; 49 explicitly eligible locked palettes for Classic Ensemble at the tested primary pin. This is not 314 palettes universally available to every composition.
- 44 spatial-voices recipe identities from `PERFORMANCE_TREATMENTS`. 205 total v2 effect definitions (149 music, 75 ambient; overlapping sources); not all are standalone. 82 raw gallery descriptors with 81 independently usable standalone renderEffect kernels; Reaction Diffusion explicitly unavailable.
- No duplicated authored catalogue table or private colour library in Lightworks. The requested user-visible composition/recipe/effect identities are resolved at runtime, not invented.

## Verification and running independently

In the Lightworks checkout:

```sh
npm ci
npm test
# Build the authorised revisions in separate local upstream directories (npm run build).
node examples/repertoire/audition.mjs /path/music/dist/src/index.js /path/performance/dist/index.js enhanced
node examples/repertoire/audition.mjs /path/music/dist/src/index.js /path/ambient-performance/dist/index.js ambientRefinement
# Explicitly opt into Music's qualified attention worker for the synthetic A/B input:
LIGHTWORKS_ENHANCED=1 node examples/repertoire/audition.mjs /path/music/dist/src/index.js /path/performance/dist/index.js enhanced
# Optional actual Canvas2D paint with Stage 1's existing output implementation; install @napi-rs/canvas outside project.
node examples/repertoire/virtual-smoke.mjs /path/music/dist/src/index.js /path/performance/dist/index.js /path/stage1-virtual/src/outputs/virtual-lighting/index.mjs /path/node_modules/@napi-rs/canvas/index.js enhanced
```

Executed locally on Node 24 and TypeScript 5.8.3, 27 December 2026. Upstream authorised source snapshots were fetched at the exact revisions into separate scratch directories, compiled and typechecked; copied the Music structure .mjs runtime modules beside its compiled sources. No upstream writes, no private sources committed. Full upstream repository-wide suites were not run.

- `npm test`: **21/21** passing, including 5 repertoire contract-double tests for discovery, validated inputs, legacy palette eligibility, unsupported controls, upstream section/attention/attack port calls, independent interpretation state, recipe identity, generated ambient evidence and gallery clock/cache isolation.
- Temporary integration overlay at the exact reviewed 2E and 2G commits (no merges or writes to siblings): strict build and consolidated 2E suites plus repertoire: **59/59**; existing 2G runtime-port suite: **6/6**. These are compatibility/regression checks, not a claim that its current HTTP host already calls the new module.
- Real-engine audition (48 normalized mapped points; deterministic broadband non-musical PCM sent to actual Music producer, not synthetic feature DTOs): **each** profile rendered valid frames for 33/33 musical composition entries, 48/48 ambient, 44/44 spatial-voices recipes and 81/81 supported raw gallery effects; no runtime session or analysis errors. Nonzero pixels at some tested time for 31/33 music, 48/48 ambient, 44/44 recipes, 78/81 raw gallery; two music-specific evidence-gated fields (Deep Current and Ink Tide) stayed dark on broadband input and three pure W raw effects stayed dark with the explicit W=0 gallery test. These are not failures of frame validity and do not establish musical quality with real recorded music.
- Real same-input A/B: four simultaneously configured Classic sessions, 100 frames each, common presentation time, distinct pixel histories, locked palettes, reversible orientation, dominant and monochrome colour treatments and independent palette rotation across both selected palettes. Primary run received 156 qualified Music-owned sidecar frames; alternate profile used Classic only. Removal cleared all targets. A further 209 frames per session on both profiles exercised the actual cycle-based alternating wipe (upstream trace switched to response with cause slow cycle), directed evolve and restricted palettes with movement/variation/restraint; all returned eligible palettes and valid frames. Contract tests cover section/phrase forwarding and fast-attack switch semantics; do not assert those evidence-dependent options audibly/visually activate on every synthetic signal.
- Actual Stage 1 virtual-lighting mapping + FrameIntent adapter + Canvas2D paint on 250-point wall with the primary pin: distinct nonblank PNG rasters for Classic Ensemble, Expressive, Lyrical (61 frames each), Northern Current and Gentle Fairy Lights. Verified blank after reset/clear, three distinct music raster hashes. Used the existing Stage 1 paint function through an offline Canvas backend, **not** a new display renderer. Not a browser UI/GPU, human artistic judgement, physical hardware or latency/calibration test; no private artwork files pushed.

## Outstanding dependencies / boundaries

- Public release requires authorisation and browser-compatible/distributable engine packages (Stage 1 runtime's existing distribution decision). This module accepts local authorised CJS/ESM builds; private source cannot be imported by a public static browser/site.
- Stage 2E must integrate this module in its engine host/runtime and negotiate profile availability; Stage 2G needs to connect the UI. No sibling changes were merged. Both sibling branches appeared late and were reviewed; their integration steps above are agreed-at-interface recommendations, not changes made to those branches.
- Dynamic multi-composition Music/Drift/Sequence directors, persisted Studio authoring, memory-assisted conductor, individual unexposed gesture switches, independent stateful reaction-diffusion worker, legacy archive study renderers, interaction event controls, new screen artwork or high-resolution adaptation are not implemented. Use actual upstream authoring contracts if these become requirements.
- Render tests prove actual data/engine/pixel wiring and selected controls, not a replacement for auditioning authorised real music and human creative review. Alternative engine versions require compatible code review and explicit profile tests before adding them.
