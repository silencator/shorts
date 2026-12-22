"""Mix voice + music + SFX for the "I'm too busy." short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 75.6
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
pizz, sus, amb, bell, whoosh, scratch, hit, pops = map(S, 'music_pizz music_sus amb bell whoosh scratch hit pops'.split())
cry, kids, slam, tick, boing, sent, ding, gasp, shing, stamp, typing, kettle, page = map(S, 'cry kids slam tick boing sent ding gasp shing stamp typing kettle page'.split())

# --- music: playful excuses, sly when he has had enough, playful coffee run, dead stop at FURIOUS, scheming, playful mass "busy", silence for the tears, tense meeting, playful win ---
bed(pizz, 0.0, 17.68, 0.0, -18, -12, fade_in=0.01, fade_out=0.05)
bed(sus, 17.72, 20.0, 0.0, -18, -11, fade_in=0.05, fade_out=0.06)
bed(pizz, 20.04, 34.62, 0.0, -18, -12, fade_in=0.02, fade_out=0.03)
place(scratch, 34.62, src_from=0.0, dur=0.5, gain_db=-9, fade_in=0.0, fade_out=0.1)
bed(sus, 36.14, 46.62, 2.0, -18, -11, fade_in=0.1, fade_out=0.06)
bed(pizz, 46.66, 52.3, 14.6, -18, -12, fade_in=0.02, fade_out=0.15)
bed(sus, 54.02, 62.46, 12.4, -18, -11, fade_in=0.15, fade_out=0.05)
bed(sus, 64.34, 69.4, 0.0, -18, -11, fade_in=0.05, fade_out=0.08)
bed(pizz, 69.46, TOTAL, 0.0, -18, -11, fade_in=0.02, fade_out=0.05)
for a0, b0, f0 in ((7.34, 8.88, 3), (11.62, 12.85, 12), (17.7, 20.04, 20), (40.16, 46.6, 40), (50.42, 54.0, 60)): bed(amb, a0, b0, f0, -27, -23, fade_in=0.12, fade_out=0.15)   # hallway

# --- action sounds (time = when the sound hits) ---
def pop(t, g=-12, which=0): place(pops, t, src_from=[0.0, 0.3, 0.5, 0.66][which % 4], dur=0.14, gain_db=g, fade_in=0.0, fade_out=0.04)
def boom(t, g, d=1.2): place(hit, t - HP, src_from=0.0, dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
def flip(t, g=-13): place(page, t, src_from=max(0, onset(page) - 0.05), dur=0.22, gain_db=g, fade_in=0.0, fade_out=0.06)
def shine(t, g=-15, d=0.8): place(shing, t, dur=d, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def spring(t, g=-13): place(boing, t, gain_db=g, fade_in=0.0)
def clock(t, n, step, g=-13):
    for i in range(n): place(tick, t + i * step, src_from=i % 10, dur=0.13, gain_db=g, fade_in=0.0, fade_out=0.03)
HP, WP = min(onset(hit), 0.6), onset(whoosh)
print('hit peak', HP, 'whoosh peak', WP)
place(bell, 0.0, src_from=0.3, dur=0.9, gain_db=-19, fade_in=0.0, fade_out=0.5)                # school bell, far away
for i in range(8): flip(2.86 + i * 0.13, -12)                                                  # the tray fills up
place(slam, 3.98, src_from=0.0, dur=0.5, gain_db=-13, fade_in=0.0, fade_out=0.2)
pop(4.38, -9, 1); spring(5.95, -16)                                                            # hand up; the shelf is empty
for i in range(3): flip(6.7 + i * 0.2, -15)                                                    # cards
for i in range(4): pop(7.6 + i * 0.12, -13, i)                                                 # question marks
pop(9.05, -12, 2); pop(10.75, -10, 1)
clock(11.75, 9, 0.12, -12)                                                                     # hours go by
for i in range(12): pop(14.5 + i * 0.05, -14, i)                                               # shelf after shelf
shine(15.12, -13, 0.7); spring(17.15, -13)                                                     # his eye twitches
boom(18.6, -11, 0.9); pop(19.34, -11, 2)
place(bell, 20.0, src_from=0.3, dur=0.7, gain_db=-22, fade_in=0.02, fade_out=0.4)
for i in range(5): pop(21.52 + i * 0.1, -9, i)                                                 # cups
place(kettle, 21.6, src_from=2.6, dur=0.9, gain_db=-20, fade_in=0.1, fade_out=0.3)
for i in range(4): place(ding, 22.62 + i * 0.27, dur=0.3, gain_db=-19, fade_in=0.0, fade_out=0.15)
shine(24.1, -13, 0.7); pop(23.8, -10, 0)                                                       # the boss pays
place(typing, 25.0, src_from=0.8, dur=1.0, gain_db=-21, fade_in=0.05, fade_out=0.2)
clock(26.2, 10, 0.13, -9); place(bell, 27.36, src_from=0.3, dur=0.5, gain_db=-20, fade_in=0.0, fade_out=0.3)
for i in range(5): pop(27.75 + i * 0.12, -14, i)
pop(30.22, -10, 1); clock(30.96, 11, 0.125, -11)                                               # 10:00 ... 0:00
place(sent, 33.98, gain_db=-11, fade_in=0.0, fade_out=0.1); pop(33.92, -9, 0)                  # ORDERED!
boom(34.68, -8, 0.8); place(kettle, 34.72, src_from=2.6, dur=1.35, gain_db=-13, fade_in=0.03, fade_out=0.3)   # she boils over
pop(36.3, -12, 2); shine(37.7, -14, 0.8)
flip(38.6, -12); flip(39.3, -12); place(stamp, 39.94, dur=0.2, gain_db=-9, fade_in=0.0, fade_out=0.05)
for i in range(5): place(stamp, 40.28 + i * 0.17, dur=0.15, gain_db=-7, fade_in=0.0, fade_out=0.04)   # BUSY x5
boom(43.34, -13, 0.6); pop(43.97, -9, 1); spring(45.35, -13)
for i in range(4): pop(46.85 + i * 0.3, -7, i)                                                 # their speech bubbles
for i in range(4): pop(49.32 + i * 0.13, -8, i)                                                # their signs
place(kids, 49.4, src_from=0.9, dur=1.2, gain_db=-14, fade_in=0.03, fade_out=0.3)
place(cry, 53.02, src_from=0.0, dur=1.45, gain_db=-11, fade_in=0.02, fade_out=0.3)
place(cry, 54.5, src_from=2.45, dur=0.8, gain_db=-20, fade_in=0.05, fade_out=0.2)
shine(55.2, -16, 1.0); spring(56.4, -17)
pop(57.75, -11, 0); place(stamp, 59.3, dur=0.2, gain_db=-8, fade_in=0.0, fade_out=0.05)
place(slam, 59.98, src_from=0.0, dur=0.6, gain_db=-5, fade_in=0.0, fade_out=0.25)              # the evidence lands
for i in range(5): flip(60.2 + i * 0.16, -11)
for i in range(5): place(stamp, 61.52 + i * 0.19, dur=0.18, gain_db=-3, fade_in=0.0, fade_out=0.05); boom(61.52 + i * 0.19, -20, 0.2)   # IGNORED x5
place(gasp, 62.42, src_from=0.0, dur=0.4, gain_db=-15, fade_in=0.01, fade_out=0.15); spring(63.22, -14)
boom(64.36, -14, 0.8); pop(66.5, -12, 2)
boom(67.42, -11, 0.9); spring(68.65, -14)                                                      # the lights go down on her
pop(69.6, -12, 0); shine(70.98, -11, 0.9); pop(70.9, -9, 1); pop(71.22, -11, 2)                # shades
for i in range(8): flip(72.15 + i * 0.14, -17)                                                 # chalk tallies
spring(74.45, -14); place(ding, 74.9, dur=0.6, gain_db=-14, fade_in=0.0, fade_out=0.3)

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
