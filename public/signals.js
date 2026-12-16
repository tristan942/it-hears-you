// Turns the webcam kit's raw readings into what the game needs: a steady pulse, your own resting pulse, and whether you are holding your breath.
// No camera and no kit in here, so test.mjs can check it with made-up readings. Times are in seconds.
const BASELINE_SECONDS = 20, LOST_AFTER = 12, MIN_CONFIDENCE = 40, JUMP = .2, BELIEVE_AFTER = 15;
const median = a => [...a].sort((x, y) => x - y)[a.length >> 1];
const secs = t => Number(t?.toNumber ? t.toNumber() : t) / 1e6; // the kit counts in microseconds, sometimes as a Long
// How breath holds are spotted: in which trace (chest or belly), how many seconds must be still, how still compared with a normal breath,
// and how late the kit's trace is (other makers measured 2.3 to 3 s). tuneBreath() finds these for one person; this is the starting guess.
export const BREATH = { use: 'upperTrace', w: 2, still: .2, lag: 2.6 };
export const lateBy = b => b.w + b.lag;

function makeTrace() {
  let pts = [], seen = -1e9, depth = 0; const range = (from, to) => { let lo = 1e9, hi = -1e9, n = 0; for (const [t, v] of pts) if (t >= from && t < to) { n++; if (v < lo) lo = v; if (v > hi) hi = v; } return n > 8 ? hi - lo : null; };
  return {
    feed(samples, now) { const add = (samples ?? []).map(c => [secs(c.timestamp), c.value]).filter(c => Number.isFinite(c[1])); if (!add.length) return; seen = now;
      const first = add[0][0]; pts = pts.filter(p => p[0] < first).concat(add); // packets can overlap: the newer version wins
      const end = pts.at(-1)[0]; pts = pts.filter(p => end - p[0] < 20);
      // how far you normally move: the middle of the last few 5-second stretches, so one big movement or one held breath does not skew it
      if (end - pts[0][0] > 10) { const r = [0, 1, 2, 3].map(k => range(end - k * 5 - 5, end - k * 5 + .001)).filter(x => x !== null); if (r.length) depth = median(r); } },
    // 0 = not moving at all, about 1 = a full breath, null = cannot tell
    motion(w, now) { const end = pts.at(-1)?.[0]; if (!depth || now - seen > 3) return null; const r = range(end - w, end + .001); return r === null ? null : r / depth; },
    get pts() { return pts; }, get depth() { return depth; }, fresh: now => now - seen < 3 };
}

export function makeSignals(breath = BREATH) {
  let rest = [], restTime = 0, baseline = 0, pulse = 0, seen = -1e9, odd = null, heard = -1e9, held = false; const trace = { upperTrace: makeTrace(), lowerTrace: makeTrace() };
  return {
    get breath() { return breath; }, set breath(b) { breath = b; },
    feed(m, now) {
      for (const p of m.cardio?.pulseRate ?? []) {
        if (!p.stable || !(p.confidence >= MIN_CONFIDENCE) || !(p.value > 35 && p.value < 200)) continue;
        // the kit averages about 12 seconds, so a real pulse cannot leap. A leap is a misreading (often half the true rate) unless it lasts.
        // Not while finding the resting pulse: a wrong first reading must not lock out the right ones, and the median copes
        const back = now - heard > LOST_AFTER; heard = now; // first reading after a real gap: nothing to compare it with
        const near = v => v && Math.abs(p.value - v) <= v * JUMP;
        if (baseline && !back && !near(pulse) && !near(baseline)) { odd ??= now; if (now - odd < BELIEVE_AFTER) continue; } odd = null;
        if (!baseline) { rest.push(p.value); restTime += Math.min(1.5, Math.max(0, now - seen)); if (restTime >= BASELINE_SECONDS && rest.length >= 5) baseline = median(rest); }
        pulse = p.value; seen = now;
      }
      for (const k in trace) trace[k].feed(m.breathing?.[k], now);
    },
    read(now) {
      const lost = now - seen > LOST_AFTER, t = trace[breath.use], motion = t.motion(breath.w, now); held = motion !== null && motion < breath.still + (held ? .06 : 0); // a little slack once held, so it does not flicker
      return { ready: !!baseline, progress: Math.min(1, restTime / BASELINE_SECONDS), lost, baseline, trace: t.pts, depth: t.depth,
        holding: held, steady: now - seen < 4, // steady: the pulse is being read right now, not remembered
        sees: !!t.depth && t.fresh(now), late: lateBy(breath), // sees: the chest is in view, so a hold can be noticed at all
        pulse: lost && baseline ? baseline : pulse }; // a lost signal counts as calm: bad light must never get you eaten
    } };
}

// Finds the settings that best tell your held breaths from your normal ones. got = [[second, metrics]...] from the guided minute, steps = [[seconds, words, hold?]...].
// Returns { breath, score } where score is 1 for perfect and .5 for guessing.
export function tuneBreath(got, steps) {
  const holds = []; let t0 = 0; for (const [len, , hold] of steps) { if (hold) holds.push([t0, t0 + len]); t0 += len; }
  let best = { breath: BREATH, score: 0, rank: -1 };
  for (const use of ['upperTrace', 'lowerTrace']) { const trace = makeTrace(), rows = []; // one pass per trace, measured every quarter second
    for (const [t, m] of got) { trace.feed(m.breathing?.[use], t); if (t > 12 && t - (rows.at(-1)?.t ?? 0) >= .25) rows.push({ t, m: [1.2, 1.6, 2, 2.5].map(w => [w, trace.motion(w, t)]) }); }
    for (const [wi, w] of [1.2, 1.6, 2, 2.5].entries()) for (let lag = 0; lag <= 4.5; lag += .25) { const held = [], free = [];
      for (const r of rows) { const v = r.m[wi][1]; if (v === null) continue; const s = r.t - lag; // leave out the moments around each start and stop, when either answer is fair
        if (holds.some(([a, b]) => s > a + 1 + w && s < b)) held.push(v); else if (!holds.some(([a, b]) => s > a && s < b + w + .5)) free.push(v); }
      if (held.length < 6 || free.length < 20) continue;
      for (let still = .08; still < .72; still += .04) { const score = (held.filter(v => v < still).length / held.length + free.filter(v => v >= still).length / free.length) / 2, rank = score - .02 * w - .05 * Math.abs(still - .25) - .004 * Math.abs(lag - 2.5); // close calls go to the quicker, more ordinary setting
        if (rank > best.rank) best = { breath: { use, w, still: +still.toFixed(2), lag }, score, rank }; } } }
  return { breath: best.breath, score: best.score };
}
