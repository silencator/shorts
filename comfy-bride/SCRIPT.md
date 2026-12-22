# "You look… COMFY!"

The owner's script, recorded in ElevenLabs with one male narrator ("Justin Case"). Pauses over 0.24 s were trimmed to 0.24 s (longer ones kept around "COMFY!" and "Slowly.") and the voice was sped up to 1.2x with pitch kept (94.7 s down to 73.5 s). The transcript check passed: every word is still there. The voice says the full word; the caption and the stamp say "A**HOLE".

Voice file: `audio/src/voice_original.mp3` -> `python3 tools/voice.py` -> `audio/voice.wav`. Word timings: `audio/words.json` (spelling corrected to the script).

## 1. Hook (0:00)
MALE, narrator: My wife's friend made one comment about her outfit at her wedding, so I've been giving her backhanded compliments for years.

## 2. Build (0:05)
MALE, narrator: A couple of years ago, my wife's friend got married and somehow turned it into a three-day event. Multiple meals, two ceremonies, and a different dress code for practically everything. By the third day, we were exhausted. We weren't exactly party people, but we'd made an effort. My wife had done her hair and makeup for the fourth time, put on yet another outfit, and we headed to the final brunch. That's when her friend greeted us, looked at my wife, and said, "Oh, hi babe! Wow… you look… COMFY!" She said it in that tone where you know it's supposed to be an insult. My wife brushed it off, assuming her friend was just stressed.

On screen: a phone translates BRIDE to ENGLISH: "you look TERRIBLE", insult 100%.

## 3. Explanation: the theory and the slow revenge (0:38)
MALE, narrator: I had a different theory. I decided this woman was an a**hole, and I was going to repay her… slowly. So ever since then, whenever we see her, I give her these wonderful little compliments: "I love how you don't care about vanity. Just embrace that natural look!" Or, "You look super comfy today!" And my personal favourite: "I wish I had your attitude about arriving whenever you want. I always feel like I have to be on time!"

## 4. Payoff (0:59)
MALE, narrator: The best part is watching her face, trying to figure out whether I've complimented her or insulted her. And I have absolutely no intention of stopping, until one of us is no longer in the other's life. Or until one of us dies. Whichever comes first.

On screen: a COMPLIMENT / INSULT meter, the two of them old in the park, then two ghosts still at it. The last move flies on into frame 1.

## Build notes
- `parts/` (head, set, shots, post) -> `tools/build.sh` -> `film.js`. 54 shots in 74 s, ten small 3D sets.
- Punch-ins on two beats only: "COMFY!" (30.72) and the stamp (40.6). The bride's words are captioned in pink.
- Music and effects: Epidemic Sound through Higgsfield (`audio/sfx/`, not in git).
- Mix: `python3 tools/mix.py`, then `tools/master.sh` (-14 LUFS). Render: `tools/render_final.sh` (8 chunks of 555 frames), then `python3 tools/assemble.py`. Review stills: `tools/stills.sh outdir n t1,t2,...`
