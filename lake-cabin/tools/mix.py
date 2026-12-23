"""Mix voice + music + SFX for the lake-cabin short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 64.2
D = os.path.join(os.path.dirname(__file__), '..', 'audio')

def load(f):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()

def db(x): return 10 ** (x / 20)
N = int(TOTAL * SR)
voice = load(f'{D}/voice.wav')[:N]
voice = np.pad(voice, ((0, N - len(voice)), (0, 0)))
# level ride: the ElevenLabs take gets quieter towards the end, so a slow gain curve (8 s windows, every 2 s) keeps the voice at one level (no pitch or speed change)
_w = np.sqrt((voice[:N // 960 * 960].reshape(-1, 960, 2) ** 2).mean((1, 2))); _t = (np.arange(len(_w)) + 0.5) * 0.02
def _lev(c): s = _w[np.abs(_t - c) < 4]; s = s[s > s.max() * 0.05]; return np.sqrt((s ** 2).mean())
_c = np.arange(0, len(voice) / SR + 2, 2.0); _l = np.array([_lev(min(c, len(voice) / SR - 1)) for c in _c]); _ref = np.sqrt((_l ** 2).mean())
voice = voice * np.interp(np.arange(N) / SR, _c, np.clip(_ref / _l, db(-6), db(6)))[:, None].astype(np.float32)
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
SFX = {n: S(n) for n in 'm_pizz m_susp m_piano m_xylo whoosh x6d82 lake x750c party scratch coins x723a gasp boing stamp x11f6 splash crickets fire van page pop huff wheels xa5dd fail'.split()}
SFX['honk'], SFX['shutter'], SFX['sparkle'], SFX['ding'] = SFX['x750c'], SFX['x723a'], SFX['x11f6'], SFX['xa5dd']
whoosh, hit, pops = SFX['whoosh'], SFX['x6d82'], SFX['pop']

# --- music: playful saving and planning / stops dead when they all show up / sneaky holiday chaos / tense talk, silence / lonely piano / playful gossip / piano question ---
bed(SFX['m_pizz'], 0.0, 20.24, 0.0, -18, -12, fade_in=0.01, fade_out=0.04)
bed(SFX['m_pizz'], 21.5, 35.56, 21.0, -18, -12, fade_in=0.05, fade_out=0.04)
bed(SFX['m_susp'], 36.16, 46.08, 0.0, -18, -12, fade_in=0.1, fade_out=0.06)       # silence on "she went quiet"
bed(SFX['m_pizz'], 47.02, 50.7, 6.0, -18, -12, fade_in=0.05, fade_out=0.15)
bed(SFX['m_piano'], 50.7, 54.24, 0.0, -17, -11, fade_in=0.05, fade_out=0.12)
bed(SFX['m_pizz'], 54.26, 59.44, 12.0, -18, -12, fade_in=0.03, fade_out=0.08)
bed(SFX['m_piano'], 59.44, 63.3, 4.0, -17, -11, fade_in=0.05, fade_out=0.05)
bed(SFX['m_xylo'], 63.3, TOTAL, 0.0, -14, -10, fade_in=0.01, fade_out=0.06)
for a, b, o in ((1.64, 6.0, 0), (9.02, 11.9, 8), (17.0, 21.5, 14), (30.66, 31.56, 20), (33.76, 36.1, 24), (61.96, TOTAL, 30)): bed(SFX['lake'], a, b, o, -25, -19, fade_in=0.06, fade_out=0.1)
for a, b, o in ((21.5, 30.6, 2), (32.84, 33.7, 14), (36.16, 50.7, 20), (54.26, 59.4, 50)): bed(SFX['fire'], a, b, o, -27, -21, fade_in=0.06, fade_out=0.1)
bed(SFX['crickets'], 50.76, 54.2, 0.0, -24, -18, fade_in=0.06, fade_out=0.1); bed(SFX['crickets'], 59.46, 61.9, 8.0, -28, -22, fade_in=0.06, fade_out=0.1)
bed(SFX['van'], 2.9, 3.7, 0.0, -14, -11, fade_in=0.05, fade_out=0.25); bed(SFX['van'], 31.56, 32.8, 2.0, -15, -11, fade_in=0.05, fade_out=0.1)

# --- action sounds (time = when the sound hits) ---
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
def pop(t, g=-12): on("pop", t, g, 0.18, 0.02)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def on(n, t, g, d, lead=0.06):   # the loudest moment of sound n lands on t
    x = SFX[n]; o = onset(x); l = min(lead, o, t); place(x, t - l, src_from=o - l, dur=d + l, gain_db=g, fade_in=min(0.02, l / 2 + 0.001), fade_out=d * 0.5)
for i in range(4): on('coins', 0.12 + i * 0.36, -15, 0.32, 0.03)
for i in range(6): pop(0.2 + i * 0.22, -16)
on('sparkle', 1.8, -17, 0.9)
on('honk', 3.2, -12, 0.5); on('gasp', 3.6, -17, 0.6, 0.1)
boom(4.88, -8, 1.0); on('stamp', 4.88, -6, 0.2, 0.02); place(SFX['party'], 4.5, src_from=2.0, dur=1.6, gain_db=-15, fade_in=0.08, fade_out=0.3)
on('page', 6.15, -15, 0.4); on('page', 7.1, -14, 0.4)
for i in range(5): pop(7.35 + i * 0.24, -14)
on('splash', 9.72, -5, 0.8, 0.05); on('boing', 9.25, -17, 0.3); on('sparkle', 10.0, -16, 0.8); on('sparkle', 11.0, -15, 0.8)
on('page', 12.0, -15, 0.4); on('stamp', 12.92, -2, 0.24, 0.02); boom(12.93, -11, 0.7); on('coins', 13.0, -15, 0.3)
on('boing', 14.25, -16, 0.5); pop(15.44, -7); on('ding', 15.46, -17, 0.5)
on('sparkle', 16.3, -18, 0.6)
place(SFX['wheels'], 17.0, src_from=2.0, dur=1.1, gain_db=-15, fade_in=0.04, fade_out=0.2)
pop(18.5, -8); pop(18.62, -8); on('boing', 18.52, -14, 0.5); pop(19.3, -8); pop(19.92, -8); on('boing', 19.92, -15, 0.4)
place(SFX['scratch'], 20.2, dur=0.6, gain_db=-8, fade_in=0.0, fade_out=0.1); boom(20.3, -7, 1.0); place(SFX['party'], 20.4, src_from=5.0, dur=1.05, gain_db=-13, fade_in=0.08, fade_out=0.15)
for i in range(4): on('ding', 21.62 + i * 0.29, -15, 0.26, 0.02)
on('fail', 23.05, -17, 1.0, 0.1)
on('ding', 24.4, -20, 0.4); on('boing', 24.65, -14, 0.5)
place(SFX['party'], 25.2, src_from=9.0, dur=1.15, gain_db=-14, fade_in=0.05, fade_out=0.15); boom(25.25, -10, 0.9)
pop(27.72, -6); on('stamp', 27.72, -8, 0.2, 0.02); on('fail', 27.75, -18, 0.45, 0.05)
for i in range(5): on('page', 29.55 + i * 0.24, -9, 0.22, 0.03)
on('honk', 31.0, -16, 0.4); on('honk', 32.3, -15, 0.4); place(SFX['party'], 31.6, src_from=13.0, dur=1.2, gain_db=-17, fade_in=0.05, fade_out=0.15)
for i in range(3): on('stamp', 33.0 + i * 0.2, -7, 0.2, 0.02)
place(SFX['party'], 33.8, src_from=15.0, dur=1.3, gain_db=-17, fade_in=0.05, fade_out=0.15)
on('sparkle', 35.18, -16, 0.35); place(SFX['scratch'], 35.54, dur=0.5, gain_db=-9, fade_in=0.0, fade_out=0.1); on('boing', 35.62, -9, 0.6)
on('page', 37.05, -14, 0.4); on('stamp', 38.24, -2, 0.24, 0.02); boom(38.25, -9, 0.6)
on('huff', 39.0, -13, 0.7, 0.2); on('stamp', 40.22, -6, 0.2, 0.02); boom(40.22, -10, 0.7)
on('shutter', 42.1, -6, 0.5, 0.05); on('sparkle', 42.15, -19, 0.4)
on('page', 42.7, -14, 0.4); on('page', 43.95, -15, 0.4); on('stamp', 45.3, -2, 0.24, 0.02); boom(45.31, -9, 0.7)
on('huff', 47.1, -17, 0.5, 0.1)
for t in (49.1, 49.45, 49.77, 50.1): pop(t, -7); on('boing', t, -15, 0.3, 0.03)
place(SFX['wheels'], 50.78, src_from=6.0, dur=1.05, gain_db=-13, fade_in=0.04, fade_out=0.15)
boom(51.95, -19, 0.5)
on('gasp', 54.6, -15, 0.6, 0.1)
for i in range(4): on('ding', 55.2 + i * 0.27, -15, 0.25, 0.02)
on('huff', 56.6, -18, 0.6, 0.1)
on('sparkle', 62.15, -17, 0.9)
for t in (63.38, 63.48, 63.58): pop(t, -6)
on('boing', 63.42, -11, 0.5); place(SFX['party'], 63.4, src_from=2.0, dur=0.8, gain_db=-14, fade_in=0.03, fade_out=0.06)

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
