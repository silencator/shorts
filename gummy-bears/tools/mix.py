"""Mix voice + music + SFX for the gummy-bears short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 82.5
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
pizz, sus = S('music_pizz'), S('music_sus')
pops, pop1, whoosh, hit, scratch, rustle, chew = S('pops'), S('pop1'), S('whoosh'), S('hit'), S('scratch'), S('rustle'), S('chew')

# --- music: playful pizzicato for the happy years, a record scratch on "Then, last night", suspense after ---
bed(pizz, 0.0, 39.2, 0.0, -18, -12, fade_in=0.01, fade_out=0.04)            # starts on frame 1, hard stop on the scratch
bed(sus, 39.95, 63.15, 0.0, -19, -13, fade_in=0.6, fade_out=0.05)          # creeps in after the scratch
bed(sus, 63.15, TOTAL, 8.0, -17, -12, fade_in=0.02, fade_out=0.8)
place(scratch, 39.13, src_from=0.0, dur=0.62, gain_db=-6, fade_in=0.0, fade_out=0.06)   # "Then," - everything changed

# --- action sounds (time = when the sound hits) ---
def pop(t, g=-12, which=0):
    src = [0.0, 0.3, 0.5, 0.66][which % 4]
    place(pops, t, src_from=src, dur=0.14, gain_db=g, fade_in=0.0, fade_out=0.04)
for t in [15.28, 16.40, 17.10]: pop(t - 0.02, -10, int(t))                 # piles pop in on their words
pop(22.70, -10, 1); pop(23.60, -8, 2)                                       # lime, then strawberry
for i in range(12): pop(30.55 + i * 1.4 / 12, -16, i)                       # calendar years flick by
for i in range(13): pop(32.3 + i * 0.1, -15, i + 1)                         # bags land on the table
for t in [0.95, 18.3, 35.05, 43.4]: place(pop1, t, src_from=0.5, dur=0.25, gain_db=-14, fade_in=0.0, fade_out=0.08)  # bear handed over
for a in [12.9, 44.75]: place(rustle, a, src_from=0.5, dur=1.5, gain_db=-17, fade_in=0.05, fade_out=0.3)    # bears slid across the table
place(rustle, 46.75, src_from=1.0, dur=0.9, gain_db=-12, fade_in=0.03, fade_out=0.25)                      # she turns the bag around
place(rustle, 26.2, src_from=1.3, dur=0.8, gain_db=-16, fade_in=0.03, fade_out=0.25)                       # he turns the bag (flashback)
for a, d in [(3.9, 0.9), (36.35, 0.9), (69.95, 1.2), (73.6, 2.6), (80.95, 1.0)]:
    place(chew, a, src_from=10.0 + a % 7, dur=d, gain_db=-20, fade_in=0.05, fade_out=0.25, norm=True)   # chewing
place(hit, 61.95 - 0.19, src_from=0.0, dur=1.6, gain_db=-9, fade_in=0.0, fade_out=0.5)   # "13 years."
place(hit, 50.3 - 0.19, src_from=0.0, dur=1.2, gain_db=-14, fade_in=0.0, fade_out=0.5)   # her face changes

# --- a sound on every transition (out/cuts.json comes from `node render.mjs --cuts`, so picture and sound never drift apart) ---
for t, kind in json.load(open(os.path.join(os.path.dirname(__file__), '..', 'out', 'cuts.json'))):
    k = kind.split()[0]
    if k == 'whip': place(whoosh, t - 0.51, src_from=0.0, dur=0.95, gain_db=-12, fade_in=0.0, fade_out=0.3)     # peak lands on the cut
    elif k == 'zoom': place(whoosh, t - 0.51, src_from=0.0, dur=0.95, gain_db=-14, fade_in=0.0, fade_out=0.3); place(hit, t - 0.19, src_from=0.0, dur=0.7, gain_db=-15, fade_in=0.0, fade_out=0.3)
    else: place(whoosh, t - 0.47, src_from=0.0, dur=0.9, gain_db=-19, fade_in=0.0, fade_out=0.35)                # soft air on push-throughs / pull-backs

mix = voice + bus
peak = np.abs(mix).max()
if peak > 0.98: mix *= 0.98 / peak
out = f'{D}/mix_pre.wav'
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', out], input=mix.astype(np.float32).tobytes())
print('wrote', out, f'{len(mix)/SR:.2f}s  sfx-bus peak {20*np.log10(np.abs(bus).max()+1e-9):.1f} dBFS')
