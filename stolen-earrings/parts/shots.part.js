// ---------- shots: the real timeline, cut to the voice (audio/words.json) ----------
// Each shot starts at `at` (seconds) and runs until the next one. Any cast value (x, z, pose, y) may be a function (tl, t) => value.
const RAW = (await (await fetch('./audio/words.json')).json())['audio/voice.wav'];
const WORDS = RAW.map((w) => [w[0], w[1], w[2], 'n']);
const pop = (t, at, d = 0.22) => backOut(seg(t, at, at + d));
const HA = 1.18, Z0 = -1.95;      // head height, and the line most people stand on
const P = (id, x, ps, z = Z0, y = 0) => [id, x, z, ps, y];
const on = (x, z, head, da, db, dx = 0.12, fov = 34, dy = 0.04) => ({ a: V(x - dx * 1.6, head + dy, z + da), b: V(x + dx * 0.7, head + dy * 0.4, z + db), look: V(x, head - 0.09, z), fov, focus: V(x, head, z), ap: 0.01, on: true });
const mv = (a, b, look, fov, focus, ap = 0.006, lookB) => ({ a: V(...a), b: V(...b), look: V(...look), lookB: lookB && V(...lookB), fov, focus: V(...(focus || look)), ap });
const S = (at, set, tr, cam, cast, o = {}) => ({ at, set, tr: tr && tr.split(' ').map((v) => (/^-?\d/.test(v) ? +v : v)), cam, cast, ...o });
const flip = (t, a, step, n) => Math.min(n - 1, Math.max(0, Math.floor((t - a) / step)));
const PB = { prop: 'purse', arms: 'grip' };
const at3 = (keys) => (t) => { let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++; const [a, b] = [keys[i], keys[i + 1]], k = smooth(seg(t, a[0], b[0])); return [1, 2, 3].map((j) => lerp(a[j], b[j], k)); };
const J = [JB.x, JB.y, JB.z];

