#!/bin/bash
# Render one missing chunk on all 4 CPUs: tools/render_split.sh <chunk 0-11>   (four pieces, joined without re-encoding)
cd "$(dirname "$0")/.."; k=$1; d=out/chunks; F=399; edges=(0 100 200 300 399)
for j in 0 1 2 3; do
  a=$(python3 -c "print(($k*$F+${edges[j]})/60)"); b=$(python3 -c "print(($k*$F+${edges[j+1]})/60)")
  (node render.mjs --video --from=$a --to=$b --fps=60 --n=4 --msaa=0 --crf=10 --out=$d/part$k$j.mp4 > logs/p$k$j.log 2>&1 && touch $d/ok$k$j) &
done; wait
for j in 0 1 2 3; do [ -e $d/ok$k$j ] || { echo "PART $j FAILED"; tail -5 logs/p$k$j.log; exit 1; }; echo "file 'part$k$j.mp4'"; done > $d/parts$k.txt || { cat $d/parts$k.txt; exit 1; }
ffmpeg -y -v error -f concat -i $d/parts$k.txt -c copy $d/c$k.mp4 && rm -f $d/part$k?.mp4 $d/ok$k? $d/tmp$k.mp4 $d/parts$k.txt && ffprobe -v error -count_packets -show_entries stream=nb_read_packets -of csv=p=0 $d/c$k.mp4
