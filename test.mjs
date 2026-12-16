// node test.mjs : plays whole games with scripted players and checks the rules hold.
import assert from 'node:assert/strict';
import * as R from './public/rules.js';
import { GAMES, simple } from './public/minigames.js';
import { makeBot } from './public/bots.js';
const seeded = (s = 7) => () => (s = s * 16807 % 2147483647) / 2147483647, hand = () => ({ x: 0, y: 0, down: false, pressed: false, key: false, digit: 0, beats: 0, phase: 0, beatLen: 60 / 68 });
const tickBeat = (q, dt, bpm) => { q.beatLen = 60 / bpm; q.phase += dt / q.beatLen; if (q.phase >= 1) { q.phase -= 1; q.beats++; } };
// each minigame alone: a steady hand finishes without a slip, in a fair time, at a calm and at a racing pulse
for (const name in GAMES) for (const seed of [1, 2, 3, 4, 5]) for (const bpm of [62, 120]) { const g = GAMES[name](seeded(seed * 997)), q = hand(), bot = makeBot(name); let t = 0, bangs = 0, loudest = 0; const dt = 1 / 60;
  while (g.progress < 1 && t < 120) { tickBeat(q, dt, bpm); bot(g, q, dt); const r = g.update(dt, q); bangs += r.bang > 0; loudest = Math.max(loudest, r.loud); t += dt; assert(g.progress >= 0 && g.progress <= 1); }
  if (seed === 1) console.log(name.padEnd(7), bpm, t.toFixed(0) + 's', 'slips', bangs, 'loudest', loudest.toFixed(2)); assert.equal(bangs, 0, name + ' slips'); assert(t > 6 && t < 45, name + ' takes ' + t); }
// and each one punishes the obvious mistake
{ const slip = (name, setup, q) => { const g = GAMES[name](seeded()); setup(g); let worst = 0; for (let i = 0; i < 240; i++) { const h = { ...hand(), ...q(i, g) }, r = g.update(1 / 60, h); worst = Math.max(worst, r.bang, r.loud); } assert(worst >= .5, name + ' should be loud'); };
  slip('power', g => {}, (i, g) => ({ ...(i < 2 ? g.plug[0] : { x: -.5 + i * .02, y: .49 }), down: true, pressed: i === 1 })); slip('valve', g => {}, i => ({ x: .3 * Math.cos(-i * .2), y: .3 * Math.sin(-i * .2), down: true }));
  slip('oxygen', g => {}, i => ({ x: i < 2 ? 0 : .3 * Math.sin(i * .5), y: -.08, down: true, pressed: i === 1 })); slip('pump', g => {}, i => ({ phase: .9, beats: 0, pressed: i === 5 })); slip('engine', g => {}, (i, g) => ({ digit: g.mode === 'repeat' ? (g.seq[g.at] + 1) % 4 + 1 : 0 })); }
// a wire can be carried with two clicks, stays where it is put, and a spark does not send it back to the start
{ const g = GAMES.power(seeded()), at = (x, y, o = {}) => g.update(1 / 60, { ...hand(), x, y, ...o }), p = g.plug[0]; at(p.x, p.y, { down: true, pressed: true }); at(p.x, p.y); assert(g.sticky && g.drag === 0); at(-.35, .1); at(-.35, .1, { down: true, pressed: true }); assert(g.drag < 0 && Math.abs(g.plug[0].x + .35) < .01);
  at(-.35, .1, { down: true, pressed: true }); while (Math.abs(g.gap(0)) > .02) at(-.35, .1, { down: true }); at(-.1, g.gap(0), { down: true }); assert.equal(g.drag, 0); let r = at(.3, .49, { down: true }); assert(r.bang > 0 && g.plug[0].x > 0 - .2 && g.plug[0].x < .2, 'it waits between the bars'); }
// walking away keeps your progress
{ const g = GAMES.valve(seeded()), q = hand(), bot = makeBot('valve'); for (let i = 0; i < 300; i++) { bot(g, q, 1 / 60); g.update(1 / 60, q); } const p = g.progress; assert(p > .1); for (let i = 0; i < 600; i++) g.update(1 / 60, hand()); assert(Math.abs(g.progress - p) < .02); }

