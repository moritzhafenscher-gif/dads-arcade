// Instruments and small signals that several games share, all computed. take('kick', 'pizz', ...) -> entries for a BANK. Notes sound at 440 or 220 Hz; the sequencer changes their speed.
import { S, buf, mix, cl, noise, pink, add, shape, map, lp, hp, bp, ring, grains, thump, done, skin, string, wander, TAU } from './sound-dsp.js';
const { sin, exp, min, PI, pow, tanh, ceil } = Math;
/** A tone whose pitch f(t) and loudness a(t) are free; w = its wave by phase. */
export const sweep = (L, f, a, w = p => (p % 1) * 2 - 1) => { const o = buf(L); let p = 0; for (let i = 0; i < o.length; i++) { const t = i / S; p += f(t) / S; o[i] = w(p) * a(t); } return o; }, sq = p => p % 1 < .5 ? 1 : -1, si = p => sin(TAU * p), fade = (L, a = .03, b = .1) => t => min(1, t / a) * cl((L - t) / b);
export const chime = (notes, base, gap, tau = .3, bright = .25) => { const o = buf(notes.length * gap + tau * 5); notes.forEach((n, i) => ring(o, i * gap, [[base * pow(2, n / 12), tau, .6], [2 * base * pow(2, n / 12), tau * .55, bright], [4.1 * base * pow(2, n / 12), tau * .2, bright * .4]], .7)); return done([o]); };
const B = {
  kick: [2, (k, r) => { const o = buf(.5); add(o, sweep(.45, t => 46 + 130 * exp(-t / .028), t => exp(-t / .13), si), 1.3); thump(o, 0, 1800, .003, .5, r); return done([map(o, v => tanh(v * 1.5))]); }],
  snare: [2, (k, r) => { const o = buf(.5), n = ceil(.4 * S); add(o, shape(bp(noise(n, r), 2300, .5), t => exp(-t / .09)), 1); skin(o, 0, 185, .5, .02, [[1, .07, .8], [1.6, .04, .4]], .6); return done([o]); }],
  brush: [4, (k, r) => done([shape(bp(noise(ceil(.22 * S), r), 3400 + 300 * k, .5), t => min(1, t / .025) * exp(-t / .05))])],
  hat: [3, (k, r) => done([shape(hp(noise(ceil(.09 * S), r), 7500), t => exp(-t / .018))])],
  shaker: [4, (k, r) => done([shape(bp(noise(ceil(.1 * S), r), 6200, .8), t => min(1, t / .018) * exp(-t / .02))])],
  block: [3, (k, r) => { const o = buf(.25); ring(o, 0, [[820 + 130 * k, .03, .9], [2100 + 200 * k, .014, .4]], 1); return done([o]); }],
  pizz: [2, (k, r) => { const x = string(110, 1.0, .35, .3, r), o = buf(1); add(o, x); add(o, sweep(.5, () => 110, t => min(1, t / .004) * exp(-t / .12), si), .6); return done([o]); }],
  bassS: [1, () => { const L = .5; return done([map(lp(sweep(L, () => 55, t => min(1, t / .004) * exp(-t / .22)), t => 160 + 1900 * exp(-t / .07), 2.2), v => tanh(v * 1.8))]); }],
  marimba: [2, (k, r) => { const o = buf(1.1); ring(o, 0, [[440, .16, .9], [440 * 3.93, .05, .3], [440 * 9.5, .015, .15]], 1); thump(o, 0, 900, .003, .25, r); return done([o]); }],
  celesta: [1, () => { const o = buf(1.6); ring(o, 0, [[880, .34, .8], [1766, .16, .25], [3530, .08, .12], [5290, .04, .06]], 1); return done([o]); }],
  reed: [1, () => { const L = .9; return done([lp(sweep(L, t => 440 * (1 + .004 * sin(TAU * 5.2 * t) * min(1, t * 3)), t => min(1, t / .03) * cl((L - t) / .5), p => si(p) + .42 * si(p * 3) + .2 * si(p * 5) + .05 * si(p * 2)), 2600, .6)]); }],
  brass: [1, () => { const L = 1.1; return done([lp(add(sweep(L, t => 220 * (1 + .003 * sin(TAU * 5 * t)), t => min(1, t / .05) * cl((L - t) / .5)), sweep(L, () => 220.9, t => min(1, t / .07) * cl((L - t) / .5)), .8), t => 500 + 1900 * min(1, t / .09) * exp(-t / .5), .8)]); }],
  pluck: [1, () => { const L = .9; return done([lp(add(sweep(L, () => 440, t => min(1, t / .003) * exp(-t / .2)), sweep(L, () => 443.1, t => min(1, t / .003) * exp(-t / .2), sq), .5), t => 500 + 4200 * exp(-t / .09), 1.6)]); }],
  pad: [1, () => { const L = 4.4; return done([0, 1].map(j => lp([1, 1.003, .5, 1.498].reduce((o, m, i) => add(o, sweep(L, t => 220 * m * (1 + .0016 * sin(TAU * (.3 + .1 * i + j * .07) * t)), t => fade(L, .9, 1.6)(t) * .3)), buf(L)), t => 420 + 500 * sin(PI * t / L), .8))); }],
  lead: [1, () => { const L = 1.2; return done([bp(sweep(L, t => 440 * (1 + .006 * sin(TAU * 5.4 * t) * min(1, t * 3)), t => min(1, t / .02) * cl((L - t) / .6)), t => 900 + 900 * exp(-t / .2), .7)]); }],
  tom: [3, (k, r) => { const o = buf(.7); skin(o, 0, 88 + 24 * k, .5, .04, [[1, .17, 1.2], [1.6, .07, .4]], 1); thump(o, 0, 1100, .004, .6, r); return done([o]); }],
  win: [1, () => chime([0, 4, 7, 12, 16, 19, 24], 294, .14, .6)], life: [1, () => chime([0, 7, 12, 16, 19, 24], 440, .08)], gem: [1, () => chime([0, 7], 1318, .07, .24)], pop: [3, k => done([sweep(.16, t => 320 + 900 * (t / .16) ** 1.5 + 90 * k, t => min(1, t / .004) * exp(-t / .05), si)])],
  blast: [3, (k, r) => { const L = 1.4, o = buf(L), n = ceil(L * S * .95); add(o, shape(lp(noise(n, r), t => 140 + 5200 * exp(-t / .1)), t => min(1, t / .002) * exp(-t / .27)), 1.6); add(o, sweep(L * .9, t => 34 + 130 * exp(-t / .09), t => exp(-t / .25), si), 1.5); grains(o, .04, L * .5, u => 130 * (1 - u), 700, 4200, u => .8 * (1 - u), r, .003); return done([map(o, v => tanh(v * 1.5))]); }],
  boom: [2, (k, r) => { const L = 3, o = buf(L), n = ceil(L * S * .95); add(o, shape(lp(noise(n, r), t => 110 + 4200 * exp(-t / .25)), t => min(1, t / .002) * exp(-t / .75)), 1.6); add(o, sweep(L * .9, t => 30 + 90 * exp(-t / .12), t => exp(-t / .7), si), 1.5); grains(o, .04, L * .6, u => 120 * (1 - u), 500, 3600, u => .8 * (1 - u), r, .003); return done([map(o, v => tanh(v * 1.6))]); }],
  whoosh: [3, (k, r) => { const L = .5, n = ceil(L * S); return done([shape(bp(noise(n, r), t => 300 + (1500 + 200 * k) * sin(PI * t / L), 1.1), t => sin(PI * t / L) ** 2)]); }],
  splash: [3, (k, r) => { const o = buf(1.1); add(o, shape(bp(noise(ceil(.8 * S), r), t => 900 + 2600 * exp(-t / .08), .6), t => min(1, t / .006) * exp(-t / .16)), 1.2); grains(o, .05, .8, u => 90 * (1 - u), 500, 2400, u => .9 * (1 - u), r, .006); thump(o, 0, 240, .03, 1.2, r); return done([o]); }],
  alarm: [1, () => done([sweep(.5, t => t < .25 ? 740 : 590, fade(.5, .01, .04), p => si(p + .3 * si(p * 2)))])], sad: [1, () => chime([12, 8, 7, 3, 0], 220, .24, .5)],
};
export const take = (...names) => names.map(n => { if (!B[n]) throw new Error('band: ' + n); return [n, ...B[n]]; });
