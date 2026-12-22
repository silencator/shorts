"""Mix voice + music + SFX for the student-debt short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 4016 / 60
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
F = {n: S(n) for n in 'away beep birds chain cheer chime cricket factory garage heart hit hug kaching letter money music_open music_senti music_sorrow music_sus pops ratchet shing sniff stamp start whoosh'.split()}
whoosh, hit = F['whoosh'], F['hit']

# --- music: light opening, tension at "a few weeks later", nothing when the garage is empty, warm for the bike, sorrow when it is sold, warm to the end ---
bed(F['music_open'], 0.0, 11.9, 0.0, -18, -12, fade_in=0.01, fade_out=0.25)
bed(F['music_senti'], 11.9, 27.4, 0.0, -18, -12, fade_in=0.15, fade_out=0.3)
bed(F['music_sus'], 27.36, 29.32, 0.0, -17, -11, fade_in=0.1, fade_out=0.08)              # then only the voice and a cricket: "how he actually got the money"
bed(F['music_senti'], 32.24, 43.86, 20.0, -18, -12, fade_in=0.05, fade_out=0.06)          # stops dead on "And he sold it"
bed(F['music_sorrow'], 44.94, 53.0, 0.0, -19, -13, fade_in=0.4, fade_out=0.3)             # "guilty" is left alone
bed(F['music_senti'], 54.22, 57.3, 44.0, -18, -12, fade_in=0.15, fade_out=0.25)
bed(F['music_sorrow'], 57.26, 60.7, 30.0, -19, -13, fade_in=0.2, fade_out=0.25)
bed(F['music_senti'], 60.6, TOTAL, 60.0, -17, -10, fade_in=0.2, fade_out=0.06)
# ambience
for a, b in ((15.28, 19.12), (42.12, 43.88)): bed(F['factory'], a, b, a, -25, -21, fade_in=0.08, fade_out=0.1)
for a, b in ((12.76, 13.9), (25.66, 28.5), (30.88, 32.24), (54.22, 57.26), (60.68, 66.9)): bed(F['birds'], a, b, a * 0.4, -31, -26, fade_in=0.08, fade_out=0.1)
bed(F['cricket'], 29.3, 30.88, 3.0, -30, -24, fade_in=0.1, fade_out=0.1); bed(F['cricket'], 53.5, 54.2, 8.0, -32, -25, fade_in=0.1, fade_out=0.1)

# --- action sounds (time = when the sound hits) ---
def onset(x):
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
def pop(t, g=-12, which=0): place(F['pops'], t, src_from=[0.0, 0.3, 0.5, 0.66][which % 4], dur=0.14, gain_db=g, fade_in=0.0, fade_out=0.04)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def sh(t, g=-15, d=0.9): place(F['shing'], t, dur=d, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def p(n, t, src, d, g, fi=0.02, fo=None): place(F[n], t, src_from=src, dur=d, gain_db=g, fade_in=fi, fade_out=d * 0.4 if fo is None else fo)
p('letter', 0.05, 0.5, 0.9, -17); p('letter', 1.3, 2.2, 0.7, -13); boom(3.28, -11, 0.7); p('letter', 3.4, 1.0, 0.5, -18)
p('stamp', 6.0, 0.0, 0.26, -1, 0.0, 0.05); boom(6.02, -8, 0.9); sh(6.1, -18)                              # PAID IN FULL
p('beep', 6.6, 0.0, 0.5, -20)
for i in range(11): pop(9.3 + i * 0.1, -20, i)                                                              # the balance counts up
p('kaching', 10.4, 0.0, 1.3, -14); pop(10.5, -9, 1)
p('chime', 12.25, 0.0, 1.3, -18); p('cheer', 12.78, 0.0, 1.35, -14, 0.03); pop(12.8, -10, 2)
p('letter', 14.0, 2.4, 0.35, -20)
for i in range(3): p('chain', 16.65 + i * 0.28, 2.5, 0.14, -21, 0.0, 0.05)
for i in range(3): pop(17.52 + i * 0.52, -8, i); p('ratchet', 17.6 + i * 0.52, 4.0, 0.34, -17, 0.0)
p('money', 19.48, 0.0, 0.5, -13, 0.0)                                                                       # the coin
p('sniff', 20.1, 0.0, 0.5, -17); p('sniff', 21.35, 3.0, 0.6, -19); p('sniff', 22.95, 1.5, 0.35, -16)
pop(23.72, -11, 0)
p('garage', 28.0, 1.2, 1.2, -15, 0.15, 0.3); boom(29.34, -11, 1.3)                                          # the empty place
p('money', 31.48, 10.4, 0.75, -13, 0.03); p('kaching', 31.62, 0.0, 1.0, -18)
p('start', 32.2, 0.3, 1.9, -13, 0.03, 0.8); sh(32.6, -14); sh(33.4, -17); sh(34.3, -17)
for i in range(8): t = 35.34 + i * 0.185 + 0.15; p('ratchet', t, 1.0 if i % 2 else 4.0, 0.15, -13, 0.0, 0.05); pop(t, -12, i)   # part by part
sh(36.85, -15); p('heart', 37.7, 0.0, 0.8, -15)
p('away', 38.3, 0.4, 1.95, -15, 0.1, 0.3); sh(39.7, -17)
p('letter', 40.7, 2.4, 0.3, -21); sh(41.2, -15)
for i in range(14): pop(42.2 + 1.1 * (i / 14), -17, i)
p('away', 43.85, 0.45, 1.9, -11, 0.02, 1.0)                                                                 # he sold it
for i in range(4): p('letter', 45.0 + i * 0.19, 2.6, 0.16, -14, 0.02, 0.05)                                 # the eraser
p('chime', 45.8, 0.0, 1.0, -17); pop(45.82, -9, 1)
p('away', 47.4, 3.0, 1.6, -17, 0.15, 0.3)
pop(49.84, -5, 0); boom(49.84, -13, 0.8)                                                                    # gone
sh(51.6, -16); p('chime', 51.55, 0.0, 0.9, -20)
p('sniff', 52.6, 0.0, 0.45, -18); p('sniff', 53.75, 3.0, 0.45, -18)
p('chain', 54.3, 0.0, 0.6, -20); boom(54.95, -12, 0.6); p('chain', 54.93, 2.4, 1.3, -10, 0.0); sh(54.97, -17)
boom(55.52, -9, 0.7); p('garage', 56.35, 1.4, 1.0, -14, 0.1, 0.5)                                           # the rock rolls off
p('start', 58.7, 1.5, 1.05, -25, 0.2, 0.4)                                                                  # an engine that is not there
sh(60.9, -15); p('chime', 60.85, 0.0, 0.9, -19); pop(61.95, -13, 1)
p('cheer', 63.1, 0.3, 1.6, -18, 0.1); p('heart', 64.0, 0.0, 0.7, -18)
p('garage', 64.75, 1.2, 1.5, -14, 0.1, 0.6); boom(65.5, -11, 0.7); sh(65.7, -15); p('hug', 65.95, 0.0, 0.4, -16)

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
