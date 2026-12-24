# "I stole my neighbour's cat"

The owner's script, recorded in ElevenLabs with one male narrator ("Justin Case"). Pauses over 0.24 s were trimmed to 0.24 s (short beats kept before "He was furious", "if you believe" and the last question) and the voice was sped up 1.17x with pitch kept (60.9 s down to 49.7 s). The transcript check passed: every word is still there.

Voice file: `audio/src/voice_original.mp3` -> `python3 tools/voice.py` -> `audio/voice.wav`. Word timings: `audio/words.json` (spelling corrected to the script).

## 1. Hook (0:00)
MALE, narrator: I stole my neighbour's cat, and honestly, I don't think I did anything wrong.

## 2. Build (0:03)
MALE, narrator: It all started when I noticed a three-legged cat constantly sitting outside my neighbour's house. The poor thing looked neglected, and nobody seemed to care about it. I started leaving food and water outside, and eventually, the cat began coming to my house every single day. I got attached to it, and after a while, I decided to take it inside. For the first time, it had a warm place to sleep, regular food, and someone who actually paid attention to it.

On screen: the legs are counted one, two, three; a CAT VISITS calendar fills up.

## 3. Explanation: the neighbour wants it back (0:24)
MALE, narrator: But a few days later, my neighbour knocked on my door. He was furious. He told me the cat belonged to him and demanded that I give it back immediately. I tried explaining why I had taken it, but he wasn't interested. He accused me of stealing his property and threatened to report me.

On screen: a WHY I TOOK HIM board (hungry, alone, ...), then the police line-up: CAT THIEF, No. 000003 (legs).

## 4. Payoff (0:37)
MALE, narrator: Now the entire neighbourhood knows about the situation, and some people think I crossed a line. Others say I did what was best for the animal. But here's the question: if you believe an animal is being neglected, how far should you go to protect it? Would you have given the cat back?

On screen: the neighbourhood chat, THE LINE, and a HOW FAR? meter from FEED IT to STEAL IT.

## Build notes
- `parts/` (head, set, shots, post) -> `tools/build.sh` -> `film.js`. 43 shots in 50 s, 3000 frames.
- Cast: `him` and `her` from `duo/`, the cat Tripod (`cat.js`, three legs in every pose), the neighbour Gary and the neighbours n1 to n6 (`characters.js`). The cat can be carried by anyone in the duo (`arms: 'carry'`, `prop: 'cat'`).
- Music and effects: Epidemic Sound through Higgsfield (`audio/sfx/`, not in git).
- Mix: `python3 tools/mix.py`, then `tools/master.sh` (-14 LUFS). Render: `tools/render_final.sh` (8 chunks of 375 frames), then `python3 tools/assemble.py`. Review stills: `tools/stills.sh outdir n t1,t2,...`
