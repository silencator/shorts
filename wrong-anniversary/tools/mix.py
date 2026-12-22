"""Mix voice + music + SFX for the wrong-anniversary short.  python3 tools/mix.py  ->  audio/mix_pre.wav
Levels are relative to the voice's speech RMS. Final loudness (-14 LUFS, -1.5 dBTP) is done with ffmpeg loudnorm."""
import json, subprocess, numpy as np, os
SR, TOTAL = 48000, 66.4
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
YR4 = [28.12 + 0.44 * i for i in range(4)]; PINGS = (57.87, 58.03, 58.19)
names = 'music_jazz music_pizz music_sus amb sizzle laugh giggle whoosh clink scratch heart typing ping hit page boing pop shutter shing gasp tick marker door'.split()
jazz, pizz, sus, amb, sizzle, laugh, giggle, whoosh, clink, scratch, heart, typing, ping, hit, page, boing, pops, shutter, shing, gasp, tick, marker, door = map(S, names)

# --- music: dinner jazz until "Except", tiptoe pizzicato for the mix-up, dread when he realises, jazz again once she laughs ---
bed(jazz, 0.0, 19.26, 0.0, -18, -12, fade_in=0.01, fade_out=0.04)
place(scratch, 19.24, src_from=0.0, dur=0.6, gain_db=-8, fade_in=0.0, fade_out=0.1)                # "Except,"
bed(jazz, 21.5, 31.02, 19.3, -18, -12, fade_in=0.15, fade_out=0.05)
bed(pizz, 31.1, 53.72, 0.0, -18, -12, fade_in=0.02, fade_out=0.08)
bed(sus, 54.0, 56.5, 0.0, -18, -10, fade_in=0.05, fade_out=0.06)
bed(pizz, 56.58, 60.78, 23.0, -18, -12, fade_in=0.02, fade_out=0.05)
bed(jazz, 61.36, TOTAL, 0.0, -17, -11, fade_in=0.01, fade_out=0.08)
# room tone of the steakhouse whenever we are in it
for a, b, o in ((0.0, 1.42, 3), (2.24, 4.6, 6), (12.92, 15.98, 20), (19.86, 22.6, 40), (25.34, 31.06, 50), (42.92, 49.42, 80), (64.92, TOTAL, 110)):
    bed(amb, a, b, o, -27, -23, fade_in=0.05, fade_out=0.08)
for a, b, o in ((3.38, 4.6, 5), (12.96, 14.8, 12), (26.68, 28.04, 30)): bed(sizzle, a, b, o, -26, -22, fade_in=0.05, fade_out=0.15)

# --- action sounds (time = when the sound hits) ---
def onset(x):      # seconds to the loudest 10 ms
    m = np.abs(x).mean(1); k = len(m) // 480 * 480; return float(np.argmax((m[:k].reshape(-1, 480) ** 2).mean(1))) * 0.01
