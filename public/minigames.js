// The five repairs as plain logic: no graphics, no sound, so test.mjs can play them.
// The panel is 1.6 wide and 1 tall with 0,0 in the middle. Each game gets, every frame:
//   { x, y, down, pressed, key (E held), digit (1-4 or 0), beats, phase (0-1 through this heartbeat), beatLen (seconds) }
// and returns { active, loud (0-1), bang (0-1), ev: [names for sounds] }. `progress` runs 0 to 1 and is kept if you walk away.
// `hot` is the thing your hand could grab right now, so the panel can light it up.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), near = (a, b, r) => Math.hypot(a.x - b.x, a.y - b.y) < r;
const shuffle = (n, rand) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const closest = (q, list, r) => { let at = -1, best = r; list.forEach((p, i) => { const d = p ? Math.hypot(q.x - p.x, q.y - p.y) : 9; if (d < best) { best = d; at = i; } }); return at; }; // the nearest thing in reach
const quiet = { active: false, loud: 0, bang: 0 };

// Breakers: carry each plug to its matching socket, through two live bars whose gaps move.
// Hold and drag, or click once to pick up and once to put down. A plug stays where you leave it.
export const GAP = .17, BARS = [-.2, .2], REACH = .13;
export function wires(rand) {
  const g = { progress: 0, title: 'Breaker panel', hint: 'Drag each wire to the matching shape, through the gaps in the bars.', t: 0, order: shuffle(5, rand), done: Array(5).fill(false), drag: -1, sticky: false, age: 0, hot: null };
  g.left = i => ({ x: -.62, y: .32 - i * .16 }); g.right = i => ({ x: .62, y: .32 - g.order.indexOf(i) * .16 }); g.home = i => ({ x: -.5, y: g.left(i).y }); g.plug = [0, 1, 2, 3, 4].map(g.home);
  g.gap = k => .2 * Math.sin(g.t * .55 + k * 2.1);
  g.update = (dt, q) => { const ev = []; g.t += dt; g.age += dt;
    if (g.drag < 0) { const i = closest(q, g.plug.map((p, i) => g.done[i] ? null : p), REACH); g.hot = i < 0 ? null : { ...g.plug[i], r: .05 }; if (q.pressed && i >= 0) { g.drag = i; g.age = 0; g.from = { x: q.x, y: q.y }; g.sticky = false; ev.push('grab'); } return { active: false, loud: 0, bang: 0, ev }; }
    const i = g.drag, was = g.plug[i], to = { x: clamp(q.x, -.6, .7), y: q.y };
    for (const k of [0, 1]) { const b = BARS[k], cross = (was.x - b) * (to.x - b) < 0, y = cross ? was.y + (to.y - was.y) * (b - was.x) / (to.x - was.x) : to.y; if ((cross || Math.abs(to.x - b) < .022) && Math.abs(y - g.gap(k)) > GAP) { g.drag = -1; g.plug[i] = { x: b + (was.x < b ? -.085 : .085), y: was.y }; return { active: true, loud: .3, bang: .5, ev: ['spark'] }; } } // it jumps back to the side you came from, not to the start
    g.plug[i] = to; const j = closest(to, [0, 1, 2, 3, 4].map(n => g.done[n] ? null : g.right(n)), REACH); g.hot = j < 0 ? null : { ...g.right(j), r: .06 };
    const letGo = g.sticky ? q.pressed : !q.down; if (!letGo) return { active: true, loud: .18, bang: 0, ev };
    if (!g.sticky && g.age < .3 && near(q, g.from, .05)) { g.sticky = true; return { active: true, loud: .18, bang: 0, ev }; }
    g.drag = -1; if (j < 0) return { active: false, loud: .05, bang: 0, ev: ['drop'] }; if (j !== i) { g.plug[i] = { x: .42, y: g.right(j).y }; return { active: true, loud: .3, bang: .5, ev: ['spark'] }; }
    g.done[i] = true; g.plug[i] = g.right(i); g.progress = g.done.filter(Boolean).length / 5; return { active: true, loud: .22, bang: 0, ev: ['connect'] }; };
  return g;
}

