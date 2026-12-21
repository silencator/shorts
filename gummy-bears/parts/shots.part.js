
// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const QUOTE = [RAW.findIndex((w) => /^wait/i.test(w[0]))]; while (QUOTE.length < 6) QUOTE.push(QUOTE[0] + QUOTE.length);   // "wait, have these always been strawberry?" is her line
const WORDS = RAW.map((w, i) => [w[0], w[1], w[2], QUOTE.includes(i) ? 'b' : 'n']);
const speaking = (t) => WORDS.some((w) => t >= w[1] - 0.02 && t <= w[2] + 0.04);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const SEAT = -0.08, SZ = -2.62, WX = -0.42, HX_ = 0.42, HEAD = 1.1;
const KEY = {
  couch: { pos: V(1.4, 2.6, 0.3), at: V(0, 0.8, -2.6), I: 16 }, couchL: { pos: V(-1.3, 2.6, 0.2), at: V(0, 0.8, -2.6), I: 16 },
  table: { pos: V(-0.7, 1.7, -0.2), at: V(TBL.x, TBL.y, TBL.z), I: 8 }, wall: { pos: V(-1.0, 2.5, -0.6), at: V(-2.6, 1.5, -3.5), I: 10 },
  room: { pos: V(1.6, 2.7, 1.5), at: V(0, 0.6, -2.0), I: 20 }, photo: { pos: V(0.6, 1.8, -1.2), at: V(1.66, 0.62, -2.78), I: 6 },
};
// camera helpers: every move drifts the same way (screen right) and pushes in, so cuts carry the momentum
const close = (x, za, zb, dx = 0.1, y = 1.13, fov = 34) => ({ a: V(x - dx * 1.9, y, SZ + za * 1.9), b: V(x + dx * 0.76, y - 0.02, SZ + zb * 1.9), look: V(x, HEAD - 0.06, SZ), fov, focus: V(x, HEAD, SZ), ap: 0.012 });
const two = (za, zb, y = 1.18, fov = 42) => ({ a: V(-0.3, y + 0.05, SZ + za * 1.7), b: V(0.08, y, SZ + zb * 1.7), look: V(0, 0.9, SZ), fov, focus: V(0, 1.0, SZ), ap: 0.01 });
const T0 = V(TBL.x, TBL.y, TBL.z + 0.05);
const WF = (ps) => ['wife', WX, SZ, ps, SEAT], Hb = (ps) => ['hub', HX_, SZ, ps, SEAT];
const happy = { expr: 'neutral' };

