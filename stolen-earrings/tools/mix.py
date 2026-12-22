"""Mix voice + music + SFX for the stolen-earrings short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 54.4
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
    full = x
    x = x[int(src_from * SR):]
    if dur is not None: x = x[:int(dur * SR)]
    x = x.copy()
    if norm:  # loudest 50 ms window of the sound -> voice speech RMS
        m = np.abs(x).mean(1); w = 2400; k = len(m) // w * w
        if k == 0: m = np.pad(m, (0, w)); k = w
        r = np.sqrt((m[:k].reshape(-1, w) ** 2).mean(1)).max(); f = np.abs(full).mean(1); kf = max(w, len(f) // w * w); f = np.pad(f, (0, max(0, kf - len(f)))); rf = np.sqrt((f[:kf].reshape(-1, w) ** 2).mean(1)).max()
        if r < rf / 8: print(f'QUIET SLICE at {at:.2f} (from {src_from:.2f}): {20 * np.log10(r / rf + 1e-9):.0f} dB under its file')
        x *= vref / max(r, rf / 8)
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
play, dark, find, mbox, siren, ding, whoosh, zipp, shing, twinkle = map(S, 'music_play music_dark music_find musicbox siren ding whoosh zip shing twinkle'.split())
gasp, hit, pops, scratch, stamp, boing, poof, skid, flash, dial, typing, angry, bells, sob, buzz = map(S, 'gasp hit pops scratch stamp boing poof skid flash dial typing angry bells sob buzz'.split())
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
def hitat(x, t, g, d, pre=0.08, fo=None): o = max(0, onset(x) - pre); place(x, t - min(pre, onset(x)), src_from=o, dur=d, gain_db=g, fade_in=0.004, fade_out=fo or d * 0.4)
def pop(t, g=-12, which=0): place(pops, t, src_from=[0.0, 0.48, 0.88, 1.48][which % 4], dur=0.22, gain_db=g, fade_in=0.0, fade_out=0.06)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
print('hit peak', HP, 'whoosh peak', WP)

# --- music: playful getting ready, silence on the empty box, a music box for the heirloom, sneaking, suspense, silence for the villain ---
bed(play, 0.0, 6.92, 0.0, -18, -12, fade_in=0.01, fade_out=0.05)
bed(mbox, 8.42, 15.24, 2.0, -17, -11, fade_in=0.15, fade_out=0.25)
bed(find, 15.26, 24.8, 0.0, -18, -12, fade_in=0.05, fade_out=0.1)
bed(dark, 24.86, 32.1, 0.0, -17, -10, fade_in=0.15, fade_out=0.15)
bed(play, 32.14, 35.7, 8.0, -18, -12, fade_in=0.03, fade_out=0.05)
bed(dark, 36.4, 43.56, 4.0, -17, -10, fade_in=0.4, fade_out=0.08)
bed(find, 44.36, 47.78, 0.0, -18, -12, fade_in=0.05, fade_out=0.04)
bed(play, 49.1, TOTAL, 0.0, -18, -11, fade_in=0.03, fade_out=0.06)

# --- action sounds (time = when the sound hits) ---
hitat(shing, 2.0, -17, 0.8)                                                     # her eyes slide to the box
for i in range(5): pop(2.44 + i * 0.1, -17, i)                                  # tiptoe
hitat(poof, 2.98, -7, 0.7); pop(2.98, -9, 1)
place(boing, 4.5, gain_db=-17, fade_in=0.0)
hitat(gasp, 6.44, -15, 0.7); boom(7.0, -7, 1.3); hitat(scratch, 6.86, -14, 0.4)   # the empty box
hitat(twinkle, 8.55, -13, 1.8); hitat(shing, 11.1, -14, 1.1); hitat(twinkle, 14.65, -14, 1.3)
for t in (12.1, 13.65, 14.2): pop(t, -16, 2)
hitat(shing, 16.95, -10, 1.0)                                                   # emeralds in her glasses
pop(18.02, -12, 1); hitat(gasp, 18.05, -19, 0.6)
hitat(twinkle, 20.45, -11, 1.0); pop(20.42, -8, 3)                              # the halo
pop(22.22, -10, 0); place(boing, 22.95, gain_db=-14, fade_in=0.0)
place(zipp, 23.8, src_from=0.2, dur=1.0, gain_db=-14, fade_in=0.03, fade_out=0.2)
for t in (23.97, 24.33, 24.7): place(boing, t, dur=0.35, gain_db=-17, fade_in=0.0, fade_out=0.1)
hitat(gasp, 26.05, -14, 1.2)
boom(27.24, -7, 0.9); place(dial, 27.26, src_from=0.0, dur=0.85, gain_db=-14, fade_in=0.0, fade_out=0.1)
place(siren, 28.08, src_from=3.28, dur=1.5, gain_db=-13, fade_in=0.03, fade_out=0.5)
place(skid, 28.62, dur=1.0, gain_db=-12, fade_in=0.02, fade_out=0.3)
place(zipp, 29.52, src_from=0.0, dur=0.95, gain_db=-9, fade_in=0.01, fade_out=0.15)
boom(30.52, -9, 0.9); hitat(twinkle, 31.02, -9, 1.4); hitat(gasp, 31.6, -13, 0.9); place(boing, 31.7, gain_db=-14, fade_in=0.0)
hitat(shing, 32.68, -11, 1.1); pop(32.66, -9, 2)
place(stamp, 34.6, dur=0.2, gain_db=-14, fade_in=0.0, fade_out=0.05)
hitat(scratch, 35.72, -14, 0.4)
for t in (36.62, 36.9, 37.18): place(buzz, t, src_from=max(0, onset(buzz) - 0.05), dur=0.2, gain_db=-12, fade_in=0.01, fade_out=0.05); place(ding, t, dur=0.5, gain_db=-17, fade_in=0.0, fade_out=0.2)
place(stamp, 38.1, dur=0.22, gain_db=-3, fade_in=0.0, fade_out=0.05); boom(38.1, -13, 0.6)     # SORRY -> NOPE
place(typing, 38.86, src_from=1.0, dur=1.45, gain_db=-12, fade_in=0.03, fade_out=0.1)
for t in (40.14, 40.42, 40.7, 40.95): place(ding, t, dur=0.7, gain_db=-11, fade_in=0.0, fade_out=0.3)
place(angry, 41.4, src_from=2.0, dur=0.75, gain_db=-15, fade_in=0.04, fade_out=0.15)
place(sob, 42.1, src_from=0.2, dur=1.0, gain_db=-14, fade_in=0.03, fade_out=0.2); hitat(shing, 43.08, -15, 0.6)
pop(44.95, -11, 0); hitat(shing, 45.2, -13, 0.8); hitat(poof, 45.45, -16, 0.4)
place(bells, 45.62, src_from=2.0, dur=1.1, gain_db=-14, fade_in=0.03, fade_out=0.3); pop(45.74, -10, 1)
hitat(flash, 46.92, -8, 0.7); hitat(flash, 48.42, -8, 0.7)
boom(47.84, -9, 0.6); place(stamp, 48.38, dur=0.22, gain_db=-1, fade_in=0.0, fade_out=0.05); boom(48.4, -8, 0.9)   # VILLAIN
for i, t in enumerate((49.25, 50.02)): hitat(shing, t, -21, 0.6)
hitat(twinkle, 50.37, -13, 0.6); pop(50.35, -9, 3)
place(angry, 52.2, src_from=5.0, dur=2.2, gain_db=-14, fade_in=0.05, fade_out=0.08)
for i in range(9): pop(52.45 + i * 0.2, -15, i)
place(boing, 53.45, gain_db=-14, fade_in=0.0)

# --- a sound on every transition (out/cuts.json comes from `node render.mjs --cuts`, so picture and sound never drift apart) ---
for t, kind in json.load(open(os.path.join(os.path.dirname(__file__), '..', 'out', 'cuts.json'))):
    k = kind.split()[0]; g = {'whip': -12, 'zoom': -13}.get(k, -19)
    t0 = t - WP
    place(whoosh, max(0, t0), src_from=max(0, -t0), dur=WP + 0.25, gain_db=g, fade_in=0.02, fade_out=0.15)      # its peak lands on the cut

mix = voice + bus
peak = np.abs(mix).max()
if peak > 0.98: mix *= 0.98 / peak
out = f'{D}/mix_pre.wav'
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', out], input=mix.astype(np.float32).tobytes())
print('wrote', out, f'{len(mix)/SR:.2f}s  sfx-bus peak {20*np.log10(np.abs(bus).max()+1e-9):.1f} dBFS')
