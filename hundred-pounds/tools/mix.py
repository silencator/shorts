"""Mix voice + music + SFX for the hundred-pounds short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 72.4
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
SFX = {n: S(n) for n in 'pizz tension happy kaching paper growl whoosh hit coins calc amb boing gasp pops deflate sparkle page scratch murmur receipt stamp clink cart pencil'.split()}
whoosh, hit, pops = SFX['whoosh'], SFX['hit'], SFX['pops']

# --- music: playful / tense for the monster / playful / silence before "one detail" / happy ending ---
bed(SFX['pizz'], 0.0, 6.9, 0.0, -18, -12, fade_in=0.01, fade_out=0.25)
bed(SFX['tension'], 7.35, 10.0, 0.0, -17, -11, fade_in=0.03, fade_out=0.15)
bed(SFX['pizz'], 10.0, 26.42, 8.0, -18, -12, fade_in=0.05, fade_out=0.04)          # stops dead on "right?"
bed(SFX['tension'], 26.9, 39.3, 1.0, -18, -12, fade_in=0.15, fade_out=0.15)
bed(SFX['pizz'], 39.4, 59.72, 0.0, -18, -12, fade_in=0.03, fade_out=0.04)         # record scratch: the party stops
bed(SFX['happy'], 61.25, TOTAL, 0.0, -18, -9, fade_in=0.05, fade_out=0.08)
bed(SFX['amb'], 40.95, 43.95, 5.0, -27, -22, fade_in=0.1, fade_out=0.1); bed(SFX['amb'], 45.6, 49.7, 40.0, -25, -20, fade_in=0.1, fade_out=0.2)
bed(SFX['murmur'], 53.3, 58.0, 2.0, -23, -17, fade_in=0.1, fade_out=0.15)

# --- action sounds (time = when the sound hits) ---
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
def pop(t, g=-12, which=0): place(pops, t, src_from=[0.0, 0.3, 0.5, 0.66][which % 4], dur=0.14, gain_db=g, fade_in=0.0, fade_out=0.04)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def on(n, t, g, d, lead=0.06):   # the loudest moment of sound n lands on t
    x = SFX[n]; o = onset(x); l = min(lead, o, t); place(x, t - l, src_from=o - l, dur=d + l, gain_db=g, fade_in=min(0.02, l / 2 + 0.001), fade_out=d * 0.5)
on('paper', 0.15, -18, 0.5); on('kaching', 1.02, -9, 1.2, 0.2)                    # $100,000 a year
pop(2.75, -14, 1); on('page', 3.45, -13, 0.3); on('paper', 4.2, -12, 0.5)         # bills up, papers apart
on('page', 5.0, -13, 0.3); on('gasp', 5.75, -13, 0.6, 0.15); on('gasp', 6.35, -14, 0.7, 0.1)
boom(7.5, -6, 1.0); on('growl', 7.62, -10, 1.6, 0.3); on('paper', 7.9, -13, 0.9); boom(9.22, -8, 0.8)   # the debt monster, $81,000
on('sparkle', 10.05, -17, 0.8); pop(11.4, -12, 0); pop(11.55, -12, 2)
boom(13.15, -10, 0.6); on('stamp', 13.12, -8, 0.3); pop(14.0, -13, 1)               # wall between the accounts
for i in range(7): on('clink' if i % 3 == 0 else 'page', 15.25 + i * 0.18, -17, 0.18, 0.02)
for i in range(6): on('page', 16.6 + i * 0.2, -14, 0.18, 0.03)                       # cards rain
boom(16.75, -12, 0.7); on('page', 18.1, -14, 0.3); on('boing', 19.5, -15, 0.5)
place(SFX['pencil'], 19.95, dur=1.2, gain_db=-11, fade_in=0.02, fade_out=0.1)
on('cart', 21.6, -18, 0.4); on('stamp', 21.95, -9, 0.3)                             # cash lands
for t in (22.86, 23.2, 23.48, 23.76): on('calc', t, -9, 0.14, 0.02)
on('kaching', 24.75, -8, 1.2, 0.15); on('sparkle', 25.35, -15, 0.7)
on('boing', 26.3, -11, 0.7)                                                         # shades slip, music has stopped
for i in range(4): on('paper', 28.75 + i * 0.2, -17, 0.2, 0.03)
boom(29.72, -5, 1.0); on('growl', 29.9, -8, 1.1, 0.25); on('paper', 29.85, -13, 0.7)
for i, t in enumerate((31.62, 32.48, 33.2, 34.06)): pop(t, -7, i); boom(t + 0.02, -17, 0.5)
for t in (35.35, 35.95): on('growl', t, -14, 0.3, 0.06); on('stamp', t, -13, 0.2); on('clink', t + 0.02, -18, 0.3)
on('growl', 36.75, -14, 0.9, 0.2); boom(36.98, -9, 0.7); on('coins', 37.25, -13, 0.9)
on('page', 38.4, -14, 0.3); on('gasp', 39.05, -15, 0.5, 0.1)
place(SFX['receipt'], 39.6, dur=1.15, gain_db=-12, fade_in=0.02, fade_out=0.12)
on('cart', 41.05, -15, 0.9)
for i in range(9): pop(41.1 + i * 0.1, -16, i)
on('kaching', 41.68, -10, 1.0, 0.1); on('cart', 42.85, -15, 0.8)
for i in range(9): on('stamp', 44.2 + i * 0.14, -16, 0.12, 0.02)
for i in range(7): on('clink', 45.7 + i * 0.12, -15, 0.25, 0.02)
on('kaching', 46.62, -9, 1.0, 0.1); on('boing', 47.45, -15, 0.5)
for i in range(20): on('pencil', 48.4 + i * 0.055, -17, 0.045, 0.01)
for t in (50.2, 50.5, 50.8, 51.05): on('coins', t, -13, 0.3, 0.02)
on('growl', 51.5, -13, 0.8, 0.15); on('coins', 52.55, -11, 0.8); on('paper', 52.6, -16, 0.6)
for i, t in enumerate((53.7, 54.0, 55.1, 57.3)): pop(t, -8, i)
on('gasp', 53.6, -16, 0.6, 0.1); on('growl', 56.2, -12, 1.0, 0.2); boom(56.15, -12, 0.7)
on('sparkle', 58.02, -13, 0.9); pop(58.0, -8, 2); on('boing', 58.5, -17, 0.5)
place(SFX['scratch'], 59.72, dur=0.6, gain_db=-7, fade_in=0.0, fade_out=0.1)       # then near silence until the idea
pop(61.32, -7, 1); on('sparkle', 61.34, -11, 0.8)                                   # bulb
for t in (61.8, 61.92, 62.04): on('calc', t, -9, 0.11, 0.02)
on('kaching', 62.22, -10, 1.0, 0.1); pop(62.85, -14, 0)
for t in (63.78, 64.02, 64.26): place(SFX['pencil'], t, src_from=0.2, dur=0.2, gain_db=-9, fade_in=0.01, fade_out=0.04)
on('stamp', 64.55, -7, 0.3)
on('growl', 64.95, -17, 0.5, 0.1); on('sparkle', 65.62, -11, 1.0); pop(65.6, -7, 2)
for i in range(6): on('boing' if i % 3 == 0 else 'stamp', 66.55 + i * 0.19, -18, 0.17, 0.02)
on('kaching', 66.97, -12, 0.9, 0.1); on('sparkle', 67.55, -14, 0.6)
on('growl', 68.2, -13, 0.6, 0.15); boom(68.72, -9, 0.5); on('deflate', 69.2, -10, 1.0, 0.25)
pop(70.2, -10, 1); on('boing', 70.4, -15, 0.5); pop(70.95, -6, 2); on('sparkle', 71.12, -11, 1.0)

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
