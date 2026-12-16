# Cuts, slows, layers and levels the free recordings listed in public/sounds/CREDITS.txt into the game's sounds.
# python tools/sounds.py <folder of downloads>   needs numpy, scipy, soundfile. Only needed to change the sounds.
import sys, os, glob
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfiltfilt, resample_poly
SRC, OUT, SR = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public', 'sounds'), 44100
os.makedirs(OUT, exist_ok=True)
for f in glob.glob(os.path.join(OUT, '*.ogg')): os.remove(f)

def load(name, a=0, b=None, rate=1.0):  # rate below 1 plays slower and deeper, like a bigger animal or a heavier plate
    hits = [p for p in glob.glob(os.path.join(SRC, '**', glob.escape(name)), recursive=True)]; assert hits, name
    x, sr = sf.read(hits[0], always_2d=True); x = x.mean(1)[int(a * sr):int(b * sr) if b else None]
    up, down = SR, int(sr * rate); return resample_poly(x, up, down)
def filt(x, lo=None, hi=None):
    if lo: x = sosfiltfilt(butter(2, lo, 'highpass', fs=SR, output='sos'), x)
    if hi: x = sosfiltfilt(butter(2, hi, 'lowpass', fs=SR, output='sos'), x)
    return x
def fade(x, i=.004, o=.08):
    x = x.copy(); a, b = min(len(x), int(i * SR)), min(len(x), int(o * SR)); x[:a] *= np.linspace(0, 1, a); x[-b:] *= np.linspace(1, 0, b) ** 2; return x
def norm(x): return x / (np.abs(x).max() + 1e-9)
def mix(*parts):  # (sound, volume, start second)
    n = max(len(x) + int(t * SR) for x, _, t in parts); y = np.zeros(n)
    for x, v, t in parts: s = int(t * SR); y[s:s + len(x)] += norm(x) * v
    return y
def grit(x, k=2.5): return np.tanh(norm(x) * k)
def loop(x, cross=1.0):  # the end fades into the start, so it repeats without a click
    c = int(cross * SR); r = np.sqrt(np.linspace(0, 1, c)); y = x[c:].copy(); y[-c:] = y[-c:] * r[::-1] + x[:c] * r; return y
