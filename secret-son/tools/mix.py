"""Mix voice + music + SFX for the shoebox short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 76.4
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
senti, piano, tension, calm, whoosh, vibrate, notif, pops, shopbell, ringbox, glint = map(S, 'music_senti music_piano music_tension music_calm whoosh vibrate notif pops shopbell ringbox glint'.split())
lid, photo, swing, laugh, wind, hit, heart, clock, envelope, rain, typing, blocked, birds = map(S, 'lid photo swing laugh wind boom heart clock envelope rain typing blocked birds'.split())

# loudest 7 s of the warm piece, for the proposal
_e = (senti ** 2).mean(1); _k = len(_e) // SR; _e = _e[:_k * SR].reshape(-1, SR).mean(1); SWELL = float(np.argmax(np.convolve(_e[:-8], np.ones(6), 'valid'))); print('swell from', SWELL, 's')

# --- music: light piano, tension from the message on, then almost nothing for Sam; the warm piece carries the second half ---
bed(piano, 0.0, 2.1, 0.0, -18, -13, fade_in=0.01, fade_out=0.25)
bed(tension, 2.2, 6.5, 0.0, -19, -13, fade_in=0.15, fade_out=0.4)
bed(calm, 6.3, 17.9, 0.0, -18, -12, fade_in=0.4, fade_out=0.5)
bed(tension, 18.6, 29.5, 4.0, -19, -13, fade_in=0.3, fade_out=0.9)
bed(calm, 30.9, 33.78, 0.0, -21, -15, fade_in=0.6, fade_out=0.35)                              # Sam on the swing
bed(senti, 37.9, 42.3, 0.0, -21, -16, fade_in=1.6, fade_out=0.3)
bed(tension, 42.3, 48.2, 16.0, -19, -13, fade_in=0.1, fade_out=0.5)
bed(senti, 48.0, 70.4, 6.0, -19, -14, fade_in=0.8, fade_out=0.5)
bed(senti, 70.2, TOTAL, SWELL, -16, -8, fade_in=0.4, fade_out=0.08)                               # the proposal

# --- places ---
bed(birds, 9.76, 11.7, 5.0, -29, -24, fade_in=0.1, fade_out=0.15); bed(birds, 14.9, 17.5, 20.0, -28, -23, fade_in=0.1, fade_out=0.15)
bed(birds, 31.7, 33.78, 40.0, -28, -22, fade_in=0.15, fade_out=0.2)
bed(wind, 33.6, 37.9, 10.0, -26, -20, fade_in=0.3, fade_out=0.7)                               # the empty swing: wind and a rope, nothing else
place(swing, 33.9, src_from=1.0, dur=2.3, gain_db=-21, fade_in=0.2, fade_out=0.5)
bed(rain, 36.0, 37.8, 10.0, -25, -20, fade_in=0.3, fade_out=0.4); bed(rain, 41.0, 42.3, 20.0, -26, -21, fade_in=0.15, fade_out=0.1)
bed(rain, 50.36, 54.86, 30.0, -30, -25, fade_in=0.2, fade_out=0.3); bed(rain, 55.98, 58.2, 40.0, -30, -25, fade_in=0.2, fade_out=0.3)

# --- action sounds (time = when the sound hits) ---
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
def at(x, t, g, dur, fo=0.1):   # loudest moment of the sound lands on t
    o = onset(x); lead = min(o, 0.12); place(x, t - lead, src_from=o - lead, dur=dur + lead, gain_db=g, fade_in=0.01, fade_out=fo)
def pop(t, g=-12): place(pops, t, dur=0.3, gain_db=g, fade_in=0.0, fade_out=0.06)
def boom(t, g, d=1.2): place(hit, t - HP, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
print('hit peak', HP, 'whoosh peak', WP)
place(glint, 0.0, src_from=max(0, onset(glint) - 0.05), dur=1.2, gain_db=-15, fade_in=0.0, fade_out=0.6)
place(shopbell, 0.05, dur=1.3, gain_db=-22, fade_in=0.0, fade_out=0.6)
place(vibrate, 2.1, dur=0.7, gain_db=-13, fade_in=0.01, fade_out=0.1); at(notif, 2.12, -13, 0.45)
boom(4.42, -14, 0.9); pop(4.92, -11); pop(5.3, -11)                                            # who is in the picture?
for t in (10.3, 10.6): pop(t, -19)
for t in (13.86, 14.08, 14.3): pop(t, -12)
for t in (16.2, 16.6): pop(t, -13)
at(glint, 17.65, -17, 0.9, 0.5)
place(vibrate, 18.9, dur=0.6, gain_db=-13, fade_in=0.01, fade_out=0.1); at(notif, 18.95, -13, 0.45)
at(notif, 20.2, -16, 0.4); at(notif, 21.0, -16, 0.4)
place(envelope, 22.3, src_from=max(0, onset(envelope) - 0.3), dur=1.0, gain_db=-14, fade_in=0.05, fade_out=0.3)
at(notif, 24.1, -16, 0.4); at(blocked, 25.4, -13, 0.6, 0.2); boom(25.44, -13, 0.6)
for i in range(4): pop(26.5 + i * 0.12, -15)
place(typing, 27.6, dur=0.5, gain_db=-20, fade_in=0.02, fade_out=0.1)
for t in (28.16, 28.52, 28.84, 29.08): at(notif, t, -15, 0.3)
place(photo, 29.45, src_from=0.0, dur=0.6, gain_db=-19, fade_in=0.01, fade_out=0.2)
place(laugh, 31.85, dur=1.7, gain_db=-23, fade_in=0.05, fade_out=0.5)                          # Sam, far away
place(envelope, 38.6, src_from=max(0, onset(envelope) - 0.05), dur=0.7, gain_db=-17, fade_in=0.02, fade_out=0.3)   # the photo tears
for i in range(6): pop(39.62 + i * 0.24, -20)
place(heart, 42.4, src_from=0.0, dur=1.7, gain_db=-12, fade_in=0.05, fade_out=0.3); boom(43.24, -13, 0.8)
for i in range(18): place(photo, 44.4 + i * 0.072, src_from=max(0, onset(photo) - 0.01), dur=0.07, gain_db=-17, fade_in=0.0, fade_out=0.02)
at(ringbox, 47.44, -8, 0.25)
at(lid, 51.05, -11, 0.4); at(lid, 51.45, -16, 0.4)
for i in range(6): place(photo, 51.7 + i * 0.1, src_from=max(0, onset(photo) - 0.02), dur=0.14, gain_db=-19, fade_in=0.0, fade_out=0.05)
place(photo, 54.1, dur=0.5, gain_db=-20, fade_in=0.0, fade_out=0.2)
place(typing, 60.2, dur=0.75, gain_db=-15, fade_in=0.01, fade_out=0.05); place(typing, 61.15, src_from=1.5, dur=0.6, gain_db=-16, fade_in=0.01, fade_out=0.05)
place(clock, 62.0, src_from=0.0, dur=1.3, gain_db=-16, fade_in=0.05, fade_out=0.3)
place(photo, 66.1, dur=0.5, gain_db=-21, fade_in=0.0, fade_out=0.2)
at(ringbox, 71.0, -11, 0.3); at(glint, 71.5, -13, 1.6, 0.8); at(glint, 72.9, -19, 1.0, 0.5)
at(glint, 75.1, -12, 1.25, 0.4); pop(73.95, -16); pop(74.8, -16)

# --- a sound on every transition (out/cuts.json comes from `node render.mjs --cuts`, so picture and sound never drift apart) ---
for t, kind in json.load(open(os.path.join(os.path.dirname(__file__), '..', 'out', 'cuts.json'))):
    k = kind.split()[0]; g = {'whip': -13, 'zoom': -13, 'soft': -28}.get(k, -20)
    if 33.5 < t < 37.7: continue            # no whoosh over the empty swing and the shoes
    t0 = t - WP
    place(whoosh, max(0, t0), src_from=max(0, -t0), dur=WP + 0.45, gain_db=g, fade_in=0.05, fade_out=0.3)      # its peak lands on the cut

mix = voice + bus
peak = np.abs(mix).max()
if peak > 0.98: mix *= 0.98 / peak
out = f'{D}/mix_pre.wav'
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', out], input=mix.astype(np.float32).tobytes())
print('wrote', out, f'{len(mix)/SR:.2f}s  sfx-bus peak {20*np.log10(np.abs(bus).max()+1e-9):.1f} dBFS')
