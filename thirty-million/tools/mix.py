"""Mix voice + music + SFX for the thirty-million short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 79.8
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
SFX = {n: S(n) for n in 'sad warm drone whoosh hit heart paper scissors kaching bills coins pen stamp door tick giggle pop typing dinner steps shutter bells calc gasp suitcase'.split()}
whoosh, hit = SFX['whoosh'], SFX['hit']

# --- music: cold hook / warm family / the truth / the deal / SILENCE on "not my father anymore" / sad piano to the end ---
bed(SFX['drone'], 0.0, 5.2, 4.0, -17, -11, fade_in=0.01, fade_out=0.25)
bed(SFX['warm'], 5.25, 13.0, 0.0, -17, -10, fade_in=0.05, fade_out=0.12)            # stops on "the truth"
bed(SFX['drone'], 13.3, 26.75, 20.0, -16, -10, fade_in=0.3, fade_out=0.3)
bed(SFX['drone'], 26.8, 44.5, 60.0, -17, -11, fade_in=0.2, fade_out=1.2)
bed(SFX['sad'], 47.9, TOTAL, 2.0, -16, -9, fade_in=1.0, fade_out=0.12)
bed(SFX['dinner'], 5.32, 7.9, 3.0, -24, -18, fade_in=0.05, fade_out=0.1); bed(SFX['dinner'], 10.48, 12.7, 12.0, -23, -17, fade_in=0.05, fade_out=0.1)
bed(SFX['tick'], 40.5, 41.9, 0.0, -20, -13, fade_in=0.05, fade_out=0.1); bed(SFX['tick'], 44.6, 45.7, 0.0, -17, -10, fade_in=0.05, fade_out=0.25)
bed(SFX['heart'], 45.7, 47.75, 1.0, -15, -11, fade_in=0.1, fade_out=0.3)

# --- action sounds (time = when the sound hits) ---
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
def boom(t, g, d=1.2): place(hit, max(0, t - HP), src_from=max(0, HP - t), dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def on(n, t, g, d, lead=0.06):   # the loudest moment of sound n lands on t
    x = SFX[n]; o = onset(x); l = min(lead, o, t); place(x, t - l, src_from=o - l, dur=d + l, gain_db=g, fade_in=min(0.02, l / 2 + 0.001), fade_out=d * 0.5)
def run(n, t, d, g, src=0.0): place(SFX[n], t, src_from=src, dur=d, gain_db=g, fade_in=0.03, fade_out=min(0.2, d / 3))
on('suitcase', 0.45, -9, 0.6); on('bills', 0.3, -15, 0.5)                                         # the cash slides over
boom(1.36, -8, 1.1); on('kaching', 1.5, -11, 1.1, 0.15); on('bills', 2.0, -17, 0.5)
for i in range(4): on('scissors', 2.68 + i * 0.27, -9, 0.22, 0.05)
on('paper', 3.78, -10, 0.5); boom(3.84, -13, 0.7)
on('shutter', 6.06, -7, 0.5)
on('pop', 7.02, -10, 0.4); on('gasp', 7.25, -22, 0.6, 0.1)
on('suitcase', 9.45, -15, 0.3)
boom(12.76, -9, 1.3)
on('pop', 14.4, -16, 0.4)
for i in range(8): on('paper', 14.94 + i * 0.09, -13, 0.1, 0.02); on('stamp', 14.94 + i * 0.09, -19, 0.07, 0.01)
on('giggle', 16.6, -11, 1.3, 0.35)
on('gasp', 19.1, -17, 0.7, 0.1)
for i, t in enumerate((19.68, 19.9, 20.12)): on('suitcase', t, -10 - i, 0.14, 0.02)
on('suitcase', 20.3, -6, 0.4); boom(20.32, -13, 0.6)
on('suitcase', 22.2, -8, 0.6); on('coins', 22.24, -19, 0.6)
on('scissors', 23.55, -12, 0.25); on('scissors', 23.98, -4, 0.5); on('scissors', 24.1, -8, 0.3); boom(24.02, -11, 0.6)
boom(25.8, -8, 1.0)
on('stamp', 27.5, -1, 0.26); boom(27.52, -9, 0.7)
on('paper', 28.4, -13, 0.6)
on('pop', 29.7, -11, 0.4)
on('suitcase', 31.22, -8, 0.5); on('kaching', 31.1, -12, 1.0, 0.1); on('bills', 31.75, -14, 0.5)
run('bills', 33.2, 0.5, -10); on('kaching', 33.62, -12, 1.0, 0.1)
on('kaching', 34.76, -10, 1.2, 0.15); boom(34.74, -10, 0.9); on('coins', 35.2, -16, 0.8); on('bills', 35.5, -17, 0.5)
run('pen', 36.36, 0.35, -9, 1.0); run('pen', 37.3, 0.35, -9, 2.2)
on('suitcase', 38.3, -13, 0.3); on('giggle', 38.35, -17, 0.5, 0.1)
on('door', 38.98, -10, 0.9)
place(SFX['bells'], 41.95, src_from=6.0, dur=0.95, gain_db=-17, fade_in=0.05, fade_out=0.3)
on('paper', 46.24, -9, 0.9, 0.05)                                                                 # he comes loose
on('suitcase', 47.36, -12, 0.5); boom(47.38, -14, 0.9)                                             # and lands
run('steps', 50.95, 1.75, -11, 1.0)
run('typing', 52.95, 1.0, -14, 1.0)
for i, t in enumerate((54.34, 54.88, 55.34)): on('pop', t, -9, 0.45)
run('pen', 57.3, 0.7, -16, 4.0); on('suitcase', 58.68, -14, 0.3); on('pop', 59.06, -14, 0.3)
boom(61.12, -7, 1.0); on('suitcase', 61.14, -9, 0.3)
on('stamp', 61.8, -4, 0.26); on('coins', 61.86, -15, 0.7)
on('pop', 63.82, -12, 0.4)
on('stamp', 65.16, -3, 0.26); on('door', 65.18, -15, 0.5)
boom(66.84, -7, 1.3)
run('calc', 68.4, 1.1, -11)
run('pen', 69.75, 0.42, -9, 6.0); on('stamp', 70.34, -1, 0.26); boom(70.36, -11, 0.6)
on('kaching', 71.46, -10, 1.2, 0.15); boom(71.42, -12, 0.8); on('bills', 72.2, -15, 0.5); on('coins', 72.6, -17, 0.7)
for i in range(6): on('paper', 75.4 + i * 0.235, -12, 0.2, 0.03)                                    # rubbed out
boom(76.85, -12, 0.8)
on('stamp', 78.72, -14, 0.1); run('pen', 78.85, 0.3, -14, 8.0)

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
