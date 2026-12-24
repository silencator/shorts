"""Mix voice + music + SFX for the stolen-cat short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 50.0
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
NAMES = 'pizz warm sus amb meow sad purr knock whoosh hit pops scratch kibble water crowd stamp shing door ping grumble gasp boing thunder fire page'.split()
X = {n: S(n) for n in NAMES}; whoosh = X['whoosh']
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
def start(x, th=0.12):      # first moment the sound is really there
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; e = np.sqrt((m[:k].reshape(-1, 480) ** 2).mean(1)); return max(0, float(np.argmax(e > e.max() * th)) * 0.01 - 0.01)
ON = {n: start(x) for n, x in X.items()}; WP, HP = onset(whoosh), min(onset(X['hit']), 0.6)
print({k: round(v, 2) for k, v in ON.items()}, 'whoosh peak', WP, 'hit peak', HP)
def fx(n, t, g, dur=1.0, skip=0.0, fo=0.2, fi=0.0): place(X[n], t, src_from=ON[n] + skip, dur=dur, gain_db=g, fade_in=fi, fade_out=min(fo, dur * 0.5))
def pop(t, g=-10): fx('pops', t, g, 0.14, fo=0.04)
def boom(t, g, d=1.0): place(X['hit'], t - HP, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)

# --- music: sneaky for the hook, gentle for the cat, dread at the door, silence before the last question ---
bed(X['pizz'], 0.0, 7.9, 0.0, -18, -12, fade_in=0.01, fade_out=0.2)
bed(X['sus'], 7.94, 10.94, 2.0, -21, -15, fade_in=0.2, fade_out=0.3)
bed(X['pizz'], 10.94, 15.98, 8.0, -18, -12, fade_in=0.05, fade_out=0.2)
bed(X['warm'], 16.0, 25.2, 2.3, -17, -11, fade_in=0.05, fade_out=0.08)
bed(X['sus'], 25.68, 31.8, 5.0, -17, -11, fade_in=0.05, fade_out=0.2)
bed(X['pizz'], 31.82, 43.5, 16.0, -18, -12, fade_in=0.03, fade_out=0.1)
bed(X['warm'], 44.64, 48.1, 2.3, -18, -12, fade_in=0.1, fade_out=0.15)
bed(X['pizz'], 48.34, TOTAL, 0.0, -18, -11, fade_in=0.02, fade_out=0.02)
for a, b, o in ((0.0, 2.2, 2), (3.72, 7.9, 5), (10.94, 14.95, 12), (16.0, 18.3, 18), (38.98, 42.45, 8), (46.6, TOTAL, 14)): bed(X['amb'], a, b, o, -27, -22, fade_in=0.01 if a == 0 else 0.12, fade_out=0.02 if b == TOTAL else 0.12)
for a, b in ((2.24, 3.7), (18.36, 25.6)): bed(X['fire'], a, b, 10 + a, -29, -24, fade_in=0.1, fade_out=0.2)

# --- action sounds (time = when the sound hits) ---
fx('shing', 0.12, -14, 1.0, fo=0.5); fx('boing', 2.85, -14, 0.8)                                   # she judges
for i, t in enumerate((5.12, 5.27, 5.42)): pop(t, -7 + i)                                          # one, two, three legs
fx('meow', 5.58, -11, 0.6); fx('sad', 8.72, -10, 1.0, fo=0.4)
fx('kibble', 11.02, -13, 0.95, skip=1.0, fi=0.03); fx('water', 12.0, -12, 0.85, fi=0.03)
fx('boing', 13.4, -15, 0.5); fx('meow', 14.1, -14, 0.6)
for i in range(9): pop(15.07 + i * 0.08, -13)                                                      # paws on the calendar
fx('page', 14.98, -12, 0.4); fx('purr', 16.05, -14, 1.0, fi=0.05, fo=0.3)
fx('door', 18.2, -15, 0.9, fo=0.3); fx('shing', 18.86, -13, 1.0, fo=0.5); fx('shing', 19.6, -17, 0.8, fo=0.4)
fx('purr', 20.5, -13, 1.5, skip=3.0, fi=0.1, fo=0.3); fx('kibble', 22.05, -17, 0.6, skip=2.0, fi=0.02); fx('purr', 22.9, -16, 1.6, skip=6.0, fi=0.1, fo=0.3)
fx('thunder', 25.2, -9, 1.6, fo=0.8)
for t in (25.98, 26.2, 26.42, 26.64): fx('stamp', t, -5, 0.2, fo=0.06)
fx('knock', 25.98, -7, 0.85, fo=0.1)
boom(27.12, -7, 1.0); fx('grumble', 27.86, -13, 0.6, fo=0.2)
fx('meow', 31.1, -13, 0.6); [pop(t, -8) for t in (31.95, 32.45, 32.9)]; fx('scratch', 33.42, -12, 0.45, fo=0.1)
fx('grumble', 34.3, -14, 0.5, skip=2.0)
fx('stamp', 35.68, -2, 0.25, fo=0.06); fx('meow', 36.0, -15, 0.5)
fx('shing', 36.82, -16, 0.5); fx('stamp', 36.82, -8, 0.12, fo=0.04)                               # the camera flash
for t in (37.68, 38.05, 38.4, 38.72): fx('ping', t, -12, 0.6, fo=0.3)
bed(X['crowd'], 38.95, 41.7, 6.0, -23, -18, fade_in=0.15, fade_out=0.3); fx('gasp', 39.05, -16, 1.0, fo=0.4); pop(40.05, -7); boom(40.08, -16, 0.5); fx('boing', 41.25, -14, 0.7)
bed(X['crowd'], 41.72, 42.6, 20.0, -20, -16, fade_in=0.05, fade_out=0.2); pop(41.85, -7); fx('shing', 41.9, -15, 0.8, fo=0.4); fx('shing', 42.74, -12, 1.0, skip=0.2, fo=0.5); fx('purr', 42.6, -16, 0.9, skip=9.0, fi=0.05)
pop(43.92, -8); fx('sad', 46.05, -13, 0.7, skip=0.0, fo=0.3)
pop(46.62, -9); fx('boing', 47.55, -14, 0.8)
fx('meow', 49.5, -9, 0.48, fo=0.08); pop(48.5, -8); pop(48.72, -8)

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
