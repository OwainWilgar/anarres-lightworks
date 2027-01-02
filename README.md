# Anarres Lightworks

A local laptop demonstration of Anarres virtual lighting: real Music analysis, independent Performance interpretations and ordered RGBW virtual installations. The public application contains adapters, controls and renderers, **not** the private Music or Performance engines.

## Launch on your laptop

Requirements: Node.js 22+, npm, Git, an up-to-date desktop Chrome or Edge browser, and authorised GitHub access to the private Music and Performance repositories.

```sh
git clone --branch feat/lightworks-consolidated-v2 https://github.com/OwainWilgar/anarres-lightworks.git
cd anarres-lightworks
node tools/setup-laptop.mjs
npm test
npm run smoke:engines
npm run smoke:service
npm start
```

Open **http://127.0.0.1:4173/**. The setup helper clones separate pinned engine worktrees into the ignored `upstream/` directory, installs/builds each and creates the ignored `lightworks.local.json` configuration. It refuses to overwrite existing configuration or a dirty/wrong-revision engine checkout. It uses your own Git authentication; it never asks for or stores credentials. If Git denies access, complete authentication using your usual Git tooling, then retry. A partially cloned checkout may need attention before retrying; do not delete existing development work.

### Safe upgrade from laptop-demo

Keep your existing checkout, local configuration and engine worktrees intact. Stop its local service and clone this branch into a new sibling directory (e.g. `anarres-lightworks-v2`); run setup there. See [consolidated report](docs/CONSOLIDATED_V2.md) for the rollback and acceptance procedure.

### Existing authorised builds / manual setup

Use separate checkouts, not an active creative-development worktree. The reviewed pins are:

| Engine | Revision | Build entrypoint |
|---|---|---|
| Music, `OwainWilgar/annares-music` | `bd381e785d1e3420a0ef809f843bcc0748c9ffa1` | `dist/src/index.js` |
| Performance, `OwainWilgar/annares-performance` | `d7ef80e7c70e655d7a89dc68284e318429697112` | `dist/index.js` |
| Optional alternate Performance, ambient refinement | `a401ab9fbfa866befbbcb07b57d5d783fd6d1e2d` | `dist/index.js` |

In each private checkout use its normal install/build commands (`npm ci` if a lockfile exists, otherwise `npm install --no-package-lock`; then `npm run build`). In Lightworks:

```sh
npm ci
cp lightworks.config.example.json lightworks.local.json
# Edit the local entrypoint paths and revision labels for your pinned builds.
npm test
npm run smoke:engines
npm run smoke:service
npm start
```

Paths are relative to Lightworks or absolute. Revision labels are operator declarations, not cryptographic attestation; the setup helper checks actual Git HEAD. For the optional ambient-refinement profile, set `LIGHTWORKS_PERFORMANCE_PROFILE=ambient-refinement` when running setup in a fresh checkout, or select that separate built entrypoint and revision in your local config; restart Lightworks. The alternate profile offers Classic Performance intelligence only; installing both builds is not necessary. There is no cloud, hardware, Pi, Tailscale or database dependency.

## Experience

1. Choose audio: **Local audio file** is the most reliable; generated demo is a diagnostic signal rather than a song.
2. Start with Classic Expressive and authored colour; choose a composition and an eligible locked palette if desired.
3. Open **Creative controls** for supported brightness, steering, palette evolution/treatment, recipe and attack controls. Performance intelligence is separate from composition. The music producer uses Classic Music analysis; Enhanced Performance is a separate supported interpretation option, not a switch to Enhanced Music capture.
4. **Experiment** adds independent interpretation B. Each musical panel shares the same Music evidence, but owns its renderer, colour resolver, composition and geometry. Ambient and raw effects are independent of music. Choose a layout for each panel or set a common layout from the dock. Import a v1 ordered layout JSON (see `src/demo/example-layout.json`).
5. **Fullscreen** presents only the virtual wall(s). Adjust screen exposure independently of engine brightness; technical RGBW view bypasses perceptual exposure. Reduced-motion preferences start with the live display frozen until explicitly resumed.
6. Stop playback/capture when finished, close the page and Ctrl-C the service.

### Browser tab / system audio

Play audio you are authorised to use in another tab, then open Lightworks, choose **Browser tab**, select that actual tab (not the screen/window) in the browser picker, and check **Share tab audio**. Keep Lightworks visible after sharing; the tab's audio can continue locally and Lightworks does not monitor it a second time. For Spotify Web Player use only normal browser-provided capture if allowed; no Spotify integration or approval, scraping, decoding of protected content, or DRM bypass. If no shareable audio track appears, retry with a local audio tab, use an authorised local file, or use supported system audio. System audio depends on operating system, browser and capture surface. Microphone capture is unmonitored to avoid feedback. Cancel, stop sharing, pause, seek, stop or switch source to reset musical evidence and clear the musical views.

## Development and verification

```sh
npm test
npm run smoke:engines
LIGHTWORKS_ENHANCED=1 npm run smoke:engines  # opt-in synthetic diagnostic PCM only
npm run smoke:service
node tools/repertoire-service-smoke.mjs
node tools/transport-size-smoke.mjs
npm install --no-save playwright
npx playwright install chromium
node tools/laptop-browser-smoke.mjs
HEADED=1 node tools/tab-capture-smoke.mjs # real picker; select diagnostic audio tab
```

Optional existing labs: [live integration lab](http://127.0.0.1:4173/examples/live-lab/), [standalone recorded-effect preview](http://127.0.0.1:4173/src/demo/), [diagnostic runtime](http://127.0.0.1:4173/examples/runtime/), and [experimental native artwork gallery](http://127.0.0.1:4173/examples/native-art/). They are not substitutes for actual engine execution. Do not run the live lab and demo simultaneously: one local service session is permitted.

The service listens on **127.0.0.1 only**, protects session POSTs with exact Host and Origin checks, reaps idle sessions, and serves only explicit public directories. No PCM storage/upload, external service, private engine binaries or private source is bundled. Do not expose the service on a network.

Read [Stage 3 verification and laptop acceptance](docs/STAGE3.md), [repertoire interface](docs/repertoire/README.md), [Stage 2E integration](docs/STAGE2E.md) and [reusable virtual lighting](docs/virtual-lighting/README.md).

See [authoritative parity](docs/AUTHORITATIVE_PARITY.md) for the integrated source pins, exact wall geometry, replay evidence and remaining deployment checks.
## Realtime branch

See [Realtime execution and benchmark acceptance](docs/REALTIME.md) for the independent 60 Hz service schedule, binary transport, measured limitations and desktop validation procedure.

See [Consolidated v2](docs/CONSOLIDATED_V2.md) for reconciliation, final verification, safe desktop upgrade and local acceptance.
