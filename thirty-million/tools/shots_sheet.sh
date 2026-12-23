#!/bin/bash
# contact sheets of every shot: tools/shots_sheet.sh outdir fraction [n]   (needs out/cuts.json)
cd "$(dirname "$0")/.."; rm -rf "$1"
T=$(python3 -c "
import json;c=[0]+[x[0] for x in json.load(open('out/cuts.json'))]+[79.8]
print(','.join(f'{a+(b-a)*$2:.3f}' for a,b in zip(c,c[1:])))")
tools/stills.sh $1 ${3:-1} $T; ls $1/*.png | split -l 12 - $1/l_
for f in $1/l_*; do bash tools/sheet.sh $f.jpg $(cat $f) & done; wait; ls $1/*.jpg
