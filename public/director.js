// Learns which scares raise your real pulse, then prefers them. Lives in memory only: closing the game forgets it.
// Times are in seconds. feed() gets null whenever there is no trustworthy live reading, and then nothing is learned.
export const SCARES = { ram: 'the banging on the hull', dark: 'the dark', breath: 'the breathing behind you', face: 'the eye at the window' };
export const HIT = 'being attacked'; // measured like a scare, but never chosen as one
const SETTLE = 4, LISTEN = 14, ENOUGH = 9; // the kit averages about 12 seconds, so a jump shows up late: seconds 4 to 14 after a scare are compared with the 4 before it
export const FELT = 3; // beats a minute. Less than this is ordinary wobble
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;

export function makeDirector(rand = Math.random) {
  const got = {}, tried = new Set(); let past = [], open = null, last = '';
  const close = t => { if (open && t - open.t >= ENOUGH && open.after.length) (got[open.kind] ??= []).push(mean(open.after) - open.before); open = null; };
  const ranked = () => Object.entries(got).map(([kind, a]) => ({ kind, rise: mean(a), times: a.length })).sort((a, b) => b.rise - a.rise);
  return {
    ranked,
    feed(t, pulse) { if (pulse == null) { past = []; open = null; return; } past.push([t, pulse]); past = past.filter(p => t - p[0] < 4); if (!open) return; if (t - open.t > LISTEN) close(t); else if (t - open.t > SETTLE) open.after.push(pulse); },
    begin(kind, t) { close(t); tried.add(kind); last = kind; const now = past.filter(p => t - p[0] < 4); if (now.length) open = { kind, t, before: mean(now.map(p => p[1])), after: [] }; },
    stop(t) { close(t); }, // something else took over, so later beats belong to that
    // every scare once, then mostly the one that works best on you; never the same twice running
    next() { const all = Object.keys(SCARES).filter(k => k !== last), fresh = all.filter(k => !tried.has(k)), pool = fresh.length ? fresh : all, best = fresh.length ? null : ranked().find(r => r.kind !== last && r.kind in SCARES && r.rise >= FELT);
      return best && rand() < .75 ? { kind: best.kind, learned: true } : { kind: pool[Math.floor(rand() * pool.length)], learned: false }; } };
}
