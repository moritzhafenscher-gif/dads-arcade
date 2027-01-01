// All sounds of the game as plain maths: no recordings, no Web Audio, so it runs in the worker and in node.
// BANK lists every sound: [name, how many takes, function(take, random) -> [channel, ...]], most urgent first.
import { rng } from './route.js';
let S = 48000;
const { PI, sin, cos, exp, abs, min, max, pow, tanh } = Math, TAU = PI * 2;
const buf = sec => new Float32Array(Math.ceil(sec * S));
const mix = (a, b, u) => a + (b - a) * u, cl = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, ss = u => (u = cl(u)) * u * (3 - 2 * u);
const noise = (n, r) => { const o = new Float32Array(n); for (let i = 0; i < n; i++) o[i] = r() * 2 - 1; return o; };
const pink = (n, r) => { const o = new Float32Array(n); let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; a = .99765 * a + w * .099; b = .963 * b + w * .2965; c = .57 * c + w * 1.0527; o[i] = (a + b + c + w * .1848) * .2; } return o; };
const add = (o, x, g = 1, at = 0) => { const k = Math.round(at * S), n = min(x.length, o.length - k); for (let i = 0; i < n; i++) o[i + k] += x[i] * g; return o; };
const shape = (x, f) => { for (let i = 0; i < x.length; i++) x[i] *= f(i / S); return x; };
const map = (x, f) => { for (let i = 0; i < x.length; i++) x[i] = f(x[i]); return x; };

