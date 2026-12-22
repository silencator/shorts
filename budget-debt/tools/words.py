# Word timings for each voice file: python3 tools/words.py audio/src/*.mp3  -> audio/words.json
import json, sys, subprocess
import numpy as np
from faster_whisper import WhisperModel
m = WhisperModel("small.en", device="cpu", compute_type="int8")
out = {}
for f in sys.argv[1:]:
    pcm = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 's16le', '-ac', '1', '-ar', '16000', '-'], capture_output=True, check=True).stdout
    audio = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768
    segs, _ = m.transcribe(audio, word_timestamps=True, beam_size=5)
    out[f] = [[w.word.strip(), round(w.start, 3), round(w.end, 3)] for s in segs for w in s.words]
    print(f, ' '.join(w[0] for w in out[f]))
json.dump(out, open('audio/words.json', 'w'), indent=0)
