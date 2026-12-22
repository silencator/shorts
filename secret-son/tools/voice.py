"""voice_original.mp3 -> voice.wav: pauses over 0.24 s trimmed to 0.24 s (the big moments keep theirs, KEEP, and get a little more, ADD), then 1.18x with pitch kept."""
import subprocess, re, os
os.chdir(os.path.join(os.path.dirname(__file__), '..'))
SRC, GAP, SPEED = 'audio/src/voice_original.mp3', 0.24, 1.18
KEEP = {36.208: 9, 41.658: 9, 45.105: 9, 58.321: 9, 70.722: 9, 74.658: 9, 78.014: 9, 84.898: 9, 87.275: 9}   # the breaths around the big moments (left as recorded)
ADD = {41.658: 0.12, 45.105: 0.75, 74.658: 0.2, 87.275: 0.2}   # extra quiet (s, before the speed-up): Sam, "never knew how to start", "I still wanted to marry her"
err = subprocess.run(['ffmpeg','-hide_banner','-i',SRC,'-af','silencedetect=-38dB:d=0.24','-f','null','-'],capture_output=True,text=True).stderr
st = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', err)]; en = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', err)]
dur = float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',SRC],capture_output=True,text=True).stdout)
parts, a = [], 0.0
for s, e in zip(st, en):
    g = next((v for k, v in KEEP.items() if abs(k - s) < 0.1), GAP)
    x = next((v for k, v in ADD.items() if abs(k - s) < 0.1), 0)
    if e - s <= g and not x: continue
    g = min(g, e - s); parts.append((a, s + g/2, x)); a = e - g/2
parts.append((a, dur, 0))
f = ''.join(f"[0:a]atrim={x:.4f}:{y:.4f},asetpts=PTS-STARTPTS,afade=t=in:d=0.004,afade=t=out:st={y-x-0.004:.4f}:d=0.004,apad=pad_dur={q:.3f}[p{i}];" for i,(x,y,q) in enumerate(parts))
f += ''.join(f'[p{i}]' for i in range(len(parts))) + f'concat=n={len(parts)}:v=0:a=1,atempo={SPEED}[o]'
subprocess.run(['ffmpeg','-y','-v','error','-i',SRC,'-filter_complex',f,'-map','[o]','-ar','48000','audio/voice.wav'],check=True)
