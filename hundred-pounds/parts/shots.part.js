// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], w[1] > 27.95 && w[1] < 31.4 ? 'b' : 'n']);      // b = the bride's words (pink)
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const guests = (f) => [P('g1', -1.55, f(0), -2.5), P('g2', -1.0, f(1), -2.95), P('g3', 1.02, f(2), -2.95), P('g4', 1.6, f(3), -2.5)];
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const popIn = (t, a, step) => { const k = ((t - a) % step) / 0.2; return t < a ? 1 : 0.82 + 0.18 * backOut(clamp(k)); };
const DC = [12.42, 0.52];      // the dress code flips every 0.52 s

const SHOTS = [
  // ================= HOOK
  // "My wife's friend made one comment"
  S(0, 'garden', null, mv([0.02, 1.2, 0.62], [0.2, 1.17, 0.3], [0.17, 1.02, Z0], 40, [0.2, 1.1, Z0]), [P('brideB', 0.46, (tl, t) => ({ expr: 'fake', gaze: -1, gazeY: 0.2 + 0.8 * Math.sin(t * 3.2), arms: 'hips', scan: 1, talk: t > 0.7 })), P('wife', -0.24, { expr: 'neutral', gaze: 1, arms: 'down' }), P('groom', 1.3, { expr: 'grin', gaze: -1, arms: 'glass', prop: 'juice' }, -2.75), P('g2', -1.2, { expr: 'laugh', arms: 'glass', prop: 'juice', bob: true }, -2.8)]),
  // "about her outfit at her wedding,"  - down the dress and back up
  S(1.56, 'garden', 'push', mv([-0.36, 0.62, -0.5], [-0.24, 1.12, -0.42], [-0.24, 0.5, Z0], 42, [-0.24, 0.9, Z0], 0.006, [-0.24, 1.08, Z0]), [P('wife', -0.24, (tl, t) => ({ expr: t > 2.3 ? 'confused' : 'neutral', gaze: t > 2.3 ? 1 : 0.4, arms: 'down', gazeY: t < 2.3 ? 0.9 : 0 })), P('brideB', 0.52, { expr: 'fake', gaze: -1, gazeY: 1, arms: 'hips' })]),
  // "so I've been giving her backhanded"
  S(2.9, 'cafe', 'pull', mv([-0.12, 1.28, 0.75], [0.05, 1.2, 0.45], [0.02, 0.98, Z0], 42, [0, 1.1, Z0]), [P('hubC', -0.36, { expr: 'sly', gaze: 1, arms: 'hold', prop: 'gift', talk: true }), P('brideR', 0.38, { expr: 'fake', gaze: -1, arms: 'clap' })]),
  // "compliments for years."
  S(4.3, 'cafe', 'push', on(0.55, Z0, HA, 1.75, 1.35, 0.08, 34), [P('brideR', 0.55, (tl, t) => ({ expr: t > 4.8 ? 'twitch' : 'fake', gaze: -0.6, arms: 'hold', prop: null })), P('hubC', -0.3, { expr: 'sly', gaze: 1, arms: 'guns' })]),
  // ================= BUILD: the three-day wedding
  // "A couple of years ago, my wife's friend"
  S(5.6, 'church', 'pull', mv([-0.2, 1.35, 1.15], [0.12, 1.5, 1.75], [0, 1.22, -2.4], 50, [0, 1.1, -2.4]), [P('bride', 0.32, { expr: 'laugh', gaze: -1, arms: 'hold', prop: null, bouq: 1 }, -2.4, 0.07), P('groom', -0.36, { expr: 'grin', gaze: 1, arms: 'hold' }, -2.4, 0.07), P('priest', 0, { expr: 'neutral', arms: 'read' }, -2.85, 0.3)], { bells: 1 }),
  // "got married"
  S(7.02, 'church', 'push', mv([-0.14, 1.22, 0.05], [0.08, 1.2, -0.3], [0, 1.06, -2.4], 42, [0, 1.1, -2.4]), [P('bride', 0.32, { expr: 'laugh', arms: 'up', gaze: -1, bob: true }, -2.4, 0.07), P('groom', -0.36, { expr: 'laugh', arms: 'up', gaze: 1, bob: true }, -2.4, 0.07)], { conf: 7.1 }),
  // "and somehow turned it into a three-day event."
  S(7.8, 'church', 'push', mv([-0.16, 1.24, 0.95], [0.06, 1.22, 0.42], [0, 1.16, -1.2], 42, [0, 1.2, -1.2], 0.004), [], { easel: (t) => drawEasel(seg(t, 8.42, 8.68), seg(t, 8.84, 9.1), seg(t, 9.3, 9.56)) }),
  // "There were multiple meals,"  - along the buffet
  S(10.02, 'garden', 'pull', mv([-1.95, 1.5, -0.1], [1.5, 1.6, 0.1], [-1.75, 0.76, -1.7], 47, [0, 0.9, -1.6], 0.004, [1.65, 0.9, -1.7]), [], { buffet: true }),
  // "two"
  S(11.36, 'church', 'push', mv([-0.12, 1.24, 0.3], [0.05, 1.2, 0.0], [0, 1.08, -2.4], 46, [0, 1.1, -2.4]), [P('bride', 0.32, { expr: 'laugh', gaze: -1, arms: 'up' }, -2.4, 0.07), P('groom', -0.36, { expr: 'grin', gaze: 1, arms: 'hold' }, -2.4, 0.07)]),
  // "ceremonies,"  - the same thing again, on a beach
  S(11.8, 'beach', 'whip 1', mv([-0.12, 1.24, 0.35], [0.06, 1.2, 0.05], [0, 1.08, -2.4], 46, [0, 1.1, -2.4]), [P('brideL', 0.32, { expr: 'laugh', gaze: -1, arms: 'up', bob: true }, -2.4), P('groomL', -0.36, { expr: 'tired', gaze: 1, arms: 'hold' }, -2.4)], { conf: 11.85 }),
  // "and a different dress code for practically everything."  - four codes, four outfits
  S(12.42, 'bed', 'pull', mv([-0.22, 1.32, 1.15], [0.1, 1.24, 0.6], [0, 1.12, -1.8], 47, [0, 1.1, -1.7]), [['T', 'black tie'], ['H', 'beach'], ['K', 'cocktail'], ['', 'garden']].flatMap(([k], i) => { const show = (t) => flip(t, DC[0], DC[1], 4) === i; const last = (t) => t > 14.05; return [
      P('hub' + k, -0.36, (tl, t) => ({ hide: !show(t), pop: popIn(t, DC[0], DC[1] * (t > 14 ? 9 : 1)), expr: ['grin', 'grin', 'confused', 'tired'][i], arms: ['hips', 'shrug', 'down', 'down'][i], gaze: 1 }), -1.7),
      P('wife' + k, 0.36, (tl, t) => ({ hide: !show(t), pop: popIn(t, DC[0], DC[1] * (t > 14 ? 9 : 1)), expr: ['neutral', 'laugh', 'grin', 'tired'][i], arms: ['hold', 'up', 'hips', last(t) ? 'cheeks' : 'down'][i], gaze: -1 }), -1.7)]; }), { code: true }),
  // "By the third day,"
  S(14.5, 'garden', 'pull', mv([0.24, 1.6, 0.5], [0.02, 1.5, 1.05], [0, 1.36, -2.6], 52, [0, 1.2, -2.2]), [P('hub', -0.38, (tl, t) => ({ expr: 'tired', arms: 'down', gaze: 0.5 }), -2.2), P('wife', 0.32, { expr: 'yawn', arms: 'cover' }, -2.2), ...guests((i) => ({ expr: 'laugh', arms: ['up', 'glass', 'clap', 'glass'][i], prop: [null, 'juice', null, 'juice'][i], bob: true }))]),
  // "we were exhausted."
  S(15.5, 'garden', 'push', mv([-0.14, 1.2, -0.25], [0.05, 1.16, -0.5], [-0.03, 1.06, -2.2], 40, [-0.03, 1.1, -2.2]), [P('hub', -0.36, (tl, t) => ({ expr: t > 15.95 ? 'yawn' : 'tired', arms: 'down', gaze: 0 }), -2.2), P('wife', 0.3, (tl, t) => ({ expr: 'tired', arms: 'cheeks', gaze: -0.4 }), -2.2)], { zzz: 15.6 }),
  // "We weren't exactly party people,"  - the night before
  S(16.46, 'garden', 'pull', mv([-0.2, 1.42, 1.3], [0.12, 1.36, 0.8], [0, 1.2, -2.3], 50, [0, 1.1, -2.2]), [P('hubK', -0.32, { expr: 'awkward', arms: 'hold', prop: null, gaze: -0.6 }, -2.1), P('wifeK', 0.32, { expr: 'awkward', arms: 'cross', gaze: 0.6 }, -2.1), ...guests((i) => ({ expr: ['laugh', 'scream', 'laugh', 'laugh'][i], arms: ['up', 'dance', 'up', 'dance'][i], bob: true }))], { mood: 'night', shakeS: 0.4 }),
  // "but we'd made an effort to attend everything."
  S(17.92, 'garden', 'push', mv([-0.12, 1.22, -0.1], [0.06, 1.18, -0.45], [0, 1.1, -2.1], 43, [0, 1.1, -2.1]), [P('hubK', -0.36, (tl, t) => ({ expr: 'grin', arms: 'up', hat: true, sweat: true, bob: true })), P('wifeK', 0.36, { expr: 'fake', arms: 'dance', hat: true, bob: true })].map((c) => { c[2] = -2.1; return c; }), { mood: 'night', conf: 17.95 }),
  // "My wife had done her hair and makeup"
  S(19.86, 'bed', 'pull', mv([-1.3, 1.28, 0.1], [-1.02, 1.22, -0.3], [-0.95, 1.08, -2.35], 43, [-0.9, 1.1, -2.35]), [P('wifeV', -0.92, (tl, t) => ({ expr: t > 20.6 ? 'squint' : 'tired', arms: 'cheeks', gaze: 0 }), -2.35)], { spray: [20.35, 21.4] }),
  // "for the fourth time,"
  S(21.16, 'bed', 'push', mv([-1.14, 1.32, -1.25], [-1.02, 1.31, -1.5], [-1.03, 1.24, -3.28], 47, [-1, 1.4, -3.28], 0.003), [], { lip: [21.2, 21.36, 21.52, 21.68] }),
  // "put on yet another outfit,"
  S(22.36, 'bed', 'pull', mv([0.0, 1.2, 0.85], [0.18, 1.14, 0.4], [0.2, 0.98, -1.75], 43, [0.1, 1.1, -1.7]), [P('wifeV', 0.1, (tl, t) => ({ hide: t > 23.0, expr: 'tired', arms: 'down' }), -1.7), P('wife', 0.1, (tl, t) => ({ hide: t <= 23.0, pop: 0.8 + 0.2 * pop(t, 23.0, 0.26), expr: 'laugh', arms: t > 23.3 ? 'hips' : 'up', bob: true }), -1.7)], { stars: [0.1, 0.95, -1.65, 23.0] }),
  // "and we headed to the final brunch."
  S(23.84, 'garden', 'pull', mv([-1.4, 1.28, 1.3], [-0.4, 1.22, 1.1], [-1.2, 1.0, Z0], 47, [-0.5, 1.1, Z0], 0.005, [-0.25, 1.02, Z0]), [P('hub', (tl) => -1.55 + tl * 0.62, (tl, t) => ({ expr: 'grin', gaze: 1, walk: true, arms: 'down', bob: true })), P('wife', (tl) => -0.95 + tl * 0.62, (tl, t) => ({ expr: 'grin', gaze: 1, arms: 'down', bob: true })), P('g4', 1.6, { expr: 'laugh', arms: 'glass', prop: 'juice' }, -2.7), P('g3', -1.9, { expr: 'laugh', arms: 'mug', prop: 'mug', gaze: 1 }, -2.9)]),
  // "That's when her friend greeted us,"
  S(25.32, 'garden', 'whip 1', on(0.6, Z0, HA, 2.35, 1.8, 0.12, 37), [P('brideB', 0.6, (tl, t) => ({ expr: 'laugh', arms: 'up', gaze: -1, bob: true })), P('groom', 1.25, { expr: 'tired', gaze: -1, arms: 'mug', prop: 'mug' }, -2.6)], { stars: [0.6, 1.1, -1.9, 25.4] }),
  // "looked at my wife,"  - the once-over
  S(26.74, 'garden', 'push', on(0.6, Z0, HA + 0.05, 1.75, 1.42, 0.05, 32, 0.0), [P('brideB', 0.6, (tl, t) => ({ expr: 'fake', scan: 1, gaze: -1, gazeY: lerp(-0.6, 1.6, smooth(seg(t, 26.9, 27.45))) - 1.6 * smooth(seg(t, 27.5, 27.7)), arms: 'hips' }))]),
  // "and said, Oh, hi babe!"
  S(27.76, 'garden', 'pull', mv([0.0, 1.26, 0.6], [0.2, 1.2, 0.25], [0.17, 1.03, Z0], 41, [0.2, 1.1, Z0]), [P('brideB', 0.46, (tl, t) => ({ expr: 'laugh', gaze: -1, arms: 'wave', talk: true })), P('wife', -0.24, { expr: 'laugh', gaze: 1, arms: 'wave' }), P('hub', -0.86, { expr: 'neutral', gaze: 1, arms: 'down' }, -2.15)]),
  // "Wow… you look…"
  S(29.44, 'garden', 'push', on(0.46, Z0, HA, 1.9, 1.35, 0.05, 34, 0.0), [P('brideB', 0.46, (tl, t) => ({ expr: 'fake', gaze: -0.8, gazeY: t < 29.95 ? 1 : 0, scan: 1, talk: t > 29.5 && t < 30.3, arms: t > 30.0 ? 'cover' : 'hips' }))]),
  // "COMFY!"
  S(30.72, 'garden', 'zoom', on(0.46, Z0, HA + 0.03, 1.42, 1.24, 0.02, 36, 0.0), [P('brideB', 0.46, (tl, t) => ({ expr: 'fake', gaze: -0.5, talk: t < 31.3, arms: 'cheeks' }))]),
  // (silence) "She said it in that particular tone"
  S(31.44, 'garden', 'pull', mv([-0.62, 1.22, 0.15], [-0.42, 1.16, -0.3], [-0.52, 1.04, Z0], 40, [-0.5, 1.1, Z0]), [P('wife', -0.24, (tl, t) => ({ expr: t < 32.4 ? 'full0' : 'awkward', gaze: 0, arms: 'down' })), P('hub', -0.9, (tl, t) => ({ expr: t < 32.2 ? 'full0' : 'squint', gaze: smooth(seg(t, 32.1, 32.4)), arms: 'down' }), -2.05), P('g2', -1.5, { expr: 'shock', arms: 'cheeks', gaze: 1 }, -2.9), P('g1', 0.4, { expr: 'shock', arms: 'cover', gaze: -1 }, -2.9)]),
  // "where you know it's supposed to be an insult."  - the translation
  S(33.16, 'garden', 'push', mv([0.02, 1.13, 0.1], [0.08, 1.115, -0.16], [0.1, 1.05, -0.78], 40, [0.1, 1.08, -0.78], 0.008), [P('brideB', 0.75, { expr: 'fake', gaze: -1, arms: 'hips' }, -2.3)], { phone: [0.1, 1.1, -0.78, 33.2, 34.05, 34.2] }),
  // "My wife brushed it off,"
  S(35.16, 'garden', 'pull', on(-0.24, Z0, HA, 2.0, 1.6, 0.1, 36), [P('wife', -0.24, (tl, t) => ({ expr: 'laugh', arms: t < 35.9 ? 'shrug' : 'wave', gaze: 0 })), P('hub', -0.86, { expr: 'squint', gaze: 1, arms: 'cross' }, -2.2)]),
  // "assuming her friend was just stressed from the wedding."
  S(36.24, 'garden', 'whip 1', on(0.6, Z0, HA, 2.2, 1.55, 0.1, 38), [P('brideB', 0.6, (tl, t) => ({ expr: 'scream', arms: 'cheeks', gaze: 0, sweat: true })), P('groom', 1.28, { expr: 'awkward', gaze: -1, arms: 'shrug' }, -2.5), P('g3', -0.1, { expr: 'shock', gaze: 1, arms: 'cover' }, -2.8)], { shakeS: 0.5, steam: [0.6, 1.42, -1.96], mood: 'flash' }),
  // ================= EXPLANATION: the theory and the revenge
  // "I had a different theory."
  S(38.14, 'den', 'pull', mv([-0.5, 1.5, 0.35], [-0.12, 1.46, -0.15], [-0.05, 1.34, -3.2], 50, [-0.55, 1.2, -2.3]), [P('hubD', -0.62, (tl, t) => ({ expr: 'sly', arms: 'point', gaze: 1 }), -2.45)]),
  // "I decided this woman was an"
  S(39.42, 'den', 'push', mv([-0.2, 1.54, -0.7], [0.0, 1.53, -1.5], [0, 1.47, -3.3], 46, [0, 1.5, -3.3], 0.003), []),
  // "a**hole,"  - the stamp
  S(40.6, 'den', 'zoom', mv([0.03, 1.46, -1.05], [0, 1.45, -1.2], [0, 1.4, -3.3], 46, [0, 1.5, -3.3], 0.003), [], { stamp: 40.72 }),
  // "and I was going to repay her…"
  S(41.42, 'den', 'pull', on(0, -2.2, HA, 2.1, 1.6, 0.1, 36), [P('hubD', 0, (tl, t) => ({ expr: 'sly', arms: 'clap', gaze: -0.3 + 0.6 * seg(t, 41.6, 42.6) }), -2.2)]),
  // "slowly."  - the slowest push of the film
  S(43.02, 'den', 'push', on(0, -2.2, HA + 0.02, 1.7, 1.24, 0.0, 34, -0.02), [P('hubD', 0, (tl, t) => ({ expr: t > 43.55 ? 'smug' : 'sly', arms: 'clap', gaze: 0 }), -2.2)]),
  // "So ever since then,"  - the years go by
  S(43.98, 'cafe', 'pull', mv([-0.14, 1.26, 0.55], [0.04, 1.22, 0.1], [0, 1.18, -1.2], 43, [0, 1.2, -1.2], 0.004), [], { easel: (t) => drawYears(1 + flip(t, 44.15, 0.17, 6)), flipY: [44.15, 0.17, 6] }),
  // "whenever we see her,"
  S(45.26, 'cafe', 'pull', mv([-0.32, 1.34, 2.1], [-0.02, 1.24, 1.7], [-0.13, 1.02, Z0], 47, [0, 1.1, Z0]), [P('hubC', -0.78, { expr: 'sly', gaze: 1, arms: 'hips' }), P('wifeC', -0.16, { expr: 'laugh', gaze: 1, arms: 'wave' }), P('brideG', (tl) => 1.1 - 0.6 * smooth(clamp(tl / 0.7)), (tl) => ({ expr: 'fake', gaze: -1, arms: 'wave', walk: tl < 0.7 }))]),
  // "I give her these wonderful little compliments."  - his notebook
  S(46.24, 'den', 'push', mv([2.2, 1.36, -2.04], [2.32, 1.3, -2.13], [2.3, 0.75, -2.5], 42, [2.3, 0.76, -2.55], 0.003), [], { note: [46.4, 47.95] }),
  // "I love how you don't care about vanity."
  S(48.26, 'cafe', 'pull', mv([-0.2, 1.24, 0.5], [0.05, 1.2, 0.15], [0.05, 1.03, Z0], 42, [0, 1.1, Z0]), [P('hubC', -0.36, (tl, t) => ({ expr: 'grin', gaze: 0.8, talk: true, arms: t > 49.3 ? 'shrug' : 'heart' })), P('brideG', 0.4, (tl, t) => ({ expr: t > 49.7 ? 'confused' : 'fake', gaze: -1, arms: 'down', sweat: true }))]),
  // "Just embrace that natural look!"
  S(50.22, 'cafe', 'push', on(0.5, Z0, HA + 0.03, 1.75, 1.3, 0.08, 36), [P('brideG', 0.5, (tl, t) => ({ expr: t > 51.1 ? 'twitch' : 'fake', gaze: -0.6, arms: t > 50.6 && t < 51.3 ? 'cheeks' : 'down', sweat: true })), P('hubC', -0.34, { expr: 'grin', gaze: 1, talk: true, arms: 'guns' })], { stars: [0.5, 1.2, -1.9, 51.05] }),
  // "Or you look super comfy today."
  S(51.88, 'bbq', 'pull', mv([-0.22, 1.24, 0.75], [0.04, 1.18, 0.3], [0.05, 1.0, Z0], 43, [0, 1.1, Z0]), [P('hubB', -0.36, { expr: 'grin', gaze: 1, talk: true, arms: 'mug', prop: 'spatula' }), P('brideF', 0.42, (tl, t) => ({ expr: 'fake', gaze: -1, arms: 'hips' })), P('wifeB', 1.35, { expr: 'laugh', gaze: -1, arms: 'glass', prop: 'juice' }, -2.7)], { grill: true }),
  S(53.0, 'bbq', 'push', on(0.5, Z0, HA, 1.6, 1.2, 0.06, 35), [P('brideF', 0.5, (tl, t) => ({ expr: t > 53.25 ? 'twitch' : 'fake', gaze: -0.5, arms: 'hips' }))]),
  // "And my personal favourite:"
  S(53.94, 'rest', 'pull', on(-1.05, -2.45, HA, 2.25, 1.75, 0.1, 37), [P('hubR', -1.05, (tl, t) => ({ expr: 'sly', arms: 'zip', gaze: 0, talk: false }), -2.45), P('wifeR', -0.38, { expr: 'laugh', gaze: -1, arms: 'cover' }, -2.5)]),
  // "I wish I had your attitude"
  S(55.04, 'rest', 'push', mv([-0.95, 1.26, -0.55], [-0.78, 1.22, -0.8], [-0.74, 1.08, -2.45], 42, [-0.8, 1.1, -2.45]), [P('hubR', -1.05, (tl, t) => ({ expr: 'grin', arms: t > 55.7 ? 'heart' : 'give', gaze: 1, talk: true }), -2.45), P('wifeR', -0.38, { expr: 'smug', gaze: 1, arms: 'hold' }, -2.5)]),
  // "about arriving whenever you want."  - one hour late
  S(56.26, 'rest', 'whip 1', mv([1.45, 1.44, -0.05], [1.62, 1.4, -0.4], [1.62, 1.36, -2.8], 46, [1.7, 1.2, -2.6]), [P('brideR', (tl) => 2.15 - 0.45 * smooth(clamp(tl / 0.8)), (tl, t) => ({ expr: 'fake', gaze: -1, arms: 'wave', walk: tl < 0.8 }), -2.6)], { clock: [56.3, 57.3] }),
  // "I always feel like I have to be on time!"
  S(57.5, 'rest', 'whip -1', mv([-1.0, 1.22, -0.65], [-0.84, 1.19, -0.95], [-0.8, 1.08, -2.45], 42, [-0.9, 1.1, -2.45]), [P('hubR', -1.05, (tl, t) => ({ expr: 'awkward', arms: 'mug', prop: 'watch', gaze: 0.8, talk: true }), -2.45), P('wifeR', -0.38, { expr: 'squint', gaze: -0.5, arms: 'cover', bob: true }, -2.5)]),
  S(58.66, 'rest', 'whip 1', on(1.7, -2.6, HA, 1.7, 1.3, 0.06, 35), [P('brideR', 1.7, (tl, t) => ({ expr: 'twitch', gaze: -0.7, arms: 'down' }), -2.6)]),
  // ================= PAYOFF
  // "The best part is watching her face."
  S(59.56, 'garden', 'push', on(0, Z0, HA + 0.03, 1.8, 1.36, 0.04, 34, 0.0), [P('brideR', 0, (tl, t) => ({ expr: ['fake', 'confused', 'fake', 'twitch'][flip(t, 59.75, 0.45, 4)], gaze: Math.sin(t * 4) * 0.8, arms: 'down' }))]),
  // "You can literally see her trying to figure out"
  S(61.5, 'garden', 'pull', on(0, Z0, HA + 0.12, 2.0, 2.3, 0.08, 38), [P('brideR', 0, (tl, t) => ({ expr: 'confused', gaze: Math.sin(t * 5), gazeY: -0.8, arms: 'eat' }))], { qs: 61.75 }),
  // "whether I've just complimented her or insulted her,"  - the needle can't decide
  S(63.36, 'garden', 'push', mv([-0.06, 1.42, 0.15], [0.04, 1.38, -0.1], [0, 1.34, Z0], 44, [0, 1.3, Z0]), [P('brideR', 0, (tl, t) => ({ expr: t < 64.6 ? 'laugh' : 'twitch', gaze: 0, gazeY: -1, arms: t < 64.6 ? 'heart' : 'cheeks' }))], { meter: 63.44 }),
  // "and I have absolutely"
  S(65.5, 'bbq', 'pull', mv([-0.3, 1.26, 0.7], [-0.02, 1.2, 0.35], [-0.02, 1.03, Z0], 42, [0, 1.1, Z0]), [P('hubB', -0.36, (tl, t) => ({ expr: 'grin', arms: 'cross', gaze: 0 })), P('wifeB', 0.34, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true })]),
  // "no intention of stopping."
  S(66.52, 'bbq', 'push', on(-0.36, Z0, HA, 1.75, 1.3, 0.06, 35), [P('hubB', -0.36, (tl, t) => ({ expr: 'grin', arms: t > 67.0 ? 'guns' : 'cross', shades: t > 66.7 ? Math.max(0.01, backOut(seg(t, 66.7, 66.95))) : 0 }))], { stars: [-0.36, 1.2, -1.9, 66.95] }),
  // "I'll keep doing this until one of us"
  S(68.06, 'park', 'pull', mv([-0.25, 1.35, 0.7], [0.05, 1.28, 0.3], [0, 1.06, -2.1], 46, [0, 1.1, -2.1]), [P('hubO', -0.42, { expr: 'grin', gaze: 1, talk: true, arms: 'glass', prop: 'cane' }, -2.1), P('brideO', 0.45, { expr: 'fake', gaze: -1, arms: 'hold' }, -2.1), P('wifeO', -1.0, { expr: 'laugh', gaze: 1, arms: 'clap' }, -2.85)]),
  // "is no longer in the other's life."
  S(69.5, 'park', 'push', on(0.45, -2.1, HA, 1.7, 1.25, 0.06, 35), [P('brideO', 0.45, (tl, t) => ({ expr: t > 69.8 ? 'twitch' : 'fake', gaze: -0.6, arms: 'hold' }), -2.1), P('hubO', -0.36, { expr: 'grin', gaze: 1, talk: true, arms: 'glass', prop: 'cane' }, -2.1)]),
  // "Or until one of us dies."
  S(71.08, 'grave', 'pull', mv([-0.12, 1.0, 0.75], [0.04, 1.04, 1.1], [0, 0.78, -2.45], 46, [0, 0.6, -2.4]), []),
  // "Whichever comes first."  - still at it
  S(72.46, 'grave', 'push', mv([0.08, 1.4, 1.45], [0, 1.42, 1.0], [0, 1.16, -2.45], 47, [0, 1.1, -2.3]), [P('ghostH', -0.44, (tl, t) => ({ expr: 'grin', arms: 'guns', gaze: 1, bob: true }), -2.22, (tl) => 0.95 * backOut(clamp(tl / 0.42)) - 0.4 + 0.02 * Math.sin(tl * 5)), P('ghostB', 0.44, (tl, t) => ({ expr: 'twitch', arms: 'hips', gaze: -1 }), -2.22, (tl) => 0.95 * backOut(clamp((tl - 0.12) / 0.42)) - 0.4 + 0.02 * Math.sin(tl * 5 + 2))]),
];
export const total = 74.0;
for (const s of SHOTS) { const front = s.cast.filter((c) => typeof c[1] === 'number' && typeof c[2] === 'number'); if (s.cam.on || front.length < 2 || s.cast.length !== front.length) continue; const zf = Math.max(...front.map((c) => c[2])), xs = front.filter((c) => zf - c[2] < 0.12 || (zf - c[2] < 0.22 && c[0].startsWith('hub'))).map((c) => c[1]); if (xs.length < 2) continue;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.58) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'day'; });
const shotAt = (t) => { let s = SHOTS[0]; for (const x of SHOTS) if (t >= x.at) s = x; return s; };

