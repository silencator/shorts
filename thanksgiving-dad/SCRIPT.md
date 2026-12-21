# Dad learns a new word (Thanksgiving)

The owner's script, recorded in ElevenLabs with one male narrator ("Justin Case"). Pauses over 0.24 s were trimmed to 0.24 s and the voice was sped up to 1.15x with pitch kept (58.2 s down to 47.4 s); 0.6 s of silence was kept on purpose right after the question. The transcript check passed: every word is still there.

Voice file: `audio/src/voice_original.mp3` -> `python3 tools/voice.py` -> `audio/voice.wav`. Word timings: `audio/words.json` (spelling corrected to the script).

## 1. Hook (0:00)
MALE, narrator: We were having Thanksgiving brunch in honor of my mom, who passed away two years ago. She used to host it every year, so we're trying to keep her tradition alive.

## 2. Build (0:07)
MALE, narrator: All the cousins were hanging out together, but they looked bored. So I decided to be the cool dad for once. I walked over and casually asked, "You guys just sitting around gooning in here?" The reaction was immediate. My kids looked absolutely horrified. One cousin literally spat out his food. Everyone started screaming, and my brother-in-law clearly knew what I'd said, but refused to explain it in front of the kids. Meanwhile, I'm standing there completely clueless. For the next ten minutes, I kept asking them what was so funny, but nobody would tell me.

## 3. Explanation: the reveal, on his phone (0:35)
MALE, narrator: So I finally Googled it. And that's when I realized I'd just asked a room full of kids if they were doing something VERY inappropriate.

On screen: a made-up search page. The definition is pixelated; the only readable answer is "WARNING: NOT a word for Thanksgiving."

## 4. Payoff (0:42)
MALE, narrator: At a family Thanksgiving brunch. In honor of my mother. I've officially lost all dad privileges.

On screen: grandma's portrait gasps, and his DAD LICENSE is stamped REVOKED. The last shot returns to the opening table, so the Short loops.

## Build notes
- `parts/` (head, set, shots, post) -> `tools/build.sh` -> `film.js`. 35 shots in 48 s. A shot can name its own way in with `tr`; otherwise `kindOf` picks it.
- Punch-ins on two beats only: "gooning" (15.15) and "VERY" (40.36).
- Music and effects: Epidemic Sound through Higgsfield (`audio/sfx/`, not in git): "Pizzicato, Funny 04", "Funny Orchestra, Slight Suspense", kids screaming, gasps, spit, clock, crickets, stamp and others.
- Mix: `python3 tools/mix.py`, then `tools/master.sh` (-14 LUFS). Render: `tools/render_final.sh` (8 chunks of 360 frames), then `python3 tools/assemble.py`. Review stills: `tools/stills.sh outdir n t1,t2,...`
