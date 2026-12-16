// Scripted hands that play the minigames, for test.mjs and for ?debug. They move the cursor the way a person could.
import * as M from './minigames.js';
const go = (q, x, y, v, dt) => { const d = Math.hypot(x - q.x, y - q.y), k = d ? Math.min(1, v * dt / d) : 0; q.x += (x - q.x) * k; q.y += (y - q.y) * k; return d < .015; };
export function makeBot(name) {
  let s = 0, wait = 0, ang = 0, down = false;
  return (g, q, dt) => { const was = down; q.digit = 0; q.key = false; wait -= dt;
    if (name === 'power') { const i = g.done.indexOf(false); if (i < 0) return; if (g.drag < 0) { down = false; s = 0; const L = g.plug[i]; if (go(q, L.x, L.y, 1.2, dt) && wait < 0) { down = true; wait = .2; } }
      else { const R = g.right(i), stops = [[-.3, 0], [-.1, 0], [.1, 1], [.3, 1]]; if (s < 4) { const [x, k] = stops[s], to = g.gap(k); if (s % 2) { if (go(q, x, to, .9, dt)) s++; } else { go(q, x, to, .9, dt); if (Math.abs(q.x - x) < .02 && Math.abs(q.y - to) < .04) s++; } } else if (go(q, R.x, R.y, .9, dt)) down = false; } }
    if (name === 'valve') { down = g.shudder <= 0; if (down) ang -= 5 * dt; q.x = .3 * Math.cos(ang); q.y = .3 * Math.sin(ang); }
    if (name === 'oxygen') { if (!g.held) { down = false; if (go(q, 0, -.08, 1.2, dt) && !was) down = true; } else { down = true; go(q, g.from + (g.spot - g.start) / 1.5, -.08, .5, dt); } }
    if (name === 'pump') { down = q.beats % 2 === 0 && q.phase * q.beatLen < .1; }
    if (name === 'engine') { down = false; if (g.mode === 'repeat' && wait < 0) { q.digit = g.seq[g.at] + 1; wait = .45; } if (g.mode === 'lever') { if (!g.held && !was) { if (go(q, g.lever, M.LEVER.y, 1.2, dt)) down = true; } else { down = true; go(q, .6, M.LEVER.y, .5, dt); } } }
    q.down = down; q.pressed = down && !was; };
}
