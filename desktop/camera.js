// The only file that touches Presage's kit in the page. `npm run app` bundles it to public/build/camera.js.
import { SmartSpectraSDK, ValidationCode, breathingMetrics, cardioMetrics } from '@smartspectra/node-sdk/renderer';
import { decodeMetrics } from '@smartspectra/node-sdk/messages';

// The kit needs 25 pictures a second. Left alone it asks for 1280x720, where many webcams slow down, so we measure and step down.
const TOO_SLOW = 14; // the kit's kSustainedLowFrameRate: it ended the session and asks apps not to restart without the person
// what to say in two words while playing, by validation code
const WHY = { 1: 'no face found', 2: 'two faces', 3: 'face off to the side', 5: 'too dark', 6: 'too bright', 7: 'chest not in view', 11: 'camera too slow, add light', 12: 'too much movement', 13: 'too close', 14: 'too far away', 15: 'face too high', 16: 'face too low', 17: 'face turned away' };
const NEED = 25, SIZES = [[1280, 720], [960, 540], [640, 480]], wait = ms => new Promise(r => setTimeout(r, ms));
async function speed(track) { // pictures a second the camera really sends, after a moment to settle
  const copy = track.clone(), reader = new MediaStreamTrackProcessor({ track: copy }).readable.getReader(); let first = 0, last = 0, n = 0; const t0 = performance.now(), stop = setTimeout(() => reader.cancel().catch(() => {}), 4000);
  try { for (;;) { const { value, done } = await reader.read(); if (done) break; value.close(); const t = performance.now(); if (t - t0 < 700) continue; if (!n++) first = t; last = t; if (t - t0 > 2200) break; } } finally { clearTimeout(stop); reader.cancel().catch(() => {}); copy.stop(); }
  return n > 2 ? (n - 1) / (last - first) * 1000 : 0;
}
const automatic = track => { const m = track.getCapabilities?.() ?? {}, a = []; for (const k of ['exposureMode', 'whiteBalanceMode', 'focusMode']) if (m[k]?.includes('continuous')) a.push({ [k]: 'continuous' }); return a.length ? track.applyConstraints({ advanced: a }).catch(() => {}) : null; };
// dim rooms make webcams slow down; a shorter exposure brings the speed back
async function speedUp(track, fps) { const c = track.getCapabilities?.() ?? {}; if (fps >= NEED - 1 || !c.exposureMode?.includes('manual') || !c.exposureTime) return fps;
  await track.applyConstraints({ advanced: [{ exposureMode: 'manual', exposureTime: Math.min(c.exposureTime.max, Math.max(c.exposureTime.min, 312)) }] }).catch(() => {}); const again = await speed(track); if (again > fps + 2) return again; await automatic(track); return fps; }
async function openCamera(onHint) {
  let best = null;
  for (const [w, h] of SIZES) { let s; onHint('Checking how fast your camera is…');
    try { s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: 30 }, facingMode: 'user' } }); } catch (e) { if (best) break; throw e; }
    const track = s.getVideoTracks()[0], c = track.getCapabilities?.() ?? {}; await automatic(track); const first = await speed(track), fps = await speedUp(track, first); console.info(`camera try ${w}x${h}: ${first.toFixed(1)} then ${fps.toFixed(1)}, light control ${c.exposureMode?.join('/') ?? 'none'}, up to ${c.frameRate?.max ?? '?'}`);
    if (!best || fps > best.fps + 1) { const old = best; best = { s, track, fps }; if (old) { old.s.getTracks().forEach(t => t.stop()); } } else s.getTracks().forEach(t => t.stop());
    if (best.fps >= NEED - 1) break; await wait(150); }
  const { width, height } = best.track.getSettings(); console.info(`camera using ${width}x${height} at ${best.fps.toFixed(1)} a second`); return best;
}

export async function startCamera({ key, onStream, onMetrics, onHint, onError }) {
  const cam = await openCamera(onHint), advice = () => cam.fps < NEED - 1 ? `Your camera sends ${Math.round(cam.fps)} pictures a second and needs 25. Put a lamp in front of you, or plug it straight into the computer. ` : '', slow = advice(); let checking = false;
  const recheck = async () => { if (checking) return; checking = true; cam.fps = await speedUp(cam.track, Math.min(NEED - 2, await speed(cam.track))).catch(() => cam.fps); console.info(`camera recheck ${cam.fps.toFixed(1)}`); onHint(advice() || `Your camera is fast enough (${Math.round(cam.fps)} a second), but the computer is busy. Set Graphics to Fast in Settings and close other programs.`); setTimeout(() => { checking = false; }, 5000); };
  const release = async () => { await automatic(cam.track); cam.s.getTracks().forEach(t => t.stop()); }; onStream(cam.s); onHint(slow);
  const sdk = new SmartSpectraSDK({ apiKey: key, requestedMetrics: [...breathingMetrics, ...cardioMetrics], enableTelemetry: false });
  sdk.useMediaStream(cam.s);
  sdk.on('validationStatus', (code, ts, hint) => { if (code === ValidationCode.kFrameRateTooLow) { onHint('The camera is too slow. Add light in front of you.', WHY[code]); recheck(); } else if (!checking || !code) onHint(code ? advice() + hint : '', WHY[code]); });
  sdk.on('metrics', buf => onMetrics(decodeMetrics(buf)));
  let over = false; const fail = e => { if (over) return; over = true; console.info(`camera stopped: ${e.code} ${e.message}`); onError(e); };
  // again: a hiccup that is worth reconnecting after by itself
  sdk.on('error', (code, message, retryable) => fail({ code, message: code === TOO_SLOW ? 'it got too slow, usually because the room is dim' : code === 4 ? 'the Presage account is out of credits' : message, again: !!retryable && code !== TOO_SLOW && code !== 4 }));
  cam.track.addEventListener('ended', () => fail({ code: 'unplugged', message: 'the webcam disconnected', again: true }));
  try { await sdk.start(); } catch (e) { sdk.destroy(); await release(); throw e; }
  return async () => { over = true; try { await sdk.stop(); } finally { sdk.destroy(); await release(); } };
}