def save(name, x, rms=.16):  # the same loudness for everything; volumes live in audio.js
    h = int(.05 * SR); e = np.array([np.sqrt((x[i:i + h] ** 2).mean()) for i in range(0, max(1, len(x) - h + 1), h)]); loud = np.sqrt((np.sort(e)[-max(1, len(e) // 3):] ** 2).mean())
    x = x * rms / (loud + 1e-9); x = np.tanh(x * 1.1) / 1.1 if np.abs(x).max() > .9 else x
    with sf.SoundFile(os.path.join(OUT, name + '.ogg'), 'w', SR, 1, format='OGG', subtype='VORBIS') as o: [o.write(x[i:i + 8192].astype('float32')) for i in range(0, len(x), 8192)]  # in pieces: one long write crashes libsndfile
    print(f'{name:10} {len(x) / SR:5.1f}s peak {np.abs(x).max():.2f}')

T, R, B, W = 'troll-idle-noises_0.ogg', 'troll-roars_0.ogg', 'Beast Growl 3.wav', 'workshop - dragging metal.wav'
BOOM = 'NenadSimic_-_Muffled_Distant_Explosion.wav'
# the thing outside, far away: real deep-sea recordings
save('moan1', fade(filt(load('Bloop_real.ogg', 0, 10), 28), 1.2, 2.5)); save('moan2', fade(filt(load('Julia_sound.ogg', 0, 9, .8), 28), 1.5, 3)); save('moan3', fade(filt(load('Humpback_whale_wheezeblow.ogg', 7.6, 9.3, .3), 25), .5, 2)); save('moan4', fade(filt(load('Upsweep_20_.ogg', 4, 11, .7), 28), 1.5, 3))
# up close: trolls, bears and alligators, slowed
gator = filt(load('Alligatorbellow1.ogg', 4, 8, .7), 30, 900)
for i, (a, b) in enumerate([(8.76, 12.2), (14.12, 16.4), (16.82, 18.7), (3.96, 5.8)]): save(f'growl{i + 1}', fade(mix((filt(load(T, a, b, .62), 35), 1, 0), (gator[:int((b - a) / .62 * SR)], .5, 0)), .12, .6))
save('growl5', fade(mix((load(B, rate=.6), 1, 0), (gator[:int(4 * SR)], .4, 0)), .2, .8))
for i, (a, b) in enumerate([(.02, .96), (1.84, 2.9), (3.6, 4.46), (7.06, 8.7)]): save(f'roar{i + 1}', fade(mix((grit(load(R, a, b, .55)), 1, 0), (grit(load(R, a, b, .9), 4), .35, .02), (load('bear_02.flac', rate=.5), .5, 0), (load('Beast Growl 2.wav', rate=.6), .5, .1)), .01, .5), .2)
for i in range(4): save(f'tick{i + 1}', fade(load(f'wood_cracking_0{i + 1}.ogg', rate=.75), .001, .05))
save('behind1', fade(mix((load('ghostbreath.flac', rate=.72), 1, 0), (filt(load(T, .2, 3.5, .7), 40, 700), .35, 0)), .3, .9)); save('behind2', fade(mix((load('ghostbreath.flac', rate=.6), 1, 0), (filt(load(T, 3.96, 5.8, .5), 40, 600), .45, .3)), .3, 1))
# the hull
for i, (a, b, r) in enumerate([(.48, 3.06, .75), (3.52, 5.5, .62), (6.22, 8.9, .7), (9.08, 11.1, .55)]): save(f'scrape{i + 1}', fade(filt(load(W, a, b, r), 60), .15, .6))
save('creak1', fade(filt(load('tree_creak.flac', .1, 1.8, .42), 45), .2, .7)); save('creak2', fade(filt(load('tree_creak.flac', 1.7, 3.5, .36), 45), .2, .8)); save('creak3', fade(filt(load('old_elevator_door.mp3', .42, 2.88, .55), 45), .25, .8)); save('creak4', fade(load('metal_swing1.wav', rate=.4), .1, .6))
debris = filt(load('cave_in_-_starninjas_0.ogg', .3, 3.2, .8), 80, 2500); ring = filt(load('bong1.wav', rate=.3), 40, 900)
for i, (n, r) in enumerate([('metal_slam_01.ogg', .55), ('metal_sheet_03.ogg', .45), ('thud3.wav', .5)]): save(f'slam{i + 1}', fade(mix((load(BOOM, 0, 1.4, .9 + .1 * i), 1.1, 0), (load(n, rate=r), .8, 0), (ring, .35, .01), (debris, .16, .12)), .001, 1.2), .3)
save('boom1', fade(filt(load(BOOM, 0, 1, 1.15), 28, 220), .003, .3), .26)
for i, (a, b) in enumerate([('bfh1_glass_hit_01.ogg', 'bfh1_glass_breaking_02.ogg'), ('bfh1_glass_hit_02.ogg', 'bfh1_glass_breaking_05.ogg')]): save(f'crack{i + 1}', fade(mix((load(a, rate=.7), 1, 0), (load(b, rate=.8), .7, .05), (load('wood_cracking_02.ogg', rate=1.2), .5, .2), (load('wood_cracking_04.ogg', rate=1.4), .4, .42)), .001, .15))
save('shatter1', fade(mix((load('glass_breaking.wav', rate=.8), 1, 0), (load('bfh1_glass_breaking_03.ogg', rate=.6), .8, .03), (load('bfh1_glass_falling_02.ogg', rate=.8), .5, .3), (load(BOOM, 0, 1), .9, 0)), .001, .3), .25)
save('water1', fade(mix((load('bubbles-loop1-amp.wav', rate=.5), 1, 0), (load('bubbles-loop2-amp.wav', 0, 4, .7), .8, 0)), .1, 1.5))
# tools
for i, (n, r) in enumerate([('metal_hit_01.ogg', .8), ('metal_hit_04.ogg', .75), ('metal_sheet_01.ogg', .7), ('metal_sheet_06.ogg', .8), ('bfh1_metal_hit_02.ogg', .8)]): save(f'clank{i + 1}', fade(load(n, rate=r), .001, .08))
for i, (a, b) in enumerate([(.1, .42), (.58, .9), (1.06, 1.36), (1.54, 1.84), (3.1, 3.44)]): x = filt(load('workshop - ratchet2.wav', a, b, .6), None, 6000); save(f'ratchet{i + 1}', fade(x[:int(.22 * SR)], .001, .06))
save('switch1', fade(load('switch_on.wav', .42, .9, .85), .001, .1)); save('switchoff1', fade(load('switch_off.wav', rate=.8), .001, .15))
save('klaxon1', fade(load('WWII_submarine_dive_klaxon.ogg'), .01, .2))
# your body
x = load('heartbeat.mp3_.flac', .1, .95); save('heart1', fade(np.tanh(norm(x) * 1.8), .003, .1), .3)
puffs = [filt(load('breathing_tired.wav', a, b, .85), 120) for a, b in [(0, 1.1), (1.12, 2.28), (2.3, 3.15)]]
pitch = lambda x: float((np.abs(np.fft.rfft(x)) * np.fft.rfftfreq(len(x), 1 / SR)).sum() / np.abs(np.fft.rfft(x)).sum()); print('breath pitches', [round(pitch(x)) for x in puffs])  # breathing in is the brighter one
puffs.sort(key=pitch); save('breathout1', fade(puffs[0], .06, .3)); save('breathin1', fade(puffs[2], .06, .25))
for i, (a, b) in enumerate([(4.58, 4.95), (5.5, 5.95), (12.64, 12.95), (17.26, 17.8)]): save(f'drip{i + 1}', fade(filt(load('atmosbasement.mp3_.flac', a, b), 250), .004, .12))
# beds that never stop
save('rumble', loop(filt(load('deep_rumble.ogg', 8, 33), 25), 2)); save('engine', loop(load('generator_loop.wav', rate=.8), 1.5)); save('room', loop(filt(load('atmosbasement.mp3_.flac'), 150), 1))
rng = np.random.default_rng(4); hs = [fade(load(f'steam_hisses_-_Marker__{i}.wav', .08, .66, .7), .2, .3) for i in (1, 2, 3, 4, 5)]; y = np.zeros(int(7.5 * SR))
for k in range(60): x = hs[k % 5]; s = int(rng.uniform(0, 7.5 - len(x) / SR) * SR); y[s:s + len(x)] += norm(x)
save('steam', loop(y[int(.5 * SR):int(7 * SR)], .8))
