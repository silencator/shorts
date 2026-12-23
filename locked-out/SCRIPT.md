# Locked out (the client who changed the passwords)

One male narrator (ElevenLabs "Justin Case"). Voice: `audio/src/voice_original.mp3` -> `python3 tools/voice.py` -> `audio/voice.wav`; word timings in `audio/words.json` (every word checked).
Pauses trimmed to 0.24 s, then 1.15x at the same pitch: 58.1 s down to 48.3 s.

## 1. Hook
MALE, narrator: My client locked me out of the entire system I had spent months building, and he thought he had just saved himself a fortune.

## 2. Build
MALE, narrator: I had been hired to create and maintain a system for his business. I put in countless hours making sure everything worked properly, fixing problems, and keeping things running. But when it came time to settle things, the client suddenly became difficult. He started questioning my work, delaying payments, and acting as though I was no longer needed. Eventually, he removed my access. He clearly believed that once he changed the passwords, I would have no choice but to walk away.

## 3. Explanation
MALE, narrator: What he didn't seem to understand was how much of his business depended on the system I had built. I decided not to get into a pointless argument. Instead, I kept records of the work I had completed and the payments that were still outstanding. I pursued the dispute through the proper channels rather than risking damage to his business.

## 4. Payoff
MALE, narrator: The client had wanted to get rid of me without paying. Instead, he created a much bigger problem for himself. Would you have handled the situation differently?

## Visual concept
him = the builder. her (herSuit) = the calm professional who handles the dispute. The client = new round-white-head character. The system is a real physical machine (gears, pipes, screens, lights) that runs the client's shop. The machine never gets sabotaged by him: it simply has nobody left to look after it.

## Build notes
- 48.8 s, 2928 frames, 35 shots; music and effects from Epidemic Sound (not in git). Final file: -14.5 LUFS, peak -1.8 dB.
- `him` wears `himWork` (new in `duo/duo.js`), `her` wears `herSuit`.
- Lesson: a pose name that exists only in `duo.js` crashed the render for a side character. Every pose a side character uses must be in `ARMS` in `characters.js`; unknown names now fall back to `down`.
- `tools/render_split.sh <chunk>` re-renders one chunk on all 4 CPUs (6 s of film in about 7 minutes). After a render, check that all 8 chunks exist: `logs/done` is written even if one failed.