function play(style, opt, seed = 3) {
  const g = R.newGame(opt); let p = 68, ev = [], working = true, jobs = {}, upset = 0; const dt = 1 / 60, rand = seeded(seed), q = hand();
  while (!['won', 'dead'].includes(g.phase) && g.t < 900) {
    const s = R.STATIONS.find(s => R.canRepair(g, s)), risk = ['approach', 'window', 'attack'].includes(g.phase); tickBeat(q, dt, p);
    if (g.attention > .85) working = false; if (g.attention < .6) working = true;
    const go = style === 'idle' ? null : style === 'reckless' ? s : risk || !working ? null : s; let a = {};
    if (go) { const j = jobs[go] ??= { g: style === 'simple' ? simple(go) : GAMES[go](rand), bot: makeBot(go) }; if (style === 'simple') q.down = true; else j.bot(j.g, q, dt); const r = j.g.update(dt, q); a = { station: r.active || j.g.progress >= 1 ? go : null, progress: j.g.progress, loud: style === 'reckless' ? .9 : r.loud, bang: r.bang }; if (r.bang) upset = 3; }
    const hold = style !== 'noHold' && style !== 'reckless' && g.phase === 'window' && g.phaseT > .5 && g.lungs > .06; upset -= dt;
    p = R.simPulse(p, dt, g, upset > 0 || style === 'reckless'); ev.push(...R.step(g, dt, { ...a, hold, pulseDelta: p - 68 }));
    for (const k of ['air', 'noise', 'attention', 'suspicion', 'lungs']) assert(g[k] >= 0 && g[k] <= 1, k + ' ' + g[k]);
  }
  console.log(style.padEnd(9), g.phase, g.cause || '', Math.round(g.t) + 's', 'visits', g.visits, 'hull', g.hull, 'air', g.air.toFixed(2)); return { g, ev };
}
const careful = play('careful'); assert.equal(careful.g.phase, 'won'); assert(careful.g.visits >= 2, 'the monster must come at least twice'); assert.equal(careful.g.hull, 3);
assert.equal(play('noHold', { noHold: true }).g.phase, 'won');             // winnable without holding your breath
const reck = play('reckless'); assert.equal(reck.g.phase, 'dead'); assert.equal(reck.g.cause, 'eaten');
assert.equal(play('idle').g.phase, 'dead');
assert.equal(play('simple').g.phase, 'won');
{ const g = R.newGame(); assert(!R.canRepair(g, 'engine')); R.step(g, 5, { station: 'engine', progress: 1 }); assert.equal(g.repairs.engine, 0); }
{ const g = R.newGame(); let gasped = false; for (let i = 0; i < 600; i++) gasped ||= R.step(g, 1 / 30, { hold: true }).includes('gasp'); assert(gasped); }
console.log('all rules checks passed');

assert.equal(play('careful', { level: 'easy' }).g.phase, 'won'); assert.equal(play('careful', { level: 'nightmare' }).g.phase, 'won'); assert.equal(play('reckless', { level: 'nightmare' }).g.phase, 'dead');
{ const { record } = await import('./public/records.js'), d = { won: true, level: 'normal', time: 200, hit: 0, slips: 0, visits: 2, rise: 30 }; let r = record({}, d); assert(r.best && r.fresh.includes('silent') && !r.fresh.includes('steady')); r = record(r.records, { ...d, time: 250 }); assert(!r.best && !r.fresh.length && r.records.best.normal === 200 && r.records.escapes === 2); r = record(r.records, { ...d, won: false }); assert.equal(r.records.dives, 3); assert.equal(r.records.escapes, 2); }

