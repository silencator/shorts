"""voice_original.mp3 -> voice.wav: pauses over 0.24 s trimmed to 0.24 s (the comic beats kept longer), then 1.2x with pitch kept."""
import subprocess, re, os
os.chdir(os.path.join(os.path.dirname(__file__), '..'))
SRC, GAP, SPEED = 'audio/src/voice_original.mp3', 0.24, 1.2
KEEP = {55.0336: 0.42, 62.1724: 0.42, 64.4057: 0.34, 66.0464: 0.36, 72.187: 0.36, 74.624: 0.34, 75.4524: 0.44}   # the beats around 'Then yesterday', the bone, the crazy part, 'completely gone' and 'Nothing.'
err = subprocess.run(['ffmpeg','-hide_banner','-i',SRC,'-af','silencedetect=-38dB:d=0.24','-f','null','-'],capture_output=True,text=True).stderr
st = [float(x) for x in re.findall(r'silence_start: ([\d.]+)', err)]; en = [float(x) for x in re.findall(r'silence_end: ([\d.]+)', err)]
dur = float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',SRC],capture_output=True,text=True).stdout)
parts, a = [], 0.0
for s, e in zip(st, en):
    g = next((v for k, v in KEEP.items() if abs(k - s) < 0.1), GAP)
    if e - s <= g: continue
    parts.append((a, s + g/2)); a = e - g/2
parts.append((a, dur))
f = ''.join(f"[0:a]atrim={x:.4f}:{y:.4f},asetpts=PTS-STARTPTS,afade=t=in:d=0.004,afade=t=out:st={y-x-0.004:.4f}:d=0.004[p{i}];" for i,(x,y) in enumerate(parts))
f += ''.join(f'[p{i}]' for i in range(len(parts))) + f'concat=n={len(parts)}:v=0:a=1,atempo={SPEED}[o]'
subprocess.run(['ffmpeg','-y','-v','error','-i',SRC,'-filter_complex',f,'-map','[o]','-ar','48000','audio/voice.wav'],check=True)
