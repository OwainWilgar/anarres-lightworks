import { BrowserAudio, audioInputs, capabilities, FORMAT } from '../../src/audio/index.mjs';
const $ = id => document.getElementById(id);
let lastBoundary = 'none';
const audio = new BrowserAudio({onDiscontinuity: e => { lastBoundary = e.reason; }});
const caps = capabilities();
function rows(el, entries) {
  el.replaceChildren(...entries.flatMap(([name,value]) => {
    const dt = document.createElement('dt'); dt.textContent = name;
    const dd = document.createElement('dd'); dd.textContent = String(value);
    return [dt,dd];
  }));
}
rows($('caps'), Object.entries(caps).map(([name,value]) => [name, value ? 'Available' : 'Unavailable']));
for (const b of document.querySelectorAll('[data-source]')) {
  const kind = b.dataset.source;
  b.disabled = !caps.audioContext || !caps.worklet || (kind === 'microphone' && !caps.microphone) ||
    (['tab','system'].includes(kind) && !caps.display);
  b.onclick = () => start({kind, deviceId: $('device').value});
}
$('file').disabled = !caps.audioContext || !caps.worklet;
$('file').onchange = () => {
  const file = $('file').files[0];
  if (file) void start({kind: 'file', file});
  $('file').value = '';
};
async function start(spec) {
  try { await audio.start(spec); await refresh(); }
  catch (e) { $('error').textContent = String(e); }
}
async function refresh() {
  try {
    const chosen = $('device').value;
    const devices = await audioInputs();
    $('device').replaceChildren(new Option('System default',''), ...devices.filter(d => d.deviceId)
      .map((d,i) => new Option(d.label || 'Input ' + (i + 1),d.deviceId)));
    if ([...$('device').options].some(o => o.value === chosen)) $('device').value = chosen;
  } catch { /* device labels may be restricted before permission */ }
}
$('refresh').onclick = refresh;
$('play').onclick = () => audio.play();
$('pause').onclick = () => audio.pause();
$('resume').onclick = () => audio.resumeContext();
$('stop').onclick = () => audio.stop();
$('seek').onchange = () => audio.seek(Number($('seek').value));
$('monitor').onchange = () => audio.setMonitor($('monitor').checked, Number($('volume').value));
$('volume').oninput = () => audio.setMonitor($('monitor').checked, Number($('volume').value));
const db = x => x > 0 ? (20*Math.log10(x)).toFixed(1) + ' dBFS' : '−∞ dBFS';
const ms = x => x === null ? '—' : x.toFixed(1) + ' ms';
let revision = -1;
function render() {
  const s = audio.status;
  if (s.deviceRevision !== revision) { revision = s.deviceRevision; void refresh(); }
  $('phase').textContent = s.phase;
  $('label').textContent = s.label || 'No source selected.';
  $('error').textContent = s.error || '';
  const playback = ['file','demo'].includes(s.kind) && !['requesting','error','idle'].includes(s.phase);
  $('play').disabled = !playback || s.phase === 'running';
  $('pause').disabled = !playback || !['running','buffering'].includes(s.phase);
  $('resume').disabled = s.phase !== 'suspended';
  $('stop').disabled = s.phase === 'idle';
  $('monitor').disabled = !(playback || (s.kind === 'microphone' && ['running','muted','suspended'].includes(s.phase)));
  $('monitor').checked = s.monitor;
  $('seek').disabled = !playback || s.duration === null;
  $('seek').max = s.duration || 1;
  if (document.activeElement !== $('seek')) $('seek').value = s.position ?? 0;
  $('position').textContent = s.duration === null ? '—' : (s.position ?? 0).toFixed(1) + ' / ' + s.duration.toFixed(1) + ' s';
  for (const [i,side] of ['left','right'].entries()) {
    $(side).value = s.peak[i];
    $(side+'-level').textContent = db(s.rms[i]);
  }
  rows($('stats'), [['Signal',s.signal],['PCM format',FORMAT],['Capture surface',s.surface ?? '—'],
    ['Epoch / last boundary',s.epoch + ' / ' + lastBoundary],['Received blocks',s.blocks],['Dropped blocks (estimated)',s.dropped],
    ['Clipped samples (last block)',s.clippedSamples],['Delivery lag (estimate)',ms(s.deliveryLagMs)],
    ['AudioContext base latency',ms(s.baseLatencyMs)],['Output latency (if exposed)',ms(s.outputLatencyMs)],
    ['Consumer errors',s.consumerErrors]]);
}
const timer = setInterval(render,100);
render();
addEventListener('pagehide', () => {clearInterval(timer); audio.dispose();});
