#!/bin/bash
# audio/mix_pre.wav -> audio/mix.wav: two-pass loudnorm, -14 LUFS, true peak -1.5 dB
cd "$(dirname "$0")/.."; F="loudnorm=I=-14:TP=-1.6:LRA=11"
J=$(ffmpeg -hide_banner -i audio/mix_pre.wav -af $F:print_format=json -f null - 2>&1 | sed -n '/^{/,/^}/p')
g(){ echo "$J" | python3 -c "import json,sys;print(json.load(sys.stdin)['$1'])"; }
ffmpeg -y -v error -i audio/mix_pre.wav -af "$F:measured_I=$(g input_i):measured_TP=$(g input_tp):measured_LRA=$(g input_lra):measured_thresh=$(g input_thresh):offset=$(g target_offset)" -ar 48000 audio/mix.wav
ffmpeg -hide_banner -i audio/mix.wav -af ebur128=peak=true -f null - 2>&1 | grep -E "^ +(I|Peak):"
