// Sounds of Garden Crawler, all computed: a seed blower, a soft fat caterpillar, a bee, wood and leaves.
import { S, buf, noise, pink, add, shape, map, lp, hp, bp, ring, grains, thump, done, loop, wander, pickBank, TAU } from '../shared/sound-dsp.js';
import { take, sweep, si, sq, fade, chime } from '../shared/band.js';
const { sin, exp, min, PI, pow, tanh, ceil } = Math;
const puff = (k, r) => { const o = buf(.25); add(o, shape(bp(noise(ceil(.2 * S), r), t => 900 + 2600 * exp(-t / .02) + 90 * k, 1.1), t => min(1, t / .003) * exp(-t / .035)), 1.2); add(o, sweep(.16, t => 180 + 420 * exp(-t / .02) + 15 * k, t => exp(-t / .03), si), .8); return done([o]); };
const pop = (k, r) => { const o = buf(.5); add(o, sweep(.2, t => 190 + 520 * exp(-t / .03) + 30 * k, t => exp(-t / .05), p => si(p + .5 * si(p * .5))), 1); add(o, shape(lp(noise(ceil(.35 * S), r), t => 500 + 3800 * exp(-t / .05)), t => exp(-t / .07)), .8); grains(o, .02, .3, u => 120 * (1 - u), 500, 2400, u => .5 * (1 - u), r, .006); return done([map(o, v => tanh(v * 1.3))]); };
const squeal = (k, r) => done([sweep(.28, t => (980 + 90 * k) * (1 + .5 * sin(PI * t / .28)) + 40 * sin(TAU * 31 * t), t => fade(.28, .01, .12)(t) * .8, p => si(p + .5 * si(p * 2)))]);
const hurt = (k, r) => { const o = buf(.2); thump(o, 0, 420 + 60 * k, .02, 1.6, r); add(o, sweep(.12, t => 700 + 120 * k - 1800 * t, t => exp(-t / .03), si), .5); return done([o]); };
const leaf = (k, r) => { const o = buf(.45); thump(o, 0, 520 + 80 * k, .012, 1, r); grains(o, .003, .3, u => 420 * (1 - u) ** 2, 1600, 8000, u => .8 * (1 - u), r, .002); return done([o]); };
const nut = (k, r) => { const o = buf(.3); thump(o, 0, 820 + 90 * k, .012, 1.3, r); ring(o, 0, [[1650 + 130 * k, .03, .6], [2700, .016, .3]], 1); return done([o]); };
const sprout = (k, r) => done([sweep(.22, t => 300 + 900 * t / .22 + 60 * k, t => fade(.22, .02, .1)(t) * .6, si)]);
const step = (k, r) => { const o = buf(.14); thump(o, 0, 300 + 40 * k, .014, .9, r); grains(o, .004, .08, () => 380, 1200, 5200, u => .35 * (1 - u), r, .002); return done([o]); };
const buzz = (k, r) => loop([0, 1].map(j => { const L = 2, w = wander(r, 9, L), x = sweep(L - .01, t => 196 + 16 * w(t) + j, t => .8 + .2 * sin(TAU * 11 * t), p => tanh(2.4 * si(p)) + .4 * si(p * 3)); return bp(x, 520, .5); }), 1.4);
const crawl = (k, r) => loop([0, 1].map(() => { const L = 3, o = buf(L); grains(o, 0, L - .1, () => 70, 700, 3000, () => .5, r, .005); for (let t = 0; t < L - .2; t += .13) thump(o, t + r() * .03, 160 + r() * 90, .02, .5, r); return o; }), 2.2);
const oh = (k, r) => done([add(add(buf(.9), shape(bp(sweep(.8, t => 230 - 90 * t + 6 * sin(TAU * 6 * t), t => fade(.8, .03, .4)(t), p => tanh(3 * si(p))), 640, 1.6), () => 1.4)), shape(bp(pink(ceil(.8 * S), r), 1100, 2), t => .3 * fade(.8, .03, .4)(t)))]);
const fan = () => chime([0, 5, 9, 12], 392, .09);
export const BANK = [...pickBank('tick', 'rmOpen', 'wind', 'bird'), ['puff', 5, puff], ['popp', 5, pop], ['squeal', 3, squeal], ['hurt', 3, hurt], ['leaf', 5, leaf], ['nut', 3, nut], ['sprout', 3, sprout], ['step', 4, step], ['buzz', 1, buzz], ['crawl', 1, crawl], ['oh', 1, oh], ['wave', 1, fan], ['take', 1, () => chime([0, 4, 7, 12], 523, .055)], ...take('win', 'life', 'sad', 'alarm', 'pizz', 'marimba', 'brush', 'shaker', 'block', 'reed', 'bassS', 'tom')];
