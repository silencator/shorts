#!/bin/bash
# Final render: 12 chunks of 399 frames @60fps (frame-aligned), 4 at a time. Re-run to resume: finished chunks are skipped.
cd "$(dirname "$0")/.."; mkdir -p out/chunks logs
seq 0 11 | xargs -P4 -I{} bash -c 'k={}; a=$(python3 -c "print($k*399/60)"); b=$(python3 -c "print(($k+1)*399/60)");
  [ -s out/chunks/c$k.mp4 ] && exit 0
  node render.mjs --video --from=$a --to=$b --fps=60 --n=4 --msaa=0 --crf=10 --out=out/chunks/tmp$k.mp4 > logs/c$k.log 2>&1 && mv out/chunks/tmp$k.mp4 out/chunks/c$k.mp4'
echo ALLDONE > logs/done