// Burst pipe: turn the wheel clockwise in circles. Too fast squeals. Stop when it shudders or it kicks back.
export const FAST = 8, TURNS = 13;
export function valve(rand) {
  const g = { progress: 0, title: 'Burst pipe', hint: 'Grab the wheel and turn it clockwise. Stop when the red light comes on.', hot: null, angle: 0, speed: 0, last: null, next: 3 + rand() * 2, shudder: 0 };
  g.update = (dt, q) => { g.hot = q.down || Math.hypot(q.x, q.y) > .42 ? null : { x: 0, y: 0, r: .345 }; const ev = [], a = Math.atan2(q.y, q.x), r = Math.hypot(q.x, q.y); let d = 0;
    if (q.key) d = Math.min(4.2, Math.max(0, g.speed) + 6 * dt) * dt;
    else if (q.down && r > .05) { if (g.last !== null) d = -Math.atan2(Math.sin(a - g.last), Math.cos(a - g.last)); g.last = a; } else g.last = null;
    g.speed += (d / dt - g.speed) * (1 - Math.exp(-dt * 10)); const on = q.key || (q.down && g.last !== null), turning = on && Math.abs(g.speed) > .8;
    if (g.shudder > 0) { g.shudder -= dt; if (g.shudder < .75 && turning) { g.shudder = 0; g.next = 3 + rand() * 2.5; g.angle = Math.max(0, g.angle - 4); g.last = null; g.speed = 0; g.progress = g.angle / (TURNS * 2 * Math.PI); return { active: true, loud: .5, bang: .5, ev: ['kick'] }; } if (g.shudder <= 0) g.next = 3 + rand() * 2.5; }
    else { if (turning) g.next -= dt; if (g.next <= 0) { g.shudder = 1.8; ev.push('shudder'); } }
    if (d > 0) g.angle += Math.min(d, 9 * dt); g.progress = clamp(g.angle / (TURNS * 2 * Math.PI));
    const squeal = g.speed > FAST; if (squeal) ev.push('squeal'); return { active: turning, loud: turning ? squeal ? .9 : .22 : 0, bang: 0, ev }; };
  return g;
}

// Oxygen tank: turn the regulator until the needle peaks, then hold it there to seal. Four seals.
export const SPOT = .09;
export function oxygen(rand) {
  const pick = old => { let v; do v = -.8 + rand() * 1.6; while (Math.abs(v - old) < .5); return v; };
  const g = { progress: 0, title: 'Oxygen tank', hint: 'Drag the knob left or right until the needle is in the green, then keep holding.', seal: 0, turn: 0, fill: 0, held: false, wobble: rand() * 9, hot: null }; g.spot = pick(0);
  g.update = (dt, q) => { g.wobble += dt; const ev = [], over = Math.hypot(q.x, q.y + .08) < .34; g.hot = over && !g.held ? { x: 0, y: -.08, r: .25 } : null;
    if (q.pressed && over) { g.held = true; g.from = q.x; g.start = g.turn; ev.push('grab'); } if (!q.down) g.held = false; const was = g.turn;
    if (g.held) g.turn = clamp(g.start + (q.x - g.from) * 1.5, -1, 1); const drift = .035 * Math.sin(g.wobble * 1.7), off = Math.abs(g.turn - g.spot - drift), v = Math.abs(g.turn - was) / dt; g.heat = clamp(1 - off / .9); g.good = off < SPOT; if (g.held && g.turn !== was) ev.push('tick');
    if (g.held && g.good) { g.fill += dt / 2.6; ev.push('hiss'); } else g.fill = Math.max(0, g.fill - dt * .6);
    if (g.fill >= 1) { g.seal++; g.fill = 0; g.held = false; if (g.seal < 4) g.spot = pick(g.turn); ev.push('connect'); }
    g.progress = clamp((g.seal + g.fill) / 4); const rough = v > 3.2; if (rough) ev.push('grind'); return { active: g.held, loud: g.held ? rough ? .8 : .18 : 0, bang: 0, ev }; };
  return g;
}

