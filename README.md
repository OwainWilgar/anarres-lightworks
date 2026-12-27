# Anarres Lightworks

Lightworks Stage 2E connects live browser audio to actual local Music and Performance engines, then to independent virtual lighting canvases. One shared analysis stream can drive multiple compositions. Screen-native artwork is an optional experimental gallery, not the primary repertoire.

## Laptop setup

Requires Node 22+, npm, a modern Chromium-family browser supporting AudioWorklet, and authorised access to the two private engine repositories. No account, database, cloud service or deployment is needed.

1. Clone this repository and check out `feat/lightworks-stage2-integration`.
2. In separate neighbouring authorised checkouts of Music and Performance, check out the following tested revisions and run each repository's normal `npm ci && npm run build`.

| Engine | Verified source revision |
|---|---|
| Music (`annares-music`) | `62f6ca15be0de6d9fad8727a10b80b29b70ab973` |
| Performance (`annares-performance`) | `1ee5309705b711c59cf27888cff22c4d9832543e` |

3. From the Lightworks directory:

```sh
npm ci
cp lightworks.config.example.json lightworks.local.json
# Edit musicEntry/performanceEntry if your engine checkouts are elsewhere.
npm run smoke:engines
npm start
```

The local config is gitignored. Entry paths are relative to the Lightworks working directory or absolute. Revision labels are operator-declared; verify with `git rev-parse HEAD` in each authorised checkout. Optional environment overrides from Stage 1 remain supported. Engine load failures are reported in the terminal and the live lab refuses to start; no fixture substitution.

4. Open **http://127.0.0.1:4173/**. Choose two compositions, eligible palettes, a layout and brightness, then **Prepare engines**. Choose demo audio, a local file, microphone, browser tab or supported system audio. For tab/system capture, choose the intended surface in the browser picker and enable Share audio. Only analyse audio you have permission to use. A file or demo is the reliable fallback if the OS/browser provides no capture audio track.
5. Pause or seek file/demo playback, switch source or stop audio to blank both canvases and reset analysis. Stop engines before changing interpretation settings. Stop engines or press Ctrl-C when finished.

The service binds to **127.0.0.1 only**, requires exact Host and same-origin JSON requests, permits one local engine session and expires it after 30 seconds idle. Do not expose it on a network. It serves only the application and explicit public static directories; it never serves the local configuration or upstream files. No recording, PCM retention, upload or provider integration. Browser-tab audio is subject to browser/OS support, permissions and content protection; no Spotify approval is implied.

## Tests and optional labs

```sh
npm test                      # all four Stage 1 suites plus integration tests
npm run smoke:engines          # real Music + two Performance renderers
LIGHTWORKS_ENHANCED=1 npm run smoke:engines
npm run smoke:service          # real HTTP, loopback and origin protection
# Optional real browser smoke, with local engines configured:
npm install --no-save playwright
npx playwright install chromium
npm run build
node tools/browser-smoke.mjs
```

Set `CHROMIUM_EXECUTABLE` for an existing compatible Chromium binary. The browser smoke uses a generated diagnostic WAV as actual local file playback and a browser-provided fake microphone device, not physical microphone hardware. It exercises real Web Audio, AudioWorklet, service, engines, paint, source changes, seek and track-ended cleanup. The explicit Stage 1 [diagnostic lab](/examples/runtime/index.html) remains separate from the live path; [native art gallery](/examples/native-art/index.html) is experimental.

After Stage 2G consolidation, the unchanged demonstration UI can be mounted at `/examples/stage2-demo/` using the real local service. The separate Stage 2G port and live browser smoke are documented in the integration guide.

See [Stage 2E integration guide](docs/STAGE2E.md) for interfaces, limitations and verification; [Stage 1 architecture](docs/INTEGRATION.md) for original contract decisions and upstream review.