// webcam readings, with made-up numbers
import { makeSignals, tuneBreath, BREATH, lateBy } from './public/signals.js';
function feedFor(s, from, secs, { bpm = 70, breathe = true, good = true, perMin = 14 }) { let t = from; for (; t < from + secs; t += .1) s.feed({ cardio: { pulseRate: [{ value: bpm, confidence: good ? 80 : 10, stable: good }] }, breathing: { upperTrace: [{ value: breathe ? Math.sin(t * perMin / 60 * 2 * Math.PI) : .3 + .02 * Math.sin(t * 9), timestamp: t * 1e6 }] } }, t); return t; }
{ const s = makeSignals(); let t = feedFor(s, 100, 10, { good: false }); assert(!s.read(t).ready && s.read(t).progress === 0, 'shaky readings must not count');
  t = feedFor(s, t, 18, {}); assert(!s.read(t).ready); t = feedFor(s, t, 5, {}); let r = s.read(t); assert(r.ready && r.baseline === 70 && !r.holding && !r.lost);
  for (let i = 0; i < 40; i++) { t = feedFor(s, t, .5, { bpm: 95 }); assert(!s.read(t).holding, 'normal breathing is not a held breath'); } assert.equal(s.read(t).pulse, 95); assert.equal(s.read(t).baseline, 70);
  t = feedFor(s, t, 3, { breathe: false }); assert(s.read(t).holding); t = feedFor(s, t, 6, { breathe: false }); assert(s.read(t).holding, 'still held after 9 s'); t = feedFor(s, t, 1.5, {}); assert(!s.read(t).holding, 'breathing again');
  r = s.read(t + 13); assert(r.lost && r.pulse === 70 && !r.holding, 'a lost signal counts as calm'); t = feedFor(s, t + 30, 1, { bpm: 88 }); assert(!s.read(t).lost && s.read(t).pulse === 88, 'it comes back'); }
{ const s = makeSignals(); let t = feedFor(s, 0, 25, { good: false }); assert(!s.read(t).holding); t = feedFor(s, t, 3, { good: false, breathe: false }); assert(s.read(t).holding, 'a held breath counts even with no pulse'); assert(!s.read(t + 4).holding, 'but not once the chest is out of sight'); }
// a made-up person in the guided minute: their trace arrives late, in overlapping packets, drifts, and rests a moment between breaths
{ const STEPS = [[20, ''], [8, '', true], [12, ''], [8, '', true], [12, '']], holds = [[20, 28], [40, 48]];
  const minute = (late, noise, use = 'upperTrace', seed = 3) => { const rand = seeded(seed), chest = t => (holds.some(([a, b]) => t > a && t < b) ? 1 : Math.max(-.6, Math.sin(t * 1.7)) * (1 + t / 100)) + t * .02 + (rand() - .5) * noise, got = [];
    for (let t = late + 1; t < 60; t += .5) { const s = []; for (let u = t - late - .8; u < t - late; u += 1 / 30) s.push({ timestamp: 5e6 + u * 1e6, value: chest(u) }); const still = s.map(p => ({ ...p, value: (rand() - .5) * .01 })); got.push([t, { breathing: use === 'upperTrace' ? { upperTrace: s } : { upperTrace: still, lowerTrace: s } }]); } return got; };
  for (const late of [1, 2.6, 3.5]) { const { breath, score } = tuneBreath(minute(late, .1), STEPS); assert(score > .9, `late ${late}: score ${score}`); assert(Math.abs(breath.lag - late) <= 1.3, `late ${late}: guessed ${breath.lag}`);
    const s = makeSignals(breath), seen = []; for (const [t, m] of minute(late, .1, 'upperTrace', 9)) { s.feed(m, t); seen.push([t, s.read(t).holding]); }
    for (const [a, b] of holds) { const first = seen.find(([t, h]) => h && t > a + 1)?.[0]; assert(first < b + late && Math.abs(first - a - lateBy(breath)) < 2, `late ${late}: noticed at ${first - a}`); assert(seen.some(([t, h]) => !h && t > b && t < b + late + breath.w + 1), 'and notices you breathing again'); } }
  assert.equal(tuneBreath(minute(2.6, .1, 'lowerTrace'), STEPS).breath.use, 'lowerTrace', 'a belly breather gets the belly trace');
  const bad = tuneBreath(minute(2.6, 12), STEPS); assert(bad.score < .75, `noise must not pass as a good tuning: ${bad.score}`); }