const SHOTS = [
  // 1  "My wife spent 13 years giving me candy"  - she hands him a green bear
  { at: 0.0, key: KEY.couch, cam: two(2.15, 1.75, 1.16, 40), table: 'bowl',
    cast: [WF((tl, t) => ({ expr: 'laugh', arms: t < 1.2 ? 'give' : 'down', bearR: t < 1.2 ? 'green' : null, gaze: 1 })), Hb((tl, t) => ({ expr: 'smug', arms: t > 1.05 ? 'take' : 'down', bearL: t > 1.05 ? 'green' : null, gaze: -1 }))] },
  // 2  "she thought I hated."  - he holds it up to us
  { at: 1.55, key: KEY.couch, cam: close(HX_, 1.25, 1.0), table: 'bowl',
    cast: [WF({ expr: 'neutral', gaze: 1 }), Hb((tl, t) => ({ expr: t > 2.6 ? 'smug' : 'neutral', arms: 'take', bearL: 'green', gaze: t > 2.6 ? 0 : -1 }))] },
  // 3  "The problem? I knew she was wrong,"
  { at: 3.45, key: KEY.couch, cam: close(HX_, 0.92, 0.74, 0.08, 1.12, 32), table: 'bowl',
    cast: [Hb((tl, t) => ({ expr: 'smug', arms: 'eat', bearR: t < 4.5 ? 'green' : null, talk: t > 4.5, gaze: 0 }))] },
  // 4  "and I never corrected her."  - she doesn't notice
  { at: 5.25, key: KEY.couch, cam: two(1.6, 1.35, 1.14, 40), table: 'bowl',
    cast: [WF({ expr: 'neutral', gaze: -1, arms: 'eat', bearR: 'red' }), Hb((tl, t) => ({ expr: 'smug', gaze: -1, talk: true }))] },
  // 5  "She hates orange and lime flavoured sweets,"
  { at: 6.5, key: KEY.couchL, cam: close(WX, 1.05, 0.82), table: 'bowl',
    cast: [WF((tl, t) => ({ expr: t > 7.0 ? 'yuck' : 'neutral', arms: 'give', bearR: t < 7.55 ? 'orange' : 'green', gaze: 1 }))] },
  // 6  "but I love orange and don't mind lime."  (whip right)
  { at: 8.65, key: KEY.couch, cam: close(HX_, 1.0, 0.8), table: 'bowl',
    cast: [Hb((tl, t) => ({ expr: 'laugh', arms: 'take', bearL: t < 9.6 ? 'orange' : 'green', bob: true }))] },
  // 7  "So whenever we shared candy,"  - over the bowl, turning
  { at: 10.85, key: KEY.table, cam: { a: V(TBL.x - 0.45, TBL.y + 0.55, TBL.z + 0.18), b: V(TBL.x - 0.15, TBL.y + 0.5, TBL.z + 0.32), look: V(TBL.x - 0.22, TBL.y, TBL.z - 0.08), fov: 38, focus: V(TBL.x - 0.22, TBL.y + 0.03, TBL.z - 0.08), ap: 0.006 }, table: 'bowl', cast: [] },
  // 8  "she'd pick out the orange and green ones and pass them straight to me."
  { at: 12.35, key: KEY.table, cam: { a: V(TBL.x - 0.12, TBL.y + 0.42, TBL.z + 0.62), b: V(TBL.x + 0.06, TBL.y + 0.36, TBL.z + 0.52), look: V(TBL.x, TBL.y, TBL.z + 0.0), fov: 36, focus: V(TBL.x, TBL.y + 0.02, TBL.z + 0.05), ap: 0.004 }, table: 'sort', sortAt: [12.9, 14.9], cast: [] },
  // 9  "Orange chews, lentils, gummy bears,"  - one dolly along the table, each pile pops on its word
  { at: 15.2, key: KEY.table, cam: { a: V(TBL.x - 0.08, TBL.y + 0.6, TBL.z + 0.78), b: V(TBL.x + 0.05, TBL.y + 0.5, TBL.z + 0.64), look: V(TBL.x, TBL.y, TBL.z + 0.08), fov: 38, focus: V(TBL.x, TBL.y + 0.02, TBL.z + 0.05), ap: 0.003 },
    table: 'piles', pileAt: [15.28, 16.4, 17.1], cast: [] },
  // 10 "it became our little routine."  - wide, both content
  { at: 17.75, key: KEY.room, cam: two(3.3, 2.75, 1.35, 46), table: 'bowl',
    cast: [WF((tl, t) => ({ expr: 'laugh', arms: t > 18.3 ? 'give' : 'down', bearR: t > 18.3 ? 'green' : null, gaze: 1 })), Hb((tl, t) => ({ expr: 'laugh', arms: 'take', bearL: 'orange', bob: true }))] },
  // 11 "But there was one thing she didn't know."  - push in on her, eating happily
  { at: 19.1, key: KEY.couchL, cam: close(WX, 1.3, 0.85, 0.12, 1.14, 36), table: 'bowl',
    cast: [WF({ expr: 'neutral', arms: 'eat', bearR: 'red', talk: true, gaze: 0.3 }), Hb({ expr: 'smug', gaze: -1 })] },
  // 12 "The green Haribo gummy bears weren't lime,"  - macro on one green bear; a lime pops in beside it
  { at: 21.05, key: KEY.table, cam: { a: V(HERO.x - 0.1, HERO.y + 0.07, HERO.z + 0.19), b: V(HERO.x - 0.02, HERO.y + 0.07, HERO.z + 0.25), look: V(HERO.x + 0.025, HERO.y + 0.028, HERO.z - 0.01), fov: 34, focus: V(HERO.x, HERO.y + 0.03, HERO.z), ap: 0.0025 }, table: 'hero', limeAt: 22.7, cast: [] },
  // 13 "they were strawberry."  (punch-in)  - the lime is gone, a strawberry pops in
  { at: 23.3, key: KEY.table, cam: { a: V(HERO.x + 0.0, HERO.y + 0.06, HERO.z + 0.2), b: V(HERO.x + 0.01, HERO.y + 0.055, HERO.z + 0.17), look: V(HERO.x + 0.025, HERO.y + 0.028, HERO.z - 0.01), fov: 34, focus: V(HERO.x, HERO.y + 0.03, HERO.z), ap: 0.002 }, table: 'hero', berryAt: 23.6, cast: [] },
  // 14 "I discovered this shortly after we got married"  - the newlyweds among moving boxes (warm old-photo look)
  { at: 24.3, key: KEY.room, mood: 'flash', cam: two(2.9, 2.35, 1.3, 46), table: 'none',
    cast: [['bride', WX, SZ, { expr: 'laugh', gaze: 1 }, SEAT], ['groom', HX_, SZ, (tl, t) => ({ expr: 'neutral', arms: 'read', gaze: 0, gazeY: 1 }), SEAT]] },
  // 15 "when I read the back of the package,"  - the label, the green row circled
  { at: 26.15, key: KEY.couch, mood: 'flash', cam: { a: V(HX_ - 0.06, 0.92, SZ + 1.2), b: V(HX_ + 0.0, 0.9, SZ + 1.02), look: V(HX_, 0.93, SZ + 0.32), fov: 32, focus: V(HX_, 0.86, SZ + 0.32), ap: 0.004 }, table: 'none', bag: { x: HX_, y: 0.86, z: SZ + 0.32, back: true, ringAt: [26.75, 27.35] },
    cast: [['groom', HX_, SZ, { expr: 'shock', arms: 'read', gazeY: 1 }, SEAT]] },
  // 16 "and for some reason, I decided not to tell her."
  { at: 27.55, key: KEY.couch, mood: 'flash', cam: close(HX_ - 0.12, 1.15, 0.85, 0.12, 1.14, 38), table: 'none',
    cast: [['bride', WX, SZ, { expr: 'laugh', gaze: 1 }, SEAT], ['groom', HX_, SZ, (tl, t) => ({ expr: 'smug', arms: t > 28.9 ? 'zip' : 'read', gaze: t > 28.9 ? 0 : -1 }), SEAT]] },
  // 17 "So for the next 13 years,"  - the calendar flips
  { at: 30.3, key: KEY.wall, cam: { a: V(-2.35, 1.52, -2.25), b: V(-2.5, 1.54, -2.75), look: V(-2.6, 1.55, ROOM.zb), fov: 40, focus: V(-2.6, 1.55, ROOM.zb), ap: 0.004 }, table: 'bowl', calAt: [30.55, 31.95], cast: [] },
  // 18 "every time she bought gummy bears,"  - bags pile up on the table
  { at: 32.2, key: KEY.table, cam: { a: V(TBL.x - 0.15, TBL.y + 0.75, TBL.z + 0.85), b: V(TBL.x + 0.05, TBL.y + 0.85, TBL.z + 0.7), look: V(TBL.x, TBL.y + 0.04, TBL.z + 0.02), fov: 40, focus: V(TBL.x, TBL.y + 0.1, TBL.z), ap: 0.004 }, table: 'bags', bagsAt: 32.3, cast: [] },
  // 19 "she'd pick out the green ones, hand them to me,"
  { at: 33.75, key: KEY.couch, cam: two(1.75, 1.45, 1.15, 40), table: 'bags',
    cast: [WF((tl, t) => ({ expr: 'neutral', arms: t < 35.2 ? 'give' : 'down', bearR: t < 35.2 ? 'green' : null, gaze: 1 })), Hb((tl, t) => ({ expr: 'laugh', arms: 'take', bearL: t > 35.05 ? 'green' : null, gaze: -1 }))] },
  // 20 "and I'd happily eat them."
  { at: 35.7, key: KEY.couch, cam: close(HX_, 1.0, 0.8), table: 'bags',
    cast: [Hb((tl, t) => ({ expr: 'laugh', arms: 'eat', bearR: t < 36.4 ? 'green' : null, talk: t > 36.4, bob: true }))] },
  // 21 "I never corrected her."
  { at: 36.95, key: KEY.couch, cam: close(HX_, 0.95, 0.78, 0.08, 1.13, 34), table: 'bags', cast: [WF({ expr: 'neutral', gaze: 1 }), Hb({ expr: 'smug', gaze: 0 })] },
  // 22 "Not once."
  { at: 38.25, key: KEY.couch, cam: close(HX_, 0.7, 0.6, 0.05, 1.12, 30), table: 'bags', cast: [Hb({ expr: 'smug', gaze: 0 })] },
  // 23 "Then, last night, everything changed."  (whip)  - the whole room
  { at: 39.1, key: KEY.room, mood: 'night', cam: { a: V(-0.6, 1.75, 2.4), b: V(-0.1, 1.55, 1.45), look: V(0, 0.75, -2.4), fov: 46, focus: V(0, 0.9, -2.6), ap: 0.004 }, table: 'bag',
    cast: [WF({ expr: 'neutral', gaze: 1 }), Hb({ expr: 'neutral', gaze: -1 })] },
  // 24 "We were sharing another bag when she started handing me the orange and green bears,"
  { at: 41.4, key: KEY.couch, mood: 'night', cam: two(1.8, 1.4, 1.15, 40), table: 'bag',
    cast: [WF((tl, t) => ({ expr: 'neutral', arms: 'give', bearR: t < 43.9 ? 'orange' : 'green', gaze: 1 })), Hb((tl, t) => ({ expr: 'laugh', arms: t > 43.4 ? 'take' : 'down', bearL: t > 43.4 ? 'orange' : null, gaze: -1 }))] },
  // 25 "just like she always did."  - the pile slides over to him
  { at: 44.7, key: KEY.table, mood: 'night', cam: { a: V(TBL.x - 0.06, TBL.y + 0.38, TBL.z + 0.56), b: V(TBL.x + 0.1, TBL.y + 0.33, TBL.z + 0.48), look: V(TBL.x + 0.02, TBL.y, TBL.z + 0.0), fov: 36, focus: V(TBL.x, TBL.y + 0.02, TBL.z + 0.05), ap: 0.004 }, table: 'sort', sortAt: [44.75, 45.65], cast: [] },
  // 26 "But this time, she turned the package around"
  { at: 45.7, key: KEY.couchL, mood: 'night', cam: close(WX, 1.1, 0.9, 0.1, 1.08, 38), table: 'none', bag: { x: WX + 0.02, y: 0.8, z: SZ + 0.36, turn: [46.8, 47.45] },
    cast: [WF((tl, t) => ({ expr: t > 47.4 ? 'squint' : 'neutral', arms: 'read', gazeY: 1 }))] },
  // 27 "and started reading the flavours."  - down the list to the green row
  { at: 47.75, key: KEY.couchL, mood: 'night', cam: { a: V(WX - 0.03, 0.86, SZ + 0.98), b: V(WX + 0.03, 0.84, SZ + 0.84), look: V(WX + 0.02, 0.86, SZ + 0.36), fov: 30, focus: V(WX + 0.02, 0.8, SZ + 0.36), ap: 0.003 }, table: 'none', bag: { x: WX + 0.02, y: 0.8, z: SZ + 0.36, back: true, ringAt: [48.55, 49.2] },
    cast: [WF({ expr: 'squint', arms: 'read', gazeY: 1 })] },
  // 28 "I watched her face change."
  { at: 49.4, key: KEY.couchL, mood: 'night', cam: close(WX, 0.95, 0.68, 0.06, 1.12, 32), table: 'none',
    cast: [WF((tl, t) => ({ expr: t > 50.3 ? 'shock' : 'squint', arms: 'read', prop: 'bagBack', gazeY: t > 50.3 ? 0 : 1 }))] },
  // 29 "She looked at the bag,"
  { at: 51.05, key: KEY.couchL, mood: 'night', cam: close(WX, 0.85, 0.75, 0.05, 1.1, 34), table: 'none',
    cast: [WF({ expr: 'confused', arms: 'read', prop: 'bagBack', gazeY: 1 })] },
  // 30 "then at me,"  (whip right)
  { at: 52.1, key: KEY.couch, mood: 'night', cam: close(HX_, 0.85, 0.7, 0.06, 1.12, 32), table: 'none', cast: [Hb({ expr: 'awkward', sweat: true, gaze: -1 })] },
  // 31 "and asked,"
  { at: 52.9, key: KEY.couchL, mood: 'night', cam: close(WX, 1.0, 0.85, 0.06, 1.12, 34), table: 'none', cast: [WF({ expr: 'squint', arms: 'read', prop: 'bagBack', gaze: 1 })] },
  // 32 "wait, have these always been strawberry?"  (punch-in)
  { at: 53.55, key: KEY.couchL, mood: 'night', cam: close(WX, 0.72, 0.6, 0.05, 1.12, 30), table: 'none', cast: [WF((tl, t) => ({ expr: 'squint', arms: 'read', prop: 'bagBack', talk: speaking(t), gaze: 1 }))] },
  // 33 "I knew exactly where this was going."
  { at: 55.6, key: KEY.couch, mood: 'night', cam: close(HX_, 0.95, 0.75), table: 'none', cast: [Hb({ expr: 'awkward', sweat: true, gaze: -1 })] },
  // 34 "She asked if I'd known, and I admitted I had."
  { at: 57.35, key: KEY.couch, mood: 'night', cam: two(1.55, 1.35, 1.14, 40), table: 'none',
    cast: [WF((tl, t) => ({ expr: 'squint', arms: 'read', prop: 'bagBack', gaze: 1, talk: t < 58.8 })), Hb((tl, t) => ({ expr: 'awkward', sweat: true, gaze: -1, bob: t > 59.3 }))] },
  // 35 "Then she asked how long?"
  { at: 60.25, key: KEY.couchL, mood: 'night', cam: close(WX, 0.9, 0.72), table: 'none', cast: [WF({ expr: 'angry', arms: 'down', gaze: 1, talk: true })] },
  // 36 "Thirteen years."  (punch-in)
  { at: 61.95, key: KEY.couch, mood: 'night', cam: close(HX_, 0.72, 0.62, 0.04, 1.12, 30), table: 'none', cast: [Hb({ expr: 'awkward', arms: 'shrug', sweat: true, gaze: -1 })] },
  // 37 "She couldn't believe I'd let her give me her favourite flavour"  - she jumps up
  { at: 63.15, key: KEY.room, mood: 'night', cam: two(2.4, 2.0, 1.12, 44), table: 'bag',
    cast: [['wife', (tl, t) => lerp(WX, -0.6, smooth(seg(t, 63.35, 63.75))), (tl, t) => lerp(SZ, -1.98, smooth(seg(t, 63.35, 63.75))), { expr: 'angry', arms: 'hips', gaze: 1, talk: true }, (tl, t) => lerp(SEAT, 0, pop(t, 63.35, 0.35))],
      Hb({ expr: 'awkward', sweat: true, gaze: -1 })] },
  // 38 "for our entire marriage"  - the wedding photo
  { at: 65.95, key: KEY.photo, mood: 'night', cam: { a: V(1.76, 0.8, -2.15), b: V(1.7, 0.72, -2.38), look: V(1.66, 0.63, -2.78), fov: 36, focus: V(1.66, 0.63, -2.78), ap: 0.006 }, table: 'bag', cast: [] },
  // 39 "without saying a word."
  { at: 67.0, key: KEY.couch, mood: 'night', cam: close(HX_, 0.95, 0.78), table: 'bag', cast: [Hb({ expr: 'awkward', arms: 'zip', sweat: true, gaze: -1 })] },
  // 40 "And her revenge?"
  { at: 68.25, key: KEY.couchL, mood: 'night', cam: close(WX, 0.95, 0.72), table: 'bag', cast: [WF({ expr: 'smug', arms: 'give', bearR: 'orange', gaze: 1 })] },
  // 41 "She started eating the orange ones herself,"
  { at: 69.1, key: KEY.couch, mood: 'night', cam: two(1.6, 1.35, 1.14, 40), table: 'bag',
    cast: [WF((tl, t) => ({ expr: 'smug', arms: 'eat', bearR: t < 69.9 ? 'orange' : null, talk: t > 69.9, gaze: 1 })), Hb({ expr: 'shock', arms: 'take', gaze: -1 })] },
  // 42 "just to make sure I couldn't have them either."
  { at: 71.2, key: KEY.couch, mood: 'night', cam: close(HX_, 0.95, 0.76), table: 'bag', cast: [Hb({ expr: 'awkward', arms: 'take', gaze: -1 })] },
  // 43 "After 13 years, my little secret finally came out."  - pull back, the room, the calendar at 13
  { at: 73.1, key: KEY.room, mood: 'night', cam: { a: V(-0.2, 1.3, 0.0), b: V(0.15, 1.6, 1.0), look: V(-0.3, 0.95, -2.8), fov: 46, focus: V(0, 1.0, -2.6), ap: 0.004 }, table: 'bag',
    cast: [WF((tl, t) => ({ expr: 'smug', arms: 'eat', bearR: (t % 1.6) < 0.8 ? 'orange' : null, talk: (t % 1.6) > 0.8, gaze: 1 })), Hb({ expr: 'awkward', gaze: -1 })] },
  // 44 "And apparently, the one thing more powerful than a husband's love for gummy bears"
  { at: 76.35, key: KEY.couch, mood: 'night', cam: close(HX_, 1.05, 0.74, 0.1, 1.12, 34), table: 'bag', cast: [Hb((tl, t) => ({ expr: t > 79.0 ? 'neutral' : 'awkward', gaze: -0.6, gazeY: 0.8 }))] },
  // 45 "is a wife's desire for revenge."  - she eats the last orange one, right at us
  { at: 79.7, key: KEY.couchL, mood: 'night', cam: close(WX, 0.92, 0.66, 0.06, 1.12, 32), table: 'bag', cast: [WF((tl, t) => ({ expr: t > 81.25 ? 'laugh' : 'smug', arms: 'eat', bearR: t < 80.9 ? 'orange' : null, talk: t > 80.9 && t < 81.25, gaze: 0 }))] },
];
export const total = 82.5;
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'warm'; });
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.at) s = x; return s; };

