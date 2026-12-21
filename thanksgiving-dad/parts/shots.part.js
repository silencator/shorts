// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const speaking = (t) => WORDS.some((w) => t >= w[1] - 0.02 && t <= w[2] + 0.04);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
// where everyone sits and stands
const COUCH = { top: 0.505, front: 0.43 }, BEANS = { top: 0.43, front: 0.43 };
const HA = 1.18, HT = 1.26, HK = 0.99, HB = 0.93;      // head heights: adult standing, adult at the table, kid on the couch, kid on a bean bag
const at = (id, x, z, y, seat) => (ps) => [id, x, z, ps, y, seat];
const dadT = at('dad', TX, -2.72, 0.08), wifeT = at('wife', TX - 0.64, -2.74, 0.06), bilT = at('bil', TX + 0.64, -2.74, 0.1), granT = at('gran', TX, -2.72, 0.06);
const son = at('son', 1.6, -2.64, 0.07, COUCH), girl = at('girl', 2.2, -2.64, 0.08, COUCH), spitK = at('spit', 2.8, -2.64, 0.07, COUCH);
const cuz = at('cuz', BEAN.L[0], BEAN.L[1], 0.01, BEANS), phk = at('phones', BEAN.R[0], BEAN.R[1], 0.01, BEANS);
const DX = 0.28, DZ = -1.95, dadS = at('dad', DX, DZ, 0), BX = -0.62, bilS = at('bil', BX, -2.15, 0);
const KIDS = (f) => [son(f('son')), girl(f('girl')), spitK(f('spit')), cuz(f('cuz')), phk(f('phones'))];
const cool = { shades: 1, capOn: 1 };
const KEY = {
  table: { pos: V(TX + 1.5, 2.65, 0.4), at: V(TX, 0.9, -2.5), I: 26 }, tableL: { pos: V(TX - 1.0, 2.65, 0.2), at: V(TX, 0.9, -2.6), I: 24 },
  port: { pos: V(TX + 0.9, 2.5, -1.2), at: V(TX, 1.8, -3.5), I: 13 },
  kids: { pos: V(1.0, 2.7, 0.9), at: V(2.2, 0.6, -2.3), I: 27 }, kidsR: { pos: V(3.3, 2.7, 0.7), at: V(2.1, 0.7, -2.4), I: 25 },
  dad: { pos: V(1.3, 2.65, 0.4), at: V(0.2, 0.9, -2.1), I: 22 }, room: { pos: V(0.6, 2.75, 2.2), at: V(0.0, 0.5, -2.2), I: 44 },
  macro: { pos: V(TX - 0.8, 2.0, -0.9), at: V(TX, 0.75, -1.8), I: 7 }, wall: { pos: V(0.6, 2.5, -1.4), at: V(1.4, 1.8, -3.5), I: 11 },
};
// camera helpers: every move drifts the same way (screen right) and pushes in, so cuts carry the momentum
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.07, z), fov, focus: V(x, head, z), ap: 0.01 });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });


