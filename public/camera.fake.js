// Made-up readings for testing the camera screen (open the game with ?fakecam). Same shape as desktop/camera.js. Uses no camera.
export const fake = true;
export async function startCamera({ onStream, onMetrics, onHint }) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 180; const x = c.getContext('2d'); onStream(c.captureStream(10)); onHint('');
  const ctl = window.__fakecam = { pulse: 72, hold: false, lost: false }; let t = 0;
  const id = setInterval(() => { t += .1; x.fillStyle = '#23302c'; x.fillRect(0, 0, 320, 180); x.fillStyle = '#dfe6df'; x.font = '20px sans-serif'; x.fillText('Test picture, no camera', 40, 95); if (ctl.lost) return;
    const us = Date.now() * 1000; onMetrics({ cardio: { pulseRate: [{ value: ctl.pulse + Math.sin(t) * 2, confidence: 90, stable: true, timestamp: us }] }, breathing: { upperTrace: [{ value: ctl.hold ? .9 : Math.sin(t * 1.6), timestamp: us }] } }); }, 100);
  return () => clearInterval(id);
}