// ---------- transitions: designed into the camera. Whips only where the story turns sideways, punch-ins only on the 3 big beats ----------
export const TRANS = { 8.65: ['whip', 1], 23.3: ['zoom'], 24.3: ['whip', 1], 39.1: ['whip', 1], 52.1: ['whip', 1], 53.55: ['zoom'], 61.95: ['zoom'] };
// No hard cuts: every cut is a camera move that carries you into the next shot (owner's rule: "every transition sends you somewhere").
//  push  - next shot is closer / same subject: fly forward through the cut and keep going
//  pull  - next shot is wider: fly back through the cut and land in the wide
//  whip  - next shot is the other person / another part of the room: whip toward where it is (wife left, husband right)
//  zoom  - the 3 big punch-ins (in TRANS above)
export const T_OUT = 0.2, T_IN = 0.25, W_OUT = 0.12, W_IN = 0.15;
const camDist = (c, p) => c[p].distanceTo(c.look);
function kindOf(s, n) {
  if (TRANS[n.at]) return TRANS[n.at];
  const dx = n.cam.look.x - s.cam.look.x;
  if (Math.abs(dx) > 0.6) return ['whip', Math.sign(dx)];
  const ds = camDist(s.cam, 'b'), dn = camDist(n.cam, 'a');
  return dn > ds * 1.15 ? ['pull'] : ['push'];
}
SHOTS.forEach((s, i) => { if (SHOTS[i + 1]) SHOTS[i + 1].tin = kindOf(s, SHOTS[i + 1]); });
const NONE = { yaw: 0, push: 0, fov: 1, blur: 0, zoom: 0, flash: 0 };
function transAt(s, ts) {
  const i = SHOTS.indexOf(s), next = SHOTS[i + 1], o = { ...NONE };
  const tin = s.tin, tout = next && next.tin;
  const macro = s.key === KEY.table;
  if (tout) {
    const fast = tout[0] === 'whip' || tout[0] === 'zoom', w = fast ? W_OUT : T_OUT;
    if (ts > next.at - w) {
      const f = seg(ts, next.at - w, next.at), e = f * f, d = camDist(s.cam, 'b');
      if (tout[0] === 'whip') { o.yaw = tout[1] * 0.5 * e; o.blur = 0.12 * f * f; }
      else if (tout[0] === 'zoom') { o.push = (macro ? 0.04 : 0.35) * e; o.fov = 1 - 0.22 * e; o.zoom = 0.14 * e; o.flash = 0.25 * e; }
      else if (tout[0] === 'push') { o.push = 0.22 * d * e; o.fov = 1 - 0.12 * e; o.zoom = 0.05 * e; }
      else { o.push = -0.2 * d * e; o.fov = 1 + 0.1 * e; o.zoom = 0.04 * e; }
    }
  }
  if (tin) {
    const fast = tin[0] === 'whip' || tin[0] === 'zoom', w = fast ? W_IN : T_IN;
    if (ts < s.at + w) {
      const x = seg(ts, s.at, s.at + w), g = (1 - x) ** 3, d = camDist(s.cam, 'a');
      if (tin[0] === 'whip') { o.yaw = -tin[1] * 0.5 * g; o.blur = 0.12 * (1 - x) ** 2; }
      else if (tin[0] === 'zoom') { o.push = -(macro ? 0.02 : 0.2) * g; o.fov = 1 + 0.16 * g; o.zoom = 0.14 * (1 - x) ** 2; o.flash = 0.25 * (1 - x) ** 2; }
      else if (tin[0] === 'push') { o.push = -0.18 * d * g; o.fov = 1 + 0.1 * g; o.zoom = 0.05 * (1 - x) ** 2; }
      else { o.push = 0.16 * d * g; o.fov = 1 - 0.08 * g; o.zoom = 0.04 * (1 - x) ** 2; }
    }
  }
  return o;
}
window.__cuts = SHOTS.slice(1).map((s) => [s.at, s.tin.join(' ')]);
const R = (v, tl, t) => (typeof v === 'function' ? v(tl, t) : v);
const moodAt = (s, t) => R(s.mood, t - s.t0, t);