const SHOTS = [
  // ---- HOOK / the family table
  // 1  "We were having Thanksgiving brunch"
  { at: 0.0, steam: true, key: KEY.table, cam: mv([TX - 0.35, 1.7, 1.75], [TX + 0.05, 1.5, 0.85], [TX, 0.98, -2.5], 49, [TX, 1.1, -2.6]), 
    cast: [wifeT((tl, t) => ({ expr: 'laugh', arms: 'raise', prop: 'juice', gaze: 1 })), dadT({ expr: 'grin', arms: 'raise', prop: 'juice', bob: true }), bilT({ expr: 'laugh', arms: 'mug', prop: 'mug', gaze: -1 })] },
  // 2  "in honor of my mom,"  - up to her portrait
  { at: 1.36, key: KEY.port, tr: ['push'], cam: mv([TX - 0.16, 1.62, -1.7], [TX + 0.03, 1.8, -2.2], [TX, 1.74, -3.5], 36, [TX, 1.85, -3.55]), cast: [] },
  // 3  "who passed away two years ago."
  { at: 2.44, key: KEY.table, tr: ['pull'], cam: on(TX, -2.72, HT, 2.3, 1.8, 0.12, 38), cast: [dadT((tl, t) => ({ expr: 'sad', arms: 'heart', gazeY: t > 3.1 ? -1 : 0.3, gaze: 0 })), wifeT({ expr: 'sad', gaze: 1 })] },
  // 4  "She used to host it every year,"  - flashback: she carries the show
  { at: 3.98, steam: true, key: KEY.tableL, mood: 'flash', tr: ['push'], cam: mv([TX - 0.3, 1.5, 1.15], [TX + 0.1, 1.38, 0.55], [TX, 1.0, -2.6], 48, [TX, 1.2, -2.7]),
    cast: [granT((tl, t) => ({ expr: 'laugh', arms: 'up', bob: true })), wifeT({ expr: 'laugh', gaze: 1, arms: 'clap' }), bilT({ expr: 'grin', gaze: -1, arms: 'raise', prop: 'juice' })] },
  // 5  "so we're trying to keep her tradition alive."  - along the feast to the turkey
  { at: 5.46, steam: true, key: KEY.macro, tr: ['push'], macro: true, cam: mv([TX - 0.95, 1.3, -0.4], [TX + 0.1, 1.24, -0.62], [TX - 0.42, 0.97, -2.1], 44, [TX, 0.9, -2.0], 0.005, [TX + 0.04, 0.99, -2.15]),
    cast: [dadT({ expr: 'grin', gazeY: 1 }), wifeT({ expr: 'laugh', gaze: 1 }), bilT({ expr: 'neutral', gazeY: 1 })] },
  // ---- the bored cousins
  // 6  "All the cousins were hanging out together,"
  { at: 7.36, key: KEY.kids, cam: mv([1.75, 1.75, 3.5], [2.25, 1.5, 2.3], [2.2, 0.72, -2.2], 48, [2.2, 0.9, -2.5]),
    cast: KIDS((id) => ({ expr: 'bored', arms: id === 'girl' ? 'down' : 'read', prop: id === 'girl' ? null : 'phone', gazeY: 1 })) },
  // 7  "but they looked bored."
  { at: 8.93, key: KEY.kidsR, tr: ['push'], cam: on(2.2, -2.64, HK, 2.1, 1.55, 0.14, 38), cast: [girl((tl, t) => ({ expr: 'bored', arms: 'down', gaze: Math.sin(t * 2.2), gazeY: -0.4 })), son({ expr: 'bored', arms: 'read', prop: 'phone', gazeY: 1 }), spitK({ expr: 'bored', arms: 'read', prop: 'phone', gazeY: 1 })] },
  // 8  "So I decided"
  { at: 10.2, key: KEY.table, cam: on(TX, -2.72, HT, 2.1, 1.65, 0.1, 37), cast: [dadT((tl, t) => ({ expr: 'smug', arms: 'hold', gaze: 1 })), wifeT({ expr: 'confused', gaze: 1 }), bilT({ expr: 'neutral', gaze: -1 })] },
  // 9  "to be the cool dad for once."  - the cap and the shades drop on
  { at: 11.05, key: KEY.tableL, tr: ['push'], cam: mv([TX - 0.12, 1.14, -0.95], [TX + 0.08, 1.18, -1.2], [TX, 1.22, -2.72], 42, [TX, 1.26, -2.72]), cast: [dadT((tl, t) => ({ expr: 'grin', arms: t > 11.7 ? 'guns' : 'down', capOn: t > 11.18 ? Math.max(0.01, backOut(seg(t, 11.18, 11.4))) : 0, shades: t > 11.42 ? Math.max(0.01, backOut(seg(t, 11.42, 11.64))) : 0, bob: t > 11.7 }))] },
  // 10 "I walked over and casually asked,"  - tracking with him
  { at: 12.44, key: KEY.room, tr: ['pull'], cam: mv([-1.25, 1.12, 0.75], [0.35, 1.06, 0.5], [-1.0, 0.78, -1.75], 42, [-0.4, 1.0, -1.6], 0.005, [0.32, 0.78, -1.9]),
    cast: [['dad', (tl, t) => lerp(-1.25, DX, seg(t, 12.44, 13.95)), (tl, t) => lerp(-1.25, DZ, smooth(seg(t, 12.44, 13.95))), (tl, t) => ({ expr: 'smug', walk: t < 13.93, t, ...cool, gaze: 1, arms: 'hips', bob: true }), 0], bilT({ expr: 'confused', gaze: 1, arms: 'mug', prop: 'mug' }), cuz({ expr: 'bored', arms: 'read', prop: 'phone', gazeY: 1 }), son({ expr: 'bored', arms: 'read', prop: 'phone', gazeY: 1 })] },
  // 11 "you guys just sitting around"
  { at: 14.06, key: KEY.kids, tr: ['push'], cam: mv([0.65, 1.55, 2.3], [0.85, 1.4, 1.75], [0.84, 0.78, -2.2], 49, [1.0, 1.0, -2.1]),
    cast: [dadS({ expr: 'grin', arms: 'guns', talk: true, gaze: 1, ...cool }), ...KIDS((id) => ({ expr: id === 'girl' || id === 'son' ? 'neutral' : 'bored', arms: id === 'girl' ? 'down' : 'read', prop: id === 'girl' ? null : 'phone', gaze: -1 }))] },
  // 12 "gooning in here?"  (punch-in)
  { at: 15.15, key: KEY.dad, tr: ['zoom'], cam: on(DX, DZ, HA, 1.75, 1.42, 0.05, 34, -0.06), cast: [dadS((tl, t) => ({ expr: 'grin', arms: 'guns', talk: t < 15.9, ...cool }))] },
  // ---- the reaction
  // 13 (dead silence) "The reaction was"
  { at: 15.98, key: KEY.kids, tr: ['pull'], cam: mv([2.1, 1.3, 1.35], [2.22, 1.18, 0.75], [2.2, 0.76, -2.4], 50, [2.2, 0.95, -2.5]), cast: KIDS((id) => ({ expr: 'full0', arms: id === 'girl' ? 'down' : 'read', prop: id === 'girl' ? null : 'phone', gaze: -1 })) },
  // 14 "immediate."  - a phone slips out of a hand
  { at: 17.38, key: KEY.kids, tr: ['push'], drop: 17.42, cam: mv([1.98, 0.7, 0.05], [2.1, 0.62, -0.25], [2.17, 0.56, -2.0], 50, [2.12, 0.5, -1.2], 0.004), cast: KIDS((id) => ({ expr: 'shock', arms: 'down', gaze: -1 })) },
  // 15 "My kids looked absolutely horrified."
  { at: 18.34, key: KEY.kidsR, tr: ['push'], cam: on(1.9, -2.64, HK, 3.0, 2.3, 0.12, 44), cast: [son((tl, t) => ({ expr: 'shock', arms: t > 18.95 ? 'cheeks' : 'down', gaze: -1 })), girl((tl, t) => ({ expr: 'shock', arms: t > 19.15 ? 'cheeks' : 'down', gaze: -1 }))] },
  // 16 "One cousin literally"  - cheeks full of waffle
  { at: 20.62, key: KEY.kids, tr: ['push'], cam: on(2.8, -2.64, HK, 1.85, 1.45, 0.08, 36), cast: [spitK({ expr: 'full', arms: 'down', gaze: -1 }), girl({ expr: 'shock', arms: 'cheeks', gaze: -1 })] },
  // 17 "spat out his food."
  { at: 21.5, key: KEY.kidsR, tr: ['pull'], spit: 21.56, cam: mv([2.62, 1.06, -0.35], [2.75, 1.0, 0.1], [2.76, 0.88, -2.64], 44, [2.8, 0.95, -2.3], 0.005), cast: [spitK((tl, t) => ({ expr: 'scream', arms: 'up', gaze: 0 })), girl({ expr: 'yuck', arms: 'cheeks', gaze: 1 }), phk({ expr: 'shock', arms: 'cheeks', gaze: -1 })] },
  // 18 "Everyone started screaming,"
  { at: 22.84, key: KEY.kids, tr: ['pull'], shake: 1, cam: mv([0.85, 1.4, 1.9], [1.05, 1.5, 2.5], [1.06, 0.78, -2.3], 50, [1.5, 1.0, -2.4]),
    cast: [['son', 1.6, -2.64, { expr: 'scream', arms: 'up' }, (tl, t) => 0.07 + 0.11 * Math.abs(Math.sin(t * 9)), COUCH], ['girl', 2.2, -2.64, { expr: 'scream', arms: 'cheeks' }, (tl, t) => 0.08 + 0.09 * Math.abs(Math.sin(t * 10 + 1)), COUCH], ['spit', 2.8, -2.64, { expr: 'scream', arms: 'up' }, (tl, t) => 0.07 + 0.11 * Math.abs(Math.sin(t * 9.5 + 2)), COUCH], cuz({ expr: 'scream', arms: 'up' }), phk({ expr: 'scream', arms: 'cheeks' }), dadS({ expr: 'confused', arms: 'shrug', gaze: 1, ...cool, shadesY: 0 })] },
  // 19 "and my brother-in-law clearly knew what I'd said"  - whip left
  { at: 24.12, key: KEY.dad, tr: ['whip', -1], cam: on(BX, -2.15, HA, 2.2, 1.6, 0.12, 36), cast: [bilS((tl, t) => ({ expr: t > 25.15 ? 'awkward' : 'shock', arms: 'mug', prop: 'mug', gaze: t > 25.15 ? -0.9 : 1 }))] },
  // 20 "but refused to explain it"
  { at: 26.06, key: KEY.dad, tr: ['pull'], cam: mv([-0.45, 1.24, 1.15], [-0.18, 1.18, 0.75], [-0.17, 0.92, -2.05], 48, [-0.17, 1.1, -2.05]), cast: [bilS((tl, t) => ({ expr: 'awkward', arms: 'zip', gaze: t > 26.8 ? -1 : 1, bob: true })), dadS((tl, t) => ({ expr: 'confused', arms: 'shrug', gaze: -1, ...cool }))] },
  // 21 "in front of the kids."  - whip right: they are all listening
  { at: 27.44, key: KEY.kids, tr: ['whip', 1], cam: mv([1.8, 1.2, 1.0], [2.15, 1.12, 0.6], [2.2, 0.76, -2.4], 50, [2.2, 0.95, -2.5]), cast: KIDS((id) => ({ expr: id === 'son' || id === 'girl' ? 'shock' : 'laugh', arms: id === 'son' || id === 'girl' ? 'ears' : 'down', gaze: -1, bob: id === 'spit' })) },
  // ---- clueless
  // 22 "Meanwhile, I'm standing there"
  { at: 28.4, key: KEY.room, tr: ['pull'], cam: mv([-0.45, 1.3, 1.0], [0.55, 1.22, 0.75], [0.3, 0.72, -2.0], 45, [DX, 1.0, DZ]), cast: [dadS({ expr: 'confused', arms: 'down', gaze: 0, ...cool }), bilS({ expr: 'awkward', arms: 'zip', gaze: -1 }), cuz({ expr: 'laugh', arms: 'clap', bob: true }), son({ expr: 'shock', arms: 'cheeks', gaze: -1 })] },
  // 23 "completely clueless."
  { at: 29.66, key: KEY.dad, tr: ['push'], qs: 29.72, cam: on(DX, DZ, HA + 0.04, 1.9, 1.6, 0.08, 38), cast: [dadS((tl, t) => ({ expr: 'confused', arms: 'shrug', gaze: Math.sin(t * 5), capOn: 1, shades: 1, shadesY: 0, shadesX: 0, ...(t > 29.8 ? { shades: 1, shadesY: -62 } : {}) }))] },
  // 24 "For the next 10 minutes,"
  { at: 30.94, key: KEY.wall, clock: [31.0, 32.0], cam: mv([1.22, 1.72, -2.05], [1.4, 1.78, -2.45], [1.42, 1.74, -3.55], 38, [CLK.x, CLK.y, CLK.z], 0.004), cast: [] },
  // 25 "I kept asking them what was so funny,"
  { at: 32.0, key: KEY.kids, tr: ['pull'], cam: mv([0.55, 1.45, 2.1], [1.25, 1.36, 1.6], [0.72, 0.8, -2.2], 49, [1.3, 1.0, -2.2], 0.005, [1.2, 0.8, -2.3]),
    cast: [dadS((tl, t) => ({ expr: 'confused', arms: Math.floor(t * 2.4) % 2 ? 'point' : 'shrug', talk: true, gaze: 1, capOn: 1, shades: 1, shadesY: -62 })), ...KIDS((id) => ({ expr: 'laugh', arms: id === 'spit' ? 'up' : id === 'girl' ? 'cheeks' : 'clap', bob: true }))] },
  // 26 "but nobody would tell me."
  { at: 33.6, key: KEY.kidsR, tr: ['push'], cam: on(2.2, -2.64, HK, 3.7, 3.0, 0.14, 46), cast: [son({ expr: 'smug', arms: 'zip', gaze: -1 }), girl({ expr: 'awkward', arms: 'zip', gaze: 1 }), spitK({ expr: 'smug', arms: 'zip', gaze: -1 })] },
  // ---- EXPLANATION / the phone
  // 27 "So I finally Googled it."  - his own point of view
  { at: 34.8, key: KEY.kids, tr: ['pull'], phone: { x: 1.62, y: 1.0, z: -0.62, type: [34.95, 36.0], res: 36.12 }, cam: mv([1.5, 1.04, 0.18], [1.6, 1.02, 0.02], [1.63, 0.965, -0.62], 42, [1.62, 1.0, -0.62], 0.012), cast: KIDS((id) => ({ expr: 'laugh', arms: 'clap', bob: true })) },
  // 28 "And that's when I realized"
  { at: 36.45, key: KEY.dad, screenGlow: true, cam: on(DX, DZ, HA, 1.9, 1.45, 0.08, 35), cast: [dadS((tl, t) => ({ expr: t > 37.15 ? 'shock' : 'squint', arms: 'read', prop: 'phone', gazeY: 1, gaze: t > 37.15 ? 0 : Math.sin(t * 9) * 0.7, capOn: 1, shades: 1, shadesY: -62 }))] },
  // 29 "I'd just asked a room full of kids"  - a slow pan along five staring faces
  { at: 37.66, key: KEY.kids, tr: ['whip', 1], cam: mv([1.2, 1.08, 0.0], [2.75, 1.05, 0.05], [1.25, 0.84, -2.4], 45, [2.0, 0.95, -2.5], 0.004, [2.95, 0.84, -2.4]), cast: KIDS((id) => ({ expr: 'full0', arms: 'down', gaze: -0.5 })) },
  // 30 "if they were doing something"  - the answer (blurred)
  { at: 39.28, key: KEY.kids, tr: ['push'], phone: { x: 1.62, y: 1.0, z: -0.62, type: [30, 31], res: 38 }, cam: mv([1.56, 1.03, 0.1], [1.63, 1.02, -0.14], [1.63, 0.985, -0.62], 40, [1.62, 1.0, -0.62], 0.01), cast: KIDS((id) => ({ expr: 'full0', arms: 'down', gaze: -0.5 })) },
  // 31 "VERY inappropriate."  (punch-in) - the shades fall off
  { at: 40.36, key: KEY.dad, tr: ['zoom'], cam: on(DX, DZ, HA, 1.5, 1.25, 0.04, 35), cast: [dadS((tl, t) => { const k = seg(t, 40.95, 41.5); return { expr: 'shock', arms: 'cheeks', sweat: true, capOn: 1, shades: k < 1 ? 1 : 0, shadesY: -62 + 1100 * k * k, shadesR: 1.6 * k, shadesX: 60 * k }; })] },
  // ---- PAYOFF
  // 32 "At a family Thanksgiving brunch,"  - the whole room is looking at him
  { at: 41.84, key: KEY.room, tr: ['pull'], cam: mv([0.4, 1.5, 2.4], [0.5, 1.8, 4.1], [0.55, 0.86, -2.4], 48, [DX, 1.0, DZ], 0.004), cast: [dadS({ expr: 'awkward', arms: 'down', sweat: true, capOn: 1, gaze: 0 }), wifeT({ expr: 'angry', arms: 'hips', gaze: 1 }), bilS({ expr: 'awkward', arms: 'cover', gaze: 1 }), ...KIDS((id) => ({ expr: 'full0', arms: 'down', gaze: -1 }))] },
  // 33 "in honor of my mother,"  - even grandma heard it
  { at: 43.8, key: KEY.port, tr: ['push'], gasp: 44.42, cam: mv([TX + 0.14, 1.72, -1.6], [TX, 1.82, -2.05], [TX, 1.76, -3.5], 37, [TX, 1.85, -3.55]), cast: [] },
  // 34 "I've officially lost all"  - the licence
  { at: 45.06, key: KEY.macro, tr: ['push'], macro: true, license: 45.72, cam: mv([LIC.x - 0.05, LIC.y + 0.9, LIC.z + 0.5], [LIC.x + 0.02, LIC.y + 0.8, LIC.z + 0.42], [LIC.x, LIC.y, LIC.z + 0.04], 38, [LIC.x, LIC.y, LIC.z], 0.004), cast: [] },
  // 35 "dad privileges."  - back at the table, exactly where we started
  { at: 46.36, key: KEY.table, tr: ['pull'], cam: mv([TX + 0.05, 1.42, 0.45], [TX - 0.12, 1.56, 1.15], [TX, 1.0, -2.6], 49, [TX, 1.1, -2.6]),
    cast: [wifeT({ expr: 'angry', arms: 'cross', gaze: 1 }), dadT((tl, t) => ({ expr: 'awkward', sweat: true, arms: 'down', capOn: 1 - smooth(seg(t, 46.72, 46.9)), gaze: 0 })), bilT({ expr: 'laugh', arms: 'mug', prop: 'mug', gaze: -1, bob: true })] },
];
export const total = 48.0;
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'day'; });
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.at) s = x; return s; };

