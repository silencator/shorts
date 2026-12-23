"""Mix voice + music + SFX for the locked-out short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 48.8
D = os.path.join(os.path.dirname(__file__), '..', 'audio')

def load(f):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()

def db(x): return 10 ** (x / 20)
N = int(TOTAL * SR)
voice = load(f'{D}/voice.wav')[:N]
voice = np.pad(voice, ((0, N - len(voice)), (0, 0)))
mono = np.abs(voice).mean(1)
# speech envelope (20 ms windows) for ducking + reference level
win = 960; env = np.sqrt((mono[:N // win * win].reshape(-1, win) ** 2).mean(1))
active = env > env.max() * db(-30)
vref = np.sqrt((env[active] ** 2).mean())
speak = np.repeat(active.astype(np.float32), win); speak = np.pad(speak, (0, N - len(speak)))
# smooth: fast attack (40 ms), slow release (350 ms) done as a one-pole on a 1 ms grid
s = speak[::48]; out = np.zeros_like(s); g = 0.0
for i, v in enumerate(s):
    a = 1 - np.exp(-1 / (40 if v > g else 350)); g += (v - g) * a; out[i] = g
speakS = np.interp(np.arange(N), np.arange(len(out)) * 48, out)

def rms(x): return np.sqrt((x ** 2).mean() + 1e-12)
bus = np.zeros((N, 2), np.float32)

def place(x, at, src_from=0.0, dur=None, gain_db=0.0, fade_in=0.01, fade_out=0.05, norm=True):
    x = x[int(src_from * SR):]
    if dur is not None: x = x[:int(dur * SR)]
    x = x.copy()
    if norm:  # loudest 50 ms window of the sound -> voice speech RMS
        m = np.abs(x).mean(1); w = 2400; k = len(m) // w * w
        x *= vref / (np.sqrt((m[:k].reshape(-1, w) ** 2).mean(1)).max() + 1e-9)
    fi, fo = int(fade_in * SR), int(fade_out * SR)
    if fi: x[:fi] *= np.linspace(0, 1, fi)[:, None]
    if fo: x[-fo:] *= np.linspace(1, 0, fo)[:, None]
    i = int(at * SR); j = min(N, i + len(x))
    if j > i: bus[i:j] += x[:j - i] * db(gain_db)

def bed(x, at, end, src_from, under_db, gap_db, fade_in=0.3, fade_out=0.15):
    """music/ambience bed, normalised by RMS, ducked under speech"""
    seg = x[int(src_from * SR):]
    need = int((end - at) * SR)
    while len(seg) < need: seg = np.concatenate([seg, x])
    seg = seg[:need].copy(); seg *= vref / rms(seg)
    fi, fo = int(fade_in * SR), int(fade_out * SR)
    seg[:fi] *= np.linspace(0, 1, fi)[:, None]; seg[-fo:] *= np.linspace(1, 0, fo)[:, None]
    i = int(at * SR); sp = speakS[i:i + need]
    gain = db(gap_db) + (db(under_db) - db(gap_db)) * sp
    bus[i:i + need] += seg * gain[:, None]

S = lambda n: load(f'{D}/sfx/{n}.mp3')
SFX = {n: S(n) for n in 'pizz tension happy whoosh hit lock chain belt kaching pops stamp buzz alarm steam typing boing gasp page sparkle fall ratchet tick scratch steps pencil grumble click bin street coins'.split()}
whoosh, hit, pops = SFX['whoosh'], SFX['hit'], SFX['pops']

# --- music: playful / sneaky while he turns difficult / quiet when he walks away / playful plan / funky pay-off ---
bed(SFX['pizz'], 0.0, 15.12, 0.0, -18, -12, fade_in=0.01, fade_out=0.05)            # stops dead on "suddenly"
bed(SFX['tension'], 16.75, 25.4, 0.0, -18, -12, fade_in=0.05, fade_out=0.3)
bed(SFX['tension'], 27.1, 31.7, 2.0, -18, -12, fade_in=0.1, fade_out=0.1)
bed(SFX['pizz'], 33.84, 43.55, 6.0, -18, -12, fade_in=0.03, fade_out=0.04)
bed(SFX['happy'], 45.5, TOTAL, 0.0, -18, -9, fade_in=0.05, fade_out=0.08)
for a, b, o in ((0.94, 2.1, 0), (5.7, 7.85, 2), (9.92, 13.4, 5), (16.8, 18.2, 9), (21.0, 23.0, 12), (24.6, 25.4, 3), (27.1, 28.9, 6)): bed(SFX['belt'], a, b, o, -25, -20, fade_in=0.06, fade_out=0.1)
for a, b, o in ((0.0, 0.94, 2), (7.86, 8.6, 10), (19.24, 21.0, 20), (25.44, 27.1, 30), (31.78, 33.8, 60), (45.54, TOTAL, 80)): bed(SFX['street'], a, b, o, -27, -21, fade_in=0.05, fade_out=0.1)

# --- action sounds (time = when the sound hits) ---
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
def pop(t, g=-12, which=0): place(pops, t, src_from=[0.0, 0.3, 0.5, 0.66][which % 4], dur=0.14, gain_db=g, fade_in=0.0, fade_out=0.04)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def on(n, t, g, d, lead=0.06):   # the loudest moment of sound n lands on t
    x = SFX[n]; o = onset(x); l = min(lead, o, t); place(x, t - l, src_from=o - l, dur=d + l, gain_db=g, fade_in=min(0.02, l / 2 + 0.001), fade_out=d * 0.5)
on('chain', 0.12, -14, 0.5); on('lock', 0.5, -4, 0.5, 0.1); boom(0.52, -13, 0.5)      # the padlock snaps shut
on('sparkle', 1.15, -17, 0.8)
place(SFX['pencil'], 2.15, src_from=0.5, dur=1.1, gain_db=-11, fade_in=0.02, fade_out=0.1)
on('coins', 3.75, -14, 0.8); on('kaching', 4.42, -9, 1.2, 0.15); on('page', 4.9, -16, 0.4); on('page', 5.25, -17, 0.4)
pop(6.22, -8, 1); on('sparkle', 6.28, -15, 0.7)
place(SFX['ratchet'], 6.95, src_from=0.3, dur=0.85, gain_db=-15, fade_in=0.02, fade_out=0.1)
on('gasp', 8.05, -18, 0.6, 0.1)
place(SFX['typing'], 8.7, src_from=0.5, dur=1.2, gain_db=-14, fade_in=0.03, fade_out=0.1); place(SFX['tick'], 8.7, dur=1.2, gain_db=-13, fade_in=0.03, fade_out=0.1)
for i in range(4): pop(8.8 + i * 0.26, -15, i)
for i in range(5): pop(10.2 + i * 0.27, -18, i)
place(SFX['alarm'], 11.66, dur=0.8, gain_db=-17, fade_in=0.02, fade_out=0.08); on('steam', 11.8, -13, 0.7, 0.1); place(SFX['ratchet'], 11.75, src_from=1.5, dur=0.6, gain_db=-16, fade_in=0.02, fade_out=0.06)
pop(13.0, -7, 1); on('sparkle', 13.02, -12, 0.8)
on('page', 13.75, -13, 0.5)
place(SFX['scratch'], 15.12, dur=0.6, gain_db=-7, fade_in=0.0, fade_out=0.1); boom(15.62, -8, 1.0)
on('grumble', 17.1, -14, 0.9, 0.2); on('boing', 17.45, -17, 0.5)
for i in range(5): on('page', 18.3 + i * 0.24, -11, 0.22, 0.03); on('stamp', 18.32 + i * 0.24, -18, 0.12, 0.02)
on('bin', 19.68, -5, 0.4); on('boing', 19.72, -12, 0.7)
on('click', 22.0, -7, 0.25, 0.03); on('stamp', 22.34, -4, 0.3); on('buzz', 22.4, -14, 0.5, 0.05)
place(SFX['typing'], 23.15, src_from=2.0, dur=1.4, gain_db=-14, fade_in=0.03, fade_out=0.08)
for i in range(9): on('click', 24.57 + i * 0.05, -17, 0.05, 0.01)
on('sparkle', 25.05, -14, 0.5); on('lock', 25.05, -12, 0.3)
place(SFX['steps'], 25.5, src_from=0.4, dur=1.6, gain_db=-10, fade_in=0.03, fade_out=0.15)
on('steam', 27.9, -20, 0.6, 0.1); on('boing', 28.35, -15, 0.5)
for i, t in enumerate((29.3, 29.5, 29.72, 29.92, 30.1, 30.28)): pop(t + 0.05, -8, i); on('click', t, -18, 0.08, 0.01)
on('sparkle', 31.05, -14, 0.8)
on('grumble', 32.05, -8, 1.3, 0.2); on('steam', 32.4, -19, 0.8, 0.1)
for i in range(4): on('stamp', 34.34 + i * 0.35, -10, 0.2, 0.02); on('page', 34.34 + i * 0.35, -15, 0.25, 0.04)
for i in range(3): on('stamp', (36.38, 36.66, 37.02)[i], -5, 0.25, 0.03)
for i in range(9): on('fall' if i == 8 else 'page', 38.08 + i * 0.075, -16, 0.2, 0.02)
on('stamp', 39.42, -2, 0.3); boom(39.44, -9, 0.7)
on('sparkle', 40.75, -13, 0.8)
on('kaching', 41.75, -11, 1.0, 0.1); on('coins', 42.3, -14, 0.8); on('page', 42.7, -16, 0.4); on('coins', 43.0, -15, 0.5)
place(SFX['alarm'], 43.62, dur=1.95, gain_db=-12, fade_in=0.02, fade_out=0.1); on('buzz', 43.75, -9, 0.7, 0.05); on('steam', 43.95, -12, 0.9, 0.1)
boom(44.64, -5, 1.1)
for i in range(6): on('fall', 44.8 + i * 0.13, -10 - i * 0.6, 0.45, 0.05)
for i in range(10): pop(44.75 + i * 0.09, -13, i)
on('gasp', 45.75, -13, 0.8, 0.1); on('boing', 46.1, -15, 0.5)
on('sparkle', 48.02, -15, 0.7)

# --- a sound on every transition (out/cuts.json comes from `node render.mjs --cuts`, so picture and sound never drift apart) ---
for t, kind in json.load(open(os.path.join(os.path.dirname(__file__), '..', 'out', 'cuts.json'))):
    k = kind.split()[0]; g = {'whip': -12, 'zoom': -13}.get(k, -19)
    t0 = t - WP
    place(whoosh, max(0, t0), src_from=max(0, -t0), dur=WP + 0.45, gain_db=g, fade_in=0.05, fade_out=0.3)      # its peak lands on the cut

mix = voice + bus
peak = np.abs(mix).max()
if peak > 0.98: mix *= 0.98 / peak
out = f'{D}/mix_pre.wav'
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', out], input=mix.astype(np.float32).tobytes())
print('wrote', out, f'{len(mix)/SR:.2f}s  sfx-bus peak {20*np.log10(np.abs(bus).max()+1e-9):.1f} dBFS')