/** State variable filter. f is Hz or a function of the second (sweeps stay clean). bp has gain 1 at the top. */
function filt(x, type, f, q = .707) {
  const o = new Float32Array(x.length), move = typeof f === 'function', k = 1 / q; let g = 0, a1 = 0, a2 = 0, a3 = 0, p = 0, s = 0;
  for (let i = 0; i < x.length; i++) {
    if (!i || (move && !(i & 15))) { g = Math.tan(PI * cl(move ? f(i / S) : f, 5, S * .45) / S); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
    const v3 = x[i] - s, v1 = a1 * p + a2 * v3, v2 = s + a2 * p + a3 * v3; p = 2 * v1 - p; s = 2 * v2 - s;
    o[i] = type === 'lp' ? v2 : type === 'bp' ? v1 * k : x[i] - k * v1 - v2;
  }
  return o;
}
const lp = (x, f, q) => filt(x, 'lp', f, q), hp = (x, f, q) => filt(x, 'hp', f, q), bp = (x, f, q) => filt(x, 'bp', f, q);

/** Ringing body: list of [Hz, seconds to 1/e, amplitude]. Starts at zero, so it never clicks. */
function ring(o, at, list, g = 1) {
  for (const [f, tau, a] of list) {
    if (f > S * .45) continue;
    const k = Math.round(at * S), n = min(o.length - k, Math.ceil(tau * 8 * S)), R = exp(-1 / (tau * S)), c = 2 * R * cos(TAU * f / S), d = R * R;
    let y1 = 0, y = a * g * sin(TAU * f / S) * R; for (let i = 1; i < n; i++) { o[k + i] += y; const z = c * y - d * y1; y1 = y; y = z; }
  }
  return o;
}
/** Many tiny cracks (grit, leaves, plates): rate per second and loudness as functions of 0..1 through dur. */
function grains(o, at, dur, rate, f0, f1, amp, r, tau = .0008) {
  let t = 0; for (;;) { t += -Math.log(1 - r() * .9999) / max(1, rate(t / dur)); if (t >= dur) return o; const f = f0 * pow(f1 / f0, r()), a = amp(t / dur) * pow(r(), 2.5) * (r() < .5 ? -1 : 1); ring(o, at + t, [[f, tau * (.4 + r() * 1.6) * pow(f0 / f, .3), a]]); }
}
/** Drum skin, or any struck thing whose pitch falls: modes [ratio, tau, amp]. */
function skin(o, at, f, drop, dropT, modes, g = 1) {
  const k = Math.round(at * S); for (const [q, tau, a] of modes) { let ph = 0; const n = min(o.length - k, Math.ceil(tau * 8 * S)); for (let i = 0; i < n; i++) { const t = i / S; ph += TAU * f * q * (1 + drop * exp(-t / dropT)) / S; o[k + i] += g * a * sin(ph) * exp(-t / tau) * min(1, t / .0012); } }
  return o;
}
/** A blow is felt through a short thump of noise. */
const thump = (o, at, f, tau, g, r) => add(o, shape(lp(noise(Math.ceil(tau * 7 * S), r), f, .8), t => min(1, t / .0008) * exp(-t / tau)), g, at);

/** Last step for a single sound: no DC, silent ends, peak at .9. */
function done(chs, fade = .02, hpf = 28) {
  let p = 0; chs = chs.map(c => hpf ? hp(c, hpf) : c);
  for (const c of chs) { const n = c.length, k = min(n, Math.ceil(fade * S)); for (let i = 0; i < k; i++) c[n - 1 - i] *= ss(i / k); for (let i = 0; i < 24; i++) c[i] *= i / 24; for (let i = 0; i < n; i++) p = max(p, abs(c[i])); }
  for (const c of chs) for (let i = 0; i < c.length; i++) c[i] *= .9 / p; return chs;
}
/** Loops cross over inside themselves: the extra tail is folded into the start with equal power. */
function loop(chs, sec, level = .16) {
  const n = Math.round(sec * S); let e = 0;
  chs = chs.map(c => { const m = c.length - n, o = c.slice(0, n); for (let i = 0; i < m; i++) { const u = i / m; o[i] = c[i] * sin(u * PI / 2) + c[n + i] * cos(u * PI / 2); } for (const v of o) e += v * v; return o; });
  e = level / Math.sqrt(e / n / chs.length); for (const c of chs) for (let i = 0; i < n; i++) c[i] *= e; return chs;
}
/** Smooth wander between 0 and 1, about f changes a second. */
function wander(r, f, sec) { const n = Math.ceil(sec * f) + 3, a = Array.from({ length: n }, r); return t => { const x = cl(t * f, 0, n - 2), i = x | 0; return mix(a[i], a[i + 1], ss(x - i)); }; }

// ---- air ----
const airLoop = (sec, r, layers) => loop([0, 1].map(() => { const L = sec + 1.5, o = buf(L); for (const [f, spread, q, a, depth, rate] of layers) { const wf = wander(r, rate, L), wa = wander(r, rate * 1.7, L); const c = t => f * pow(spread, wf(t) * 2 - 1); let x = bp(pink(o.length, r), c, q); if (q > 5) x = bp(x, c, q); add(o, shape(x, t => 1 - depth + depth * wa(t)), a); } return o; }), sec);
const leafLoop = (sec, r) => loop([0, 1].map(() => { const L = sec + 1.2, o = buf(L), w = wander(r, 2.4, L); grains(o, 0, L, u => 300 + 1500 * w(u * L), 1900, 9500, u => .25 + .75 * w(u * L), r, .0009); grains(o, 0, L, () => 22, 1200, 5000, () => 1.6, r, .0022); return add(o, shape(hp(pink(o.length, r), 2600), t => .1 + .35 * w(t)), .55); }), sec);
/** Air cut by a blade: the pitch follows the speed of the tip, loudness its third power. */
function blade(sec, peak, fLow, fTop, q, tone, r, body = .3) {
  const o = buf(sec), a = Math.log(.5) / Math.log(peak / sec), v = t => pow(max(0, sin(PI * pow(cl(t / sec), a))), 1.3), f = t => fLow + (fTop - fLow) * v(t), n = o.length, w = wander(r, 60, sec), k = 1 + r() * .25;
  add(o, shape(bp(noise(n, r), t => f(t) * k, q), t => pow(v(t), 2.4)), 2);
  add(o, shape(bp(noise(n, r), t => f(t) * 2.4, q * .7), t => pow(v(t), 3.6)), .9);
  add(o, shape(lp(pink(n, r), t => 90 + fLow * .7 * v(t)), t => pow(v(t), 1.6)), body);
  if (tone) { let ph = 0; for (let i = 0; i < n; i++) { const t = i / S; ph += TAU * f(t) * 1.12 * (1 + .03 * (w(t) - .5)) / S; o[i] += tone * sin(ph) * pow(v(t), 3) * (.3 + .7 * w(t)); } }
  return o;
}

// ---- steel ----
// free bar modes 1 : 2.76 : 5.4 : 8.93 : 13.3, each split into a close pair, because a blade is not even: that is the shimmer
const BAR = [1, 2.756, 5.404, 8.933, 13.34, 18.64];
function steel(o, at, f, tau, tilt, r, g = 1) { const m = []; BAR.forEach((q, i) => { const F = f * q * (1 + (r() - .5) * .02), T = tau / (1 + i * .55), a = pow(tilt, i) * (.7 + r() * .6); m.push([F, T, a], [F * (1.0012 + r() * .003), T * .8, a * .7]); }); return ring(o, at, m, g); }
function clang(k, r) { // parry: bright and long, its main tones are d and a, so it sits in the music
  return done([0, 1].map(c => { const o = buf(2.4), d = c * .0004; steel(o, d, 587.3 * [1, 1.335, .891, 1.189][k], .46, 1.02, r, .34); steel(o, d + .0006, 880 * [1, .944, 1.122, 1][k], .34, 1.02, r, .3);
    for (let i = 0; i < 46; i++) { const f = 1700 + 10500 * pow(r(), 1.3); ring(o, d, [[f, (.06 + .34 * r()) * pow(2600 / f, .5), .4 * r()]]); }
    add(o, shape(hp(noise(S * .03 | 0, r), 3500), t => min(1, t / .0003) * exp(-t / .004)), 1.1, d); ring(o, d, [[238, .015, .8], [410, .014, .8]]);
    steel(o, .055 + r() * .02 + d, 1480, .09, .8, r, .16); return o; }), .3);
}
function block(k, r) { // dull: a hand damps the blade, the wood of the grip answers
  const o = buf(.5); steel(o, 0, 330 + r() * 90, .035, .62, r, .8); steel(o, .001, 910 + r() * 200, .03, .8, r, .9); ring(o, 0, [[165 + r() * 25, .016, .9], [310, .014, .9]]); thump(o, 0, 2600, .008, 2.2, r);
  grains(o, .005, .09, () => 260, 1400, 4200, u => .22 * (1 - u), r, .002); return done([lp(o, 5200)], .02, 60);
}
function guardBreak(k, r) { // crack, a fall of the pitch, loose metal
  return done([0, 1].map(() => { const o = buf(1.5); skin(o, 0, 74, 1.5, .05, [[1, .12, 1.6], [1.7, .07, .8]]); thump(o, 0, 3800, .02, 3.4, r); steel(o, 0, 415, .16, .95, r, .9); steel(o, .003, 441, .14, .95, r, .8); steel(o, .006, 1190, .07, .9, r, .8);
    for (let i = 0; i < 5; i++) steel(o, .1 + i * .085 + r() * .05, 700 + r() * 900, .045, .7, r, .32 * pow(.75, i)); return o; }), .2);
}
/** Small lacquered plates on cords. */
function plates(sec, n, f, tau, r, low = 0) { const o = buf(sec); for (let i = 0; i < n; i++) { const t = pow(r(), 1.7) * sec * .55, a = pow(1 - t / sec, 2) * (.3 + r() * .7), F = f * (.7 + r() * .9); ring(o, t, [[F, tau * (.6 + r()), a], [F * 1.83, tau * .6, a * .6], [F * 3.1, tau * .35, a * .45], [F * 5.2, tau * .2, a * .25]]); } if (low) thump(o, 0, 260, .05, low, r); return o; }
const armour = (k, r) => { const o = plates(.5, 11, 1050, .018, r); thump(o, 0, 900, .014, 2.6, r); steel(o, 0, 1250 + r() * 300, .05, .7, r, .5); ring(o, 0, [[180, .017, 1], [340, .014, .9]]); return done([o], .02, 60); };
const flesh = (k, r) => { // cloth tears, then a soft dull body
  const o = buf(.42), n = o.length; add(o, shape(bp(noise(n, r), t => 3800 - 9000 * t, 1.1), t => min(1, t / .006) * exp(-t / .035) * (.55 + .45 * sign(sin(TAU * (190 + 40 * k) * t)))), 2.4); grains(o, 0, .1, u => 1100 * (1 - u), 1500, 6500, () => 1, r, .0009);
  skin(o, .012, 98 + r() * 20, .7, .03, [[1, .03, 1.2], [1.8, .02, .7]]); add(o, shape(lp(noise(n, r), t => 1300 - 2600 * t, 1.2), t => ss(t / .02) * exp(-t / .05)), 1.8, .01); return done([o]); };
const sign = v => v < 0 ? -1 : 1;
const hit = (k, r) => { const o = buf(.4); skin(o, 0, 82 + r() * 14, .9, .03, [[1, .045, 1.6], [1.6, .03, .9], [2.4, .02, .7]]); thump(o, 0, 2000, .02, 6, r); add(o, shape(bp(noise(S * .2 | 0, r), 420, 1.2), t => exp(-t / .028)), 3); add(o, plates(.25, 4, 900, .012, r), .35, .012); return done([o]); };

// ---- feet ----
function stoneStep(k, r, edge) { // heel, ball of the foot, sand under the straw sole
  const o = buf(.34), gap = .045 + r() * .025, f = 92 + r() * 26; const foot = (t, g) => { ring(o, t, [[f, .011, .9 * g], [f * 2.3, .009, .8 * g], [f * 4.1, .006, .7 * g], [780 + r() * 300, .005, .6 * g], [1500 + r() * 600, .003, .5 * g]]); thump(o, t, edge ? 3800 : 2500, .0075, 2.4 * g, r); add(o, shape(bp(noise(S * .09 | 0, r), 1150 + r() * 500, .8), u => ss(u / .003) * exp(-u / .018)), .9 * g, t); };
  foot(0, 1); foot(gap, .5 + r() * .2); if (edge) { ring(o, .004, [[1250 + r() * 500, .009, .8], [2350 + r() * 500, .006, .5]]); grains(o, .01, .05, () => 900, 2500, 7500, u => .7 * (1 - u), r); }
  grains(o, .003, .16, u => 1500 * (1 - u) + 120, 2100, 7800, u => 1.3 * pow(1 - u, 1.4), r); return done([o], .02, 70);
}
function woodStep(k, r) { // a plank on two beams: hollow, 0.1 s of ringing
  const o = buf(.5), f = 104 + r() * 34, q = [1, 2.02, 2.9, 4.35, 6.1, 8.7]; const foot = (t, g) => { ring(o, t, q.map((m, i) => [f * m * (1 + (r() - .5) * .06), .055 / (1 + i * .45), g * [1, 1.1, 1.1, .8, .6, .4][i]])); thump(o, t, 2600, .006, 2 * g, r); };
  foot(0, 1); foot(.055 + r() * .02, .45); add(o, plates(.2, 3, 420, .014, r), .18, .03); return done([o]);
}
function leafStep(k, r) { const o = buf(.44); thump(o, .004, 240, .03, 1.5, r); ring(o, 0, [[86, .03, .8]]); grains(o, 0, .15, u => 3600 * (1 - u * .7), 1500, 8800, u => 1.1 * (1 - u * .6), r, .0011); grains(o, .1, .26, u => 1500 * (1 - u), 1800, 9000, u => .7 * (1 - u), r, .0011); grains(o, 0, .25, () => 45, 1000, 3000, () => 1.4, r, .003); return done([o]); }
const earthStep = (k, r) => { const o = buf(.3); ring(o, 0, [[82 + r() * 14, .014, 1], [190, .01, .8]]); thump(o, 0, 900, .016, 2.4, r); thump(o, .06, 700, .014, 1.3, r); grains(o, .005, .14, u => 900 * (1 - u), 1100, 5000, () => .8, r, .0012); return done([o], .02, 60); };
function creak(k, r) { const sec = .5 + r() * .35, o = buf(sec + .1), f = 34 + r() * 22; let t = .01, m = [310 + r() * 90, 660 + r() * 160, 1330 + r() * 300, 2300]; while (t < sec) { const u = t / sec, a = sin(PI * u) * (.5 + r() * .5); ring(o, t, m.map((v, i) => [v * (1 + .08 * u), .009 / (1 + i * .3), a * [1, .8, .5, .3][i]])); t += 1 / (f * (1 + 1.1 * sin(PI * u * .9))) * (.85 + r() * .3); } return done([o]); }
function giant(k, r) { return done([0, 1].map(() => { const o = buf(1.1); skin(o, 0, 52 + k * 2, .8, .045, [[1, .13, 2.2], [1.55, .09, 1.1], [2.3, .05, .8]]); thump(o, 0, 520, .045, 7, r); add(o, shape(bp(noise(S * .4 | 0, r), 300, 1), t => exp(-t / .055)), 3.5); thump(o, 0, 2600, .014, 5, r); thump(o, .07, 900, .03, 3, r); grains(o, .02, .5, u => 520 * (1 - u), 900, 5200, u => 2.4 * pow(1 - u, 1.5), r, .0022); return o; }), .1); }
const landing = (k, r) => { const o = buf(.7); skin(o, 0, 56, .9, .04, [[1, .075, 1.9], [1.7, .045, 1]]); thump(o, 0, 1100, .024, 3, r); thump(o, .05, 2200, .014, 1.6, r); grains(o, .01, .32, u => 1100 * (1 - u), 1700, 7000, u => 1.1 * (1 - u), r); return done([o]); };

// ---- voices ----
const VOW = { a: [760, 1250, 2550, 3500], o: [480, 860, 2450, 3300], e: [520, 1720, 2500, 3500], u: [330, 760, 2250, 3200], m: [260, 1050, 2150, 3000] };
/** Throat and mouth. pitch(u), env(u); rough = uneven cycles, breath = air beside the tone, size = length of the head. */
function voice(sec, pitch, v0, v1, env, { rough = .1, breath = .25, size = 1, drive = 1 }, r) {
  const n = Math.ceil(sec * S), x = new Float32Array(n), A = VOW[v0], B = VOW[v1]; let p = 0, a = 1, j = 1, cyc = 0, last = 0;
  for (let i = 0; i < n; i++) { p += pitch(i / n) * j / S; if (p >= 1) { p -= 1; cyc++; j = 1 + (r() - .5) * rough * .3; a = 1 - rough * (r() * .5 + (cyc % 3 ? 0 : .45)); } const g = p < .55 ? .5 - .5 * cos(PI * p / .55) : p < .72 ? cos(PI / 2 * (p - .55) / .17) : 0; x[i] = (g * a - last) * 14 + (r() * 2 - 1) * breath * (.35 + g); last = g * a; }
  const o = new Float32Array(n); A.forEach((f, i) => add(o, bp(x, t => mix(f, B[i], ss(t / sec)) / size, [6, 8, 9, 9][i]), [1, .75, .38, .22][i])); add(o, lp(x, 260 / size), .22);
  shape(o, t => env(t / sec)); return drive > 1 ? map(o, v => tanh(v * drive)) : o;
}
const puff = u => ss(u / .07) * pow(1 - u, 1.5), hold = (a, b) => u => ss(u / a) * ss((1 - u) / b);
const grunt = (k, r) => done([voice(.26 + .05 * k, u => 138 + 26 * k % 40 - 46 * u + 24 * sin(PI * u), 'aeou'[k % 4], 'm', puff, { rough: .25, breath: .5 }, r)]);
const hurtV = (k, r) => done([voice(.42, u => 178 - 70 * u + 8 * k, 'eao'[k], 'u', puff, { rough: .4, breath: .55, drive: 1.6 }, r)]);
const dieV = (k, r) => { const o = buf(1.35); add(o, voice(.8, u => 158 - 78 * u - 6 * k, 'aoe'[k], 'o', u => ss(u / .05) * pow(1 - u, 1.1), { rough: .6, breath: .6, drive: 1.5 }, r)); add(o, shape(bp(noise(S * .6 | 0, r), t => 1150 - 700 * t, 1.3), t => ss(t / .15) * ss((.6 - t) / .4)), .25, .72); return done([o]); };
function roar(k, r) { // two throats, the lower one breaks into thirds of its pitch; the chest below
  return done([0, 1].map(c => { const sec = 2.7, o = buf(sec + .2), e = hold(.12, .5), w = wander(r, 7, sec);
    add(o, voice(sec, u => 74 + 40 * sin(PI * pow(u, .6)) + 7 * w(u * sec), 'o', 'a', e, { rough: 1, breath: 1.1, size: 1.35, drive: 2.6 }, r)); add(o, voice(sec, u => 111 + 66 * sin(PI * pow(u, .55)), 'u', 'a', e, { rough: 1, breath: .7, size: 1.2, drive: 2.2 }, r), .5, .006 * c);
    add(o, shape(lp(noise(o.length, r), 95, 1.4), t => e(cl(t / sec)) * (.6 + .4 * sin(TAU * 27 * t))), 1.7); return lp(o, 6500); }), .2);
}
const breathBig = (k, r) => done([voice(1.1, () => 58, 'o', 'u', hold(.35, .5), { rough: 1, breath: 2.4, size: 1.4 }, r)]);

// ---- things ----
/** Temple bell: the hum note, beats of about one a second, a very slow end. */
function bell(k, r) { const o = buf(9.5); ring(o, 0, [[98, 3.4, 1.2], [98.7, 3.2, .8], [196.8, 2.1, .7], [235.5, 1.7, .75], [236.4, 1.6, .4], [297, 1, .42], [392, .8, .35], [523, .5, .25], [741, .3, .18], [1010, .16, .13]]); thump(o, 0, 380, .03, .7, r); return done([o], 2.5); }
/** Big gong of the boss: energy climbs into the high part after the blow. */
function gong(k, r) { return done([0, 1].map(() => { const o = buf(6), n = 150; for (let i = 0; i < n; i++) { const f = 62 * pow(105, i / n) * (1 + r() * .03), t = 2.2 * pow(62 / f, .32) + .12, a = .5 * pow(62 / f, .33) * (.4 + r()), at = min(.35, pow(f / 1500, 1.4) * .2); const m = min(o.length, t * 5 * S | 0), A = (.004 + at) * S, R = exp(-1 / (t * S)), c2 = 2 * cos(TAU * f / S); let s1 = 0, s0 = -sin(TAU * f / S), e = a; for (let j = 0; j < m; j++) { o[j] += s1 * e * (j < A ? ss(j / A) : 1); e *= R; const z = c2 * s1 - s0; s0 = s1; s1 = z; } } add(o, shape(bp(noise(o.length, r), 2700, .8), t => ss(t / .3) * exp(-t / .7)), .5); thump(o, 0, 240, .06, 1.6, r); return o; }), 1.5); }
function gate(k, r) { return done([0, 1].map(() => { const o = buf(3.2); for (let i = 0; i < 4; i++) add(o, lp(creak(i, r)[0], 1500), .3 + .1 * i, .1 + i * .42 + r() * .1); add(o, shape(lp(pink(S * 2.1 | 0, r), 170), t => ss(t / .4) * ss((2.1 - t) / .3)), 1.3); skin(o, 2.02, 49, .5, .05, [[1, .3, 2.4], [1.63, .18, 1.2], [2.6, .1, .8]]); thump(o, 2.02, 900, .03, 1.6, r); steel(o, 2.05, 205, .2, .6, r, .5); steel(o, 2.14, 620, .08, .6, r, .22); return o; }), .3); }
const shoot = (k, r) => { const o = buf(.42); steel(o, 0, 1900 + 160 * k, .07, .7, r, .35); add(o, shape(bp(noise(o.length, r), t => 4200 - 4500 * t, 2.2), t => ss(t / .015) * exp(-t / .1) * (.35 + .65 * pow(sin(PI * 46 * t), 2))), 2.2); return done([o]); };
const drink = (k, r) => { const o = buf(1.05); ring(o, 0, [[620, .012, 1.3], [1240, .007, .6]]); for (let i = 0; i < 3; i++) { const t0 = .22 + i * .27, b = buf(.13); let ph = 0; for (let j = 0; j < b.length; j++) { const u = j / b.length; ph += TAU * (230 + 330 * u * u + 30 * i) / S; b[j] = sin(ph) * sin(PI * u) * .8; } add(o, b, 1, t0); add(o, shape(lp(noise(b.length, r), 900), t => sin(PI * cl(t / .13))), .5, t0 + .03); } return done([o]); };
const tick = (k, r) => { const o = buf(.16), f = [1180, 880, 660][k]; ring(o, 0, [[f, .016, 1], [f * 2.71, .007, .4], [f * .5, .02, .4]]); thump(o, 0, 3000, .002, .5, r); return done([o]); };
const heart = (k, r) => { const o = buf(.6); skin(o, 0, 46, .5, .03, [[1, .06, 1.5], [2, .03, .4]]); skin(o, .19, 52, .4, .03, [[1, .05, 1], [2, .025, .3]]); return done([lp(o, 260)]); };
function chirps(list) { const L = list.reduce((m, c) => max(m, c[0] + c[1]), 0) + .05, o = buf(L); for (const [at, d, f0, f1, a, trill = 0] of list) { let ph = 0; const k = at * S | 0, n = d * S | 0; for (let i = 0; i < n; i++) { const u = i / n; ph += TAU * (mix(f0, f1, u) + trill * sin(TAU * 26 * i / S)) / S; o[k + i] += a * (sin(ph) + .12 * sin(2 * ph)) * pow(sin(PI * u), .7); } } return o; }
function bird(k, r) {
  if (k === 0) { const l = [[0, .75, 2500, 3150, .9]]; for (let i = 0; i < 9; i++) l.push([.8 + i * .13, .12, 2900 - 85 * i, 2350 - 85 * i, .8 - .06 * i]); return done([chirps(l)]); } // black kite: rise, then a falling trill
  if (k === 1) { const l = []; for (let i = 0; i < 4; i++) l.push([i * .34, .1, 4700, 3600, .8], [i * .34 + .13, .14, 3400, 4300, 1]); return done([chirps(l)]); } // tit, two notes
  if (k === 2) { const l = []; let t = 0; for (let i = 0; i < 7; i++) { const f = 2300 + r() * 1500; l.push([t, .07 + r() * .09, f, f * (.75 + r() * .5), .5 + r() * .5, 120]); t += .13 + r() * .16; } return done([chirps(l)]); } // bulbul
  if (k === 3) return done([chirps(Array.from({ length: 12 }, (_, i) => [i * .058, .04, 5600, 4500, .4 + .05 * i]))]);
  const o = buf(1.5); for (let i = 0; i < 3; i++) add(o, voice(.3, u => 505 - 90 * u, 'a', 'o', hold(.12, .4), { rough: .9, breath: .7, size: .72, drive: 2 }, r), 1 - .15 * i, i * .47); return done([lp(o, 3800)]); // crow, far away
}

// ---- instruments, tuned to d ----
export const KOTO = [-12, -7, -5, -4, 0, 1, 5, 7, 8, 12, 13]; // half tones from d4: d g a bes d es g a bes d es
const D4 = 293.665;
function string(f, sec, bright, pick, r, buzz = 0) { // plucked string: a delay line that loses its high part first
  const P = S / f, b = mix(.5, .12, bright), N = Math.floor(P - b - .3), fr = P - b - N, c = (1 - fr) / (1 + fr), o = buf(sec), d = new Float32Array(N), g = pow(.001, 1 / (f * sec * 1.05));
  let e = lp(noise(N, r), min(9000, f * mix(7, 16, bright)), .6), m = 0; for (let i = 0; i < N; i++) { d[i] = e[i] - e[(i + (N * pick | 0)) % N]; m += d[i] / N; } for (let i = 0; i < N; i++) d[i] -= m;
  let z = 0, ax = 0, ay = 0; for (let i = 0, j = 0; i < o.length; i++) { const x = d[j]; o[i] = x; let y = g * ((1 - b) * x + b * z); z = x; const ap = c * y + ax - c * ay; ax = y; ay = ap; d[j] = buzz && ap > buzz ? buzz + (ap - buzz) * .3 : ap; j = j + 1 === N ? 0 : j + 1; } return o;
}
function koto(k, r) { const f = D4 * pow(2, KOTO[k] / 12), x = string(f, f < 200 ? 3.6 : 2.8, .62, .11, r), o = buf(3.6); add(o, x); add(o, bp(x, 210, 2), .7); add(o, bp(x, 470, 2.5), .5); ring(o, 0, [[2600, .003, .5], [1400, .004, .4]], .6); shape(o, t => min(1, t / .0015)); return done([o], .8); }
const BASS = [-24, -23, -19, -17, -16]; // d2 es g a bes
function biwa(k, r) { const f = D4 * pow(2, BASS[k] / 12), x = string(f, 2.2, .85, .07, r, .22), o = buf(2.2); add(o, x); add(o, bp(x, 160, 1.5), 1); add(o, bp(x, 620, 2), .5); thump(o, 0, 2600, .006, .8, r); return done([o], .5); }
const MEM = [[1, .55, 1.6], [1.593, .3, .75], [2.136, .2, .5], [2.296, .17, .35], [2.917, .11, .25], [3.6, .07, .2]];
const odaiko = (k, r) => done([0, 1].map(() => { const o = buf(2.2); skin(o, 0, 54 + k, .34, .06, MEM.map(([q, t, a]) => [q * (1 + (r() - .5) * .01), t * .72, a * (q > 1 ? 1.4 : 1)])); ring(o, 0, [[118, .13, .9], [212, .07, .6]]); thump(o, 0, 1100 + 300 * k, .016, 5.5, r); return map(o, v => tanh(v * .8)); }), .5);
const chu = (k, r) => { const o = buf(.9); skin(o, 0, 104 + 2 * k, .3, .03, MEM.map(([q, t, a]) => [q, t * .42, a])); thump(o, 0, 2600, .01, 4.5, r); ring(o, 0, [[330, .035, .9], [510, .02, .5]]); return done([map(o, v => tanh(v))], .2); };
const shime = (k, r) => { const o = buf(.3); skin(o, 0, 415 + 6 * k, .12, .01, [[1, .028, 1], [1.59, .022, .9], [2.3, .02, .6], [3.4, .012, .4]]); thump(o, 0, 6000, .003, 1.3, r); add(o, shape(bp(noise(o.length, r), 3600, .9), t => exp(-t / .022) * min(1, t / .001)), .5); return done([o]); };
const rim = (k, r) => { const o = buf(.2); ring(o, 0, [[840 + 60 * k, .016, 1], [1720, .011, .8], [2900, .006, .5]]); thump(o, 0, 4500, .002, .8, r); return done([o]); };
const clap = (k, r) => { const o = buf(.5); ring(o, 0, [[1050, .05, 1], [2140, .035, .7], [3300, .02, .4], [4900, .01, .25]]); thump(o, 0, 5000, .002, .9, r); return done([o]); }; // hardwood clappers

/** Long flute with the breath in it. notes: [half tones from d4 or null, seconds, bend 0..1]. One buffer is one phrase. */
const PHRASES = [
  [[7, 2.6, 1], [8, .5], [7, 1.7], [5, 1.1], [1, .6], [0, 3.2, 1]], [[12, 2.3, 1], [13, .4], [12, 1.2], [8, .7], [7, 3, 1]], [[0, 1.6, 1], [1, .5], [5, 1.4], [7, 3.1, 1]],
  [[7, .9], [8, .8], [12, 3.4, 1], [null, .5], [8, .5], [7, 2.5, 1]], [[5, 1.1, 1], [7, .4], [5, .7], [1, 1.3], [0, 3.6, 1]], [[12, .9], [13, .6], [17, 2.5, 1], [13, .8], [12, 3, 1]], [[7, 5.2, 1]], [[8, 1.4, 1], [7, .5], [5, 2.1], [null, .5], [1, .4], [0, 3, 1]],
];
function flute(k, r) {
  const P = PHRASES[k], L = P.reduce((a, n) => a + n[1], 0) + .5, o = buf(L), n = o.length, F = new Float32Array(n), A = new Float32Array(n), air = new Float32Array(n);
  let t0 = 0, f = D4 * pow(2, P[0][0] / 12), a = 0, ph = 0, vib = 0; const w = wander(r, 3, L);
  P.forEach(([st, d, bend], ni) => { const i0 = t0 * S | 0, i1 = min(n, (t0 + d) * S | 0), first = !ni || P[ni - 1][0] === null, last = ni === P.length - 1 || P[ni + 1][0] === null, T = st === null ? f : D4 * pow(2, st / 12);
    for (let i = i0; i < i1; i++) { const t = (i - i0) / S, u = t / d; const goal = T * (1 - (bend ? .045 * exp(-t / .13) : 0) - (last ? .022 * ss((u - .82) / .18) : 0)); f += (goal - f) * (1 - exp(-1 / (.022 * S)));
      const on = st === null ? 0 : (1 - (first ? 0 : .45) * exp(-t / .05)) * (.62 + .38 * sin(PI * min(1, u * 1.15))) * (last ? ss((1 - u) / .34) : 1); a += (on - a) * (1 - exp(-1 / ((first && t < .3 ? .075 : .04) * S))); const depth = ss((t - .7) / 1.4); vib += TAU * (4.2 + 1.2 * u) / S; F[i] = f * (1 + .016 * depth * sin(vib) + .003 * (w(i / S) - .5)); A[i] = a * (1 + .22 * depth * sin(vib + .6)); air[i] = exp(-t / .07) * (st === null ? 0 : first ? 1 : .3) * ss(t / .012); }
    t0 += d; });
  const ho = [1, .34, .2, .075, .045, .02], nz = noise(n, r), at = i => F[i] || f; for (let i = 0; i < n; i++) { ph += TAU * at(i) / S; const br = A[i], k1 = pow(br, .55), c2 = 2 * cos(ph); let g = br, s1 = sin(ph), s0 = 0; for (let h = 0; h < 6; h++) { o[i] += ho[h] * g * s1; g *= k1; const z = c2 * s1 - s0; s0 = s1; s1 = z; } }
  const F1 = t => at(min(n - 1, t * S | 0)), b1 = bp(nz, F1, 7), b2 = bp(nz, t => 2 * F1(t), 6), b3 = bp(nz, 2700, .7); for (let i = 0; i < n; i++) o[i] += (b1[i] * 1.5 + b2[i] * .8) * (.55 * A[i] + 1.3 * air[i]) + b3[i] * (.13 * A[i] + .45 * air[i]); return done([o], .3);
}
function conch(k, r) { const sec = 4.2, o = buf(sec + .2); let ph = 0, a = 0; const w = wander(r, 6, sec + 1); for (let i = 0; i < o.length; i++) { const t = i / S, f = mix(110, 146.8, ss((t - .55) / .22)) * (1 - .05 * exp(-t / .1)) * (1 + .008 * (w(t) - .5) + .006 * sin(TAU * 4.6 * t) * ss((t - 1.4) / 1)); a = ss(t / .25) * ss((sec - t) / 1.1) * (.72 + .28 * ss((t - .7) / 1.2)) * (1 + .07 * (w(t * 1.3) - .5)); ph += TAU * f / S; for (let h = 1; h < 14; h++) o[i] += pow(a, 1 + h * .22) * exp(-pow((h - 2.2) / 4, 2)) / (1 + h * .2) * sin(ph * h + h * h * .3); } add(o, shape(bp(noise(o.length, r), 900, .8), t => ss(t / .1) * ss((sec - t) / 1)), .12); return done([o], .3); }
function drone(sec, r) { return loop([0, 1].map(c => { const L = sec + 2, o = buf(L); for (const [f, a] of [[36.7, .5], [73.4, 1], [73.9, .8], [110.1, .55], [146.5, .3], [155.7, .1]]) { const F = f * (1 + (c - .5) * .003), w = wander(r, .7, L); let ph = r() * TAU, k1 = 1; for (let i = 0; i < o.length; i++) { ph += TAU * F / S; if (!(i & 63)) k1 = exp(-.55 + .3 * w(i / S)); const c2 = 2 * cos(ph); let v = 0, s1 = sin(ph), s0 = 0, g = k1; for (let h = 1; h < 9; h++) { v += s1 * g / h; g *= k1; const z = c2 * s1 - s0; s0 = s1; s1 = z; } o[i] += a * v; } } add(o, bp(pink(o.length, r), 240, 1.5), .5); return lp(o, 900); }), sec); }

// ---- rooms: noise that dies away band by band, energy 1, so a send of 1 is as loud as the dry sound ----
function room(sec, rt, taps, build, r) { // rt: seconds to -60 dB at 125 250 500 1k 2k 4k 8k
  const chs = [0, 1].map(c => { const o = buf(sec), n = noise(o.length, r); rt.forEach((T, i) => add(o, shape(bp(n, 125 << i, 1.3), t => exp(-6.91 * t / T) * ss(t / build)), 1)); for (const [t, a, wide, f] of taps) { const w = max(.002, wide), x = noise(Math.ceil(w * S), r); add(o, shape(lp(x, f), s => pow(sin(PI * s / w), 2)), a, t * (1 + (c ? .035 : -.02))); } return o; });
  let e = 0; for (const c of chs) { const n = c.length, k = n * .15 | 0; for (let i = 0; i < k; i++) c[n - 1 - i] *= i / k; for (const v of c) e += v * v; } e = 1 / Math.sqrt(e / 2); for (const c of chs) for (let i = 0; i < c.length; i++) c[i] *= e; return chs;
}
export const BANK = [
  ['tick', 3, tick],
  ['rmGate', 1, (k, r) => room(.682, [1, 1.05, .95, .85, .7, .5, .32], [[.006, 2.4, .002, 9000], [.011, 2, .002, 8000], [.017, 1.5, .003, 7000], [.026, 1.2, .004, 6000], [.037, .9, .005, 5000]], .004, r)],
  ['rmCourt', 1, (k, r) => room(1.365, [1.4, 1.4, 1.3, 1.15, .95, .7, .4], [[.021, 2.2, .003, 7000], [.038, 2, .004, 6000], [.047, 1.6, .005, 6000], [.071, 1.5, .007, 5000], [.098, 1.1, .01, 4000], [.34, .6, .08, 2000], [.61, .4, .12, 1500]], .03, r)],
  ['rmOpen', 1, (k, r) => room(1.365, [2.1, 2.4, 2.3, 2, 1.5, .8, .4], [[.19, 1.2, .05, 2600], [.34, 1.5, .08, 2000], [.61, 1.1, .12, 1500], [.98, .75, .17, 1100]], .12, r)],
  ['wind', 1, (k, r) => airLoop(11.3, r, [[150, 1.7, .9, 1, .6, .5], [420, 1.6, 1.3, .55, .8, .7], [950, 1.5, 2.2, .22, .95, .9]])], ['ear', 1, (k, r) => airLoop(7.7, r, [[260, 1.4, .6, 1, .35, 2.2], [900, 1.3, .7, .6, .4, 3.1], [2600, 1.2, .8, .3, .5, 4]])],
  ['stone', 7, (k, r) => stoneStep(k, r, false)], ['stair', 7, (k, r) => stoneStep(k, r, true)], ['wood', 6, woodStep], ['leaf', 6, leafStep], ['earth', 4, earthStep],
  ['leaves', 1, (k, r) => leafLoop(9.1, r)], ['cloth', 1, (k, r) => airLoop(5.3, r, [[700, 1.3, .8, 1, .85, 5], [2300, 1.3, .9, .7, .9, 7]])], ['howl', 1, (k, r) => airLoop(8.3, r, [[196, 1.12, 11, 1, .7, .5], [294, 1.1, 13, .7, .85, .6], [120, 1.2, 2, .2, .5, .5]])],
  ['swing', 5, (k, r) => done([blade(.3, .085, 330, 1250 + 130 * k, 2.6, .16, r)])], ['swingBig', 4, (k, r) => done([blade(.46, .13, 210, 760 + 60 * k, 2.2, .1, r)])], ['swingBoss', 4, (k, r) => done([blade(.72, .19, 130, 520 + 40 * k, 1.6, .06, r, .9)])], ['thrust', 3, (k, r) => done([blade(.24, .07, 700, 2300 + 200 * k, 1.8, .08, r)])], ['puff', 4, (k, r) => done([blade(.34, .09, 170, 520 + 60 * k, .9, 0, r)])],
  ['clang', 4, clang], ['block', 5, block], ['break', 2, guardBreak], ['armour', 5, armour], ['flesh', 5, flesh], ['hit', 4, hit], ['rattle', 5, (k, r) => done([plates(.32, 9, 1500, .011, r)])], ['rattleBig', 4, (k, r) => done([plates(.6, 15, 620, .026, r, .8)])],
  ['land', 3, landing], ['giant', 4, giant], ['creak', 4, creak], ['grunt', 5, grunt], ['hurt', 3, hurtV], ['die', 3, dieV], ['drink', 1, drink], ['heart', 1, heart], ['shoot', 3, shoot], ['gate', 1, gate],
  ['odaiko', 3, odaiko], ['chu', 4, chu], ['shime', 4, shime], ['rim', 2, rim], ['clap', 1, clap], ['biwa', BASS.length, biwa], ['koto', KOTO.length, koto],
  ['bird', 5, bird], ['bell', 1, bell], ['flute', PHRASES.length, flute], ['roar', 2, roar], ['breath', 2, breathBig], ['gong', 1, gong], ['conch', 1, conch], ['drone', 1, (k, r) => drone(9.7, r)],
];
/** One sound of the bank at a sample rate. The same take is always the same sound. */
export function make(i, k, rate) { S = rate; let h = 7; for (const c of BANK[i][0]) h = h * 31 + c.charCodeAt(0) | 0; return BANK[i][2](k, rng(h + k * 977)); }

// for the games, which mix their own sounds from the same tools (S is the sample rate of the running job)
export const at = (rate, name, k, f) => { S = rate; let h = 7; for (const c of name) h = h * 31 + c.charCodeAt(0) | 0; return f(k, rng(h + k * 977)); };
export const pickBank = (...names) => names.map(n => BANK.find(b => b[0] === n));
export { S, buf, mix, cl, ss, noise, pink, add, shape, map, lp, hp, bp, ring, grains, skin, thump, done, loop, wander, airLoop, blade, string, room, voice, hold, TAU };
