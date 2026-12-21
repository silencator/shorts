# Shorts channel: house rules for every video

These are the owner's standing rules. Apply them to every new Short without being asked again.
The reference build is `ex-wedding/` ("My ex invited me to her wedding"): copy its pipeline, not its story.

## Format and delivery
- Vertical 9:16, 1080x1920, **60 fps, 20 Mbps** H.264, AAC audio, mastered to about -14 LUFS (true peak under -1.5 dB).
- About 60 s long. Before any long render, tell the owner how long it will take (minutes, and the clock time in Swiss time).
- Check the encoded file before sending: frame count, duration, the audio stream, and frames grabbed at key times.

## Look (approved style)
- 2D cartoon characters (round white heads, stick limbs, flat outfits) living inside a beautiful 3D set, built in three.js and rendered frame by frame (`ex-wedding/film.js`, `characters.js`, `render.mjs`).
- The characters must feel like they live in the 3D world: real light and shadows on them, contact shadows under them, practical lights in the set.
- Non-stop motion like the owner's reference: the camera never sits still, a new shot about every 2 s, something always happening on screen.
- Captions: Montserrat 900, white with a black outline, yellow keywords (pink for a female speaker's keywords), 1-3 words at a time, popped in on the word.

## Editing rules (the owner's priority)
- **No fade-in from black, no fade-out, no black frames.** Frame 1 is the first scene at full brightness.
- **No glitches**: no flicker, frame jumps, popping objects or mismatched frames at splice points.
- **No basic or boring transitions**: no slide-left/slide-right, no generic effect pasted on every cut.
- Make the video feel like one continuous camera: transitions come from the camera direction itself.
  - Keep the movement direction consistent from shot to shot; a cut continues the direction the camera is already moving.
  - Use match cuts where the composition allows (wide to close on the same person, the push-in aiming at where they sit in the next shot).
  - Use subtle push-ins and pull-outs; carry the camera's momentum across hard cuts so nothing jumps.
  - Whip pans with short, light motion blur only where they fit, never on every cut. Real punch-in zooms only on 2-3 big story beats.
  - A transition must never cover the captions or hide a character's face.
- Design the transitions **before** the final render, not as a fix afterwards.

## Sound
- Voice sets the clock; never speed up or pitch the voice. Shorten pauses if a take is too long.
- Music bed ducked under the voice, a sound for every visible action (whooshes on whips, crowd reactions, etc.), and a moment of silence where the story calls for it.
- Licensed music and sound effects come from the Epidemic Sound catalog through Higgsfield (downloads use no credits).

## Story and voice
- Scripts are original, or adapted and polished by us. Don't copy another channel's script or characters.
- The owner records the voices in ElevenLabs. Every line belongs to the right speaker's voice: a female character's lines in the female voice.

## Working with the owner
- They want speed: give time estimates up front, work on things in parallel, and only re-render what changed (every frame is a pure function of t, so short spans can be re-rendered and spliced).
- Don't spend Higgsfield credits without quoting the price first.