const SHOTS = [
  // ================= HOOK
  // "A woman was getting ready for her wedding,"
  S(0, 'suite', null, mv([-0.12, 1.3, 1.5], [0.1, 1.22, 1.0], [0.08, 1.02, Z0], 42, [0, 1.1, Z0]), [P('bride', -0.3, (tl, t) => ({ expr: 'laugh', gaze: 0.3, arms: t > 0.9 ? 'clap' : 'cheeks', bob: true })), P('mil', 0.48, (tl, t) => ({ expr: 'sly', gaze: -1, ...PB }), -2.2)]),
  // "when her mother-in-law"
  S(1.62, 'suite', 'push', on(0.5, -2.2, HA, 2.0, 1.55, 0.1, 35), [P('mil', 0.5, (tl, t) => ({ expr: 'sly', gaze: -0.8 + 1.4 * smooth(seg(t, 2.0, 2.2)), ...PB }), -2.2)]),
  // "suddenly disappeared from the room."  - tiptoe, poof
  S(2.38, 'suite', 'pull', mv([0.12, 1.38, 1.8], [0.34, 1.3, 1.45], [0.3, 1.02, -2.1], 45, [0.3, 1.1, -2.1]), [P('bride', -0.3, (tl, t) => ({ expr: t > 3.3 ? 'confused' : 'laugh', gaze: t > 3.15 ? 1 : -0.4, arms: t > 3.3 ? 'down' : 'clap' })), P('mil', (tl, t) => 0.45 + 0.45 * smooth(seg(t, 2.42, 2.95)), (tl, t) => ({ hide: t > 3.0, expr: 'sly', gaze: 1, walk: true, bob: true, ...PB }), -2.25)], { poof: [0.9, 0.78, -2.12, 2.96], free: 1 }),
  // "At first, she didn't think much of it."
  S(4.02, 'suite', 'push', on(-0.3, Z0, HA, 1.95, 1.5, 0.1, 36), [P('bride', -0.3, (tl, t) => ({ expr: t > 4.5 ? 'laugh' : 'neutral', gaze: 0.6, arms: t > 4.5 ? 'shrug' : 'down', bob: t > 4.6 }))]),
  // "But then she noticed something missing."
  S(5.54, 'suite', 'pull', mv([-0.62, 1.3, 0.55], [-0.68, 1.24, -0.05], [-0.62, 1.04, -2.1], 41, [-0.55, 1.1, Z0]), [P('bride', -0.45, (tl, t) => ({ expr: t > 6.4 ? 'shock' : 'confused', gaze: -1, gazeY: 0.7, arms: t > 6.4 ? 'cheeks' : 'down' }))]),
  // "Her wedding earrings."  - the empty box
  S(6.98, 'suite', 'push', mv([JB.x + 0.05, 1.22, -2.15], [JB.x, 1.13, -2.36], [JB.x, 0.9, JB.z], 41, [JB.x, 0.9, JB.z], 0.004), []),
  // ================= BUILD: the heirloom
  // "These weren't ordinary earrings."
  S(8.38, 'mom', 'push', mv([0.05, 1.47, -0.62], [-0.02, 1.43, -0.78], [0, 1.37, -1.3], 40, [0, 1.42, -1.3], 0.003), [], { hero: true, stars: [0, 1.4, -1.32, 8.55], starK: 0.2 }),
  // "Her mother had given them to her as a"
  S(9.72, 'mom', 'pull', mv([-0.22, 1.3, 0.75], [0.04, 1.22, 0.35], [0, 1.02, Z0], 42, [0, 1.1, Z0]), [P('mom', -0.36, (tl, t) => ({ expr: 'laugh', gaze: 1, arms: 'hold', prop: 'jbox', propX: 256 + 30 * smooth(clamp(tl / 0.7)), talk: true })), P('brideY', 0.38, (tl, t) => ({ expr: t > 10.2 ? 'laugh' : 'shock', gaze: -1, arms: t > 10.2 ? 'clap' : 'cheeks', bob: true }))]),
  // "family heirloom,"
  S(11.0, 'mom', 'push', on(0.36, Z0, HA, 1.8, 1.4, 0.08, 35), [P('brideY', 0.36, (tl, t) => ({ expr: 'laugh', ear: true, arms: 'cheeks', bob: true }))], { stars: [0.36, 1.08, -1.9, 11.1] }),
  // "explaining that women in their family"  - 1924
  S(11.94, 'gal', 'pull', mv([-3.3, 1.56, 0.35], [-2.55, 1.5, 0.1], [-2.75, 1.34, -3.3], 42, [-2.7, 1.5, -3.3], 0.004, [-2.35, 1.34, -3.3]), [], { follow: 1 }),
  // "had worn them at their weddings for generations."  - along the wall to today
  S(13.18, 'gal', 'push', mv([-1.6, 1.52, -0.05], [2.72, 1.5, -0.35], [-1.1, 1.34, -3.3], 43, [0, 1.5, -3.3], 0.003, [2.7, 1.36, -3.3]), [], { stars: [2.7, 1.62, -3.2, 14.65], follow: 1 }),
  // "And her mother-in-law knew exactly"
  S(15.26, 'suite', 'pull', mv([-0.2, 1.3, 0.75], [0.04, 1.22, 0.35], [0.02, 1.02, Z0], 42, [0, 1.1, Z0]), [P('bride', -0.36, (tl, t) => ({ expr: 'laugh', gaze: 0.9, ear: true, arms: 'cheeks', talk: true, bob: true })), P('mil', 0.4, (tl, t) => ({ expr: 'fake', gaze: -1, ...PB }))]),
  // "how important they were."  - it's all she sees
  S(16.56, 'suite', 'push', on(0.42, Z0, HA + 0.02, 1.62, 1.18, 0.04, 34, 0.0), [P('mil', 0.42, (tl, t) => ({ expr: 'sly', gaze: -0.5, glint: smooth(seg(t, 16.85, 17.05)), ...PB }))]),
  // "The bride immediately confronted her,"
  S(17.66, 'suite', 'pull', mv([-0.3, 1.32, 0.8], [0.05, 1.22, 0.3], [0, 1.02, Z0], 43, [0, 1.1, Z0]), [P('bride', (tl) => -0.75 + 0.38 * smooth(clamp(tl / 0.45)), (tl, t) => ({ expr: 'angry', gaze: 1, arms: 'accuse', talk: true, bob: true })), P('mil', (tl) => 0.36 + 0.08 * smooth(clamp((tl - 0.3) / 0.4)), (tl, t) => ({ expr: t > 18.0 ? 'shock' : 'neutral', gaze: -1, ...PB }))]),
  // "but the MIL denied"
  S(19.22, 'suite', 'push', on(0.44, Z0, HA, 2.25, 1.95, 0.1, 38), [P('mil', 0.44, (tl, t) => ({ expr: 'fake', gaze: -0.6, arms: 'surrender', talk: true, sweat: true }))]),
  // "taking anything."  - a halo
  S(20.3, 'suite', 'push', on(0.44, Z0, HA + 0.08, 1.72, 1.45, 0.04, 38, 0.0), [P('mil', 0.44, (tl, t) => ({ expr: 'laugh', arms: 'clap', halo: Math.max(0.01, pop(t, 20.42, 0.26)), sweat: true, bob: true }))], { stars: [0.44, 1.32, -1.95, 20.5] }),
  // "So the bride asked to check her bag."
  S(21.2, 'suite', 'pull', mv([-0.24, 1.26, 0.8], [0.04, 1.16, 0.4], [0, 1.0, Z0], 42, [0, 1.1, Z0]), [P('bride', -0.36, (tl, t) => ({ expr: 'squint', gaze: 1, gazeY: 0.6, arms: 'point', talk: true })), P('mil', 0.42, (tl, t) => ({ expr: t > 21.9 ? 'shock' : 'fake', gaze: t > 21.9 ? 0 : -1, sweat: true, ...PB }))]),
  // "her bag."
  S(22.2, 'suite', 'push', mv([0.36, 0.9, -0.55], [0.42, 0.8, -0.85], [0.42, 0.7, Z0], 38, [0.42, 0.7, Z0]), [P('mil', 0.42, (tl, t) => ({ expr: 'shock', gazeY: 1, sweat: true, prop: 'purse', arms: 'grip', propX: 256 + 5 * Math.sin(t * 40) }))]),
  // "Her mother-in-law refused"
  S(22.84, 'suite', 'pull', on(0.42, Z0, HA - 0.06, 2.05, 1.7, 0.1, 37), [P('mil', (tl, t) => 0.42 + 0.03 * Math.sin(t * 15), (tl, t) => ({ expr: 'angry', arms: 'hug', prop: 'purse', propY: -160, gaze: -0.8, talk: true }))]),
  // "and held onto it."  - tug of war
  S(23.78, 'suite', 'pull', mv([-0.16, 1.2, 0.95], [0.08, 1.12, 0.6], [0, 0.98, Z0], 43, [0, 1.0, Z0]), [P('bride', (tl, t) => -0.5 + 0.08 * Math.sin((t - 23.78) * 8.5), (tl, t) => ({ expr: 'angry', gaze: 1, arms: 'pullR', sweat: true })), P('mil', (tl, t) => 0.5 + 0.08 * Math.sin((t - 23.78) * 8.5), (tl, t) => ({ expr: 'scream', gaze: -1, arms: 'pullL', sweat: true }))], { bagAt: (t) => [0.08 * Math.sin((t - 23.78) * 8.5), 0.55 + 0.02 * Math.sin(t * 23), -1.93, 0.1 * Math.sin((t - 23.78) * 17), 1.12], shakeS: 0.5 }),
  // "That's when the bride made a decision"
  S(24.86, 'suite', 'push', on(-0.36, Z0, HA + 0.02, 1.85, 1.25, 0.02, 34, 0.0), [P('bride', -0.36, (tl, t) => ({ expr: t > 25.3 ? 'squint' : 'angry', gaze: t > 25.3 ? 0 : 0.6, arms: 'hips' }))]),
  // "nobody expected."
  S(26.0, 'suite', 'pull', mv([0.3, 1.32, 1.0], [0.1, 1.22, 0.65], [0.05, 1.04, -2.1], 45, [0, 1.1, -2.1]), [P('bm1', -0.78, { expr: 'shock', gaze: 0.6, arms: 'cover' }, -2.15), P('groom', -0.06, (tl, t) => ({ expr: 'awkward', gaze: Math.sin(t * 9), arms: 'shrug' }), -2.1), P('bm2', 0.64, { expr: 'shock', gaze: -0.6, arms: 'cheeks' }, -2.15), P('mil', 1.3, { expr: 'fake', gaze: -1, sweat: true, ...PB }, -2.35)]),
  // "She called the police."
  S(27.22, 'suite', 'zoom', mv([0.03, 1.14, 0.06], [0.09, 1.12, -0.2], [0.1, 1.05, -0.78], 40, [0.1, 1.08, -0.78], 0.003), [], { phone: { m: '911', p: [0.1, 1.1, -0.78], q: (t) => [seg(t, 27.26, 27.66), t > 27.82 ? 1 : 0, Math.max(0, spring(t, 27.82, 3, 4))] } }),
  // (beat) - red and blue on her face
  S(28.12, 'suite', 'push', on(0.42, Z0, HA + 0.02, 1.8, 1.45, 0.03, 35), [P('mil', 0.42, (tl, t) => ({ expr: 'shock', gaze: Math.sin(t * 12), sweat: true, ...PB }))], { cop: [0.42, 1.5, -1.0, 2.6] }),
  // "When officers arrived"
  S(28.6, 'street', 'whip 1', mv([0.7, 1.15, 3.5], [0.2, 1.25, 2.9], [0.0, 1.15, -2.6], 48, [0, 0.8, -2.5]), [], { car: true, shakeS: 0.2, cop: [0, 1.7, -2.0, 5] }),
  // "and searched the bag,"
  S(29.5, 'suite', 'push', mv([0.68, 1.42, 0.3], [0.88, 1.36, -0.05], [0.95, 0.98, BG.z], 44, [0.95, 0.9, BG.z]), [P('cop1', 0.5, (tl, t) => ({ expr: 'squint', gaze: 0.8, gazeY: 1, arms: 'hold', bob: true }), -2.72), P('cop2', 1.4, (tl, t) => ({ expr: 'confused', gaze: -0.8, gazeY: 1, arms: 'hold', bob: true }), -2.76)], { bagAt: (t) => [BG.x + 0.012 * Math.sin(t * 31), BG.y + 0.02 * Math.abs(Math.sin(t * 13)), BG.z, 0.05 * Math.sin(t * 27), 1.0], tbl: 1, free: 1, cop: [0, 2.0, -1.2, 1.4] }),
  // "they found the missing earrings"  - inside, and up into the light
  S(30.5, 'suite', 'zoom', mv([BG.x - 0.03, 1.72, BG.z + 0.2], [BG.x + 0.01, 1.66, BG.z + 0.24], [BG.x, 0.85, BG.z + 0.045], 42, [BG.x, 0.9, BG.z], 0.004), [], { bagAt: () => [BG.x, BG.y, BG.z, 0, 1.25], bagE: true, lift: [30.98, 31.42], stars: [BG.x, 1.06, BG.z + 0.03, 31.2], starK: 0.2, tbl: 1 }),
  // "inside."  - caught
  S(31.5, 'suite', 'pull', mv([0.2, 1.28, 0.75], [0.05, 1.2, 0.4], [0.02, 1.02, Z0], 42, [0, 1.1, Z0]), [P('cop1', -0.38, { expr: 'squint', gaze: 1, arms: 'mug', prop: 'earr' }), P('mil', 0.4, (tl, t) => ({ expr: 'twitch', gaze: -0.6, arms: 'surrender', sweat: true }))], { cop: [0, 1.9, -1.0, 1.8] }),
  // "The earrings were returned,"
  S(32.14, 'suite', 'push', mv([-0.24, 1.28, 0.6], [0.0, 1.2, 0.25], [0, 1.03, Z0], 42, [0, 1.1, Z0]), [P('bride', -0.36, (tl, t) => ({ expr: 'laugh', gaze: 0.8, ear: t > 32.66, arms: t > 32.66 ? 'cheeks' : 'clap', bob: true })), P('cop2', 0.38, (tl, t) => ({ expr: 'grin', gaze: -1, arms: t > 32.66 ? 'hips' : 'take', prop: null }))], { stars: [-0.36, 1.05, -1.9, 32.68] }),
  // "and the police asked the bride whether she"
  S(33.28, 'suite', 'pull', mv([0.24, 1.3, 0.8], [0.0, 1.22, 0.45], [0, 1.02, Z0], 42, [0, 1.1, Z0]), [P('cop1', -0.38, (tl, t) => ({ expr: 'neutral', gaze: 1, talk: true, arms: 'hold', prop: 'clip' })), P('bride', 0.4, (tl, t) => ({ expr: 'neutral', gaze: -1, ear: true, arms: 'eat' }))]),
  // "wanted to press charges."
  S(34.5, 'suite', 'push', mv([0.03, 1.16, 0.16], [0.0, 1.13, 0.04], [0, 1.06, -0.78], 41, [0, 1.1, -0.78], 0.004), [P('mil', 0.36, { expr: 'shock', gaze: -1, arms: 'cheeks', sweat: true }, -2.3)], { form: [0, 1.13, -0.78] }),
  // ================= the twist
  // "But here's where things"
  S(35.76, 'home', 'pull', mv([-0.3, 1.36, 1.0], [-0.05, 1.3, 0.55], [0.02, 1.05, Z0], 45, [0, 1.1, Z0]), [P('brideH', 0, (tl, t) => ({ expr: 'tired', arms: 'hold', prop: 'phone', gazeY: 0.6 }))], { glowP: [0, 0.95, -1.1, 0.25] }),
  // "got even worse."
  S(36.5, 'home', 'push', on(0, Z0, HA, 1.75, 1.3, 0.05, 35), [P('brideH', 0, (tl, t) => ({ expr: t > 36.75 ? 'shock' : 'tired', arms: 'hold', prop: 'phone', gazeY: 0.9 }))], { glowP: [0, 0.95, -1.0, 0.45], buzz: [36.62, 36.9, 37.18] }),
  // "Instead of apologizing,"
  S(37.52, 'fam', 'pull', mv([-0.22, 1.34, 0.9], [0.05, 1.26, 0.6], [0, 1.03, Z0], 44, [0, 1.1, Z0]), [P('fil', 0, (tl, t) => ({ expr: t > 38.1 ? 'angry' : 'fake', arms: 'sign', sign: t > 38.1 ? 'NOPE' : 'SORRY', signBg: t > 38.1 ? '#b01828' : '#2f6e5f', signK: t > 38.1 ? 0.7 + 0.3 * pop(t, 38.1, 0.24) : 1, gaze: 0 })), P('sis', -0.62, { expr: 'angry', gaze: 0.5, arms: 'cross' }, -2.05), P('aunt', 0.62, { expr: 'angry', gaze: -0.5, arms: 'hips' }, -2.05)]),
  // "her new husband's family started sending her"
  S(38.84, 'fam', 'push', mv([-0.95, 1.28, 1.0], [0.85, 1.24, 0.85], [-0.72, 1.03, Z0], 41, [0, 1.1, Z0], 0.004, [0.7, 1.03, Z0]), [P('bro', -1.2, (tl, t) => ({ expr: 'angry', gazeY: 0.8, arms: 'hold', prop: 'phone', bob: true }), -2.05), P('sis', -0.42, (tl, t) => ({ expr: 'squint', gazeY: 0.8, arms: 'hold', prop: 'phone', bob: true })), P('fil', 0.36, (tl, t) => ({ expr: 'angry', gazeY: 0.8, arms: 'hold', prop: 'phone', bob: true })), P('aunt', 1.12, (tl, t) => ({ expr: 'scream', arms: 'hold', prop: 'phone', bob: true }), -2.05)], { free: 1, follow: 1 }),
  // "threatening messages"
  S(40.3, 'home', 'push', mv([0.03, 1.14, 0.02], [0.09, 1.12, -0.18], [0.1, 1.055, -0.78], 40, [0.1, 1.08, -0.78], 0.003), [], { phone: { m: 'chat', p: [0.1, 1.1, -0.78], q: (t) => [40.12, 40.42, 40.7, 40.95].map((a) => seg(t, a, a + 0.2)), buzz: [40.42, 40.7, 40.95] } }),
  // "and blaming her"
  S(41.42, 'fam', 'pull', mv([0.2, 1.3, 0.9], [0, 1.24, 0.3], [0, 1.05, Z0], 44, [0, 1.1, Z0]), [P('sis', -0.62, (tl, t) => ({ expr: 'scream', arms: 'accuse', bob: true })), P('bro', 0.62, (tl, t) => ({ expr: 'angry', arms: 'accuse', talk: true, bob: true })), P('fil', 0, (tl, t) => ({ expr: 'angry', arms: 'accuse', talk: true, bob: true }), -2.3)], { shakeS: 0.4 }),
  // "for embarrassing the mother-in-law."  - the victim
  S(42.08, 'fam', 'push', mv([-0.14, 1.28, 1.35], [0.03, 1.22, 0.95], [0, 1.03, Z0], 42, [0, 1.1, Z0]), [P('mil', 0, (tl, t) => ({ expr: t > 43.05 ? 'sly' : 'sad', tears: t < 43.05, arms: t > 43.05 ? 'clap' : 'cheeks', bob: t < 43.05, gaze: 0 })), P('aunt', -0.52, { expr: 'sad', gaze: 1, arms: 'give' }, -2.2), P('sis', 0.52, { expr: 'sad', gaze: -1, arms: 'take' }, -2.2)]),
  // "Imagine that."
  S(43.6, 'home', 'pull', on(0, Z0, HA, 2.0, 1.6, 0.08, 36), [P('brideH', 0, (tl, t) => ({ expr: 'bored', arms: 'shrug', gaze: 0 }))], { glowP: [0, 1.0, -1.0, 0.2] }),
  // ================= PAYOFF
  // "Someone steals your family heirloom"
  S(44.36, 'suite', 'push', mv([JB.x + 0.12, 1.24, -2.1], [JB.x + 0.02, 1.2, -2.24], [JB.x, 0.93, JB.z], 41, [JB.x, 0.9, JB.z], 0.004), [], { boxE: true, steal: [44.5, 44.95, 45.15, 45.62] }),
  // "on your wedding day,"
  S(45.72, 'altar', 'pull', mv([-0.1, 1.34, 2.1], [0.1, 1.26, 1.7], [0.05, 1.04, -2.1], 44, [0, 1.1, -2.1]), [P('groom', -0.58, { expr: 'laugh', gaze: 1, arms: 'hold' }, -2.1), P('bride', 0.04, { expr: 'laugh', gaze: -1, arms: 'clap', bob: true }, -2.1), P('mil', 0.68, (tl, t) => ({ expr: 'smug', gaze: 0, ear: true, arms: 'cheeks' }), -2.2)], { conf: 45.6, stars: [0.68, 1.08, -2.15, 46.0], free: 1 }),
  // "gets caught,"
  S(46.62, 'mug', 'whip 1', mv([-0.06, 1.24, 0.6], [0.03, 1.2, 0.3], [0, 1.04, -2.6], 40, [0, 1.1, -2.6]), [P('mil', 0, (tl, t) => ({ expr: t > 46.95 ? 'full0' : 'fake', gaze: 0, arms: 'sign', sign: ['THE THIEF', 'earrings, x2'] }), -2.6)], { flashes: [46.92] }),
  // "and somehow"
  S(47.42, 'mug', 'whip -1', mv([0.05, 1.26, 0.72], [0.02, 1.22, 0.5], [0, 1.04, -2.6], 40, [0, 1.1, -2.6]), [P('bride', 0, (tl, t) => ({ expr: 'confused', ear: true, gaze: Math.sin(t * 9), arms: 'shrug' }), -2.6)]),
  // "YOU become the villain."
  S(47.82, 'mug', 'zoom', mv([0.02, 1.22, 0.05], [0, 1.18, -0.25], [0, 1.03, -2.6], 40, [0, 1.1, -2.6]), [P('bride', 0, (tl, t) => ({ expr: t > 48.45 ? 'full0' : 'shock', ear: true, gaze: 0, arms: 'sign', sign: t > 48.35 ? 'VILLAIN' : ['THE BRIDE', '???'], signBg: t > 48.35 ? '#b01828' : '#15161c', signK: t > 48.35 ? 0.75 + 0.25 * pop(t, 48.35, 0.24) : 1 }), -2.6)], { flashes: [48.42], stampAt: 48.38 }),
  // "Would you press charges against your"
  S(49.1, 'court', 'pull', mv([-0.16, 1.62, 1.35], [0.04, 1.58, 1.05], [0, 1.34, -2.85], 45, [0, 1.4, -2.85]), [], { scales: true }),
  // "mother-in-law,"
  S(50.2, 'court', 'push', on(0, Z0, HA, 1.95, 1.6, 0.06, 36), [P('mil', 0, (tl, t) => ({ expr: 'fake', gaze: 0, halo: Math.max(0.01, pop(t, 50.35, 0.24)), arms: 'clap', sweat: true }))]),
  // "even if it meant starting your marriage"
  S(50.88, 'altar', 'pull', mv([-0.16, 1.26, 0.35], [0.03, 1.2, 0.0], [-0.02, 1.05, -2.1], 42, [0, 1.1, -2.1]), [P('groom', -0.36, (tl, t) => ({ expr: 'awkward', gaze: Math.sin(t * 6), arms: 'hold' }), -2.1), P('bride', 0.32, (tl, t) => ({ expr: t > 51.7 ? 'awkward' : 'grin', gaze: t > 51.7 ? 1 : -1, ear: true, arms: 'hold' }), -2.1)]),
  // "with a massive family conflict?"  - everyone, everything
  S(52.2, 'altar', 'pull', mv([0.0, 1.28, 1.2], [0.04, 1.42, 3.0], [0, 1.06, -2.1], 50, [0, 1.1, -2.1]), [P('groom', -0.3, (tl, t) => ({ expr: 'scream', arms: 'cheeks', gaze: 1 }), -2.1), P('bride', 0.3, (tl, t) => ({ expr: t > 53.35 ? 'bored' : 'shock', ear: true, gaze: t > 53.35 ? 0 : -1, arms: t > 53.35 ? 'shrug' : 'down' }), -2.05), P('fil', (tl, t) => -0.98 + 0.05 * Math.sin(t * 9), { expr: 'angry', gaze: 1, talk: true, arms: 'accuse' }, -2.3), P('sis', -1.5, { expr: 'scream', gaze: 1, arms: 'up', bob: true }, -2.7), P('mil', -0.66, { expr: 'scream', gaze: 1, arms: 'up', bob: true }, -2.85), P('mom', (tl, t) => 0.98 + 0.05 * Math.sin(t * 8 + 1), { expr: 'angry', gaze: -1, talk: true, arms: 'take' }, -2.3), P('dad', 1.52, { expr: 'scream', gaze: -1, arms: 'up', bob: true }, -2.7), P('bm1', 0.68, { expr: 'scream', gaze: -1, arms: 'dance', bob: true }, -2.85)], { flyAt: 52.35, shakeS: 0.35, free: 1 }),
];
export const total = 54.4;
SHOTS.forEach((s, i) => { s.t0 = s.at; s.dur = (SHOTS[i + 1]?.at ?? total) - s.at; s.mood ??= 'day'; });
for (const s of SHOTS) { if (s.free || s.cam.on || s.cast.length < 2) continue; const val = (v) => (typeof v === 'function' ? v(s.dur * 0.6, s.at + s.dur * 0.6) : v), all = s.cast.map((c) => [val(c[1]), val(c[2])]); const zf = Math.max(...all.map((c) => c[1])), xs = all.filter((c) => zf - c[1] < 0.12).map((c) => c[0]); if (xs.length < 2) continue;
  const x0 = Math.min(...xs), x1 = Math.max(...xs), D = (x1 - x0 + 0.62) / (2 * Math.tan(s.cam.fov * Math.PI / 360) * W / H), near = Math.min(s.cam.a.z, s.cam.b.z) - zf, add = D - near; if (add > 0) { s.cam.a.z += add; s.cam.b.z += add; } const dx = (x0 + x1) / 2 - s.cam.look.x; s.cam.look.x += dx; s.cam.a.x += dx; s.cam.b.x += dx; }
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
const flashAt = (s, t) => (s.flashes || []).reduce((a, f) => a + (t >= f ? 0.55 * Math.exp(-(t - f) * 9) : 0), 0);
function dress(s, t) {
  for (const k in SETS) SETS[k].g.visible = k === s.set;
  boxEar.forEach((e, i) => { e.visible = !!s.boxE; e.position.set(i ? 0.05 : -0.05, 0.262, -0.022); }); tbl.visible = !!s.tbl; grips.visible = !s.bagE;
  const B = s.bagAt; bag.visible = !!B; if (B) { const [x, y, z, r, k] = B(t); bag.position.set(x, y, z); bag.rotation.z = r; bag.scale.setScalar(k); }
  bagEar.forEach((e, i) => { e.visible = !!s.bagE; e.position.set(i ? 0.045 : -0.04, 0.155, -0.08 + i * 0.012); e.rotation.set(-1.42, 0, 0.15 - i * 0.3); });
  hand3.visible = false;
  if (s.steal) {     // in from the top right, a pinch, and away with the pair
    const [a, b, c, d] = s.steal, [x, y, z] = at3([[a, 0.55, 0.75, 0.14], [b, 0.0, 0.315, 0.045], [c, 0.0, 0.305, 0.045], [d, 0.6, 0.85, 0.16]])(t); hand3.visible = t > a; hand3.position.set(J[0] + x, J[1] + y, J[2] + z); hand3.rotation.z = 0.1 * Math.sin(t * 9) * (t < b ? 1 : 0.3);
    if (t > c) boxEar.forEach((e, i) => e.position.set(x + (i ? 0.028 : -0.028), y - 0.055 - 0.01 * i, z + 0.02)); }
  if (s.lift) {
    const [a, b] = s.lift, [x, y, z] = at3([[a - 0.42, 0.34, 0.55, -0.12], [a, 0.0, 0.245, -0.115], [b, 0.0, 0.4, -0.1]])(t); hand3.visible = true; hand3.position.set(BG.x + x, BG.y + y, BG.z + z); hand3.rotation.z = 0;
    if (t > a) { const k = smooth(seg(t, a, a + 0.2)); bagEar.forEach((e, i) => { const px = i ? 0.027 : -0.027; e.position.set(lerp(i ? 0.045 : -0.04, px * 1.25, k), lerp(0.155, (y - 0.03) / 1.25, k), lerp(-0.08, (z + 0.045) / 1.25, k)); e.rotation.set(-1.42 + 0.12 * k, 0, 0.14 * Math.sin(t * 11 + i)); }); } }
  furHand(!!s.steal);
  hero.visible = !!s.hero; if (s.hero) { hero.position.y = 1.42 + 0.008 * Math.sin(t * 2.2); heroEar.forEach((e, i) => { e.rotation.y = (i ? -1 : 1) * 0.35 + 1.1 * Math.sin((t - 8.4) * 1.9 + i * 0.4); e.rotation.z = 0.05 * Math.sin(t * 3 + i); }); }
  if (s.set === 'mom') fire.forEach((f, i) => { f.scale.set(1, 0.75 + 0.35 * Math.sin(t * 9 + i * 2.1) * Math.sin(t * 5.3 + i), 1); f.position.y = 0.17 + 0.17 * f.scale.y; });
  if (s.car) { const k = seg(t, s.at - 0.02, s.at + 0.62), x = -3.4 + 3.4 * easeOut(k), v = 1 - k; car.position.set(x, 0.0, -2.6); car.rotation.set(0, -0.12 * Math.sin(Math.PI * k), -0.035 * Math.sin(Math.PI * Math.min(1, k * 1.1)) + 0.03 * spring(t, s.at + 0.55, 3, 7)); wheels.forEach((w) => { w.rotation.z = -x / 0.24; }); void v; }
  if (s.cop || s.car) { const w = Math.sin(t * 13.8), r = clamp(0.5 + w), b = clamp(0.5 - w); redL.color.setRGB(0.25 + 3.4 * r, 0.03 + 0.15 * r, 0.05 + 0.2 * r); bluL.color.setRGB(0.03 + 0.2 * b, 0.08 + 0.6 * b, 0.3 + 3.6 * b); const [x, y, z, I] = s.cop || [0, 1.6, -2, 3]; disL[0].color.set(0xff2a3a); disL[1].color.set(0x2a6aff); disL[0].position.set(x - 0.8, y, z); disL[1].position.set(x + 0.8, y, z); disL[0].intensity = I * r; disL[1].intensity = I * b; }
  else { disL.forEach((l) => { l.intensity = 0; }); if (s.glowP) { const [x, y, z, I] = s.glowP; disL[1].color.set(0xa8c8ff); disL[1].position.set(x, y, z); disL[1].intensity = I * (1 + 0.5 * (s.buzz || []).reduce((a, f) => a + (t >= f ? Math.exp(-(t - f) * 8) : 0), 0)); } if (s.set === 'mom') { disL[0].color.set(0xff8a3a); disL[0].position.set(0, 0.6, -2.5); disL[0].intensity = 2.2 + 0.5 * Math.sin(t * 11) * Math.sin(t * 7.3); } }
  phone.visible = !!s.phone; if (s.phone) { const [x, y, z] = s.phone.p, bz = (s.phone.buzz || []).reduce((a, f) => a + (t >= f && t < f + 0.22 ? Math.sin((t - f) * 150) * (1 - (t - f) / 0.22) : 0), 0); phone.position.set(x + 0.0022 * bz, y + 0.004 * Math.sin(t * 2.1), z); phone.rotation.set(-0.06, 0.05 * Math.sin(t * 1.4), -0.03 + 0.012 * bz); drawPhone(s.phone.m, s.phone.q(t)); }
  form.visible = !!s.form; if (s.form) { form.position.set(...s.form); form.rotation.set(-0.08, 0.05 * Math.sin(t * 1.5), 0.015); const k = lerp(-1, 1, 0.5 - 0.5 * Math.cos(Math.max(0, t - s.at - 0.1) * 5.4)); pen.position.set(0.074 * k, -0.088 + 0.008 * Math.abs(Math.sin(t * 5.4)), 0.02); }
  tagL.visible = tagR.visible = !!s.scales; if (s.set === 'court') { const a = 0.24 * Math.sin((t - 49.1) * 4.1 + 0.6); beam.rotation.z = a; pans.forEach((p, i) => { const sd = i ? 1 : -1; p.position.set(sd * 0.55 * Math.cos(a), 1.78 + sd * 0.55 * Math.sin(a), -2.83); p.rotation.z = 0.05 * Math.sin(t * 4.1 + i); }); tagL.position.set(pans[0].position.x, pans[0].position.y - 0.68, -2.5); tagR.position.set(pans[1].position.x, pans[1].position.y - 0.68, -2.5); }
  fly.forEach((g, i) => { g.visible = false; if (s.flyAt === undefined) return; const T = 0.85, q = (t - s.flyAt - i * 0.13); if (q < 0) return; const n = Math.floor(q / T), k = (q % T) / T, sd = (i + n) % 2 ? 1 : -1; g.visible = true; g.position.set(sd * lerp(1.7, -1.7, k), 1.25 + 0.1 * (i % 3) + 1.9 * k * (1 - k) + 0.12 * hash(i + n), -2.2 - 0.5 * hash(i * 3 + n)); g.rotation.set(q * 5 + i, q * 4, q * 6 * sd); g.scale.setScalar(Math.min(1, k * 9, (1 - k) * 9)); });
  confetti.forEach((m, i) => { const q = s.conf !== undefined ? t - s.conf - 0.25 * hash(i * 9) : -1; m.visible = q > 0; if (q <= 0) return; const sd = i % 2 ? 1 : -1, v = 1.4 + 1.6 * hash(i * 5); m.position.set(sd * 1.15 - sd * (0.5 + 1.1 * hash(i * 3)) * (1 - Math.exp(-q * 2.2)) + 0.05 * Math.sin(q * 6 + i), Math.max(0.03, 0.8 + v * (1 - Math.exp(-q * 2.6)) - 0.42 * q * q - 0.1 * q), -2.0 + 0.9 * hash(i * 7)); m.rotation.set(q * 6 + i, q * 5 + i * 2, i); });
  stars.forEach((m, i) => { const st = s.stars, q = st ? t - st[3] - 0.03 * (i % 4) : -1, K = s.starK ?? 1; m.visible = q > 0 && q < 0.7; if (!m.visible) return; const a = i / 14 * 6.283 + 0.3, r = (0.28 + 0.34 * easeOut(clamp(q / 0.6))) * K; m.position.set(st[0] + Math.cos(a) * r, st[1] + Math.sin(a) * r * 1.05, st[2]); m.scale.setScalar(Math.max(0.01, K * Math.sin(Math.PI * clamp(q / 0.7)) * (0.6 + 0.6 * hash(i)))); m.rotation.z = q * 3 + i; });
  puffs.forEach((m, i) => { m.visible = false; if (s.poof) { const [x, y, z, a] = s.poof, q = t - a + 0.06, D = 0.65; if (q > 0 && q < D) { m.visible = true; const k = easeOut(q / D), an = i * 0.524 * 2.3, r = 0.1 + 0.36 * k * (0.3 + 0.7 * hash(i)); m.position.set(x + Math.cos(an) * r, y + Math.sin(an) * r * 1.25 + 0.15 * k, z + 0.01 * i); m.scale.setScalar(Math.max(0.001, 0.85 * Math.min(1, q * 14) * (1 - (q / D) ** 3) * (0.7 + 0.5 * hash(i * 3)))); } } });
  qMarks.forEach((m, i) => { const st = (s.sparkBox ?? 0) + i * 0.1; m.visible = s.sparkBox !== undefined && t >= st && i < 3; if (!m.visible) return; const k = pop(t, st, 0.26); m.position.set(J[0] + (i - 1) * 0.115, J[1] + 0.47 + (i === 1 ? 0.025 : 0) + 0.006 * Math.sin(t * 5 + i), J[2] + 0.05); m.scale.setScalar(Math.max(0.001, k * 0.52)); m.rotation.z = -0.22 * (i - 1) + 0.1 * Math.sin(t * 6 + i * 2); });
}
const furHand = (on) => { cuff.visible = on; hand3.children.at(-1).visible = hand3.children.at(-2).visible = on; cuff.visible = on; };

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
  const E = SETS[s.set], night = s.mood === 'night', dim = night ? 0.42 : 1, f = s.follow ? s.cam.look.clone().lerp(s.cam.lookB, u) : s.cam.focus, macro = eye.copy(s.cam.b).distanceTo(f) < 0.95;
  scene.background.set(E.bg); scene.fog.near = E.fog[0]; scene.fog.far = E.fog[1]; scene.environmentIntensity = E.env * dim;
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * dim; if (night) hemi.color.set(0x8a90ff);
  sun.color.set(E.sun[0]); sun.intensity = E.sun[1] * (night ? 0.12 : 1); sun.position.set(...E.sun[2]);
  key.color.set(E.key); key.target.position.set(f.x, f.y - 0.25, f.z); keyP.set(f.x + 1.05, Math.min(f.y + 1.45, 2.75), f.z + 2.1); if (macro) keyP.set(f.x + 0.5, f.y + 0.9, f.z + 0.75);
  key.position.copy(keyP); key.intensity = (macro ? 2.2 : 9.5) * E.kI * (night ? 0.8 : 1);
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
const KEYWORDS = new Set(['ready', 'wedding', 'mother-in-law', 'disappeared', 'first', 'noticed', 'missing', 'earrings', 'ordinary', 'mother', 'heirloom', 'women', 'weddings', 'generations', 'exactly', 'important', 'immediately', 'confronted', 'denied', 'anything', 'check', 'bag', 'refused', 'held', 'decision', 'nobody', 'police', 'officers', 'searched', 'found', 'inside', 'returned', 'asked', 'press', 'charges', 'worse', 'apologizing', "husband's", 'threatening', 'messages', 'blaming', 'embarrassing', 'imagine', 'steals', 'wedding', 'caught', 'you', 'villain', 'against', 'marriage', 'massive', 'conflict']);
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

