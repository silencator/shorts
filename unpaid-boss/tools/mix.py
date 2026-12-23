"""Mix voice + music + SFX for the unpaid-boss short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 57.6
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
SFX = {n: S(n) for n in 'pizz sneaky happy tension kaching paper whoosh hit coins boing gasp pops balloon sparkle page scratch murmur stamp belt slam tread shred msg cheer moth snore curtain reel cloth cafe'.split()}
whoosh, hit, pops = SFX['whoosh'], SFX['hit'], SFX['pops']

# --- music: playful / tense while nothing gets paid / sneaky for the disguise / happy for the ending ---
bed(SFX['pizz'], 0.0, 12.72, 0.0, -18, -12, fade_in=0.01, fade_out=0.04)          # stops dead on the empty envelope
bed(SFX['pizz'], 13.75, 23.3, 14.0, -18, -12, fade_in=0.05, fade_out=0.2)
bed(SFX['tension'], 23.3, 31.55, 1.0, -18, -12, fade_in=0.1, fade_out=0.2)
bed(SFX['sneaky'], 31.6, 43.0, 0.0, -17, -11, fade_in=0.03, fade_out=0.1)
bed(SFX['tension'], 44.0, 51.7, 14.0, -19, -13, fade_in=0.1, fade_out=0.1)
bed(SFX['happy'], 51.95, TOTAL, 0.0, -18, -10, fade_in=0.05, fade_out=0.08)
for x, y in ((6.3, 11.1), (45.3, 47.0)): bed(SFX['belt'], x, y, 2.0, -25, -20, fade_in=0.1, fade_out=0.15)
bed(SFX['tread'], 21.18, 23.1, 5.0, -21, -16, fade_in=0.05, fade_out=0.15)
bed(SFX['cafe'], 36.8, 41.8, 10.0, -23, -18, fade_in=0.1, fade_out=0.15); bed(SFX['murmur'], 41.8, 44.0, 3.0, -23, -17, fade_in=0.1, fade_out=0.15)
bed(SFX['snore'], 55.46, TOTAL, 1.0, -21, -14, fade_in=0.05, fade_out=0.08)

# --- action sounds (time = when the sound hits) ---
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
def pop(t, g=-12, which=0): place(pops, t, src_from=[0.0, 0.3, 0.5, 0.66][which % 4], dur=0.14, gain_db=g, fade_in=0.0, fade_out=0.04)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def on(n, t, g, d, lead=0.06):   # the loudest moment of sound n lands on t
    x = SFX[n]; o = onset(x); l = min(lead, o, t); place(x, t - l, src_from=o - l, dur=d + l, gain_db=g, fade_in=min(0.02, l / 2 + 0.001), fade_out=d * 0.5)
pop(0.12, -10, 1); on('coins', 0.45, -16, 0.6)                                         # PAY?
pop(1.62, -6, 0); boom(1.66, -10, 0.7)                                             # NO.
pop(3.76, -9, 1); on('sparkle', 3.82, -15, 0.6)                                    # idea
on('boing', 4.64, -13, 0.4); on('cloth', 4.5, -14, 0.5); pop(4.96, -9, 2); boom(5.2, -9, 0.9); on('sparkle', 5.26, -12, 0.8)   # the disguise
for i in range(4): on('stamp', 7.78 + i * 0.27, -12, 0.14, 0.02)                    # job ticks
on('sparkle', 10.24, -12, 0.9); on('coins', 10.5, -14, 0.7)
for i in range(1, 4): on('page', 11.2 + i * 0.2, -11, 0.2, 0.03)                    # calendar
on('kaching', 11.86, -9, 0.8, 0.1)
place(SFX['scratch'], 12.72, dur=0.5, gain_db=-11, fade_in=0.0, fade_out=0.1); place(SFX['moth'], 12.85, dur=0.9, gain_db=-11, fade_in=0.03, fade_out=0.2)
for t in (14.2, 14.72, 15.24): on('stamp', t + 0.04, -10, 0.2, 0.02); on('page', t, -14, 0.2, 0.03)
pop(15.94, -9, 0); pop(16.32, -9, 2); on('boing', 16.36, -18, 0.4)
for i in range(5): pop(16.92 + i * 0.14, -13, i)
for t in (18.28, 18.52, 18.76, 19.0, 19.2): on('balloon', t, -8, 0.3, 0.02)         # promises burst
place(SFX['moth'], 20.0, dur=0.9, gain_db=-17, fade_in=0.05, fade_out=0.2)
pop(21.52, -11, 1)
for i in range(7): on('page' if i % 2 else 'paper', 23.7 + i * 0.11, -13, 0.16, 0.02)   # the evidence flies up
for i in range(8): on('stamp', 24.64 + i * 0.07, -19, 0.06, 0.01)
for t in (25.36, 25.72, 26.1, 26.46, 26.8): on('msg', t + 0.04, -10, 0.3, 0.03)
for i in range(3): on('stamp', 27.1 + i * 0.27, -7, 0.2, 0.02)
for i in range(5): pop(28.24 + i * 0.18, -15, i)
pop(29.52, -10, 2); on('coins', 29.6, -17, 0.5); on('paper', 30.05, -14, 0.3)
on('whoosh', 30.8, -14, 0.4, 0.15); on('boing', 31.04, -11, 0.5)                    # paper plane, bonk
pop(32.0, -7, 1); on('sparkle', 32.06, -12, 0.8)
on('cloth', 33.48, -11, 0.4); pop(33.7, -7, 0); pop(34.02, -7, 2); boom(34.14, -13, 0.5); pop(34.34, -7, 1); on('sparkle', 34.38, -10, 1.0)
pop(35.56, -10, 0); pop(36.0, -11, 2); on('page', 36.3, -14, 0.25)
pop(38.32, -9, 1); on('boing', 39.9, -10, 0.5); on('gasp', 40.06, -15, 0.5, 0.1); on('stamp', 40.52, -13, 0.2); on('paper', 40.75, -14, 0.4)
place(SFX['curtain'], 42.85, dur=0.9, gain_db=-7, fade_in=0.02, fade_out=0.2); boom(43.3, -9, 0.7); place(SFX['cheer'], 43.25, dur=1.2, gain_db=-14, fade_in=0.05, fade_out=0.4)
on('slam', 44.42, -13, 0.6, 0.05); pop(44.38, -8, 2)
for i in range(3): on('stamp', 45.5 + i * 0.6, -11, 0.2, 0.02)
boom(47.97, -8, 0.7); pop(47.96, -8, 0)
on('coins', 48.7, -16, 0.5); place(SFX['moth'], 50.0, dur=0.8, gain_db=-18, fade_in=0.05, fade_out=0.2)
place(SFX['shred'], 51.05, src_from=0.5, dur=1.0, gain_db=-10, fade_in=0.05, fade_out=0.06)
on('whoosh', 51.95, -10, 0.4, 0.15); on('paper', 52.12, -8, 0.4); on('gasp', 52.3, -12, 0.6, 0.1); on('sparkle', 52.32, -13, 0.8)
on('boing', 54.6, -10, 0.7); pop(55.2, -8, 1)      # the moustache grows
place(SFX['reel'], 55.8, dur=1.15, gain_db=-11, fade_in=0.04, fade_out=0.15); on('coins', 56.95, -11, 0.5); on('kaching', 57.1, -13, 0.5, 0.05)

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
