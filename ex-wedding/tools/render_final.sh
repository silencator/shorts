#!/bin/bash
# Final render: 8 chunks of 7.7 s (462 frames @60fps), 4 at a time.
cd "$(dirname "$0")/.."
seq 0 7 | xargs -P4 -I{} bash -c 'k={}; a=$(python3 -c "print(round($k*7.7,4))"); b=$(python3 -c "print(round(($k+1)*7.7,4))");
  [ -s out/chunks/c$k.mp4 ] && exit 0
  node render.mjs --video --from=$a --to=$b --fps=60 --n=4 --msaa=0 --crf=10 --out=out/chunks/tmp$k.mp4 > logs/c$k.log 2>&1 && mv out/chunks/tmp$k.mp4 out/chunks/c$k.mp4'
echo ALLDONE > logs/done
