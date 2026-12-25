# Anarres Lightworks

Modular runtime foundation for public visual demonstrations and private engine experiments. One musical analysis stream can drive multiple independent interpretations and interchangeable output targets. No hardware control, credentials, personal configuration, recording, or upstream source is included.

## Run

Node 22+ and npm:

```sh
npm ci
npm run check
npm test
npm start
```

Open **http://127.0.0.1:4173/**. The browser contract fixture runs without engine dependencies. It passes deterministic test DTOs through the actual scheduler; it is **not** a Music analyser or a Performance renderer. There is no audio playback. The minimal diagnostic target reports frame counts and evidence timing; the independently developed virtual-lighting and native-art modules will provide presentation surfaces.

### Run with the real private engines

In separate authorised checkouts (never within a public deployment), check out these review commits, install and build each engine using its own instructions:

| Engine | Branch | Commit |
|---|---|---|
| Music | `integration/enhanced-musical-intelligence` | `62f6ca15be0de6d9fad8727a10b80b29b70ab973` |
| Performance | `feat/enhanced-musical-expression-2026-12-11` | `1ee5309705b711c59cf27888cff22c4d9832543e` |

```sh
# In the Lightworks checkout; replace paths with your own local checkouts.
export LIGHTWORKS_MUSIC_ENTRY=/path/to/annares-music/dist/src/index.js
export LIGHTWORKS_PERFORMANCE_ENTRY=/path/to/annares-performance/dist/index.js
export LIGHTWORKS_MUSIC_REVISION=62f6ca15be0de6d9fad8727a10b80b29b70ab973
export LIGHTWORKS_PERFORMANCE_REVISION=1ee5309705b711c59cf27888cff22c4d9832543e

npm run smoke:engines
LIGHTWORKS_ENHANCED=1 npm run smoke:engines
npm run smoke:service
npm start
```

Revision labels are operator-declared, not cryptographically attested. Verify with `git rev-parse HEAD` in the corresponding private checkout. The browser lab will offer real mode, composition and eligible palette selection, Classic / Fusion / Enhanced Music configurations and Classic / Enhanced Performance interpretations. The input is a deterministic non-musical PCM test signal. Enhanced Music is only enabled on independently authorised PCM; the lab's generated input meets that prerequisite. The standalone smoke checks the real 32-point output and synchronised timestamps; it does not certify perceptual quality or physical hardware.

The reference service binds only to 127.0.0.1; it is intentionally not an internet-facing deployment. If engine modules are missing or incompatible it reports them unavailable, never silently substitutes fixtures for real output.

## Boundaries

- `src/contracts/`: PCM ingress, Music packet/attack envelopes, presented evidence, interpretation and output ports.
- `src/runtime/`: orchestration, fencing, clocks, fan-out, timing and diagnostics.
- `src/integrations/`: structural upstream module adapters, diagnostic fixture/sink and local-service client.
- `src/app.ts`, `index.html`, `tools/`: minimal lab and optional loopback service, not the final public experience.

Read [integration architecture and consolidation guide](docs/INTEGRATION.md) for clock rules, upstream research, extension points, limitations and verification.
