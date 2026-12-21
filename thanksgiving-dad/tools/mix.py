"""Mix voice + music + SFX for the Thanksgiving short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 48.0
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
pizz, sus, amb = S('music_pizz'), S('music_sus'), S('amb')
pops, whoosh, hit, scratch, scream, spit, cricket = S('pops'), S('whoosh'), S('hit'), S('scratch'), S('scream'), S('spit'), S('cricket')
typing, gasp, stamp, laugh, clock, clink = S('typing'), S('gasp'), S('stamp'), S('kidlaugh'), S('clock'), S('clink')

# --- music: playful pizzicato until the question, dead silence, then comic suspense; it stops again for "VERY inappropriate" ---
bed(pizz, 0.0, 15.95, 0.0, -18, -12, fade_in=0.01, fade_out=0.04)
place(scratch, 15.93, src_from=0.0, dur=0.42, gain_db=-7, fade_in=0.0, fade_out=0.08)          # the question lands
place(cricket, 16.3, src_from=1.0, dur=1.05, gain_db=-17, fade_in=0.05, fade_out=0.15)         # nobody moves
bed(sus, 18.34, 36.4, 0.0, -18, -13, fade_in=0.3, fade_out=0.3)
bed(sus, 37.0, 40.33, 8.0, -19, -13, fade_in=0.3, fade_out=0.04)
bed(pizz, 43.8, TOTAL, 16.0, -18, -11, fade_in=0.15, fade_out=0.12)
bed(amb, 0.0, 15.95, 1.0, -27, -23, fade_in=0.01, fade_out=0.03)                               # the family, talking and eating

# --- action sounds (time = when the sound hits) ---
def pop(t, g=-12, which=0):
    place(pops, t, src_from=[0.0, 0.3, 0.5, 0.66][which % 4], dur=0.14, gain_db=g, fade_in=0.0, fade_out=0.04)
place(clink, 0.35, src_from=2.55, dur=0.8, gain_db=-13, fade_in=0.03, fade_out=0.4)            # cheers
pop(11.18, -9, 1); pop(11.42, -8, 2)                                                           # cap on, shades on
for i in range(5): place(pops, 12.6 + i * 0.286, src_from=0.0, dur=0.09, gain_db=-21, fade_in=0.0, fade_out=0.05)   # footsteps
place(stamp, 17.72, dur=0.2, gain_db=-8, fade_in=0.0, fade_out=0.05); place(stamp, 17.94, dur=0.2, gain_db=-15, fade_in=0.0, fade_out=0.05)   # the phone lands, bounces
place(gasp, 18.3, src_from=1.9, dur=1.2, gain_db=-13, fade_in=0.05, fade_out=0.35)             # horrified
place(spit, 21.56, src_from=0.45, dur=0.65, gain_db=-5, fade_in=0.01, fade_out=0.2)            # the spit take
place(scream, 22.8, src_from=0.55, dur=2.0, gain_db=-9, fade_in=0.04, fade_out=0.8)            # everyone screams
place(laugh, 27.4, src_from=11.9, dur=1.6, gain_db=-16, fade_in=0.08, fade_out=0.5)
for i in range(5): pop(29.72 + i * 0.13, -11, i)                                               # question marks
place(clock, 30.98, src_from=0.0, dur=1.05, gain_db=-11, fade_in=0.02, fade_out=0.1)           # ten minutes fly by
place(laugh, 32.0, src_from=26.8, dur=3.6, gain_db=-17, fade_in=0.1, fade_out=0.8)
place(typing, 34.95, src_from=0.9, dur=1.1, gain_db=-9, fade_in=0.01, fade_out=0.08); pop(36.12, -8, 3)   # typing, results
place(hit, 37.15 - 0.12, src_from=0.0, dur=1.0, gain_db=-14, fade_in=0.0, fade_out=0.5)        # it dawns on him
place(hit, 40.36 - 0.12, src_from=0.0, dur=1.8, gain_db=-7, fade_in=0.0, fade_out=0.6)         # VERY
place(stamp, 41.5, dur=0.2, gain_db=-14, fade_in=0.0, fade_out=0.05)                           # shades hit the floor
place(cricket, 42.0, src_from=3.0, dur=1.7, gain_db=-21, fade_in=0.1, fade_out=0.3)            # the whole family stares
place(gasp, 44.42, src_from=2.9, dur=0.9, gain_db=-11, fade_in=0.03, fade_out=0.3)             # even grandma
place(stamp, 45.72, dur=0.22, gain_db=0, fade_in=0.0, fade_out=0.05); place(hit, 45.72 - 0.12, src_from=0.0, dur=0.8, gain_db=-9, fade_in=0.0, fade_out=0.35)   # REVOKED
pop(46.74, -9, 0)                                                                              # cap gone

# --- a sound on every transition (out/cuts.json comes from `node render.mjs --cuts`, so picture and sound never drift apart) ---
for t, kind in json.load(open(os.path.join(os.path.dirname(__file__), '..', 'out', 'cuts.json'))):
    k = kind.split()[0]; g = {'whip': -12, 'zoom': -13}.get(k, -19)
    place(whoosh, max(0, t - 0.5), src_from=0.37, dur=0.95, gain_db=g, fade_in=0.02, fade_out=0.35)      # its peak (0.87 s in) lands on the cut
    if k == 'zoom' and t < 40: place(hit, t - 0.12, src_from=0.0, dur=0.7, gain_db=-14, fade_in=0.0, fade_out=0.3)

mix = voice + bus
peak = np.abs(mix).max()
if peak > 0.98: mix *= 0.98 / peak
out = f'{D}/mix_pre.wav'
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', out], input=mix.astype(np.float32).tobytes())
print('wrote', out, f'{len(mix)/SR:.2f}s  sfx-bus peak {20*np.log10(np.abs(bus).max()+1e-9):.1f} dBFS')
