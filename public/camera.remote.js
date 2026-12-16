// The game's side of the camera window (camera-page.js).
export async function startCamera({ onMetrics, onHint, onError, onPicture }) {
  const ch = new BroadcastChannel('heart'); let quiet; const closed = new Promise(r => { quiet = r; });
  const started = new Promise((ok, no) => { const late = setTimeout(() => no(new Error('it took too long')), 60000);
    ch.onmessage = ({ data: { kind, value } }) => { if (kind === 'metrics') onMetrics(value); if (kind === 'hint') onHint(value.text, value.why); if (kind === 'picture') onPicture(value); if (kind === 'error') onError(value); if (kind === 'stopped') quiet(); if (kind === 'started') { clearTimeout(late); ok(); } if (kind === 'failed') { clearTimeout(late); no(new Error(value)); } }; });
  const stop = async () => { ch.postMessage({ ask: 'stop' }); await Promise.race([closed, new Promise(r => setTimeout(r, 5000))]); desktop.camera(false); ch.close(); };
  stop.look = (on, hide) => ch.postMessage({ ask: on ? 'look' : 'look away', hide });
  desktop.camera(true); try { await started; } catch (e) { desktop.camera(false); ch.close(); throw e; } return stop;
}