// ---------- dress the table for the shot ----------
const pileState = (g, k) => g.children.forEach((m) => { const p = clamp(k * 1.6 - m.userData.d * 0.6); m.scale.setScalar(backOut(p)); m.visible = p > 0; });
function dress(s, t) {
  const tb = s.table;
  candy.bowl.visible = tb === 'bowl' || tb === 'bag' || tb === 'bags';
  candy.piles.visible = tb === 'piles';
  if (tb === 'piles') candy.piles.children.forEach((g, i) => pileState(g, seg(t, s.pileAt[i] - 0.05, s.pileAt[i] + 0.45)));
  for (const S of SORT) {
    S.m.visible = tb === 'sort';
    if (tb === 'sort') { const [a, b] = s.sortAt, st = a + S.d * (b - a - 0.4), k = S.toHim ? smooth(seg(t, st, st + 0.4)) : 0;
      S.m.position.lerpVectors(S.from, S.to, k); S.m.position.y = S.from.y + 0.05 * Math.sin(Math.PI * k); }
  }
  candy.hero.visible = tb === 'hero';
  candy.lime.visible = tb === 'hero' && s.limeAt !== undefined && t >= s.limeAt;
  if (candy.lime.visible) { const k = pop(t, s.limeAt, 0.3); candy.lime.position.set(HERO.x + 0.05, HERO.y + 0.022, HERO.z - 0.035); candy.lime.scale.setScalar(Math.max(0.001, k * 0.6)); }
  candy.berry.visible = tb === 'hero' && s.berryAt !== undefined && t >= s.berryAt;
  if (candy.berry.visible) { const k = pop(t, s.berryAt, 0.3); candy.berry.position.set(HERO.x + 0.05, HERO.y + 0.024, HERO.z - 0.035); candy.berry.scale.setScalar(Math.max(0.001, k * 0.6)); candy.berry.rotation.y = t * 0.8; }
  if (tb === 'hero') candy.hero.rotation.y = -0.25 + 0.35 * Math.sin((t - 21) * 0.9);
  // the bag: on the table, held in front of someone, or a whole pile of them
  heroBag.visible = tb === 'bag' || !!s.bag;
  if (s.bag) { const b = s.bag; heroBag.position.set(b.x, b.y, b.z); heroBag.rotation.set(-0.08, b.turn ? Math.PI * smooth(seg(t, b.turn[0], b.turn[1])) : b.back ? Math.PI : 0, 0.03);
    drawBack(b.ringAt ? easeInOut(seg(t, b.ringAt[0], b.ringAt[1])) : 0); }
  else if (tb === 'bag') { heroBag.position.set(TBL.x + 0.18, TBL.y + 0.018, TBL.z - 0.02); heroBag.rotation.set(-Math.PI / 2, 0, 0.5); drawBack(0); }
  pileBags.forEach((b, i) => { const st = (s.bagsAt ?? 0) + i * 0.1, show = tb === 'bags' && (s.bagsAt === undefined || t >= st);
    b.visible = show; if (!show) return; const k = s.bagsAt === undefined ? 1 : backOut(seg(t, st, st + 0.25));
    b.position.set(TBL.x + 0.3 * (hash(i + 1) - 0.5), TBL.y + 0.018 + i * 0.012 + (1 - k) * 0.25, TBL.z + 0.22 * (hash(i + 4) - 0.5));
    b.rotation.set(-Math.PI / 2, 0, 1.2 * hash(i + 9) - 0.6); b.scale.setScalar(Math.max(0.001, k)); });
  boxes.visible = moodAt(s, t) === 'flash';
  if (s.calAt) drawCal(1 + Math.floor(12 * seg(t, s.calAt[0], s.calAt[1]))); else drawCal(s.at > 32 ? 13 : 1);
  photo.visible = moodAt(s, t) !== 'flash';
}

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0);
const posed = {};
function pose(t, s) {
  const tl = t - s.t0, u = clamp(tl / s.dur);
  for (const p of Object.values(people)) p.g.visible = false;
  for (const k in posed) delete posed[k];
  for (const [id, x, z, ps, y = 0] of s.cast) {
    const P = people[id], st = R(ps, tl, t) || {}; if (st.hide) continue;
    P.g.visible = true; P.g.position.set(R(x, tl, t), R(y, tl, t), R(z, tl, t)); P.g.scale.setScalar(st.pop ?? 1);
    P.shadow.visible = P.g.position.y >= -0.03; posed[id] = st;
  }
  dress(s, t);
  const mood = moodAt(s, t), night = mood === 'night';
  const flick = 1 + 0.12 * Math.sin(t * 7.3) + 0.08 * Math.sin(t * 13.1) + 0.05 * Math.sin(t * 2.1);
  tv.intensity = (night ? 14 : 7) * flick; tvScreen.material.color.setRGB(0.5 * flick, 0.75 * flick, 1.3 * flick);
  lampL.intensity = night ? 3.2 : 5; hemi.intensity = night ? 0.22 : 0.35;
  tableGlow.intensity = s.key === KEY.table ? 0.6 : 0;
  key.position.copy(s.key.pos); key.target.position.copy(s.key.at); key.intensity = s.key.I * (night ? 0.8 : 1);
  return u;
}
function drawPeople(t, s) {
  for (const id in posed) { const P = people[id]; drawChar(P.ctx, CAST[id], { t, blinkSeed: hash(id.length * 3.3 + id.charCodeAt(id.length - 1)) * 5, ...posed[id] }); P.tex.needsUpdate = true; }
}
function shoot(t, s, u, k, n) {
  const p = easeInOut(u), c = s.cam;
  eye.copy(c.a).lerp(c.b, p); lookV.copy(c.look); if (c.lookB) lookV.lerp(c.lookB, p);
  // a slow handheld breath so the camera never sits dead still
  eye.x += 0.004 * Math.sin(t * 1.3) * (s.key === KEY.table ? 0.2 : 1); eye.y += 0.003 * Math.sin(t * 1.7 + 1) * (s.key === KEY.table ? 0.2 : 1);
  const tr = transAt(s, t); camera.fov = c.fov * tr.fov;
  if (tr.push) { const fw = lookV.clone().sub(eye).normalize(); eye.addScaledVector(fw, tr.push); lookV.addScaledVector(fw, tr.push); }
  camera.position.copy(eye); camera.up.set(0, 1, 0); camera.lookAt(lookV); if (tr.yaw) camera.rotateY(-tr.yaw);
  camera.updateMatrixWorld(); camera.updateProjectionMatrix();
  if (n === 1) return;
  const F = eye.distanceTo(c.focus), a = Math.sqrt(halton(k + 1, 2)) * c.ap, b = halton(k + 1, 3) * Math.PI * 2, lx = Math.cos(b) * a, ly = Math.sin(b) * a;
  right.setFromMatrixColumn(camera.matrixWorld, 0); up.setFromMatrixColumn(camera.matrixWorld, 1);
  camera.position.addScaledVector(right, lx).addScaledVector(up, ly); camera.updateMatrixWorld();
  const e = camera.projectionMatrix.elements, jx = halton(k + 1, 5) - 0.5, jy = halton(k + 1, 7) - 0.5;
  e[8] += -e[0] * lx / F + 2 * jx / W; e[9] += -e[5] * ly / F + 2 * jy / H;
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}
function jitterKey(s, k, n) { const j = n > 1 ? 0.3 : 0; key.position.set(s.key.pos.x + (halton(k + 1, 11) - 0.5) * j, s.key.pos.y, s.key.pos.z + (halton(k + 1, 13) - 0.5) * j); }