// ---------- transitions: designed into the camera. Whips only where the story turns sideways, punch-ins only on the 3 big beats ----------
// a shot can name its own way in with `tr`; otherwise kindOf picks it from where the camera has to go
// No hard cuts: every cut is a camera move that carries you into the next shot (owner's rule: "every transition sends you somewhere").
//  push  - next shot is closer / same subject: fly forward through the cut and keep going
//  pull  - next shot is wider: fly back through the cut and land in the wide
//  whip  - next shot is the other person / another part of the room: whip toward where it is (the couple left, the bride right)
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
  if (!next && ts > total - T_OUT) { const f = seg(ts, total - T_OUT, total), e = f * f; o.push = 0.2 * camDist(s.cam, 'b') * e; o.fov = 1 - 0.1 * e; o.zoom = 0.04 * e; }   // the end flies on into frame 1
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
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  const night = s.mood === 'night';
  sign3.visible = !night && s.at < 40 && !s.buffet; sign2.visible = night; bufG.visible = !!s.buffet; disco.visible = night; if (night) { disco.rotation.y = t * 1.2; disL.forEach((l, i) => { l.intensity = 3.2 + 1.6 * Math.sin(t * 7 + i * 3); l.position.set(Math.sin(t * 2.4 + i * 3.1) * 1.8, 1.9, -1.2); }); } else disL.forEach((l) => { l.intensity = 0; });
  codes.forEach((m, i) => { const on = !!s.code && flip(t, DC[0], DC[1], 4) === i; m.visible = on; if (on) { const q = seg(t, DC[0] + i * DC[1], DC[0] + i * DC[1] + 0.2); m.scale.set(1, Math.max(0.02, backOut(q)), 1); } });
  lip.forEach((m, i) => { const a = s.lip ? s.lip[i] : 99; m.visible = t >= a; m.scale.setScalar(t >= a ? 0.6 + 0.4 * pop(t, a, 0.14) : 1); }); lipTxt.visible = !!s.lip && t > 21.82;
  setBoard(s.stamp !== undefined && t >= s.stamp ? 1 : 0);
  if (s.note) { const k = seg(t, s.note[0], s.note[1]), r = Math.min(2, Math.floor(k * 3)), u = k * 3 - r; drawNote(k); pen.position.set(NB.x - 0.09 + 0.17 * Math.min(1, u) * (k < 1 ? 1 : 0.9), NB.y + 0.016 + (k < 1 ? 0.004 * Math.abs(Math.sin(t * 40)) : 0.02), NB.z - 0.06 + r * 0.061 + (k < 1 ? 0.004 * Math.sin(t * 33) : 0.02)); }
  easel.visible = !!s.easel; if (s.easel) { s.easel(t); const f = s.flipY, q = f && t > f[0] && t < f[0] + f[1] * f[2] ? ((t - f[0]) % f[1]) / f[1] : 1; easel.rotation.x = f ? -0.12 * (1 - q) : 0; easel.position.y = EZ.y + (f ? 0.02 * Math.sin(q * Math.PI) : 0); }
  phone.visible = !!s.phone; if (s.phone) { const [x, y, z, a, b, r] = s.phone; phone.position.set(x, y + 0.004 * Math.sin(t * 2.1), z); phone.rotation.set(-0.06, 0.05 * Math.sin(t * 1.4), -0.03); drawPhone(Math.round(Q.length * seg(t, a, b)), seg(t, r, r + 0.24)); }
  meter.visible = s.meter !== undefined; if (meter.visible) { const k = pop(t, s.meter - 0.1, 0.24); meter.scale.setScalar(Math.max(0.001, 0.76 * k)); meter.position.set(0, 1.68, Z0 + 0.06); const a = lerp(0, 1, smooth(seg(t, 63.75, 64.0))) - 1.9 * smooth(seg(t, 64.68, 64.95)) + 0.75 * smooth(seg(t, 65.2, 65.35)); needle.rotation.z = a * 1.15 + 0.09 * Math.sin(t * 23); }
  { const k = s.clock ? easeInOut(seg(t, s.clock[0], s.clock[1])) : 1, m = 60 * k; hMin.rotation.z = -(m / 60) * Math.PI * 2; hHour.rotation.z = -(7 + m / 60) / 12 * Math.PI * 2; }
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = 0.28 + 0.34 * easeOut(clamp(q / 0.6)); m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false;
    if (s.spray) { const q = t - s.spray[0] - i * 0.075; if (q > 0 && q < 0.8 && t < s.spray[1] + 0.8) { m.visible = true; const sd = i % 2 ? 1 : -1, k = easeOut(q / 0.8); m.position.set(-0.92 + sd * (0.62 - 0.38 * k), 1.42 + 0.14 * k + 0.1 * hash(i), -2.28); m.scale.setScalar(0.35 + 0.9 * k); m.material.opacity = 0.75 * (1 - k); } }
    if (s.steam) { const k = (t * 1.3 + i / 12) % 1, sd = i % 2 ? 1 : -1; m.visible = true; m.position.set(s.steam[0] + sd * (0.2 + 0.4 * k), s.steam[1] - 0.12 + 0.3 * k, s.steam[2]); m.scale.setScalar(0.25 + 0.6 * k); m.material.opacity = 0.8 * (1 - k); }
    if (s.grill && i < 7) { const k = (t * 0.5 + i / 7) % 1; m.visible = true; m.position.set(-1.3 + 0.1 * Math.sin(i * 2.3 + t), 0.95 + k * 0.9, -2.35); m.scale.setScalar(0.5 + k); m.material.opacity = 0.28 * Math.sin(Math.PI * k); } });
  qMarks.forEach((m, i) => { const z = s.zzz !== undefined, st = (s.qs ?? s.zzz ?? 0) + i * 0.16; m.visible = s.qs !== undefined && t >= st; if (!m.visible) return; const a = Math.PI * (0.1 + 0.2 * i), k = pop(t, st, 0.28); m.position.set(-Math.cos(a) * 0.36, HA + 0.14 + Math.sin(a) * 0.27 + 0.012 * Math.sin(t * 5 + i), Z0 + 0.02); m.scale.setScalar(Math.max(0.001, k * 0.7)); m.rotation.z = 0.35 * Math.cos(a) + 0.12 * Math.sin(t * 6 + i * 2); void z; });
}

