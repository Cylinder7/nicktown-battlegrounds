"""Mixes the trailer's sound: a recorded song plus recorded public-domain hits, placed where the film's moves land.
Usage: python mix.py <frames folder> <Rocket.mp3> <folder with the two sound packs> <out.wav>
Song: "Rocket" by Kevin MacLeod (incompetech.com), CC BY 4.0. Hits: opengameart.org "100 CC0 SFX" (rubberduck) and "Impact" (qubodup), both CC0."""
import glob, json, os, random, subprocess, sys
import numpy as np

frames, song, pack, out = sys.argv[1:5]; SR = 48000; BEAT = 60 / 116; rnd = random.Random(4)
def load(path, ch): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', str(ch), '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, ch).astype(np.float64)
cache = {}
def sample(name):
    if name not in cache:
        a = load(glob.glob(os.path.join(pack, '**', name + '.*'), recursive=True)[0], 1)[:, 0]; a = a / (np.abs(a).max() + 1e-9); on = np.argmax(np.abs(a) > 0.08); cache[name] = a[max(0, on - 60):]
    return cache[name]
def shape(name, pitch=1.0, length=None, reverse=False, low=None):
    a = sample(name); n = int(len(a) / pitch); a = np.interp(np.arange(n) * pitch, np.arange(len(a)), a)
    if length: a = a[:int(length * SR)].copy(); f = min(len(a), int(0.06 * SR)); a[-f:] *= np.linspace(1, 0, f)
    if reverse: a = a[::-1] * np.linspace(0, 1, len(a)) ** 2
    if low: k = max(1, int(SR / low / 2)); a = np.convolve(a, np.ones(k) / k, 'same'); a /= np.abs(a).max() + 1e-9
    return a

shots = sorted((json.load(open(p)) for p in glob.glob(os.path.join(frames, '*', 'shot.json'))), key=lambda s: s['first']); total = max(s['first'] / 60 + s['dur'] for s in shots)
N = int(total * SR); mus = np.zeros((N, 2)); fx = np.zeros((N + SR * 6, 2))
src = load(song, 2); cut = 0.5 + 80 * BEAT; back = 0.5 + 240 * BEAT; c, b = int(cut * SR), int(back * SR) # jump from the start of bar 20 to the start of bar 60
mus[:c] = src[:c]; tail = src[b:b + N - c]; mus[c:c + len(tail)] = tail; x = int(0.008 * SR); r = np.linspace(0, 1, x)[:, None]; mus[c - x:c] = src[c - x:c] * (1 - r) + src[b - x:b] * r

def put(t, a, v, pan=0.0):
    i = int(t * SR)
    if i < 0 or i >= N: return
    a = a[:len(fx) - i]; fx[i:i + len(a), 0] += a * v * np.cos((pan + 1) * np.pi / 4) * 1.2; fx[i:i + len(a), 1] += a * v * np.sin((pan + 1) * np.pi / 4) * 1.2