// ---------- captions: 1-3 words at a time from the real word timings, each word pops in as it is spoken ----------
const KEYWORDS = new Set(['13', 'candy', 'hated', 'problem', 'wrong', 'never', 'hates', 'orange', 'love', 'lime', 'shared', 'green', 'straight', 'starbursts', 'skittles', 'gummy', 'routine', 'one', 'haribo', 'strawberry', 'married', 'back', 'reason', 'not', 'years', 'bought', 'hand', 'happily', 'once', 'night', 'changed', 'another', 'always', 'turned', 'flavors', 'face', 'bag', 'me', 'wait', 'exactly', 'admitted', 'long', 'believe', 'favorite', 'marriage', 'word', 'revenge', 'herself', 'either', 'secret', 'powerful', "husband's", 'desire']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9']/g, ''); w.hi = !hit && KEYWORDS.has(k); if (w.hi) hit = true; }); });
}
const capCanvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), cg = capCanvas.getContext('2d');
const capTex = new THREE.CanvasTexture(capCanvas); capTex.colorSpace = THREE.SRGBColorSpace;
function drawCaption(t) {
  cg.clearRect(0, 0, W, H);
  const c = CHUNKS.find((c) => t >= c.start && t < c.end); if (!c) { capTex.needsUpdate = true; return; }
  cg.font = `${CAP[1]} ${CAP[2]}px "${CAP[0]}"`; cg.textBaseline = 'middle'; cg.lineJoin = 'round';
  const words = c.map((w) => ({ txt: w[0].toUpperCase(), w })), space = cg.measureText(' ').width;
  const lines = [[]]; let wl = 0;
  for (const x of words) { const ww = cg.measureText(x.txt).width; if (wl + ww > W - 160 && lines.at(-1).length) { lines.push([]); wl = 0; } lines.at(-1).push(x); wl += ww + space; }
  lines.forEach((ln, li) => {
    const lw = ln.reduce((a, x) => a + cg.measureText(x.txt).width, 0) + space * (ln.length - 1); let x0 = W / 2 - lw / 2; const y = 1440 + li * CAP[3];
    for (const x of ln) {
      const k = seg(t, x.w[1] - 0.04, x.w[1] + 0.1), ww = cg.measureText(x.txt).width;
      if (k > 0) {
        const sc = 0.6 + 0.4 * backOut(k); cg.save(); cg.translate(x0 + ww / 2, y); cg.scale(sc, sc); cg.globalAlpha = Math.min(1, k * 2);
        cg.lineWidth = CAP[4]; cg.strokeStyle = '#000'; cg.strokeText(x.txt, -ww / 2, 0);
        cg.fillStyle = x.w.hi ? (x.w[3] === 'b' ? '#ff8fc8' : '#ffd21f') : '#ffffff'; cg.fillText(x.txt, -ww / 2, 0); cg.restore();
      }
      x0 += ww + space;
    }
  });
  capTex.needsUpdate = true;
}

