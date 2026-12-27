export function capabilities() {
  const media = globalThis.navigator?.mediaDevices;
  const context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  return { secure: Boolean(globalThis.isSecureContext), audioContext: Boolean(context),
    worklet: Boolean(globalThis.AudioWorkletNode), display: Boolean(media?.getDisplayMedia),
    microphone: Boolean(media?.getUserMedia), devices: Boolean(media?.enumerateDevices) };
}

export function stopStream(stream) {
  for (const track of stream?.getTracks() ?? []) track.stop();
}

export function displayOptions(kind) {
  if (kind !== 'tab' && kind !== 'system') throw new TypeError('Unknown display source');
  return {
    video: {displaySurface: kind === 'tab' ? 'browser' : 'monitor', frameRate: {ideal: 1, max: 5}},
    audio: {suppressLocalAudioPlayback: false},
    selfBrowserSurface: 'exclude', surfaceSwitching: 'exclude',
    systemAudio: kind === 'system' ? 'include' : 'exclude',
    windowAudio: kind === 'system' ? 'system' : 'exclude',
    ...(kind === 'tab' ? {monitorTypeSurfaces: 'exclude'} : {})
  };
}

/** Picker hints cannot enforce a surface. Reject mismatches when reported. */
export function validateDisplay(stream, kind) {
  const surface = stream.getVideoTracks()[0]?.getSettings?.().displaySurface;
  const audio = stream.getAudioTracks();
  if (audio.length !== 1 || (surface && (kind === 'tab' ? surface !== 'browser' : surface === 'browser'))) {
    stopStream(stream);
    throw new Error(audio.length !== 1
      ? 'No shareable audio track. Choose a supported surface and enable Share audio, or use a local file.'
      : 'Wrong capture surface. Select the requested tab, window or screen.');
  }
  return surface ?? 'unknown';
}

export function microphoneOptions(deviceId) {
  return {video: false, audio: {echoCancellation: false, noiseSuppression: false,
    autoGainControl: false, channelCount: {ideal: 2}, ...(deviceId ? {deviceId: {exact: deviceId}} : {})}};
}

/** Invoke synchronously from the click handler (before any await). */
export function requestCapture(spec, media = globalThis.navigator?.mediaDevices) {
  if (spec.kind === 'tab' || spec.kind === 'system') {
    if (!media?.getDisplayMedia) throw new Error('Display capture is unavailable in this browser/context.');
    return media.getDisplayMedia(displayOptions(spec.kind));
  }
  if (spec.kind === 'microphone') {
    if (!media?.getUserMedia) throw new Error('Microphone capture requires HTTPS/localhost and browser support.');
    return media.getUserMedia(microphoneOptions(spec.deviceId));
  }
  return null;
}

export async function audioInputs() {
  const media = globalThis.navigator?.mediaDevices;
  return (await media?.enumerateDevices?.() ?? []).filter(d => d.kind === 'audioinput');
}

export function describeError(error) {
  const hints = {NotAllowedError: 'Permission denied or picker cancelled. Retry from a user click.',
    NotFoundError: 'No matching input device or capture surface.',
    NotSupportedError: 'This browser or context does not support the selected capture. Try a supported headed browser or a local file.',
    NotReadableError: 'The selected input is unavailable or blocked by the operating system.',
    InvalidStateError: 'Capture needs an active, focused page and a fresh user gesture.',
    OverconstrainedError: 'The selected device no longer meets the input constraints.',
    AbortError: 'Capture was interrupted.'};
  return hints[error?.name] ?? error?.message ?? String(error);
}