P = lambda a, b: rnd.uniform(a, b)
def boom(t, v, pan=0): put(t, shape('explosion', P(0.5, 0.62), 1.2), v * 0.9, pan); put(t, shape('slam_02', P(0.5, 0.6), 1.2), v, pan); put(t, shape('qubodupImpactStone', P(0.65, 0.8)), v * 0.8, pan)
RECIPE = {
    'hit': lambda t, v, p: put(t, shape(rnd.choice(['qubodupImpactMeat01', 'qubodupImpactMeat02']), P(0.9, 1.2)), v * 0.6, p),
    'bighit': lambda t, v, p: (put(t, shape('qubodupImpactMeat01', P(0.65, 0.8)), v, p), put(t, shape('slam_0%d' % rnd.randint(1, 7), P(0.7, 0.9), 0.5), v * 0.55, p)),
    'block': lambda t, v, p: put(t, shape('qubodupImpactMetal', P(0.95, 1.2), 0.6), v * 0.55, p),
    'break': lambda t, v, p: (put(t, shape('glass_01', 1), v * 0.7, p), put(t, shape('qubodupImpactMetal', 0.8), v * 0.6, p)),
    'slam': lambda t, v, p: boom(t, v * 0.95, p), 'ko': lambda t, v, p: (boom(t + 0.05, v * 1.05, p), put(t, shape('qubodupImpactMeat02', 0.6), v, p)),
    'kickball': lambda t, v, p: (put(t, shape('qubodupImpactMeat02', 0.8), v * 0.8, p), put(t, shape('explosion', 1.6, 0.6), v * 0.35, p)),
    'violin': lambda t, v, p: (boom(t, v * 0.6, p), put(t, shape('gong_01', 1.5, 1.6), v * 0.35, p)), 'counter': lambda t, v, p: (put(t, shape('gong_02', 1.8, 1.0), v * 0.35, p), put(t, shape('qubodupImpactMetal', 1.4), v * 0.4, p)),
    'dash': lambda t, v, p: put(t - 0.05, shape('explosion', 2.4, 0.3, reverse=True), v * 0.3, p), 'teleport': lambda t, v, p: (put(t - 0.12, shape('explosion', 1.8, 0.35, reverse=True), v * 0.4, p), put(t + 0.2, shape('explosion', 1.5, 0.5), v * 0.35, p)),
    'charge': lambda t, v, p: put(t, shape('explosion', 1.1, 0.6, reverse=True), v * 0.4, p), 'spray': lambda t, v, p: put(t, shape('splash_01', 1.3, 0.8), v * 0.4, p), 'jump2': lambda t, v, p: put(t, shape('explosion', 2, 0.4), v * 0.25, p),
    'scream': lambda t, v, p: (boom(t, v * 1.3, 0), put(t, shape('metal_05', 0.45), v * 0.6, -0.3), put(t, shape('metal_08', 0.5), v * 0.6, 0.3), put(t, shape('gong_01', 0.5, 2.2), v * 0.7)),
}
for s in shots:
    t0, recent = s['first'] / 60, {}
    for e in s['sounds']:
        if e['name'] not in RECIPE or e['t'] >= s['dur'] or e['t'] - recent.get(e['name'], -1) < 0.045: continue
        recent[e['name']] = e['t']; RECIPE[e['name']](t0 + e['t'], min(1, e['v'] * 1.3), e['pan'])
bar = lambda n, k=0: 0.5 + (n * 4 + k) * BEAT
for t in (bar(1), bar(2), bar(12), bar(14), bar(16), bar(19)): put(t, shape('qubodupImpactStone', 0.55), 0.75)   # lettering
for t, v in ((bar(26), 1.1), (bar(26, 1), 1.1)): boom(t, v)                                                      # the title
put(bar(26) - 0.75, shape('explosion', 0.9, 0.75, reverse=True), 0.6)
for a, z in ((7.56, 8.25), (24.02, 24.29)): fx[int(a * SR):int(z * SR)] *= np.linspace(0.5, 0, int(z * SR) - int(a * SR))[:, None] ** 2  # the two silences stay silent
fx = fx[:N]; env = np.abs(fx).max(1); k = int(0.05 * SR); env = np.convolve(env, np.ones(k) / k, 'same'); duck = 1 - 0.32 * np.clip(env / 0.35, 0, 1)
mix = mus * 0.72 * duck[:, None] + np.tanh(fx * 0.62); mix[-int(0.4 * SR):] *= np.linspace(1, 0, int(0.4 * SR))[:, None]
mix = np.tanh(mix * 1.05); print('seconds %.2f peak %.2f music rms %.3f hits rms %.3f sounds %d' % (N / SR, np.abs(mix).max(), np.sqrt((mus ** 2).mean()), np.sqrt((fx ** 2).mean()), sum(len(s['sounds']) for s in shots)))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'loudnorm=I=-14:TP=-1.2:LRA=11', '-ar', str(SR), out], input=mix.astype(np.float32).tobytes(), check=True)
