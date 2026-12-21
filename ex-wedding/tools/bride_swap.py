"""Replace the narrator's reading of the two bride lines with the Kayla takes.
Pauses inside a take are shortened (never time-stretched). Writes audio/voice.wav and updates audio/timeline_words.json."""
import json, subprocess, numpy as np, os, shutil
os.chdir(os.path.join(os.path.dirname(__file__), '..'))
SR = 48000
def load(f):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
if not os.path.exists('audio/voice_narrator_only.wav'): shutil.copy('audio/voice.wav', 'audio/voice_narrator_only.wav')
voice = load('audio/voice_narrator_only.wav')
ref = load('audio/src/02_bride.mp3')                      # her first line sets the level
rms = lambda x: np.sqrt((x[np.abs(x).mean(1) > 0.01] ** 2).mean())
wj = json.load(open('audio/words_bride2.json'))

def tighten(x, words, keep=0.16, thr_db=-42):
    """cut silent stretches longer than `keep` down to `keep`; return audio + time map old->new"""
    m = np.abs(x).mean(1); w = 480; k = len(m) // w
    e = 20 * np.log10(np.sqrt((m[:k * w].reshape(k, w) ** 2).mean(1)) + 1e-9); loud = e > thr_db
    idx = np.where(loud)[0]; a, b = idx[0], idx[-1] + 1           # trim head/tail
    segs, i = [], a
    while i < b:                                                   # runs of [speech][silence]
        j = i
        while j < b and loud[j]: j += 1
        s = j
        while s < b and not loud[s]: s += 1
        gap = s - j; keepw = min(gap, int(keep * 100))
        segs.append((i, j + keepw)); i = s
    out, tmap, pos = [], [], 0
    for (s0, s1) in segs:
        out.append(x[s0 * w:s1 * w]); tmap.append((s0 / 100, s1 / 100, pos / SR)); pos += (s1 - s0) * w
    def mp(t):
        for s0, s1, p in tmap:
            if t < s1: return p + max(0.0, t - s0)
        return tmap[-1][2] + (tmap[-1][1] - tmap[-1][0])
    y = np.concatenate(out); y *= rms(ref) / rms(y)
    return y, [[wd, round(mp(st), 3), round(mp(en), 3)] for wd, st, en in words]

def splice(y, at, mute0, mute1):
    i0, i1, f = int(mute0 * SR), int(mute1 * SR), int(0.02 * SR)
    voice[i0:i0 + f] *= np.linspace(1, 0, f)[:, None]; voice[i0 + f:i1] = 0
    i = int(at * SR); voice[i:i + len(y)] += y
    return (i + len(y)) / SR

l1, w1 = tighten(load('audio/src/04_bride_line1.mp3'), wj['audio/src/04_bride_line1.mp3'])
l2, w2 = tighten(load('audio/src/05_bride_line2.mp3'), wj['audio/src/05_bride_line2.mp3'], keep=0.3)
A1 = 24.52; end1 = splice(l1, A1, 24.30, 29.62)
A2 = 32.28; end2 = splice(l2, A2, 32.15, 34.50)
print(f'line1 {len(l1)/SR:.2f}s  {A1}->{end1:.2f} (next word 29.70)   line2 {len(l2)/SR:.2f}s  {A2}->{end2:.2f} (next word 34.60)')
assert end1 <= 29.66 and end2 <= 34.55, 'does not fit'
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-c:a', 'pcm_s24le', 'audio/voice.wav'], input=voice.astype(np.float32).tobytes())

tl = json.load(open('audio/timeline_words.json'))
if not os.path.exists('audio/timeline_words_narrator.json'): shutil.copy('audio/timeline_words.json', 'audio/timeline_words_narrator.json')
tl = json.load(open('audio/timeline_words_narrator.json'))
def replace(t0, t1, A, new):
    global tl
    old = [w for w in tl if t0 <= w[1] < t1]; assert len(old) == len(new), (len(old), len(new))
    for o, (wd, st, en) in zip(old, new):
        print(f'  {o[0]:>13} {o[1]:6.2f} -> {A + st:6.2f}'); o[1] = round(A + st, 3); o[2] = round(A + en, 3); o[3] = 'b'
replace(24.3, 29.6, A1, w1); replace(32.1, 34.5, A2, w2)
json.dump(tl, open('audio/timeline_words.json', 'w'))