// the window, for someone the camera notices late: they hold as soon as it looks in and stay hidden; someone who never holds is found
{ const look = holdsBreath => { const g = R.newGame(seeded(4)); g.phase = 'window'; g.phaseT = 0; g.suspicion = 0; g.calm = 0; g.credited = 0; const late = lateBy(BREATH); let t = 0; while (g.phase === 'window' && t < 30) { t += .1; R.step(g, .1, { hold: holdsBreath && t > .7 + late, late, pulseDelta: 0 }); } return { phase: g.phase, t, seen: g.suspicion }; };
  const held = look(true), breathed = look(false); assert.equal(held.phase, 'leaving'); assert(held.t < 9, `a real hold must stay short: ${held.t}`); assert.equal(breathed.phase, 'attack'); console.log(`late camera: hidden after ${held.t.toFixed(1)}s held, found after ${breathed.t.toFixed(1)}s breathing`); }
// from a real run: 70, then 36 for 12 seconds, then 73. And a hold "seen" for an instant as it arrives must not use up the waiting time
{ const s = makeSignals(); let t = feedFor(s, 0, 25, { bpm: 70 }); t = feedFor(s, t, 11, { bpm: 36 }); assert(Math.abs(s.read(t).pulse - 70) < 4 && !s.read(t).steady, 'half the true rate is a misreading'); t = feedFor(s, t, 3, { bpm: 73 }); assert(Math.abs(s.read(t).pulse - 73) < 4 && s.read(t).steady);
  for (let b = 74; b < 120; b += 2) t = feedFor(s, t, 1, { bpm: b }); assert(s.read(t).pulse > 110, 'a climbing heart is believed'); t = feedFor(s, t, 25, { bpm: 60 }); assert(Math.abs(s.read(t).pulse - 60) < 4, 'and so is a change that lasts');
  const g = R.newGame(); g.phase = 'window'; g.credited = 0; const late = lateBy(BREATH); for (let t = 0; g.phase === 'window' && t < 30; t += .1) R.step(g, .1, { hold: t < .3 || t > .7 + late, late, pulseDelta: 0 }); assert.equal(g.phase, 'leaving', 'a false start must not get you caught'); }
// a wrong first reading must not lock out the right ones
{ const s = makeSignals(); let t = feedFor(s, 0, 3, { bpm: 36 }); t = feedFor(s, t, 1, { bpm: 72 }); assert(s.read(t).pulse === 72 && s.read(t).steady); t = feedFor(s, t, 22, { bpm: 72 }); assert(s.read(t).ready && s.read(t).baseline === 72, 'and the resting pulse comes out right'); }
console.log('webcam signal checks passed');

// the creature learns what raises your pulse, and only from real readings
import { makeDirector, SCARES } from './public/director.js';
{ const run = live => { const d = makeDirector(seeded(11)), count = {}, hurts = { dark: 14, ram: 5 }; let t = 0, learned = 0; for (; t < 5; t += .1) d.feed(t, live ? 70 : null);
    for (let n = 0; n < 60; n++) { const s = d.next(); if (n < 4) assert(!count[s.kind], 'every scare is tried once first'); count[s.kind] = (count[s.kind] ?? 0) + 1; learned += s.learned; const t0 = t; d.begin(s.kind, t); for (; t < t0 + 20; t += .1) d.feed(t, live ? 70 + (t - t0 > 3.5 && t - t0 < 15 ? hurts[s.kind] ?? 0 : 0) : null); } return { d, count, learned }; };
  const real = run(true); assert.equal(real.d.ranked()[0].kind, 'dark'); assert(Math.abs(real.d.ranked()[0].rise - 14) < 1); assert(real.count.dark > real.count.breath && real.count.dark > real.count.face, 'it prefers what works');
  const none = run(false); assert.equal(none.d.ranked().length, 0); assert.equal(none.learned, 0); assert.equal(Object.keys(none.count).length, Object.keys(SCARES).length); }
console.log('scare learning checks passed');
