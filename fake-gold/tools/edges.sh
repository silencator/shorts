#!/bin/bash
# stills one frame before and after every cut (needs out/cuts.json): tools/edges.sh outdir
cd "$(dirname "$0")/.."; rm -rf "$1"
T=$(python3 -c "
import json;print(','.join(['0.0']+[f'{x[0]+d:.4f}' for x in json.load(open('out/cuts.json')) for d in (-1/60,1/60)]+['76.1833']))")
tools/stills.sh $1 1 $T; ls $1/*.png | split -l 18 - $1/l_
for f in $1/l_*; do bash tools/sheet.sh $f.jpg $(cat $f) & done; wait; ls $1/*.jpg