// ---------- transitions: designed into the camera. Whips only where the story turns sideways, punch-ins only on the 3 big beats ----------
// a shot can name its own way in with `tr`; otherwise kindOf picks it from where the camera has to go
// No hard cuts: every cut is a camera move that carries you into the next shot (owner's rule: "every transition sends you somewhere").
//  push  - next shot is closer / same subject: fly forward through the cut and keep going
//  pull  - next shot is wider: fly back through the cut and land in the wide
//  whip  - next shot is the other person / another part of the room: whip toward where it is (dining table left, kids right)
//  zoom  - the 3 big punch-ins (`tr: ['zoom']` on the shot)
export const T_OUT = 0.2, T_IN = 0.25, W_OUT = 0.12, W_IN = 0.15;
const camDist = (c, p) => c[p].distanceTo(c.look);
function kindOf(s, n) {
  if (n.tr) return n.tr;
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
  const macro = !!s.macro;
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

// ---------- props for the shot ----------
function dress(s, t) {
  const flash = moodAt(s, t) === 'flash';
  portrait.visible = plaqueM.visible = !flash;
  const sh = s.gasp !== undefined && t >= s.gasp ? portShock : portHappy; if (portMat.map !== sh) { portMat.map = portMat.emissiveMap = sh; }
  portrait.rotation.z = s.gasp !== undefined ? 0.09 * spring(t, s.gasp, 3.2, 3.5) : 0; portrait.scale.setScalar(s.gasp !== undefined ? 1 + 0.1 * Math.exp(-Math.max(0, t - s.gasp) * 7) * (t >= s.gasp ? 1 : 0) : 1);
  flames.forEach((f, i) => { const k = 1 + 0.18 * Math.sin(t * 11 + i * 2) + 0.1 * Math.sin(t * 23 + i); f.scale.set(1, k, 1); f.rotation.z = 0.12 * Math.sin(t * 5 + i * 1.7); });
  steam.forEach((m, i) => { const k = (t * 0.45 + i / steam.length) % 1; m.position.set(turkey.position.x + 0.1 * Math.sin(i * 2.3) + 0.04 * Math.sin(t * 2 + i), turkey.position.y + 0.25 + k * 0.42, turkey.position.z + 0.02 * i - 0.06); m.scale.setScalar(0.6 + k * 1.1); m.material.opacity = 0.14 * Math.sin(Math.PI * k); m.visible = !!s.steam; });
  // clock: ten to twelve, and ten minutes (and then some) fly by
  { const k = s.clock ? easeInOut(seg(t, s.clock[0], s.clock[1])) : s.at > 31 ? 1 : 0, m = 47 + 10 * k; hMin.rotation.z = -(m / 60 + 2 * k) * Math.PI * 2; hHour.rotation.z = -(11 + m / 60) / 12 * Math.PI * 2; }
  // phone screen
  phone.visible = !!s.phone;
  if (s.phone) { const p = s.phone; phone.position.set(p.x, p.y + 0.004 * Math.sin(t * 2.1), p.z); phone.rotation.set(-0.06, 0.05 * Math.sin(t * 1.4), -0.03);
    const n = Math.round(QUERY.length * seg(t, p.type[0], p.type[1])); drawPhone(n, easeOut(seg(t, p.res, p.res + 0.22)), t < p.res); }
  // dropped phone: falls on the kids' table, bounces once
  dropPhone.visible = s.drop !== undefined && t >= s.drop - 0.1;
  if (dropPhone.visible) { const q = Math.max(0, t - s.drop), y0 = CT.y + 0.007, T1 = 0.3, h = 0.5, y = q < T1 ? h * (1 - (q / T1) ** 2) : q < T1 + 0.22 ? 0.07 * (1 - ((q - T1 - 0.11) / 0.11) ** 2) : 0; const land = seg(q, 0, T1 + 0.22);
    dropPhone.position.set(2.1, y0 + y, -1.12); dropPhone.rotation.set((1 - land) * 2.2, 0.5 + 0.8 * land, (1 - land) * 0.7); }
  spitBits.forEach((m, i) => { const q = s.spit !== undefined ? t - s.spit - 0.3 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return;
    const a = hash(i * 3) - 0.5, v = V(1.5 * a - 0.12, 0.45 + 1.15 * hash(i * 5), 1.3 + 1.7 * hash(i * 7)); m.position.set(2.8 + v.x * q, Math.max(0.02, 0.9 + v.y * q - 2.6 * q * q), -2.6 + v.z * q); m.rotation.set(q * 9, q * 7 + i, 0); });
  qMarks.forEach((m, i) => { const st = (s.qs ?? 0) + i * 0.13; m.visible = s.qs !== undefined && t >= st; if (!m.visible) return; const a = Math.PI * (0.1 + 0.2 * i), k = pop(t, st, 0.28); m.position.set(DX - Math.cos(a) * 0.34, HA + 0.1 + Math.sin(a) * 0.23 + 0.012 * Math.sin(t * 5 + i), DZ + 0.02); m.scale.setScalar(Math.max(0.001, k * 0.62)); m.rotation.z = 0.35 * Math.cos(a) + 0.12 * Math.sin(t * 6 + i * 2); });
  license.visible = stamp.visible = s.license !== undefined;
  if (s.license !== undefined) { const hit = s.license, down = seg(t, hit - 0.2, hit), up = seg(t, hit + 0.1, hit + 0.34); drawLicense(t >= hit ? 1 : 0);
    const y = t < hit ? 0.5 * (1 - down * down) : 0.75 * smooth(up); stamp.position.set(LIC.x + 0.008 + 0.35 * up, LIC.y + 0.006 + y, LIC.z - 0.01 + 0.05 * (1 - down)); stamp.rotation.set(0, 0.24, 0); stamp.visible = t > hit - 0.34 && up < 1; }
}

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0);
const posed = {};
function pose(t, s) {
  const tl = t - s.t0, u = clamp(tl / s.dur);
  for (const p of Object.values(people)) p.g.visible = false;
  for (const k in posed) delete posed[k];
  for (const [id, x, z, ps, y = 0, seat] of s.cast) {
    const P = people[id], st = R(ps, tl, t) || {}; if (st.hide) continue;
    P.g.visible = true; P.g.position.set(R(x, tl, t), R(y, tl, t), R(z, tl, t)); P.g.scale.setScalar(st.pop ?? 1);
    P.shadow.visible = !seat && P.g.position.y < 0.05; P.legs.visible = !!seat; if (seat) sitLegs(P, seat, P.g.position.y); posed[id] = st;
  }
  dress(s, t);
  const mood = moodAt(s, t), flick = 1 + 0.1 * Math.sin(t * 9.3) + 0.07 * Math.sin(t * 17.1);
  candleL.intensity = 0.8 * flick; tableL.intensity = 0.5 * flick;
  key.position.copy(s.key.pos); key.target.position.copy(s.key.at); key.intensity = 0.42 * s.key.I * (mood === 'flash' ? 1.15 : 1);
  return u;
}
function drawPeople(t, s) {
  for (const id in posed) { const P = people[id]; drawChar(P.ctx, CAST[id], { t, blinkSeed: hash(id.length * 3.3 + id.charCodeAt(id.length - 1)) * 5, ...posed[id] }); P.tex.needsUpdate = true; }
}
function shoot(t, s, u, k, n) {
  const p = easeInOut(u), c = s.cam;
  eye.copy(c.a).lerp(c.b, p); lookV.copy(c.look); if (c.lookB) lookV.lerp(c.lookB, p);
  // a slow handheld breath so the camera never sits dead still
  eye.x += 0.004 * Math.sin(t * 1.3) * (s.macro ? 0.2 : 1); eye.y += 0.003 * Math.sin(t * 1.7 + 1) * (s.macro ? 0.2 : 1);
  if (s.shake) { const e = 0.014 * s.shake; eye.x += e * Math.sin(t * 47); eye.y += e * Math.sin(t * 61 + 1); lookV.y += e * 0.7 * Math.sin(t * 53 + 2); }
  if (s.license !== undefined) { const e = 0.02 * spring(t, s.license, 9, 11); eye.y += e; lookV.y += e; }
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
const KEYWORDS = new Set(['thanksgiving', 'honor', 'mom', 'away', 'host', 'year', 'tradition', 'cousins', 'bored', 'cool', 'once', 'casually', 'gooning', 'reaction', 'immediate', 'horrified', 'literally', 'food', 'screaming', 'brother-in-law', 'refused', 'kids', 'clueless', '10', 'funny', 'nobody', 'googled', 'realized', 'room', 'something', 'very', 'inappropriate', 'family', 'mother', 'officially', 'lost', 'privileges']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9'-]/g, ''); w.hi = !hit && KEYWORDS.has(k); if (w.hi) hit = true; }); });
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

