// Best times and badges, kept on this computer only. Pure logic; main.js saves the result.
export const BADGES = {
  escape: ['Back to the surface', 'Escape the trench'], untouched: ['Not a scratch', 'Escape without one hit to the hull'], silent: ['Silent hands', 'Escape without a single loud mistake'],
  ghost: ['Ghost', 'Escape with two visits or fewer'], steady: ['Steady heart', 'Escape while your pulse stays within 15 of where it rested'], nightmare: ['Nothing left to fear', 'Escape on Nightmare'] };
export const empty = () => ({ dives: 0, escapes: 0, best: {}, badges: [] });
// dive: { won, level, time, hit, slips, visits, rise, easy }. Returns the new records, the badges just earned and whether it is a best time.
export function record(old, d) {
  const r = { ...empty(), ...old, best: { ...old?.best }, badges: [...(old?.badges ?? [])] }, fresh = []; r.dives++; let best = false;
  if (d.won) { r.escapes++; if (!(r.best[d.level] <= d.time)) { r.best[d.level] = d.time; best = true; }
    const got = { escape: true, untouched: !d.hit, silent: !d.slips && !d.easy, ghost: d.visits <= 2, steady: d.rise <= 15, nightmare: d.level === 'nightmare' }; for (const k in got) if (got[k] && !r.badges.includes(k)) { r.badges.push(k); fresh.push(k); } }
  return { records: r, fresh, best };
}
