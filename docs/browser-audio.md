# Browser audio acquisition

## Run the isolated audio laboratory

From the repository root, run `python3 -m http.server 8080 --bind 127.0.0.1` and open
[http://localhost:8080/examples/audio/](http://localhost:8080/examples/audio/). No npm
install, build, credentials, provider API, backend, or cross-origin isolation required.
Serve the repository root over HTTPS in a hosted deployment. Do not open the HTML as
a file URL. If embedded, the host must permit microphone/display capture and supply
a user gesture in the active frame; a top-level page is recommended.

Select Generated test audio, then Play. This loads a locally generated eight-second
stereo diagnostic loop (sweeps and percussion-like pulses, independently phased L/R).
It is original test signal code, with no third-party recording, protected melody, or
attribution/asset dependency. It is intended to exercise signal and onset analysis,
not to stand in for independently licensed musical repertoire. Select a local file,
then Play, for real music you have permission to use. Seek, pause or stop; pick another
source at any time. Capture sources start after explicit browser permission.

* Tab: select a different browser tab, check Share audio. The selector is not a
  site picker and does not inspect the page, browser history or provider session.
* System: explicitly choose the window/entire display and enable audio if offered.
  This may include other apps, notifications and private conversations; choose the
  narrowest permissible source. No audio track means failure, not a silent success.
* Microphone: select a device (labels may become available after permission), then
  Microphone. DSP constraints request music-friendly capture but actual device
  processing may differ. A native loopback input installed/selected by the user
  can also appear here; Lightworks neither installs nor configures one.
* Stop & release ends all capture tracks and closes the context. For tab and system
  the browser requires video permission; a low-frame-rate video track stays alive
  for the share session but its pixels are never read, rendered, encoded or sent.
  Cancel the browser picker if pending; a late grant after Stop is immediately stopped.
* File/demo are audible through a volume-controlled monitor; microphone is muted
  by default (headphones if enabled); tab/system monitoring cannot be enabled
  because the browser/source itself normally plays audio. If OS sharing suppresses
  the source sound, don't create a loopback; stop and choose another source.
* No recording, network transmission, upload, persistence, provider metadata, or
  user tracking. PCM is transient, handed to host callback only; local File is
  referenced via a temporary object URL until stopped. Device labels are session
  information; do not send them to telemetry. All sources use an AudioWorklet.

## Compatibility: capability is not permission or verification

Research checked 2026-12-25; the following is a deployment expectation, **not**
a lab-tested platform matrix. API availability is not the same as actual audio
support. Test with a permitted non-protected source and verify a nonzero meter.

| Browser / OS | Tab audio | Desktop/system audio | Microphone / local file / demo |
|---|---|---|---|
| Desktop Chrome/Edge, Windows | Expected on Chromium | Conditional, modern Windows typically offers system audio; window vs full screen and version vary | Expected with permissions and codec support |
| Desktop Chrome/Edge, macOS | Expected on Chromium | Conditional; current Chrome/Meet guidance: macOS 14.2+ and Screen & System Audio Recording permission; older systems should not be promised | Expected |
| Desktop Chrome/Edge, Linux/ChromeOS | Expected on Chromium for tabs | Not guaranteed; compositor, PipeWire/portal, OS and browser dependent; do not assume system audio | Expected |
| Desktop Firefox | Display video support does not imply audio; compatibility data lists display audio unsupported | Not supported as an acquisition promise | Expected in current versions |
| Desktop Safari | Display audio not generally supported in compatibility data | Not supported as an acquisition promise | Expected with modern Web Audio, codecs and permission |
| iOS/iPadOS & Android browsers | No supported general-purpose display audio path to promise | No general browser system-audio path to promise | File/demo/mic conditional on secure context, user gesture, device/codec; background/lock-screen can suspend AudioContext |
 
Chrome's screen-sharing hints are advisory and can be ignored by a browser. The user
always chooses; mismatched reported surface or missing audio is rejected. If surface
metadata is absent, status reports unknown; it does not assert the chosen scope.
Real-time browser capture may be interrupted by permission revocation, OS sleep,
tab throttling, browser updates, source close or track mute. A device change refreshes
the list, not a silent permission re-request. Use Resume audio after suspension, or
select the desired source again. Protected playback may be muted or unavailable.
There is no DRM circumvention, content fetching, stream interception or extension.

References:
* [MDN getDisplayMedia](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia)
  — secure context, transient activation, video required, optional audio, permission not reusable.
* [MDN screen capture guide](https://developer.mozilla.org/en-US/docs/Web/API/Screen_Capture_API/Using_Screen_Capture)
  — source and audio variability, user selection.
* [Chrome screen sharing controls](https://developer.chrome.com/docs/web-platform/screen-sharing-controls)
  and [oversharing guidance](https://developer.chrome.com/blog/avoiding-oversharing-when-screen-sharing)
  — tab sharing more complete than window/system; hints not guarantees.
* [Google Meet OS audio requirements](https://support.google.com/meet/answer/16581830?hl=en)
  — evidence of recent platform-specific functionality, not proof for arbitrary web apps.
* [Browser compatibility: display audio](https://caniuse.com/mdn-api_mediadevices_getdisplaymedia_audio_capture_support)
* [MDN AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/BaseAudioContext/audioWorklet),
  [MediaDevices](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices).

### Spotify, YouTube, external playback

The system is source-agnostic: no account access, SDK, Spotify Web API, Web Playback
SDK, YouTube API/iframe, browser instrumentation, content download, stream recording
or identification. Ordinary browser capture of an authorised, non-protected tab is
the legitimate mechanism; it may not expose protected content or provide permission
to analyse it. Spotify Web Player and YouTube were **not tested** (no authorised
provider sessions/browser hardware available). Do not advertise them as supported
or suggest switching to alternate capture paths to circumvent a restriction. Tab
capture of an independent permitted web player is the first commissioning case.

Spotify's [UK terms](https://www.spotify.com/uk/legal/end-user-agreement/) and
[user guidelines](https://www.spotify.com/uk/legal/user-guidelines/) limit use and
restrict copying, recording and unauthorised use. Its [developer policy](https://developer.spotify.com/policy)
restricts synchronisation with visual media and analysis of Spotify content in
Spotify developer apps; the version found is effective 7 Jan 2027, and
[the business documentation policy](https://developer.spotify.com/business/documentation/policy)
also lists synchronisation restrictions. No Spotify developer application is used
here; this does not resolve user terms or licensing for generic local capture.
[YouTube UK terms](https://www.youtube.com/t/terms?gl=GB&hl=en) limit use to permitted
service functionality, applicable law or relevant permissions, including restrictions
on public playback and reuse. Browser permission is not content permission.
Whether specific local analysis and visualisation is permitted remains unresolved;
obtain necessary provider/rightsholder clearance before advertising integration
or using these services for public/commercial demos. Use independently cleared
files, the generated signal or authorised audio from other sources in the meantime.
No legal clearance is implied.

## Music engine handoff

Repository inspection (pinned commits):
* Music default `refactor/music-engine-extraction` (ebb97fcb43119c33cb1087d99e6a275847562eef):
  `src/music-pcm.ts` TV-specific padded PCM normaliser; not needed for known browser PCM.
* Music `codex/live-audio-presentation-profile` (bdcd6c046f8322f2ecfbb0c5fc0ce36581acfe0c):
  `src/producer.ts`, `docs/INTEGRATION.md`, `src/music-pcm.ts` establish signed 16-bit,
  interleaved stereo LE, 48 kHz, 2048-frame analysis window, 1024-frame hop, actual
  read-end timestamp; producer resets on explicit changes or time drift.
* Music `feat/high-performance-audio-engine` (b0f0d233e1919a7497a096fdc9a968504e88d5d8):
  `src/producer.ts` additionally provides `pushPcmWithAttacks`, the canonical attack lane.
* Performance `refactor/performance-renderer-extraction` (d86fbd443aca5d14a3ccd336409fa7e40e562d4e)
  and `feat/enhanced-musical-expression-2026-12-11` (1ee5309705b711c59cf27888cff22c4d9832543e):
  latter `README.md` and `integration/creative-capture.mjs` define caller-clocked capture
  epoch, producer reset, max 32768-byte input and stale presentation fencing.
* Studio main (4f8ed8e0ce5e96cb90fbff322e3b5e74b230eb3c) is minimal;
  `review/studio-authoritative-migration-20261204` (d06c82b004b730c053d6436dec07951b464a404c)
  `web/AudioSourceControls.tsx`, `web/PerformancePreview.tsx`, `src/preview.ts`,
  `web/README.md` show source selection as session-local state, stale revision fencing,
  backend-rendered versus illustrative preview. No browser capture implementation to copy.

```js
import { BrowserAudio } from './src/audio/index.mjs';
import { musicAdapter } from './src/audio/music-adapter.mjs';

// Runtime owns a compatible producer, any Buffer shim and presentation state.
// In a JS worker with a browser-compatible Music build, adapt to its exact bytes API.
const adapter = musicAdapter({
  producer,
  createBytes: bytes => Buffer.from(bytes), // only if runtime supplies Buffer
  withAttacks: false, // true only for the branch exposing pushPcmWithAttacks
  clearPresentation: event => resetPresentationQueues(event),
  onResult: (packets, block) => acceptFeatures(packets, block.readEndMs)
});
const input = new BrowserAudio(adapter);
// Within a click handler, not after a network await:
await input.start({kind:'tab'});
// input.stop() / input.dispose() when done.
```

The Music repo is Node-oriented; importing its whole package into a browser has
not been validated. This boundary deliberately does not patch, bundle or run Music,
Performance, Studio or a renderer. The runtime task owns those dependencies and
must verify the exact chosen producer branch and Buffer support. For a worker,
transfer the owned PCM buffer and use a bounded queue with an explicit gap/reset;
do not await slow listeners or post to an unbounded worker mailbox.

All sources: a requested 48 kHz AudioContext converts decoded/stream inputs to
its rate; if the browser cannot honour 48 kHz, fail explicitly (no mislabeled PCM).
Worklet speaker channel interpretation mixes multichannel to stereo and duplicates
mono. Float values saturate to S16LE; non-finite samples become zero. Each block is
1024 frames / 4096 bytes / 21.333 ms. Use `readEndMs` from performance.now() as
actual availability time, not wall clock or media position. `firstFrame` is the
context render frame index, `estimatedStartMs` / `estimatedEndMs` are estimates
anchored to context time at epoch start, not hardware capture timestamps.
`readEndMs` is on the page's monotonic epoch; use the same clock for presentation
(or translate via performance.timeOrigin for workers). Never present before max
(raw.at, readEndMs). Reset producer, attacks, presentation, and stale feature
queues on **every** discontinuity callback, including stop/error with no further PCM.
Epochs are controller-local, increasing; sequences are worklet-gate-local and start
at 1. Separate controllers need separate application stream IDs.

AudioWorklet performs PCM packing and pass-through on the audio render thread;
explicit monitor gain sits downstream. Four 4096-byte buffers bound outstanding PCM;
returned buffers are reused; each delivered callback owns a copy to avoid use-after-
transfer. Worklet input absent yields zero samples; silence is not an inferred pause.
Dropped sequences, stale delivery (>250 ms default), mute, pause/seek/wrap, suspension,
and source switch fence epochs. Browser sources do not expose external player
pause/seek/track identity reliably: silence and signal stall are diagnostics only.
On track termination stop entire share and reset. Browser picker cancellation or
device loss is recoverable through another explicit start. No ScriptProcessor
fallback: fail clearly if AudioWorklet unavailable.

Status reports latest block stereo RMS/peak/clipped count, actual received count,
estimated dropped count (includes discarded gap block), last read-end, estimated
delivery lag (relative context clock, not physical latency), base/output latency
when exposed, source phase and signal health. Poll status even when no callbacks
arrive; stale after 500 ms. Output latency isn't input latency; neither measures
source-to-light timing. Main thread stalls may be detected only upon return.
No indefinitely retained audio; no upload. Monitor level is independent of PCM.

## Verification

Run `node --test tests/audio/*.test.mjs` (Node 22+, no dependencies).
Tests execute real encoding/diagnostics, generated buffer data and real worklet
processor code under a simulated render clock/port, plus simulated browser APIs
for lifecycle, permission cancellation/late resolution, missing tracks, mute/end,
source switch, playback/seek, stale/gap handling and engine adapter. The Node
test's simulated AudioContext/MediaStream is not a real browser or hardware test.
See test output and commissioning checklist below. No actual Spotify, YouTube,
microphone, OS system audio or physical audio device capture verified.
Browser binary was unavailable: installed Chromium launcher lacked its executable,
and Playwright had no browser binary. No browser UI automation was claimed.

Manual acceptance (repeat browser/OS combinations and record version, surface,
audio checkbox, actual audio, PCM, errors):
1. Open localhost harness; generated source Play; both levels, received blocks
   advance; pause stops PCM and changes epoch; seek/resume starts a new epoch.
2. Local WAV/MP3 and unsupported file; verify position, seek, pause, end, error.
3. Open another tab with the generated test signal playing; share that tab with
   audio; verify meters, no feedback, native stop-sharing ends all tracks.
4. Repeat with checkbox off / picker cancelled / wrong surface; clear failure
   and no lingering share indicators. Stop while picker pending; late share ends.
5. Microphone: permission allow/deny, unplug, mute/unmute, device list refresh,
   selected device switch; confirm no monitoring by default.
6. Desktop: permitted OS/browser, choose a window/screen with audio if offered;
   verify actual nonzero PCM or expected clear failure; close share, no audio loop.
7. Simulate main-thread stalls >250ms, sleep/resume, background page; assert
   bounded messages, gap/reset, no stale features. Close page and inspect capture
   indicators. Repeat several source switches, verify resource cleanup.
8. Runtime integration: feed authorised file and synthetic PCM to chosen Music
   build at 48k; assert packet cadence, resets and timestamp freshness, compare
   CPU/latency on target devices. Public launch requires source/licensing review.
