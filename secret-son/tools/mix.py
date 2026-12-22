"""Mix voice + music + SFX for the COMFY! short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 74.0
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
pizz, sus, amb, bells, whoosh, scratch, hit, pops = map(S, 'music_pizz music_sus amb bells whoosh scratch hit pops'.split())
chuckle, boing, pencil, toll, spray, clink, shing, gasp, cricket, stamp, page, ghost = map(S, 'chuckle boing pencil toll spray clink shing gasp cricket stamp page ghost'.split())

# --- music: playful until COMFY!, dead silence, then scheming; playful again for the revenge ---
bed(pizz, 0.0, 30.72, 0.0, -18, -12, fade_in=0.01, fade_out=0.04)
place(scratch, 31.3, src_from=0.0, dur=0.55, gain_db=-8, fade_in=0.0, fade_out=0.1)            # the word lands
place(cricket, 31.5, src_from=2.0, dur=1.7, gain_db=-20, fade_in=0.05, fade_out=0.3)           # nobody moves
bed(sus, 33.16, 40.56, 0.0, -18, -12, fade_in=0.2, fade_out=0.04)
bed(sus, 41.42, 43.95, 8.0, -18, -10, fade_in=0.1, fade_out=0.1)
bed(pizz, 43.98, 71.05, 0.0, -18, -12, fade_in=0.02, fade_out=0.1)
bed(sus, 72.46, TOTAL, 0.0, -18, -11, fade_in=0.05, fade_out=0.06)
bed(amb, 0.0, 2.88, 3.0, -28, -24, fade_in=0.01, fade_out=0.1); bed(amb, 14.5, 19.8, 10.0, -25, -21, fade_in=0.1, fade_out=0.2)
bed(amb, 23.84, 31.2, 20.0, -27, -23, fade_in=0.15, fade_out=0.05); bed(amb, 53.94, 59.5, 40.0, -27, -23, fade_in=0.15, fade_out=0.2)

# --- action sounds (time = when the sound hits) ---
def pop(t, g=-12, which=0): place(pops, t, src_from=[0.0, 0.3, 0.5, 0.66][which % 4], dur=0.14, gain_db=g, fade_in=0.0, fade_out=0.04)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
print('hit peak', HP, 'whoosh peak', WP)
place(boing, 4.8, gain_db=-13, fade_in=0.0)                                                    # her eye twitches
place(bells, 5.6, src_from=1.0, dur=2.3, gain_db=-14, fade_in=0.05, fade_out=0.7); pop(7.12, -9, 1); pop(7.2, -11, 2)
for i, t in enumerate((8.44, 8.86, 9.32)): pop(t, -7, i)                                       # day 1, day 2, day 3
place(clink, 10.1, src_from=0.0, dur=1.3, gain_db=-14, fade_in=0.02, fade_out=0.4)
place(bells, 11.36, src_from=4.0, dur=0.95, gain_db=-15, fade_in=0.02, fade_out=0.3); pop(11.88, -9, 1)
for i in range(4): pop(12.44 + i * 0.52, -7, i); place(shing, 12.44 + i * 0.52, dur=0.45, gain_db=-20, fade_in=0.0, fade_out=0.2)
place(spray, 20.35, src_from=0.0, dur=1.1, gain_db=-15, fade_in=0.02, fade_out=0.25)
for t in (21.2, 21.36, 21.52, 21.68): place(pencil, t, src_from=0.3, dur=0.13, gain_db=-7, fade_in=0.0, fade_out=0.03)
place(shing, 23.0, dur=1.4, gain_db=-11, fade_in=0.0, fade_out=0.5); pop(23.0, -8, 2)
place(shing, 25.4, dur=1.0, gain_db=-16, fade_in=0.0, fade_out=0.4)
boom(30.78, -7, 0.7)                                                                           # COMFY!
place(gasp, 31.5, src_from=max(0, onset(gasp) - 0.25), dur=1.1, gain_db=-15, fade_in=0.05, fade_out=0.4)
for i in range(6): place(pencil, 33.25 + i * 0.13, src_from=0.3 + i * 0.2, dur=0.05, gain_db=-14, fade_in=0.0, fade_out=0.02)
pop(34.2, -7, 3); boom(34.24, -15, 0.6)                                                        # TERRIBLE
place(gasp, 36.3, src_from=max(0, onset(gasp) - 0.1), dur=0.9, gain_db=-17, fade_in=0.02, fade_out=0.4)
place(stamp, 40.72, dur=0.22, gain_db=0, fade_in=0.0, fade_out=0.05); boom(40.72, -8, 0.8)     # the stamp
place(chuckle, 43.5, src_from=0.0, dur=1.0, gain_db=-14, fade_in=0.02, fade_out=0.3)           # slowly
for i in range(6): place(page, 44.15 + i * 0.17, src_from=max(0, onset(page) - 0.05), dur=0.2, gain_db=-10, fade_in=0.0, fade_out=0.06)
place(pencil, 46.4, src_from=0.0, dur=1.55, gain_db=-12, fade_in=0.02, fade_out=0.1)
place(boing, 51.1, gain_db=-12, fade_in=0.0); place(shing, 51.05, dur=0.8, gain_db=-17, fade_in=0.0, fade_out=0.4)
place(boing, 53.25, gain_db=-12, fade_in=0.0)
for i in range(4): place(stamp, 56.36 + i * 0.24, dur=0.1, gain_db=-17, fade_in=0.0, fade_out=0.04)   # an hour ticks past
place(boing, 58.75, gain_db=-13, fade_in=0.0)
for i in range(4): pop(59.75 + i * 0.45, -14, i)                                               # her face can't decide
for i in range(5): pop(61.75 + i * 0.16, -10, i)
pop(63.4, -8, 1); place(shing, 63.9, dur=0.8, gain_db=-13, fade_in=0.0, fade_out=0.4); boom(64.84, -11, 0.6); place(boing, 64.9, gain_db=-13, fade_in=0.0)
pop(66.72, -8, 2); place(shing, 66.95, dur=1.0, gain_db=-12, fade_in=0.0, fade_out=0.4)        # shades
place(boing, 69.85, gain_db=-13, fade_in=0.0)
place(toll, 71.1, src_from=max(0, onset(toll) - 0.08), dur=2.6, gain_db=-10, fade_in=0.01, fade_out=1.2)
place(ghost, 72.5, src_from=0.0, dur=1.5, gain_db=-17, fade_in=0.05, fade_out=0.2); pop(72.5, -9, 0); pop(72.62, -9, 1)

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
