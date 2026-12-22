# Wrong anniversary

A husband takes an old friend to the steakhouse where he celebrates his wedding anniversary, on his anniversary. 66.4 s, 1080x1920, 60 fps.

Build: `npm install`, `python3 tools/voice.py` (83.2 s take -> 65.7 s), `bash tools/build.sh`, `node render.mjs --cuts`,
`python3 tools/mix.py`, `bash tools/master.sh`, `bash tools/render_final.sh` (8 chunks of 498 frames), `python3 tools/assemble.py`.
Review stills: `bash tools/stills.sh stills 2 1.5,2.9`. Sound files (`audio/sfx/`, Epidemic Sound) and the MP4 are not in git.
