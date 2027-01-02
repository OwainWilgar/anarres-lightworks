# Perceptual illumination — first optical profile

## Implementation

The host submits the same ordered, validated Performance FrameIntent (or {frame}) as before.
Neither this renderer nor its optical controls changes actual composition brightness, intelligence,
transport, mapping IDs/revision or frame bytes. No temporal filters or autonomous animation:
every optical image is a stateless function of the current accepted frame and presentation profile.
No inactive LED housings or static coloured wash appear in perceptual mode. Optional inspection
overlays and the separate technical mode remain.

The renderer uses instanced quads with analytical, compact-support Gaussian kernels.
For each nonzero RGBW pixel the peak channel, after the configurable relative-power response,
controls four independently sized contributions:

- Core: tight and sharp at low intensity; larger and less sharp as intensity grows.
- Local illumination: stronger, wider footprint with increasing intensity.
- Collective light: medium-scale overlapping fields that add spatially in linear light.
- Reflection: much wider and weaker diffuse component originating only from illuminated points.
  It can spill beyond the emitter envelope; it is not a room photograph or an ambient tint.

Supports scale with the projected nominal pitch (square root of projected layout area / point
count); this is a density heuristic, not measured fixture optics. It works with arbitrary ordered
points, preserves the layout aspect, and never infers pixel order from coordinates.
The broad pass uses an adaptive reduced-resolution HDR target, up to 1/8 per axis, to reduce
fragment work while maintaining samples across the kernels. The core/local pass is full backing
resolution. Both targets are RGBA16F and use ONE+ONE additive blending; the composite sums their
linear RGB radiances, applies exposure, compresses the shared RGB peak using x/(1+peak),
then encodes sRGB for display. A small, peak-dependent achromatic component in the core gives
bright saturated sources a visible highlight without whitening the halo. Incoming RGBW values
are interpreted as relative emitted power, not image sRGB; no device brightness cap or device gamma
is reapplied. White and channel gains are display-only artistic calibration assumptions.

The GPU surface is offscreen and composited into the original canvas so technical mode, selection,
existing Canvas API and fallback remain usable. CPU instance memory and GPU buffers are reused
until layout count changes; projection is cached on resize/layout change. Only active sources are
uploaded. No retained temporal accumulation. New frames coalesce to the next animation frame.
Native WebGL2 and EXT_color_buffer_float are required for the primary HDR path. Unsupported or
lost contexts fall back to a four-scale Canvas 2D approximation, then restore the GPU path on
a context-restored event. This fallback is not colorimetrically equivalent (display-space additive
blending); high density can overbrighten. The renderer exposes backend, opticalError, lastPaintMs
(CPU submission/compositing time), and lastGpuMs (when GPU timer queries are supported; excludes
host presentation and compositor copy). Context restoration itself has not been browser-tested.

## Default profile and calibration

All calibration affects display only.

| Parameter | Default | Meaning |
|---|---:|---|
| exposure | 1 | Pre-tone-map exposure multiplier |
| emitterScale | 1 | Core and local spatial scale |
| glow | 1 | Local illumination strength |
| collective | 1 | Medium-scale illumination strength |
| reflection | 1 | Broad surface reflection strength |
| response | 1 | Relative-power exponent, per RGBW channel before additive conversion |
| white | [255,183,115] | Warm-white RGB contribution |
| channelGain | [1.35,1,1.55] | Red, green, blue relative response compensation |

Default controls in the demo are collapsed under **Optical calibration (display only)**.
White and channel gain are advanced API options. Technical mode remains direct displayRGB
with configurable white; the original frame values remain inspectable unchanged.

## Integration

Start from feat/lightworks-laptop-demo; this branch owns virtual-lighting render code and
minimal demo presentation settings. Keep other integration/execution branches responsible
for authoritative layout orientation, frame scheduling, mapping revision and upstream transform
semantics. No measured geometry is checked in. Pass a caller-defined layout instance with its
ordered normalized points and physical display aspect, then submit actual matching frames:

