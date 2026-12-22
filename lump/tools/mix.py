"""Mix voice + music + SFX for the lump short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 4040 / 60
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
N1 = 'music_funny1 music_funny2 music_find choir whoosh boing hit ding shing cricket scratch honk squelch stamp monitor splash party sadparty spot slurp buzzer tick cutlery crunch cough mouthpop pops clink'.split()
fun1, fun2, find, choir, whoosh, boing, hit, ding, shing, cricket, scratch, honk, squelch, stamp, monitor, splash, party, sadparty, spot, slurp, buzzer, tick, cutlery, crunch, cough, mpop, pops, clink = map(S, N1)

# --- music: playful, investigation, playful, investigation, dinner; it stops dead on the punchlines (each cue is only about 13 s long) ---
bed(fun1, 0.0, 12.95, 0.0, -18, -12, fade_in=0.01, fade_out=0.2)
bed(find, 13.0, 22.5, 0.0, -17, -11.5, fade_in=0.15, fade_out=0.2)
bed(fun2, 22.55, 28.45, 0.0, -18, -12, fade_in=0.05, fade_out=0.05)          # stops when the stone shoots out
bed(fun1, 29.9, 31.5, 8.0, -15, -10, fade_in=0.02, fade_out=0.03)            # party... until "Except"
bed(find, 32.75, 43.1, 0.0, -17, -11.5, fade_in=0.15, fade_out=0.15)
bed(fun2, 43.18, 46.56, 0.0, -17, -11.5, fade_in=0.05, fade_out=0.02)        # dead stop on the CRUNCH
bed(find, 48.86, 52.2, 6.0, -17, -12, fade_in=0.1, fade_out=0.05)
place(choir, 55.5, src_from=1.6, dur=3.2, gain_db=-14, fade_in=0.15, fade_out=0.8)
bed(fun1, 57.3, 59.08, 8.0, -16, -11, fade_in=0.2, fade_out=0.03)            # silence on "Nothing."
bed(fun2, 59.92, TOTAL, 0.0, -18, -11.5, fade_in=0.05, fade_out=0.05)

# --- action sounds (time = when the sound hits) ---
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), min(onset(whoosh), 1.2)
def pop(t, g=-12, which=0): place(pops, t, src_from=[0.0, 0.3, 0.5, 0.66][which % 4], dur=0.14, gain_db=g, fade_in=0.0, fade_out=0.04)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def at(x, t, g, dur=None, pre=0.03, fo=0.06):      # its loudest moment lands on t
    o = onset(x); st = max(0, o - pre); place(x, max(0, t - min(o, pre)), src_from=st, dur=dur, gain_db=g, fade_in=0.005, fade_out=fo)
print('hit peak', HP, 'whoosh peak', WP)
at(mpop, 0.06, -9); at(squelch, 1.36, -15, 0.35, fo=0.1); at(boing, 1.46, -10); at(mpop, 1.44, -9)          # the lump appears
for i in range(5): pop(3.24 + i * 0.31, -9, i)                                                              # ages flip
place(tick, 3.24, src_from=0.0, dur=1.26, gain_db=-14, fade_in=0.02, fade_out=0.08); at(ding, 4.5, -14, 0.8, fo=0.4)
at(boing, 5.1, -16)
at(honk, 6.74, -13, 0.42, fo=0.1); at(mpop, 7.96, -7); at(boing, 8.0, -12)
at(ding, 9.9, -18, 0.5, fo=0.3)
boom(11.08, -9, 0.8); at(stamp, 11.08, -8)                                                                  # MUMPS
for i in range(3): at(boing, 11.72 + i * 0.45, -14)                                                         # hops back with a suitcase
at(squelch, 11.7, -17, 0.35, fo=0.1)
at(stamp, 14.95, -4); boom(14.95, -10, 0.6)                                                                 # NONSENSE
for i in range(2): at(ding, 15.86 + i * 0.32, -23, 0.2, fo=0.1)
at(spot, 16.54, -12, 0.6, fo=0.3); at(boing, 16.8, -15)                                                     # searchlights, lampshade
place(tick, 17.7, src_from=0.0, dur=0.9, gain_db=-13, fade_in=0.05, fade_out=0.05); at(buzzer, 18.62, -15, 0.4, fo=0.1)
at(spot, 19.82, -8, 1.0, fo=0.5); at(shing, 19.98, -18, 0.7, pre=0.1, fo=0.4)                               # LOOK AT ME
place(cricket, 20.75, src_from=5.0, dur=0.8, gain_db=-22, fade_in=0.05, fade_out=0.2)
at(slurp, 21.95, -14, 0.5, pre=0.3, fo=0.15)
at(slurp, 24.7, -9, 0.6, pre=0.45, fo=0.1)
at(splash, 25.08, -9, 1.6, pre=0.1, fo=0.8); at(squelch, 25.7, -12, 0.4, fo=0.1)                            # the flood; something shifts
place(cough, 26.95, src_from=0.0, dur=1.0, gain_db=-11, fade_in=0.01, fade_out=0.12)
at(mpop, 28.5, -3); at(clink, 28.92, -7, 0.5, fo=0.2)                                                       # stone
at(shing, 29.35, -14, 0.8, pre=0.1, fo=0.4)
place(party, 30.0, src_from=0.0, dur=1.5, gain_db=-11, fade_in=0.01, fade_out=0.06)
for i in range(3): pop(30.02 + i * 0.13, -10, i)
at(scratch, 31.55, -6, 0.75, fo=0.15)                                                                       # "Except"
boom(32.7, -13, 0.6); at(boing, 32.5, -14)
place(monitor, 33.5, src_from=0.0, dur=1.25, gain_db=-20, fade_in=0.03, fade_out=0.1)
at(clink, 34.85, -11, 0.5, fo=0.2); at(shing, 35.0, -16, 0.6, pre=0.08, fo=0.3)
at(sadparty, 35.9, -13, 0.55, fo=0.2)                                                                       # "Still nothing"
place(tick, 36.8, src_from=0.0, dur=1.1, gain_db=-13, fade_in=0.03, fade_out=0.06)
for i in range(3): at(mpop, 38.05 + i * 0.27, -13, 0.2)                                                     # needles
at(buzzer, 39.25, -16, 0.4, fo=0.1)
place(cricket, 40.1, src_from=20.0, dur=0.85, gain_db=-20, fade_in=0.05, fade_out=0.2)
place(sadparty, 42.55, src_from=0.0, dur=0.62, gain_db=-12, fade_in=0.01, fade_out=0.15)                    # candles out
for i in range(3): pop(43.36 + i * 0.12, -9, i)
at(shing, 44.82, -14, 0.8, pre=0.1, fo=0.4); at(cutlery, 45.5, -15, 0.4, fo=0.1)
at(squelch, 45.8, -14, 0.3, fo=0.1)
at(crunch, 46.62, 0, 0.6, pre=0.1, fo=0.2); boom(46.62, -6, 0.9)                                            # CRUNCH
at(mpop, 47.84, -4); at(clink, 48.3, -13, 0.4, fo=0.15); boom(48.3, -15, 0.4)
at(shing, 50.05, -13, 0.9, pre=0.1, fo=0.5)
boom(52.24, -10, 0.7); at(boing, 52.72, -10); at(mpop, 52.74, -5)                                           # the moment it came out
for i in range(6): pop(54.4 + i * 0.24, -11, i)
place(tick, 54.4, src_from=0.0, dur=1.2, gain_db=-15, fade_in=0.02, fade_out=0.06)
boom(56.4, -9, 0.6); at(stamp, 56.4, -10); at(shing, 56.65, -14, 0.9, pre=0.1, fo=0.5)                      # FOR RENT
place(party, 58.1, src_from=0.0, dur=0.97, gain_db=-13, fade_in=0.01, fade_out=0.04)
at(ding, 59.64, -14, 0.27, fo=0.12)                                                                         # the grin in the silence
at(boing, 60.1, -17); at(ding, 61.5, -20, 0.3, fo=0.15); at(clink, 62.16, -12, 0.4, fo=0.15)
for i in range(3): at(mpop, 62.7 + i * 0.14, -13, 0.12)
boom(63.85, -8, 0.8); at(ding, 63.87, -10, 0.9, fo=0.5); at(shing, 63.8, -15, 0.8, pre=0.05, fo=0.4)        # BEST DOCTOR
at(cutlery, 65.25, -15, 0.4, fo=0.1); at(mpop, 66.2, -12)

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
