# The shoebox (owner's script; one male narrator, ElevenLabs "Justin Case")

Voice: `audio/src/voice_original.mp3` (90.0 s).

## 1. Hook (0:00-0:06) - MALE, narrator
I was shopping for an engagement ring when a stranger messaged me and revealed that my girlfriend had been hiding an entire family from me.
## 2. Build (0:06-0:26) - MALE, narrator
We had been dating for a year and a half, and I genuinely thought she was the woman I wanted to spend the rest of my life with.
We talked about our future constantly. We even discussed baby names, getting a house and eventually building a family together.
Then one day, I received a Facebook message from a man claiming to be her brother-in-law.
He asked me to pass along a wedding invitation because my girlfriend had apparently blocked him.
## 3. Explanation (0:26-1:03) - MALE, narrator
I asked who he was talking about, and that's when everything came out.
My girlfriend had actually been married before. She also had a little boy named Sam, but her son had died in a traffic accident years earlier.
After that, her marriage collapsed, and she cut contact with almost everyone from that part of her life.
I felt completely blindsided. How could I have dated someone for eighteen months without knowing something this important?
The next day, I finally confronted her.
She brought out a shoebox filled with old photographs and explained everything. She told me how much she loved her son and how difficult it had been to talk about what happened.
She admitted that she had wanted to tell me but never knew how to start.
After hours of talking, I realized something.
## 4. Payoff (1:04-1:16) - MALE, narrator
I was still hurt that she had hidden such a huge part of her life, but I also understood why she struggled to share it.
And instead of ending the relationship, I decided I still wanted to marry her.

## Build notes
- 76.4 s, 4584 frames at 60 fps, 50 shots. The words are the owner's, unchanged.
- Voice: `tools/voice.py`. Pauses trimmed to 0.24 s, then 1.18x at the same pitch. The pauses around the big moments are kept, with a little extra quiet before "but her son" and after "years earlier."
- Sam's death is only suggested: the empty swing, his coat and small shoes. The music drops out there (33.8-37.6 s), only wind, a rope and rain.
- The ring opens the film, waits in its box in the middle, and ends on her hand. Sam's photo stands on the shelf in the finale.
- The chat screens are a generic interface, no brand.
- Sounds and music: Epidemic Sound catalog through Higgsfield (downloads, no credits). They are not in git; `tools/mix.py` lists the file names it needs in `audio/sfx/`.
- Run order: `tools/voice.py`, `tools/build.sh`, `node render.mjs --cuts`, `tools/mix.py`, `tools/master.sh`, `tools/render_final.sh`, `tools/assemble.py`.