```js
import {VirtualLightingRenderer, defineLayout}
  from './src/outputs/virtual-lighting/index.mjs';
const layout = defineLayout(authoritativeLayout);
const renderer = new VirtualLightingRenderer(canvas, layout);
renderer.setFrame(authoritativeOutput);
renderer.setOptions({exposure: 1.2, reflection: .75});
renderer.setOptions({mode: 'technical'}); // optional inspection
renderer.setOptions({mode: 'perceptual'});
renderer.dispose();
```

For audition without building the engine:
```sh
python3 -m http.server 8080
# http://localhost:8080/src/demo/
# http://localhost:8080/examples/virtual-lighting/optical-evidence.html
node --test tests/virtual-lighting/*.test.mjs
```
The optical evidence page offers window.evidence.show(kind, time, scale) and
await window.evidence.benchmark(seconds, kind, scale) in a developer console. The multiplier is
explicit diagnostic input scaling, not a feature of the production renderer. Benchmark submits
frames through the normal renderer scheduling path; the existing recordings are 12 fps, not
60 fps live engine output. Test loss/restoration with WEBGL_lose_context on renderer.optical.gl.
The native verifier can be rerun with
`python3 examples/virtual-lighting/optical-native.py 1280 720`.

## Verified evidence

Actual rendered PNGs, captured from the exact GLSL shader source and JS instance data via
Mesa OpenGL ES 3.2 llvmpipe software rasterization. These are **native shader captures, not
browser screenshots or photographs**. Public rehearsal geometry is the existing 25×10 illustrative
wall, not recovered physical mapping. The supplied ordered 250-point private mapping was verified
locally with diagnostic frames, but neither the geometry nor its rendered images are committed.
The existing actual Performance kernel recordings are kept in their original geometry; no
recorded frame has been relabelled as output on the physical layout.

- [Low, scaled Aurora diagnostic](perceptual-evidence/low-aurora-diagnostic.png) (×0.12)
- [Aurora unmodified recorded frame](perceptual-evidence/aurora-recorded.png)
- [Colour Tides unmodified recorded frame](perceptual-evidence/colour-tides-recorded.png)
- [High, scaled Colour Tides diagnostic](perceptual-evidence/high-colour-tides-diagnostic.png) (×3.3, clipped at byte range)
- [Mixed primary and white channel diagnostic](perceptual-evidence/mixed-diagnostic.png)
- [Inactive, all zero](perceptual-evidence/inactive.png)
- [Irregular illustrative layout](perceptual-evidence/irregular-diagnostic.png)

12 Node tests pass: seven prior contract/lifecycle tests and five optical-model tests.
Native shader linkage, RGBA16F framebuffer completeness, instanced drawing, additive blending,
and exact-black output were verified with GLES. 12 synchronized draws after one warm-up per case;
p95 here is the highest of twelve. Times are software GPU-command execution plus synchronization,
NOT browser FPS or hardware GPU timing.

| Case | 1280×720 p50 / p95 ms | 1920×1080 p50 / p95 ms |
|---|---:|---:|
| Low diagnostic | 13.78 / 22.87 | 22.26 / 34.60 |
| Aurora recorded | 30.78 / 54.59 | 70.97 / 143.25 |
| Colour Tides recorded | 33.93 / 50.53 | 46.32 / 121.53 |
| High diagnostic | 53.80 / 96.88 | 56.21 / 101.01 |
| Mixed channel diagnostic | 37.08 / 89.31 | 51.41 / 56.94 |
| Inactive | 12.33 / 17.01 | 39.70 / 84.02 |

Performance varied substantially on software rasterization and does not demonstrate a sustained
60 FPS. GPU-backed browser and fullscreen benchmarking, browser context-loss exercise and
motion audition remain outstanding: the workspace Chromium executable is absent and the
connected browser cannot reach the local HTTP server. Full npm test suite likewise not run:
offline dependencies were missing. The renderer is ready for review, not validated to the
full definition of done.

## Artistic questions for audition

The physical wall photos mentioned in the brief were not attached to this task. The default is
a qualitative artistic starting point, not a calibrated photometric fit. Please compare low-level
visibility and core size, mid-level separation, high-level collective/reflected intensity, physical
wall aspect/orientation, warm-white tint, and red/blue brightness on the user's own display.
Confirm upstream RGBW transfer semantics before changing the response exponent from linear.
