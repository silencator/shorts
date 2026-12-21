"""Mix voice + music + SFX for the ex-wedding short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 61.6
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
pizz, funk, walla = S('music_pizz'), S('music_funk'), S('walla')

# --- music ---
bed(pizz, 0.0, 47.55, 0.0, -17, -11, fade_in=0.02, fade_out=0.04)        # hard stop on the record scratch
bed(pizz, 48.75, 57.35, 20.0, -19, -14, fade_in=0.8, fade_out=0.25)       # creeps back after the silence
bed(funk, 57.35, TOTAL, 0.0, -13, -9, fade_in=0.02, fade_out=1.6)        # disco ball lights up
# --- room tone / crowd murmur ---
bed(walla, 0.0, 47.55, 30.0, -27, -23, fade_in=0.6, fade_out=0.05)
bed(walla, 52.9, TOTAL, 80.0, -26, -21, fade_in=0.4, fade_out=1.6)
# --- sfx (time = when the sound should hit) ---
clink = S('clink')
for k, t in enumerate([19.45, 19.68, 19.91]):                              # spoon on glass: "Then came her speech"
    place(clink, t, src_from=0.15 + [0, 1.8, 3.3][k], dur=0.7, gain_db=-7, fade_out=0.25)
place(S('feedback'), 20.55, src_from=0.1, dur=0.75, gain_db=-20, fade_in=0.05, fade_out=0.3)   # mic squeal as she grabs the mic
place(S('chair'), 23.55, src_from=1.0, dur=1.0, gain_db=-9, fade_out=0.3)                     # "We stood."
place(S('chair'), 23.7, src_from=2.4, dur=0.9, gain_db=-11, fade_out=0.3)
place(S('laugh'), 18.45, src_from=0.0, dur=1.6, gain_db=-17, fade_in=0.05, fade_out=0.6)      # exes laugh it off
place(S('gasp'), 40.3, src_from=0.35, dur=2.2, gain_db=-8, fade_in=0.05, fade_out=0.7)       # "peed on her"
place(S('scratch'), 47.15, src_from=0.0, dur=0.62, gain_db=-5, fade_in=0.0, fade_out=0.06)    # music stops -> "Silence."
place(S('laugh'), 53.15, src_from=0.0, dur=3.2, gain_db=-11, fade_in=0.05, fade_out=0.9)      # "Everyone laughed"

# --- transition whooshes (cut times read from film.js TRANS, so picture and sound never drift apart) ---
import re
_tr = open(os.path.join(os.path.dirname(__file__), '..', 'film.js')).read().split('export const TRANS')[1].split('};')[0]
whoosh, zw = S('whoosh'), S('zoomwhoosh')
for t, kind in re.findall(r"(\d+\.\d+): \['(whip|zoom)'", _tr):
    t = float(t)
    if kind == 'whip': place(whoosh, t - 0.70, src_from=0.0, dur=1.05, gain_db=-11, fade_in=0.0, fade_out=0.3)   # peak lands on the cut
    else: place(zw, t - 0.80, src_from=0.0, dur=1.3, gain_db=-11, fade_in=0.0, fade_out=0.4)

mix = voice + bus
peak = np.abs(mix).max()
if peak > 0.98: mix *= 0.98 / peak
out = f'{D}/mix_pre.wav'
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', out], input=mix.astype(np.float32).tobytes())
print('wrote', out, f'{len(mix)/SR:.2f}s  sfx-bus peak {20*np.log10(np.abs(bus).max()+1e-9):.1f} dBFS')
