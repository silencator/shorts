#!/bin/bash
# quick review stills on 4 workers: tools/stills.sh outdir n t1,t2,...   (syntax check first, so a typo fails at once)
cd "$(dirname "$0")/.."; bash tools/build.sh; cp film.js logs/check.mjs && node --check logs/check.mjs || exit 1; mkdir -p $1; IFS=, read -ra T <<< "$3"
for w in 0 1 2 3; do l=""; for ((i=w;i<${#T[@]};i+=4)); do l+="${l:+,}${T[i]}"; done; [ -n "$l" ] && timeout ${LIM:-110} node render.mjs --stills=$l --n=$2 --msaa=0 --out=$1 > logs/st$w.log 2>&1 & done; wait; grep -h "pageerror\|\] error\|missing" logs/st?.log
