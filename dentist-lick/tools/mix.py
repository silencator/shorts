"""Mix voice + music + SFX for the dentist-lick short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 4000 / 60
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
N1 = 'music_pizz music_sus lick licklong squelch alarm shutdown whoosh boing pops mouthpop cricket balloon chomp drill hit shing ding tick scratch suck'.split()
pizz, sus, lick, licklong, squelch, alarm, shutdown, whoosh, boing, pops, mpop, cricket, balloon, chomp, drill, hit, shing, ding, tick, scratch, suck = map(S, N1)

# --- music: playful, then the investigation, playful again after the checkout ---
bed(pizz, 0.0, 9.55, 0.0, -18, -12, fade_in=0.01, fade_out=0.12)
bed(sus, 9.6, 16.42, 0.0, -18, -12, fade_in=0.15, fade_out=0.05)
bed(pizz, 17.55, 26.95, 9.0, -18, -12, fade_in=0.05, fade_out=0.15)
bed(sus, 27.0, 31.75, 7.0, -17, -11, fade_in=0.1, fade_out=0.04)          # "it disappeared": the music stops
bed(sus, 34.6, 38.15, 14.0, -18, -12, fade_in=0.1, fade_out=0.05)
bed(pizz, 40.8, 43.3, 20.0, -19, -13, fade_in=0.05, fade_out=0.05)
bed(pizz, 45.9, 51.8, 0.0, -18, -12, fade_in=0.1, fade_out=0.05)
bed(pizz, 53.0, TOTAL, 9.0, -18, -11.5, fade_in=0.05, fade_out=0.05)

# --- action sounds (time = when the sound hits) ---
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), min(onset(whoosh), 1.2)
def pop(t, g=-12, which=0): place(pops, t, src_from=[0.0, 0.3, 0.5, 0.66][which % 4], dur=0.14, gain_db=g, fade_in=0.0, fade_out=0.04)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def at(x, t, g, dur=None, pre=0.03, fo=0.06):      # its loudest moment lands on t
    o = onset(x); st = max(0, o - pre); place(x, max(0, t - min(o, pre)), src_from=st, dur=dur, gain_db=g, fade_in=0.005, fade_out=fo)
print('hit peak', HP, 'whoosh peak', WP)
P2 = 2 * np.pi / 8.4      # one tongue stroke in the picture
def licks(a, b, g):
    k = int(np.ceil(a / P2))
    while k * P2 < b: place(lick, k * P2, gain_db=g - 2 * (k % 2), fade_in=0.005, fade_out=0.08); k += 1
licks(0.0, 4.4, -13); licks(23.1, 24.4, -14); licks(61.1, 62.5, -12)
place(tick, 1.86, src_from=2.0, dur=0.85, gain_db=-13, fade_in=0.02, fade_out=0.1); at(ding, 2.64, -13, 0.8, fo=0.4)
at(shing, 6.0, -14, 1.0, pre=0.2, fo=0.5); at(boing, 5.95, -15)
at(mpop, 7.3, -10); bed(drill, 8.2, 9.3, 4.0, -26, -22, fade_in=0.08, fade_out=0.1)
at(squelch, 11.5, -13, 0.8, fo=0.3); at(suck, 12.62, -14, 0.9, fo=0.3)
for t in (14.18, 15.08): at(squelch, t, -14, 0.35, fo=0.12)
at(boing, 15.72, -14)
bed(alarm, 16.5, 17.58, 0.0, -17, -15, fade_in=0.02, fade_out=0.08); boom(16.52, -11, 0.7)
place(balloon, 18.0, dur=0.85, gain_db=-12, fade_in=0.03, fade_out=0.1); at(mpop, 18.82, -9); at(shing, 19.1, -17, 0.6, pre=0.05, fo=0.3)
for i in range(3): pop(19.52 + i * 0.62, -7, i); at(boing, 19.6 + i * 0.62, -17)
for i in range(3): at(squelch, 21.34 + np.pi / 19 + i * 2 * np.pi / 9.5, -12, 0.3, fo=0.1)
at(boing, 23.77, -14)
for i in range(4): at(ding, 24.6 + i * 0.4, -27, 0.2, fo=0.1)
for i in range(4): pop(26.25 + i * 0.16, -13, i)
for i in range(3): pop(27.15 + i * 0.22, -11, i)
at(shing, 28.2, -17, 0.8, pre=0.1, fo=0.4); at(squelch, 29.4, -14, 0.5, fo=0.2)
at(boing, 31.36, -13)
at(suck, 31.95, -12, 0.35, pre=0.12, fo=0.08); at(mpop, 32.0, -3)                              # gone
place(cricket, 32.25, src_from=5.0, dur=1.6, gain_db=-21, fade_in=0.05, fade_out=0.2)
at(scratch, 33.86, -10, 0.7, fo=0.15); boom(33.86, -12, 0.8)
at(squelch, 34.8, -14, 0.3, fo=0.1); boom(35.56, -10, 0.5); at(chomp, 35.56, -12)
at(shing, 36.55, -11, 1.2, pre=0.1, fo=0.5); place(licklong, 36.95, dur=1.2, gain_db=-13, fade_in=0.03, fade_out=0.15)
boom(38.26, -7, 1.0); at(squelch, 38.9, -14, 0.4, fo=0.15)                                     # the dentist's hand
at(ding, 40.1, -14, 0.8, fo=0.4)
for i in range(6): pop(42.3 + i * 0.14, -13, i)
place(shutdown, 43.0, dur=1.4, gain_db=-10, fade_in=0.02, fade_out=0.3)
place(cricket, 44.5, src_from=20.0, dur=1.35, gain_db=-19, fade_in=0.05, fade_out=0.2)          # not a word
at(boing, 46.7, -13); at(mpop, 48.75, -13)
for i in range(4): at(ding, 50.2 + i * 0.4, -24, 0.2, fo=0.1)
boom(52.07, -6, 0.7); bed(alarm, 52.1, 52.98, 0.0, -17, -14, fade_in=0.01, fade_out=0.06)
at(shing, 53.95, -17, 0.6, pre=0.05, fo=0.3)
for t in (56.68, 56.9, 57.14): at(chomp, t, -6)
for t in (57.4, 57.65, 57.9): at(chomp, t, -14)
for t in (58.75, 59.45): boom(t, -13, 0.45)                                                    # the finger throbs
at(squelch, 59.55, -13, 0.5, fo=0.2); at(boing, 60.75, -14)
pop(62.66, -7, 1); at(ding, 62.68, -13, 0.7, fo=0.4); pop(62.95, -8, 2)
place(cricket, 63.6, src_from=40.0, dur=1.1, gain_db=-22, fade_in=0.05, fade_out=0.3)
at(ding, 64.76, -9, 0.9, fo=0.5); at(ding, 65.34, -9, 0.9, fo=0.5); boom(65.72, -10, 0.7)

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
