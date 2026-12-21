#!/bin/bash
# Re-render only the frames around every cut (transitions changed), 4 workers, then assemble the final MP4.
cd "$(dirname "$0")/.."; mkdir -p out/patch logs
while [ ! -f logs/done ]; do sleep 20; done          # wait for the main render
python3 - <<'PY'
import json
cuts = json.load(open('out/cuts.json'))
fr = sorted({f for t, k in cuts for f in range(round((t - 0.2) * 60), round((t + 0.25) * 60) + 1)})
open('out/patch_frames.txt', 'w').write(' '.join(map(str, fr)))
for w in range(4): open(f'out/patch_{w}.txt', 'w').write(','.join(f'{f/60:.4f}' for f in fr[w::4]))
print(len(fr), 'frames')
PY
for w in 0 1 2 3; do node render.mjs --stills=$(cat out/patch_$w.txt) --n=4 --msaa=0 --out=out/patch > logs/p$w.log 2>&1 & done; wait
python3 tools/assemble.py > logs/assemble.log 2>&1
echo PATCHDONE > logs/patchdone
