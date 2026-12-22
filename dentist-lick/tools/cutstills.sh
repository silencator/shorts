#!/bin/bash
# one frame before and after each cut: tools/cutstills.sh outdir first last   (needs out/cuts.json)
cd "$(dirname "$0")/.."; bash tools/stills.sh $1 1 $(python3 -c "
import json;print(','.join(f'{(int(c[0]*60-.001)+d)/60:.3f}' for c in json.load(open('out/cuts.json'))[$2:$3] for d in (0,2)))")
