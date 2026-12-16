// Plays the recordings in /sounds (made by tools/sounds.py, sources in /sounds/CREDITS.txt). Each kind has a few takes, picked at random
// and slightly re-pitched, so nothing sounds the same twice. Only the sparks, starter tones and alarm beep are still made here.
const TAKES = { moan: 4, growl: 5, roar: 4, tick: 4, behind: 2, scrape: 4, creak: 4, slam: 3, boom: 1, crack: 2, shatter: 1, water: 1, clank: 5, ratchet: 5, switch: 1, switchoff: 1, klaxon: 1, heart: 1, breathin: 1, breathout: 1, drip: 4 }, BEDS = ['rumble', 'room', 'steam', 'engine'];
export function makeAudio() {
  const A = new AudioContext(), now = () => A.currentTime, rnd = (a, b) => a + Math.random() * (b - a);
  const master = A.createGain(), comp = A.createDynamicsCompressor(), muffle = A.createBiquadFilter(), verb = A.createConvolver(), wet = A.createGain(), world = A.createGain(), body = A.createGain();
  muffle.type = 'lowpass'; muffle.frequency.value = 18000; wet.gain.value = .5; comp.threshold.value = -14; comp.ratio.value = 14; comp.attack.value = .002; comp.release.value = .18;
  world.connect(muffle); world.connect(verb); verb.connect(wet); wet.connect(muffle); muffle.connect(master); body.connect(master); master.connect(comp); comp.connect(A.destination);
  { const n = A.sampleRate * 2.6, b = A.createBuffer(2, n, A.sampleRate);                       // the ring of a steel room
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / A.sampleRate; l += ((Math.random() * 2 - 1) - l) * (.5 * Math.exp(-t * 1.6) + .05); d[i] = l * Math.exp(-t * 2.4); } }
    verb.buffer = b; }
  const noiseBuf = A.createBuffer(1, A.sampleRate * 4, A.sampleRate); { const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }

  const env = (peak, a, d, at = now(), hold = 0) => { const g = A.createGain(); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(peak, at + a); g.gain.setValueAtTime(peak, at + a + hold); g.gain.exponentialRampToValueAtTime(.0001, at + a + hold + d); return g; };
  const pan = (p, to = world) => { const n = A.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, p)); n.connect(to); return n; };
  const noise = (dur, at = now()) => { const s = A.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(at, rnd(0, 3)); s.stop(at + dur); return s; };
  const osc = (type, f, dur, at = now()) => { const o = A.createOscillator(); o.type = type; o.frequency.value = f; o.start(at); if (dur) o.stop(at + dur); return o; };
  const bp = (f, q, type = 'bandpass') => { const b = A.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const chain = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[0]; };

  const buf = {}, last = {}, fetched = async n => { buf[n] = await A.decodeAudioData(await (await fetch(`/sounds/${n}.ogg`)).arrayBuffer()); return n; };
  // one(kind, volume): p = left/right, rate = pitch and speed, at = seconds from now, to = world (echoes, muffled when you hold your breath) or body (inside your head)
  function one(kind, v, { p = 0, rate = 1, at = 0, to = world } = {}) {
    const n = TAKES[kind]; let i = 1 + Math.floor(Math.random() * n); if (n > 1 && i === last[kind]) i = i % n + 1; last[kind] = i; const b = buf[kind + i]; if (!b) return;
    const s = A.createBufferSource(), g = A.createGain(); s.buffer = b; s.playbackRate.value = rate * rnd(.94, 1.06); g.gain.value = v; chain(s, g, pan(p, to)); s.start(now() + at); }
  const bed = v => { const g = A.createGain(); g.gain.value = v; g.connect(world); return g; }, beds = { rumble: bed(.55), room: bed(.1), steam: bed(0), engine: bed(0) };
  const loaded = Promise.all([...BEDS, ...Object.entries(TAKES).flatMap(([k, n]) => Array.from({ length: n }, (_, i) => k + (i + 1)))].map(n => fetched(n).then(n => { if (!beds[n]) return; const s = A.createBufferSource(); s.buffer = buf[n]; s.loop = true; s.connect(beds[n]); s.start(); }, e => console.error('sound', n, e))));
  const hum = bed(0); chain(osc('sawtooth', 60), bp(180, 2), hum);
  const dread = A.createGain(); dread.gain.value = 0; dread.connect(world);
  for (const f of [233, 247, 466.5, 493, 739, 784]) { const o = osc('sawtooth', f), l = osc('sine', rnd(.07, .3)), lg = A.createGain(); lg.gain.value = f * .012; l.connect(lg); lg.connect(o.frequency); const g = A.createGain(); g.gain.value = .03; chain(o, bp(f * 1.5, .7, 'lowpass'), g, dread); }

  const S = {
    ctx: A, out: master, loaded, setVolume: v => master.gain.setTargetAtTime(v, now(), .05), resume: () => A.resume(), suspend: () => A.suspend(),
    levels({ leak, power, dread: d, hold, engine: e }) { const t = now();
      beds.steam.gain.setTargetAtTime(leak * .16, t, .2); hum.gain.setTargetAtTime(power ? .035 : 0, t, .4); dread.gain.setTargetAtTime(d * d * .6, t, .5); beds.engine.gain.setTargetAtTime(e * 1.1, t, .5); beds.rumble.gain.setTargetAtTime(.55 + .5 * d, t, .8);
      muffle.frequency.setTargetAtTime(hold ? 420 : 18000, t, hold ? .25 : .08); },
    heart(v) { one('heart', v * 1.9, { to: body }); },
    drip() { one('drip', rnd(.15, .35), { p: rnd(-.8, .8) }); },
    creak(v = .25, p = rnd(-.8, .8)) { one('creak', v * 2.2, { p, rate: rnd(.8, 1.1) }); },
    clank(v = .2, p = 0) { one('clank', v * 2, { p }); },
    ratchet(v = .06, p = 0) { one('ratchet', v * 5, { p }); },
    boom(v = .5) { one('boom', v * 1.5, { to: body }); },
    alarm() { const t = now(), o = osc('square', 392, .5, t); o.frequency.setValueAtTime(311, t + .22); chain(o, bp(900, 1.2), env(.05, .01, .12, t, .3), world); },
    klaxon() { one('klaxon', .5, { rate: .85 }); },
    flood() { one('shatter', 1.6); one('water', 1.5); const t = now(), f = bp(700, .4, 'lowpass'); f.frequency.linearRampToValueAtTime(2600, t + .4); f.frequency.linearRampToValueAtTime(220, t + 1.4); chain(noise(2.6, t), f, env(.5, .05, 1.2, t, .7), world); },
    spark() { const t = now(); for (let k = 0, at = t; k < 9; k++, at += rnd(.008, .05)) chain(noise(.03, at), bp(rnd(3500, 8000), .8, 'highpass'), env(rnd(.25, .7), .001, rnd(.008, .03), at), world); const o = osc('sawtooth', 118, .3, t); chain(o, bp(900, 2), env(.35, .002, .26, t), world); one('switchoff', .4, { rate: 1.3 }); },
    tone(i) { const t = now(); for (const [m, v] of [[1, .16], [2, .05]]) chain(osc('triangle', [196, 247, 294, 370][i] * m, .5, t), env(v, .01, .38, t), world); },
    switchOn() { one('switch', .9); }, switchOff() { one('switchoff', 1); },
    scrape(p = 0, v = .5) { one('scrape', v * 1.5, { p, rate: rnd(.8, 1.05) }); },
    clicks(p = 0, v = .22) { let t = 0; const n = 5 + Math.floor(Math.random() * 12); for (let i = 0; i < n; i++) { one('tick', v * 2.6, { p, at: t }); t += .22 * Math.pow(.86, i) + .018; } },
    growl(p = 0, v = .5, d = 3) { one('growl', v * 2, { p, rate: d < 2.5 ? 1.15 : .95 }); },
    moan() { one('moan', rnd(.5, .8), { p: rnd(-.8, .8) }); },
    screech(v = .8) { one('roar', v * 1.9, { rate: 1.05 }); },
    slam(v = 1) { one('slam', v * 1.5); },
    crack() { one('crack', 1.4, { p: rnd(-.4, .4) }); one('crack', .7, { p: rnd(-.6, .6), at: rnd(.3, .7) }); },
    gasp() { one('breathin', 1, { to: body, rate: 1.25 }); one('breathout', .6, { to: body, at: .8, rate: 1.1 }); },
    hiss() { if (!buf.steam) return; const s = A.createBufferSource(), t = now(); s.buffer = buf.steam; s.playbackRate.value = rnd(.9, 1.2); chain(s, env(.35, .08, .35, t, .1), world); s.start(t, rnd(0, 4), .7); },
    behind(p = 0) { one('behind', 1.2, { p }); },
    breath(out) { one(out ? 'breathout' : 'breathin', .22, { to: body }); },
  };
  return S;
}
