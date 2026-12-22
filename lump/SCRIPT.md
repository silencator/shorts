# A lump lived in my throat for 35 YEARS

The owner's script, recorded in ElevenLabs with one male narrator ("Justin Case"). Pauses over 0.24 s were trimmed to 0.24 s (longer ones kept around the punchlines) and the voice was sped up to 1.2x with pitch kept (84.6 s down to 67.1 s). The transcript check passed: every word is still there.

Voice file: `audio/src/voice_original.mp3` -> `python3 tools/voice.py` -> `audio/voice.wav`. Word timings: `audio/words.json` ("Finally," and "Tests" were set by hand: whisper skipped the first one in the fast take, but it is in the audio).

## 1. Hook (0:00)
MALE, narrator: When I was 7 years old, I developed a painful lump in my throat. For the next 35 years, nobody could figure out what was wrong with me.

On screen: the lump is a character who moves into his throat ("HOME SWEET THROAT") with an armchair and a lamp.

## 2. Build (0:06)
MALE, narrator: It started during a family road trip. My parents eventually took me to a doctor, who diagnosed me with mumps. But when it happened again at 10, another doctor said that made absolutely no sense. Tests showed nothing, so doctors started blaming anxiety and even accused me of seeking attention. For years, I just lived with it. Then, at 19, I was drinking hot coffee when something suddenly shifted in my throat. I started coughing and eventually spat out a tonsil stone. Finally, an explanation! Except the problem never went away. At 32, I had my tonsils removed. Still nothing. Then I spent another three years getting allergy treatments. Nothing worked. By this point, I'd basically accepted that I'd never get an answer.

On screen: MUMPS and NONSENSE stamps, the "LOOK AT ME" stage, the coffee flood in the throat, the tonsil stone party cut off by "Except", the birthday cake for the lump.

## 3. Explanation (0:43)
MALE, narrator: Then yesterday, I was eating Taco Rice when I bit down on something incredibly hard. I spat it into a napkin. It was a small chunk of bone. But here's the crazy part. The moment it came out, that lump sensation I'd lived with for 35 YEARS was completely gone.

On screen: CRUNCH!, the bone on the napkin, the lump's blanket comes off and there is the bone, FOR RENT (last tenant: 35 yrs).

## 4. Payoff (0:57)
MALE, narrator: No more swelling. No more discomfort. Nothing. After decades of doctors, tests, surgery and treatments, the thing that finally changed everything was one unexpected bite of dinner.

On screen: the bone on a BEST DOCTOR podium; the last bite (mouth open) flies back into the first frame (mouth open at the doctor's), so the Short loops.

## Build notes
- `parts/` (head, set, shots, post) -> `tools/build.sh` -> `film.js`. 57 shots in 67.3 s, nine 3D sets.
- Music and effects: Epidemic Sound through Higgsfield (`audio/sfx/`, not in git; IDs in `tools/fetch_sfx.py`).
- Mix: `node render.mjs --cuts`, `python3 tools/mix.py`, then `tools/master.sh`. Render: `tools/render_final.sh` (8 chunks of 505 frames), then `python3 tools/assemble.py`.
- Review: `tools/stills.sh outdir n t1,t2,...`, `tools/cutstills.sh outdir first last` (a frame each side of every cut), `tools/sheet.sh out.jpg img...`.
