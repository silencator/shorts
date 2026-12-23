"""Mix voice + music + SFX for the fake-gold short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 76.2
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
    fo = min(fo, len(x) // 2)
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
SFX = {n: S(n) for n in 'alarm boing choir coins confetti crowd debris ding drill fail funk gasp hat hit idea jackpot kaching laugh lid page pizz pops receipt scrape scratch shimmer shutter site sledge sneak spin stamp tap tick toolbox whoosh zip'.split()}
whoosh, hit, pops = SFX['whoosh'], SFX['hit'], SFX['pops']

# --- music: funk while he is "rich" / dead stop on "fake" / playful story / sneaky revenge / funk for the big exit / dead stop / pay-off ---
bed(SFX['funk'], 0.0, 7.5, 0.0, -18, -11, fade_in=0.01, fade_out=0.04)
bed(SFX['pizz'], 9.24, 18.4, 0.0, -18, -12, fade_in=0.05, fade_out=0.05)
bed(SFX['sneak'], 22.6, 28.9, 0.0, -18, -12, fade_in=0.05, fade_out=0.1)
bed(SFX['pizz'], 30.2, 37.0, 12.0, -18, -12, fade_in=0.05, fade_out=0.05)
bed(SFX['funk'], 37.0, 39.05, 8.0, -18, -11, fade_in=0.02, fade_out=0.05)
bed(SFX['pizz'], 39.08, 49.9, 20.0, -18, -12, fade_in=0.05, fade_out=0.05)
bed(SFX['funk'], 51.94, 60.55, 16.0, -17, -11, fade_in=0.02, fade_out=0.04)
bed(SFX['pizz'], 62.24, 68.7, 33.0, -18, -12, fade_in=0.05, fade_out=0.1)
bed(SFX['funk'], 68.8, 74.9, 32.0, -18, -11, fade_in=0.05, fade_out=0.05)
for a, b, o in ((0.0, 4.5, 2), (16.0, 24.5, 12), (35.34, 37.0, 30), (47.3, 50.6, 40), (53.18, 56.9, 52), (59.26, 60.6, 60), (62.24, 63.2, 64)): bed(SFX['site'], a, b, o, -28, -23, fade_in=0.05, fade_out=0.1)

# --- action sounds (time = when the sound hits) ---
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
def pop(t, g=-12, which=0): place(pops, t, src_from=[0.0, 0.3, 0.5, 0.66][which % 4], dur=0.14, gain_db=g, fade_in=0.0, fade_out=0.04)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def on(n, t, g, d, lead=0.06):   # the loudest moment of sound n lands on t
    x = SFX[n]; o = onset(x); l = min(lead, o, t); place(x, t - l, src_from=o - l, dur=d + l, gain_db=g, fade_in=min(0.02, l / 2 + 0.001), fade_out=d * 0.5)
def run(n, t, g, d, o=0.0): place(SFX[n], t, src_from=o, dur=d, gain_db=g, fade_in=0.03, fade_out=min(0.3, d * 0.3))
# hook
run('choir', 0.0, -15, 2.4, 1.0); on('shimmer', 0.15, -14, 1.2); on('coins', 0.8, -15, 0.7)
on('shimmer', 1.5, -13, 0.9); on('coins', 1.75, -14, 0.8); on('kaching', 2.76, -10, 1.0, 0.1)
run('coins', 3.35, -12, 1.2, 0.5); on('confetti', 3.5, -15, 0.8)
on('page', 4.72, -10, 0.4); on('stamp', 4.85, -5, 0.25, 0.02); boom(4.86, -11, 0.7); on('gasp', 5.0, -15, 0.6, 0.1)
on('boing', 6.6, -14, 0.25); on('scratch', 7.52, -8, 0.6, 0.1)
run('spin', 7.6, -13, 0.5); run('scrape', 7.75, -10, 1.0, 1.0); boom(8.36, -7, 1.0); on('fail', 8.75, -11, 0.5, 0.05)
# build
run('drill', 9.6, -20, 0.7, 0.5); run('tap', 10.3, -18, 0.7, 0.3); on('ding', 11.5, -12, 0.9); on('shimmer', 11.6, -12, 0.8)
on('page', 12.55, -11, 0.4); on('stamp', 12.66, -11, 0.2, 0.02)
on('coins', 14.12, -12, 0.8); on('kaching', 14.5, -12, 0.9, 0.1); on('gasp', 14.65, -17, 0.6, 0.1); on('shimmer', 14.9, -16, 0.8)
on('confetti', 16.35, -11, 1.0); run('receipt', 16.1, -18, 0.8, 0.5)
for i in range(3): on('tap', 17.2 + i * 0.22, -16, 0.15, 0.03)
boom(18.42, -7, 1.3)
pop(20.32, -9, 1); run('laugh', 20.1, -14, 1.5, 0.3); pop(21.9, -9, 2); on('boing', 22.35, -14, 0.25)
for i in range(3): on('shutter', 24.95 + i * 0.3, -15, 0.25, 0.03)
for i in range(4): pop(25.35 + i * 0.2, -16, i)
on('ding', 26.18, -17, 0.4)
run('crowd', 29.45, -17, 1.0, 0.5); on('boing', 29.45, -13, 0.25)
for i in range(3): on('shutter', 30.5 + i * 0.62, -14, 0.35, 0.04)
on('idea', 34.68, -8, 0.9); on('ding', 34.7, -14, 0.6)
# explanation
on('page', 35.6, -15, 0.4)
run('jackpot', 37.12, -12, 0.95); run('coins', 37.2, -15, 1.0, 1.0); boom(38.07, -8, 0.8); on('stamp', 38.07, -7, 0.25, 0.02)
on('idea', 39.2, -15, 0.6); on('lid', 40.5, -14, 0.3)
for i in range(4): on('tap', 41.05 + i * 0.36, -13, 0.2, 0.03); pop(41.1 + i * 0.36, -12, i)
for i in range(6): on('tick', 43.4 + i * 0.12, -18, 0.06, 0.01)
on('stamp', 44.66, -13, 0.15, 0.01); on('kaching', 44.88, -8, 1.0, 0.1)
for i in range(4): on('coins', 45.6 + i * 0.3, -11, 0.4, 0.05)
on('lid', 46.97, -4, 0.4, 0.04); on('toolbox', 47.62, -9, 0.7)
boom(49.72, -10, 0.4); on('sledge', 49.96, -3, 0.7, 0.05); run('debris', 50.0, -9, 0.8)
on('lid', 51.32, -8, 0.4); run('choir', 51.35, -12, 1.1, 1.0); on('shimmer', 51.6, -12, 0.8); on('gasp', 51.65, -17, 0.4, 0.1)
boom(51.96, -9, 0.7); on('kaching', 52.55, -8, 0.9, 0.1); run('coins', 52.1, -14, 1.0, 0.8)
pop(53.78, -7, 1); on('boing', 54.0, -15, 0.25); pop(55.06, -7, 2); run('laugh', 55.05, -16, 0.6, 1.0)
on('zip', 55.98, -9, 0.3); boom(56.13, -3, 1.2); on('sledge', 56.14, -5, 0.6, 0.03); run('debris', 56.16, -8, 1.0)
run('coins', 57.0, -14, 1.2, 0.3); on('confetti', 57.1, -16, 0.7); pop(57.52, -8, 1); pop(58.32, -8, 2)
on('scratch', 60.57, -10, 0.45, 0.06); run('scrape', 60.78, -12, 0.95, 1.0); on('receipt', 61.2, -13, 0.5); boom(61.6, -9, 0.7)
# pay-off
run('crowd', 62.3, -18, 0.9, 1.5); on('page', 64.2, -11, 0.4); on('shimmer', 64.5, -16, 0.6)
on('stamp', 66.32, -2, 0.3, 0.02); boom(66.33, -8, 0.8)
run('tick', 67.1, -15, 1.3)
for i in range(5): on('stamp', 67.25 + (i + 0.7) * 0.25, -9 + i, 0.2, 0.02)
on('alarm', 68.36, -19, 0.4, 0.04)
on('ding', 70.6, -14, 0.9); on('shimmer', 71.7, -12, 0.9); on('kaching', 71.7, -12, 0.8, 0.1)
on('confetti', 72.15, -9, 1.0); run('crowd', 72.3, -17, 1.1, 0.5)
on('coins', 73.6, -15, 0.7); run('scrape', 74.4, -14, 0.7, 2.0)
for i in range(4): on('coins', 74.75 + i * 0.2, -15, 0.25, 0.04)
boom(75.62, -9, 0.55); on('hat', 75.85, -13, 0.3)

# --- a sound on every transition (out/cuts.json comes from `node render.mjs --cuts`, so picture and sound never drift apart) ---
for t, kind in json.load(open(os.path.join(os.path.dirname(__file__), '..', 'out', 'cuts.json'))):
    k = kind.split()[0]; g = {'whip': -12, 'zoom': -13}.get(k, -19)
    t0 = t - WP
    place(whoosh, max(0, t0), src_from=max(0, -t0), dur=WP + 0.45, gain_db=g, fade_in=0.05, fade_out=0.3)      # its peak lands on the cut

if os.environ.get('VOICE_ONLY'): bus[:] = 0
mix = voice + bus
peak = np.abs(mix).max()
if peak > 0.98: mix *= 0.98 / peak
out = f'{D}/mix_pre.wav'
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', out], input=mix.astype(np.float32).tobytes())
print('wrote', out, f'{len(mix)/SR:.2f}s  sfx-bus peak {20*np.log10(np.abs(bus).max()+1e-9):.1f} dBFS')
