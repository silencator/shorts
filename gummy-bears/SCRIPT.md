# 13 years of green gummy bears

The owner's script, recorded in ElevenLabs with one male narrator ("Justin Case"). The owner allowed a speed-up for this one: pauses over 0.24 s were trimmed to 0.24 s, then the voice was sped up to 1.15x with pitch kept (99.9 s down to 82.0 s). The transcript check passed: every word is still there.

Voice file: `audio/src/voice_original.mp3` -> `audio/voice.wav`. Word timings: `audio/words.json`.

## 1. Hook (0:00)
MALE, narrator: My wife spent 13 years giving me candy she thought I hated. The problem? I knew she was wrong, and I never corrected her.

## 2. Build (0:06)
MALE, narrator: She hates orange and lime flavored sweets, but I love orange and don't mind lime. So whenever we shared candy, she'd pick out the orange and green ones and pass them straight to me. Orange starbursts, skittles, gummy bears, it became our little routine.

## 3. Explanation: the reveal, shown on screen (0:19)
MALE, narrator: But there was one thing she didn't know. The green gummy bears weren't lime, they were strawberry. I discovered this shortly after we got married when I read the back of the package, and for some reason, I decided not to tell her. So for the next 13 years, every time she bought gummy bears, she'd pick out the green ones, hand them to me, and I'd happily eat them. I never corrected her. Not once.

On screen: a macro of the green bear, a lime pops in, then a punch-in to a strawberry. A flashback (warm old-photo look) shows him reading the flavour list on the back of the bag, with GREEN = STRAWBERRY circled. Then a calendar flips from YEAR 1 to YEAR 13.

MALE, narrator: Then, last night, everything changed. We were sharing another bag when she started handing me the orange and green bears, just like she always did. But this time, she turned the package around and started reading the flavors. I watched her face change. She looked at the bag, then at me, and asked,

Her line (read by the narrator; the captions are pink for her words): "Wait, have these always been strawberry?"

## 4. Payoff (0:55)
MALE, narrator: I knew exactly where this was going. She asked if I'd known, and I admitted I had. Then she asked how long? 13 years. She couldn't believe I'd let her give me her favorite flavor for our entire marriage without saying a word. And her revenge? She started eating the orange ones herself, just to make sure I couldn't have them either. After 13 years, my little secret finally came out. And apparently, the one thing more powerful than a husband's love for gummy bears is a wife's desire for revenge.

(The recording also names the candy brand once. On screen the bag is a generic "GUMMY BEARS" pack with no logo.)

## Build notes
- The film is made from `parts/` (head, set, shots, post); `tools/build.sh` joins them into `film.js`.
- Punch-ins land on 3 beats only: "strawberry" (23.3), "wait" (53.55) and "13 years" (61.95). Whips are at 8.65, 24.3 (into the flashback), 39.1 ("Then") and 52.1 ("then at me"). Every other cut is a push-in that carries the same camera drift.
- Music and sound effects are from Epidemic Sound via Higgsfield (`audio/sfx/`, not in git): "Pizzicato, Funny 04" for the happy years, then "Funny Orchestra, Slight Suspense" after a record scratch on "Then". Pops, bag rustles, chewing, whooshes, and a hit on "13 years".
- Mix: `python3 tools/mix.py`, then a two-pass loudnorm to -14 LUFS with -1.5 dB true peak (`audio/mix.wav`).
- Render: `tools/render_final.sh` (8 frame-aligned chunks of 619 frames, 4 at a time), then `python3 tools/assemble.py`.