// ---------- pose the world ----------
const camera = new THREE.PerspectiveCamera(40, W / H, 0.01, 40);
const eye = V(0, 0, 0), right = V(0, 0, 0), up = V(0, 0, 0), lookV = V(0, 0, 0), keyP = V(0, 0, 0);
const posed = {};
function pose(t, s) {
  const tl = t - s.t0, u = clamp(tl / s.dur);
  for (const p of Object.values(people)) p.g.visible = false;
  for (const k in posed) delete posed[k];
  for (const [id, x, z, ps, y = 0] of s.cast) {
    const p = people[id], st = R(ps, tl, t) || {}; if (st.hide) continue;
    p.g.visible = true; p.g.position.set(R(x, tl, t), R(y, tl, t), R(z, tl, t)); p.g.scale.setScalar(st.pop ?? 1);
    p.shadow.visible = !p.ghost && p.g.position.y < 0.1; posed[id] = st;
  }
  dress(s, t);
  const E = SETS[s.set], night = s.mood === 'night', dim = night ? 0.42 : 1, f = s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim; if (night) hemi.color.set(0x8a90ff);
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * (night ? 0.12 : 1); sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (night ? 0.8 : 1);
  const pano = SETS.garden.g.children[0]; pano.material.color.setScalar(night ? 0.13 : 0.85);
  return u;
}
function drawPeople(t, s) {
  for (const id in posed) { const p = people[id]; drawChar(p.ctx, CAST[id], { t, blinkSeed: hash(id.length * 3.3 + id.charCodeAt(id.length - 1)) * 5, ...posed[id] }); p.tex.needsUpdate = true; }
}
function shoot(t, s, u, k, n) {
  const p = easeInOut(u) * 0.55 + u * 0.45, c = s.cam;      // never fully at rest at the ends: the cut takes over a moving camera
  eye.copy(c.a).lerp(c.b, p); lookV.copy(c.look); if (c.lookB) lookV.lerp(c.lookB, p);
  const near = eye.distanceTo(c.focus) < 1.0 ? 0.25 : 1; eye.x += 0.004 * Math.sin(t * 1.3) * near; eye.y += 0.003 * Math.sin(t * 1.7 + 1) * near;
  if (s.shakeS) { const e = 0.012 * s.shakeS; eye.x += e * Math.sin(t * 47); eye.y += e * Math.sin(t * 61 + 1); lookV.y += e * 0.7 * Math.sin(t * 53 + 2); }
  if (s.stamp !== undefined) { const e = 0.02 * spring(t, s.stamp, 9, 11); eye.y += e; lookV.y += e; }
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
function jitterKey(s, k, n) { const j = n > 1 ? 0.3 : 0; key.position.set(keyP.x + (halton(k + 1, 11) - 0.5) * j, keyP.y, keyP.z + (halton(k + 1, 13) - 0.5) * j); }

// ---------- captions: 1-3 words at a time from the real word timings, each word pops in as it is spoken ----------
const KEYWORDS = new Set(['friend', 'comment', 'outfit', 'wedding', 'backhanded', 'compliments', 'years', 'married', 'somehow', 'three-day', 'multiple', 'meals', 'two', 'ceremonies', 'different', 'everything', 'third', 'exhausted', 'party', 'effort', 'hair', 'makeup', 'fourth', 'another', 'final', 'brunch', 'greeted', 'wife', 'hi', 'wow', 'comfy', 'tone', 'insult', 'brushed', 'stressed', 'theory', 'decided', 'a**hole', 'repay', 'slowly', 'whenever', 'wonderful', 'love', 'vanity', 'natural', 'super', 'favourite', 'attitude', 'whenever', 'always', 'time', 'best', 'face', 'literally', 'figure', 'complimented', 'insulted', 'absolutely', 'no', 'intention', 'stopping', 'keep', 'longer', 'life', 'dies', 'first']);
const CHUNKS = [];
{ let cur = [];
  for (const w of WORDS) { cur.push(w); if (cur.length >= 3 || /[.,!?:…]$/.test(w[0])) { CHUNKS.push(cur); cur = []; } }
  if (cur.length) CHUNKS.push(cur);
  CHUNKS.forEach((c, i) => { c.start = c[0][1] - 0.05; c.end = Math.min((CHUNKS[i + 1]?.[0][1] ?? 99) - 0.03, c.at(-1)[2] + 0.6); let hit = false;
    c.forEach((w) => { const k = w[0].toLowerCase().replace(/[^a-z0-9*'-]/g, ''); w.hi = w[3] === 'b' || (!hit && KEYWORDS.has(k)); if (w.hi) hit = true; }); });
}
const capCanvas = Object.assign(document.createElement('canvas'), { width: W, height: H }), cg = capCanvas.getContext('2d');
const capTex = new THREE.CanvasTexture(capCanvas); capTex.colorSpace = THREE.NoColorSpace;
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

