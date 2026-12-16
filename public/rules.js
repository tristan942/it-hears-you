// The whole game as plain numbers: no graphics, no sound. Every value is per second unless noted.
export const STATIONS = ['power', 'valve', 'oxygen', 'pump', 'engine'];
export const AIR_SECONDS = 420, APPROACH_SECONDS = 7, CALM_NEEDED = 5.5, LUNG_SECONDS = 9;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export const LEVELS = { easy: { air: 540, hearing: .7, hull: 3 }, normal: { air: AIR_SECONDS, hearing: 1, hull: 3 }, nightmare: { air: 330, hearing: 1.35, hull: 2 } };
export function newGame({ noHold = false, level = 'normal' } = {}) {
  const L = LEVELS[level] ?? LEVELS.normal;
  return { level, maxAir: L.air, hearing: L.hearing, t: 0, phase: 'alone', phaseT: 0, air: 1, noise: 0, attention: .12, suspicion: 0, calm: 0, hull: L.hull, hits: 0, lungs: 1, gasping: 0,
    repairs: Object.fromEntries(STATIONS.map(s => [s, 0])), noHold, visits: 0, side: 'front', passed: false, log: [] };
}
export const fixedCount = g => STATIONS.filter(s => g.repairs[s] >= 1).length;
export const canRepair = (g, s) => g.repairs[s] < 1 && (s !== 'engine' || fixedCount(g) === 4);

// input: { station: name|null (only while hands are moving), progress (0-1, from the minigame), loud, bang, hold, late, pulseDelta }. late = how many seconds the webcam needs to notice a held breath (0 for a button). Returns the names of things that just happened.
export function step(g, dt, input) {
  const ev = []; if (g.phase === 'won' || g.phase === 'dead') return ev;
  const enter = p => { g.phase = p; g.phaseT = 0; ev.push(p); g.log.push([+g.t.toFixed(1), p]); };
  g.t += dt; g.phaseT += dt;

  // breath: holding is limited, and running out makes a loud gasp. It never asks for more than LUNG_SECONDS.
  g.gasping = Math.max(0, g.gasping - dt);
  const holding = input.hold && g.gasping === 0;
  g.lungs = clamp(g.lungs + (holding ? -dt / LUNG_SECONDS : dt / 5));
  if (holding && g.lungs === 0) { g.gasping = 2; g.noise = Math.max(g.noise, .55); ev.push('gasp'); }

  const busy = input.station && canRepair(g, input.station) && g.phase !== 'attack';
  if (busy) {
    const r = g.repairs[input.station] = clamp(input.progress ?? 0);
    if (r === 1) { ev.push('fixed:' + input.station); g.log.push([+g.t.toFixed(1), 'fixed ' + input.station]);
      if (input.station === 'engine') { enter('won'); return ev; } }
  }
  const loud = busy ? input.loud ?? .24 : 0;
  g.noise += (loud - g.noise) * (1 - Math.exp(-dt * (loud > g.noise ? 1.6 : 1.1)));
  if (input.bang) g.noise = Math.max(g.noise, input.bang); // a slip is heard at once

  g.air = clamp(g.air - dt / g.maxAir * (1 + .35 * g.hits) * (g.repairs.oxygen >= 1 ? .6 : 1));
  if (g.air === 0) { g.cause = 'air'; enter('dead'); return ev; }

  const ear = g.hearing * (fixedCount(g) === 4 ? 1.3 : 1); // once you can leave, it hunts harder
  const fear = clamp((input.pulseDelta || 0) / 25);
  if (g.phase === 'alone') {
    g.attention = clamp(g.attention + dt * ((.012 + .003 * fixedCount(g) + .055 * g.noise + .04 * fear) * ear - (g.noise < .06 && fear < .15 ? .022 : 0)));
    if (!g.passed && g.attention > .5) { g.passed = true; ev.push('pass'); }
    if (g.attention === 1) { g.visits++; g.side = g.visits === 1 || g.visits % 3 ? 'front' : (g.visits % 2 ? 'left' : 'right'); g.suspicion = 0; g.calm = 0; g.credited = 0; g.still = false; enter('approach'); }
  } else if (g.phase === 'approach') {
    if (g.phaseT >= APPROACH_SECONDS) enter('window');
  } else if (g.phase === 'window') {
    const quiet = !busy && g.noise < .2, still = quiet && (holding || g.noHold), late = input.late || 0;
    if (still && !g.still) { const due = Math.max(0, Math.min(late, g.phaseT) - g.credited); g.credited += due; g.calm += due; } g.still = still; // you were already holding while the camera caught up. Paid once, however often the signal flickers
    const waiting = late && g.phaseT < 2.5 + late; // it cannot know yet, so it does not count against you
    if (g.phaseT > 1.5) g.suspicion = clamp(g.suspicion + dt * (((busy ? .5 : 0) + g.noise * .35 + fear * .06) * ear + (still ? -.12 : waiting ? 0 : .17 * ear)));
    g.calm += dt * (still ? 1 : quiet ? .3 : 0);
    if (g.suspicion === 1) { g.hull--; g.hits++; enter('attack'); }
    else if (g.calm >= CALM_NEEDED) enter('leaving');
  } else if (g.phase === 'attack') {
    if (g.phaseT > 3.2) { if (g.hull <= 0) { g.cause = 'eaten'; enter('dead'); } else { g.attention = .3; g.passed = false; enter('alone'); } }
  } else if (g.phase === 'leaving' && g.phaseT > 4) { g.attention = .1; g.passed = false; enter('alone'); }
  return ev;
}

// Stand-in heartbeat for playing without a camera: rises with danger and hurry, settles slowly.
export function simPulse(p, dt, g, rattled) {
  const danger = { alone: g.attention * 10, approach: 20, window: 26, attack: 48, leaving: 14 }[g.phase] ?? 0;
  const target = 68 + danger + (rattled ? 10 : 0) + (g.air < .25 ? 10 : 0);
  return p + (target - p) * (1 - Math.exp(-dt / (target > p ? 3.5 : 9)));
}