// Ballast pump: one stroke every second heartbeat, on the beat, so your heart covers the sound. A faster heart means a faster pump.
export const STROKES = 12, LATE = .24;
export function pump() {
  const g = { progress: 0, title: 'Ballast pump', hint: 'Click when the ring closes on the circle, in time with your heartbeat.', hot: null, strokes: 0, spent: -1, flash: 0, good: true, off: 1 };
  g.update = (dt, q) => { const at = (q.beats % 2) + q.phase, off = Math.min(at, 2 - at) * q.beatLen, cycle = Math.floor((q.beats + q.phase + 1) / 2); // counts from the middle between strokes
    g.ring = at === 0 ? 0 : (2 - at) / 2; g.off = off; g.flash = Math.max(0, g.flash - dt * 3);
    if (!q.pressed || g.spent === cycle) return { active: g.flash > .3, loud: g.flash > .3 ? .22 : 0, bang: 0, ev: [] };
    g.spent = cycle; g.flash = 1; g.good = off < LATE; if (g.good) g.progress = clamp(++g.strokes / STROKES);
    return { active: true, loud: .25, bang: g.good ? 0 : .55, ev: [g.good ? 'stroke' : 'miss'] }; };
  return g;
}

// Engine: watch the starting order, repeat it, then push the lever across.
export const BUTTONS = [-.51, -.17, .17, .51].map(x => ({ x, y: .16 })), LEVER = { y: -.26, x: .55 };
export function engine(rand) {
  const g = { progress: 0, title: 'Engine', round: 0, at: 0, t: -.8, lit: -1, mode: 'show', lever: -LEVER.x, held: false, seq: Array.from({ length: 5 }, () => Math.floor(rand() * 4)) }, len = () => 3 + g.round;
  Object.defineProperty(g, 'hint', { get: () => g.mode === 'show' ? 'Watch the order.' : g.mode === 'repeat' ? `Repeat it: ${g.at} of ${len()}. Click, or press 1 to 4.` : 'Hold the lever and push it across. Do not let go.' });
  g.update = (dt, q) => { const ev = []; g.t += dt; let active = false, loud = 0; if (g.mode === 'show') g.hot = null;
    if (g.mode === 'show') { const i = Math.floor(g.t / .55), on = g.t >= 0 && i < len() && g.t % .55 < .38 ? g.seq[i] : -1; if (on >= 0 && on !== g.lit) ev.push('tone' + on); g.lit = on; if (i >= len()) { g.mode = 'repeat'; g.at = 0; g.lit = -1; g.t = 0; } }
    else if (g.mode === 'repeat') { if (g.lit >= 0 && g.t > .22) g.lit = -1; let b = q.digit - 1; g.hot = null; const over = closest(q, BUTTONS, .18); if (over >= 0) g.hot = { ...BUTTONS[over], r: .15 }; if (q.pressed) b = over; // only fresh presses count
      if (b >= 0) { active = true; loud = .3; g.lit = b; g.t = 0; if (b !== g.seq[g.at]) { g.mode = 'show'; g.t = -1.1; g.lit = -1; return { active, loud, bang: .65, ev: ['wrong'] }; } ev.push('tone' + b);
        if (++g.at === len()) { g.round++; g.progress = g.round * .25; ev.push('round'); g.t = -1; g.mode = g.round === 3 ? 'lever' : 'show'; } } }
    else { const h = { x: g.lever, y: LEVER.y }; g.lit = -1; if (!q.down) g.held = false; else if (q.pressed && near(q, h, .16)) g.held = true; else if (g.held && Math.abs(q.y - LEVER.y) > .4) g.held = false; g.hot = g.held ? null : { ...h, r: .09 };
      if (g.held) { g.lever += clamp(q.x - g.lever, -.6 * dt, .6 * dt); active = true; loud = .5; ev.push('lever'); } else g.lever = Math.max(-LEVER.x, g.lever - .4 * dt); g.progress = Math.max(.75, clamp(.75 + .25 * (g.lever + LEVER.x) / (2 * LEVER.x - .02))); }
    return { active, loud, bang: 0, ev }; };
  return g;
}

// Comfort option: no skill needed, just hold the button.
export function simple(title) { const g = { progress: 0, title, hint: 'Hold to repair.' }; g.update = (dt, q) => { if (!q.down) return { ...quiet, ev: [] }; g.progress = clamp(g.progress + dt / 24); return { active: true, loud: .24, bang: 0, ev: ['screw'] }; }; return g; }
export const GAMES = { power: wires, valve, oxygen, pump, engine };
