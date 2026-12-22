#!/bin/bash
# contact sheet: tools/sheet.sh out.jpg img...   (6 per row)
o=$1; shift; n=$#; r=$(( (n+5)/6 )); a=(); f=""; i=0
for x in "$@"; do a+=(-i "$x"); f+="[$i:v]scale=330:-1[v$i];"; i=$((i+1)); done
l=""; for ((k=0;k<n;k++)); do l+="$( [ $k -gt 0 ] && echo '|')$((k%6*330))_$((k/6*587))"; done
s=""; for ((k=0;k<n;k++)); do s+="[v$k]"; done
ffmpeg -y -v error "${a[@]}" -filter_complex "${f}${s}xstack=inputs=$n:layout=$l:fill=black" -frames:v 1 -q:v 3 $o
