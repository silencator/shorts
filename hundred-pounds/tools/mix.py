"""Mix voice + music + SFX for the hundred-pounds short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import glob, json, subprocess, numpy as np, os
SR, TOTAL = 48000, 57.2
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
SFX = {os.path.basename(f)[:-4]: load(f) for f in glob.glob(f'{D}/sfx/*.mp3')}
whoosh, hit, pops = SFX['whoosh'], SFX['hit'], SFX['pop']

# --- music: playful at home / rain and doubt / funk when it grows / quiet for the memory / playful to the end, which runs on into the start ---
bed(SFX['pizz'], 0.0, 15.62, 0.0, -18, -12, fade_in=0.02, fade_out=0.05)            # stops dead on "disappointing"
bed(SFX['pizz'], 16.44, 22.0, 16.0, -18, -12, fade_in=0.04, fade_out=0.05)          # stops when he does
bed(SFX['happy'], 22.94, 24.66, 0.0, -18, -11, fade_in=0.03, fade_out=0.06)
bed(SFX['tension'], 24.7, 29.86, 1.0, -18, -12, fade_in=0.1, fade_out=0.3)
bed(SFX['rain'], 24.66, 29.95, 10.0, -23, -17, fade_in=0.08, fade_out=0.2)
bed(SFX['happy'], 29.95, 38.72, 8.0, -18, -10, fade_in=0.1, fade_out=0.05)
bed(SFX['pizz'], 38.76, 44.06, 4.0, -18, -12, fade_in=0.03, fade_out=0.2)
bed(SFX['tension'], 44.9, 47.5, 3.0, -21, -15, fade_in=0.3, fade_out=0.3)
bed(SFX['pizz'], 47.56, 50.06, 20.0, -18, -12, fade_in=0.03, fade_out=0.03)         # holds its breath for the weight
bed(SFX['pizz'], 50.8, TOTAL, 24.0, -18, -11, fade_in=0.05, fade_out=0.02)
bed(SFX['murmur'], 31.1, 32.4, 5.0, -24, -18, fade_in=0.2, fade_out=0.1); bed(SFX['murmur'], 33.3, 34.6, 20.0, -21, -15, fade_in=0.05, fade_out=0.2)

# --- action sounds (time = when the sound hits) ---
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
def pop(t, g=-12): place(pops, t, gain_db=g, fade_in=0.0, fade_out=0.04)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def on(n, t, g, d, lead=0.06):   # the loudest moment of sound n lands on t
    x = SFX[n]; o = onset(x); l = min(lead, o, t); place(x, t - l, src_from=o - l, dur=d + l, gain_db=g, fade_in=min(0.02, l / 2 + 0.001), fade_out=d * 0.5)
on('snatch', 0.52, -6, 0.35); pop(1.68, -8); on('coin', 1.74, -13, 0.8)                     # she takes the note back, JUST £100
boom(3.5, -10, 0.9); on('sparkle', 3.9, -15, 0.8)
for t in (4.78, 4.86, 4.96, 5.04): on('boing', t, -18, 0.25)
for t in (5.74, 5.94, 6.16): on('slice', t, -8, 0.3)
for i in range(4): on('hammer', 6.72 + (i + 0.5) * 0.4363, -11, 0.2, 0.02)
pop(9.38, -10); boom(9.44, -13, 0.7); pop(9.66, -10); on('buzz', 10.1, -11, 0.35)              # the pile of cash he did not ask for
on('page', 11.95, -13, 0.3); pop(13.08, -12); on('snatch', 14.0, -18, 0.3)
on('deflate', 15.7, -9, 1.1, 0.25)
place(SFX['laugh'], 16.5, dur=1.25, gain_db=-11, fade_in=0.03, fade_out=0.2); pop(16.74, -10)
pop(18.3, -8); boom(18.32, -14, 0.6)
on('boing', 19.5, -13, 0.6)                                                                  # glasses slide
place(SFX['tick'], 20.25, dur=1.2, gain_db=-10, fade_in=0.02, fade_out=0.1); pop(20.54, -9)
place(SFX['laugh'], 21.5, src_from=0.9, dur=0.6, gain_db=-18, fade_in=0.05, fade_out=0.2)
for i in range(4): on('snatch', 23.0 + i * 0.27, -15, 0.2, 0.03); on('hammer', 23.16 + i * 0.27, -9, 0.22, 0.02)
pop(24.14, -8); on('sparkle', 24.2, -11, 0.45)
on('bell', 25.96, -15, 0.7); on('coin', 26.0, -9, 0.7)
on('creak', 27.1, -14, 0.5, 0.05); boom(27.6, -8, 0.7); on('thunder', 27.55, -10, 1.9, 0.1)
for i in range(4): on('hammer', 28.28 + i * 0.4363 + 0.218, -9, 0.2, 0.02)
for i in range(4): on('page', 30.05 + i * 0.16, -11, 0.15, 0.02)
on('bell', 31.1, -13, 0.8); pop(31.4, -14)
on('snatch', 32.68, -13, 0.2); pop(32.76, -6); boom(32.78, -9, 0.8); on('sparkle', 32.85, -13, 0.5)
place(SFX['cheer'], 33.35, dur=1.2, gain_db=-15, fade_in=0.05, fade_out=0.3)
boom(34.8, -6, 1.0); pop(34.78, -7); on('sparkle', 34.9, -12, 0.7)
pop(35.94, -7); on('kaching', 36.0, -7, 1.3, 0.1); place(SFX['cheer'], 36.7, dur=0.85, gain_db=-14, fade_in=0.05, fade_out=0.3); on('hit', 36.84, -18, 0.2)
for t in (37.7, 38.0, 38.3, 38.56): on('ding', t, -8, 0.28, 0.02)
on('tape', 39.45, -14, 0.3); pop(39.54, -7)                                                 # the smiles drop
pop(40.79, -8); pop(41.34, -8); on('coin', 42.35, -14, 0.5); pop(42.89, -8); pop(43.44, -8)
place(SFX['laugh'], 45.1, dur=1.1, gain_db=-20, fade_in=0.1, fade_out=0.3); on('coin', 46.95, -8, 0.7)
for t in (47.64, 48.04, 48.44): on('hammer', t, -9, 0.22, 0.02)
on('weight', 50.32, -3, 1.0, 0.03); boom(50.32, -5, 0.6)
on('page', 52.0, -14, 0.25)
for t in (52.14, 52.4, 52.64): pop(t, -9)
for i in range(3): on('tape', 53.1 + i * 0.09, -11, 0.1, 0.02)
on('slice', 54.66, -8, 0.4); pop(54.64, -8); on('ding', 56.35, -12, 0.5)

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
