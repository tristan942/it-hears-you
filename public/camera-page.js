// Runs in its own hidden window, so drawing the game never slows the camera down. Sends plain numbers to the game page.
import { startCamera } from '/build/camera.js';
const ch = new BroadcastChannel('heart'), num = t => Number(t?.toNumber ? t.toNumber() : t), send = (kind, value) => ch.postMessage({ kind, value });
let stop = null, stream = null, looking = false, wanted = false, over = false, tries = 0, since = 0, hide = true; // hide: blur the picture here, so a clear one never leaves this window
const list = a => (a ?? []).map(m => ({ value: m.value, confidence: m.confidence, stable: m.stable, timestamp: num(m.timestamp) }));
async function look() { // small pictures for the camera screen, only while it is open
  if (looking || !stream) return; looking = true; const grab = new ImageCapture(stream.getVideoTracks()[0]), c = new OffscreenCanvas(320, 180), x = c.getContext('2d'), tiny = new OffscreenCanvas(16, 9), y = tiny.getContext('2d'); x.imageSmoothingQuality = y.imageSmoothingQuality = 'high';
  while (looking && stream) { try { const b = await grab.grabFrame(), h = b.width * 9 / 16; x.drawImage(b, 0, (b.height - h) / 2, b.width, h, 0, 0, 320, 180); b.close(); const hidden = hide; if (hidden) { y.drawImage(c, 0, 0, 16, 9); x.drawImage(tiny, 0, 0, 320, 180); } send('picture', { blob: await c.convertToBlob({ type: 'image/jpeg', quality: .7 }), hidden }); } catch {} await new Promise(r => setTimeout(r, 140)); } looking = false; }
ch.onmessage = async ({ data }) => { if (data.ask === 'look') { hide = data.hide !== false; wanted = true; look(); } if (data.ask === 'look away') wanted = looking = false;
  if (data.ask === 'stop') { over = true; await close(); send('stopped'); } };
const pause = ms => new Promise(r => setTimeout(r, ms));
async function close() { looking = false; stream = null; const s = stop; stop = null; try { await Promise.race([s?.(), pause(4000)]); } catch (e) { console.error(e); } }
const begin = () => startCamera({ key, onStream: s => { stream = s; }, onHint: (text, why) => send('hint', { text, why }), onError: lost,
  onMetrics: m => send('metrics', { cardio: { pulseRate: list(m.cardio?.pulseRate) }, breathing: { upperTrace: list(m.breathing?.upperTrace), lowerTrace: list(m.breathing?.lowerTrace), rate: list(m.breathing?.rate) } }) });
// a hiccup: start again quietly, up to three times in a row, before telling the player the camera is off
async function lost(e) {
  if (!stop || over) return over || send('error', e.message); if (performance.now() - since > 60000) tries = 0;
  await close(); if (over) return; if (!e.again) return send('error', e.message);
  while (tries++ < 3) { send('hint', { text: 'The camera hiccupped. Reconnecting…', why: 'reconnecting' }); await pause(700 * tries); if (over) return;
    try { const s = await begin(); if (over) return s(); stop = s; since = performance.now(); if (wanted) look(); return; } catch (x) { e = { message: x?.message || String(x) }; } }
  send('error', e.message); }
const key = await desktop.key();
try { stop = await begin(); since = performance.now(); send('started'); } catch (e) { send('failed', e?.message || String(e)); }