HP, WP = min(onset(hit), 0.6), onset(whoosh)
print('hit peak', HP, 'whoosh peak', WP, {n: round(onset(x[:SR * 8]), 2) for n, x in (('clink', clink), ('marker', marker), ('shutter', shutter), ('page', page), ('door', door), ('ping', ping), ('laugh', laugh), ('giggle', giggle), ('gasp', gasp))})
def pop(t, g=-10): place(pops, t, dur=0.2, gain_db=g, fade_in=0.0, fade_out=0.04)
def boom(t, g, d=1.0): place(hit, max(0, t - HP), src_from=max(0, HP - t), dur=d + HP, gain_db=g, fade_in=0.0, fade_out=d * 0.5)
def hitat(x, t, g, d, lead=0.04, fo=0.2): o = max(0, onset(x[:SR * 4]) - lead); place(x, max(0, t - lead), src_from=o, dur=d, gain_db=g, fade_in=0.004, fade_out=fo)
def ring(t, g=-10): place(marker, t, src_from=0.2, dur=0.45, gain_db=g, fade_in=0.01, fade_out=0.06)
hitat(clink, 0.3, -10, 1.0, fo=0.4)                                                                 # their toast
ring(1.6, -11)                                                                                      # the date gets circled
pop(2.5, -7); place(boing, 2.52, gain_db=-16, fade_in=0.0)                                          # NOT HIS WIFE
boom(4.6, -8, 0.8); hitat(gasp, 4.66, -14, 0.5)
place(shing, 5.6, dur=0.9, gain_db=-18, fade_in=0.0, fade_out=0.4)                                  # the sign lights up
pop(7.55, -12); place(shing, 7.55, dur=0.7, gain_db=-19, fade_in=0.0, fade_out=0.35)
place(boing, 10.35, gain_db=-14, fade_in=0.0)                                                       # hungry
place(shing, 11.75, dur=0.8, gain_db=-17, fade_in=0.0, fade_out=0.4)
boom(13.16, -11, 0.5); boom(13.36, -11, 0.5)                                                        # two steaks land
place(tick, 13.85, src_from=1.0, dur=0.95, gain_db=-12, fade_in=0.02, fade_out=0.1)                 # hours fly by
place(giggle, 14.85, src_from=max(0, onset(giggle) - 0.3), dur=1.1, gain_db=-17, fade_in=0.05, fade_out=0.3)
hitat(door, 16.95, -13, 0.9, fo=0.3)
place(tick, 17.3, src_from=4.0, dur=1.9, gain_db=-19, fade_in=0.05, fade_out=0.1)
place(boing, 18.8, gain_db=-14, fade_in=0.0)
place(shing, 20.75, dur=1.0, gain_db=-14, fade_in=0.0, fade_out=0.5)                                # the photo
place(shing, 24.55, dur=0.9, gain_db=-14, fade_in=0.0, fade_out=0.4)
for t in (25.75, 25.95, 26.2): pop(t, -13)
for i, t in enumerate(YR4): hitat(shutter, t, -10, 0.35, lead=0.02, fo=0.1)                         # year after year
boom(31.06, -9, 0.8)
place(door, 32.7, src_from=2.5, dur=0.6, gain_db=-14, fade_in=0.02, fade_out=0.15); boom(33.2, -16, 0.4)
place(boing, 33.45, gain_db=-13, fade_in=0.0)                                                       # the moth
pop(34.36, -7); pop(34.98, -7)
ring(36.0); ring(36.46)
place(shing, 37.2, dur=0.7, gain_db=-15, fade_in=0.0, fade_out=0.35)
hitat(page, 39.16, -8, 0.5); place(boing, 39.45, gain_db=-14, fade_in=0.0)                          # the labels swap
pop(40.85, -7); pop(42.05, -7); boom(42.07, -14, 0.5)
hitat(clink, 43.22, -11, 1.0, fo=0.4); hitat(gasp, 44.62, -13, 0.5); hitat(clink, 46.0, -12, 0.8, fo=0.4)
place(boing, 48.65, gain_db=-14, fade_in=0.0)
pop(49.55, -8); place(giggle, 49.6, src_from=max(0, onset(giggle) - 0.2), dur=0.9, gain_db=-19, fade_in=0.05, fade_out=0.3)
for i in range(4): pop(50.8 + i * 0.22, -14)
boom(54.04, -4, 0.8); hitat(page, 54.04, -12, 0.3)                                                  # MISSED
boom(54.98, -9, 0.8); hitat(gasp, 55.04, -11, 0.5)
place(heart, 55.15, src_from=2.0, dur=1.35, gain_db=-9, fade_in=0.03, fade_out=0.1)
place(boing, 56.6, gain_db=-13, fade_in=0.0)
place(typing, 57.25, src_from=0.0, dur=0.7, gain_db=-11, fade_in=0.01, fade_out=0.06)
for t in PINGS: hitat(ping, t, -12, 0.4, lead=0.02, fo=0.15)
place(boing, 60.35, gain_db=-14, fade_in=0.0); boom(60.8, -11, 0.5)
place(laugh, 61.36, src_from=0.0, dur=3.4, gain_db=-14, fade_in=0.03, fade_out=0.5)                 # she just laughs
for i in range(3): pop(64.0 + i * 0.25, -15)
hitat(clink, 65.3, -10, 1.0, fo=0.3)

# --- a sound on every transition (out/cuts.json comes from `node render.mjs --cuts`, so picture and sound never drift apart) ---
for t, kind in json.load(open(os.path.join(os.path.dirname(__file__), '..', 'out', 'cuts.json'))):
    k = kind.split()[0]; g = {'whip': -12, 'zoom': -13}.get(k, -20)
    t0 = t - WP
    place(whoosh, max(0, t0), src_from=max(0, -t0), dur=WP + 0.45, gain_db=g, fade_in=0.05, fade_out=0.3)      # its peak lands on the cut

mix = voice + bus
peak = np.abs(mix).max()
if peak > 0.98: mix *= 0.98 / peak
out = f'{D}/mix_pre.wav'
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_f32le', out], input=mix.astype(np.float32).tobytes())
print('wrote', out, f'{len(mix)/SR:.2f}s  sfx-bus peak {20*np.log10(np.abs(bus).max()+1e-9):.1f} dBFS')
