# I licked my dentist's hand for THREE MINUTES

The owner's script, recorded in ElevenLabs with one male narrator ("Justin Case"). Pauses over 0.24 s were trimmed to 0.24 s (longer ones kept around "Then, suddenly, it disappeared") and the voice was sped up to 1.2x with pitch kept (84.7 s down to 66.1 s). The transcript check passed: every word is still there.

Voice file: `audio/src/voice_original.mp3` -> `python3 tools/voice.py` -> `audio/voice.wav`. Word timings: `audio/words.json`.

## 1. Hook (0:00)
MALE, narrator: I accidentally licked my dentist's hand for three minutes and didn't even realize it.

## 2. Build (0:05)
MALE, narrator: So today I went to the dentist to get a crown fixed. My mouth was completely numb, and everything seemed normal until I noticed something weird. There was this warm, meaty lump against the inside of my cheek. I had never felt anything like it before, so naturally I started panicking. I thought my cheek was swelling from the Novocaine. I've always had weird reactions to medication, so I started poking it with my tongue, trying to figure out what was happening. I kept telling myself it couldn't possibly be something serious, but no matter how much I investigated, that weird lump wasn't going away.

On screen: the tongue as a detective, the brain as an office worker with a big red button, "SIDE EFFECTS OF COUGH SYRUP".

## 3. Explanation (0:31)
MALE, narrator: Then, suddenly, it disappeared. And that's when I realized what I'd been doing. I hadn't been touching a lump in my cheek. I'd been gently licking and stroking my dentist's hand with my tongue for the last three minutes. Apparently, my numb mouth had completely destroyed my situational awareness. The dentist didn't say a word, so I only realized how embarrassing it was afterward.

On screen: LICK TIMER 3:00, SITUATIONAL AWARENESS falling to 0%.

## 4. Payoff (0:48)
MALE, narrator: When I saw her at checkout, I apologized and told her my brain had apparently mistaken her hand for a medical emergency. But her response somehow made everything even funnier. She told me she'd actually been bitten by three patients in the past few weeks, and one bite had even gotten infected. So apparently, being licked by a confused raccoon was the better option. Honestly, I don't think I'll ever recover from this appointment.

On screen: PATIENT RANKING (1. licks, 2. bites), then a text from the dentist: "P.S. I bought THICKER GLOVES".

## Build notes
- `parts/` (head, set, shots, post) -> `tools/build.sh` -> `film.js`. 50 shots in 66.7 s, seven 3D sets.
- Music and effects: Epidemic Sound through Higgsfield (`audio/sfx/`, not in git).
- Mix: `node render.mjs --cuts`, `python3 tools/mix.py`, then `tools/master.sh`. Render: `tools/render_final.sh` (8 chunks of 500 frames), then `python3 tools/assemble.py`.
- Review: `tools/stills.sh outdir n t1,t2,...`, `tools/cutstills.sh outdir first last` (a frame each side of every cut), `tools/sheet.sh out.jpg img...`.
