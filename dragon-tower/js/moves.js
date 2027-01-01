// Every attack of the hero and of the enemies, in seconds and metres. Read by the fight rules (sim.js),
// by the figures (characters.js) and by the sound. No three.js in here.
// arc: slashR = from the right to the left, slashL = left to right, over = overhead down, rise = from below up,
//      thrust, sweep = low and wide, kick, throw, slam = weapon into the ground (sends a wave)
const m = (name, arc, wind, active, recover, reach, dmg, x = {}) => ({ name, arc, wind, active, recover, reach, dmg, step: 0.7, angle: 100, poise: 1, parry: true, block: true, ...x });
export const MOVES = {
  // hero, katana
  light1: m('light1', 'slashR', 0.16, 0.12, 0.26, 2.1, 14, { next: 'light2' }),
  light2: m('light2', 'slashL', 0.14, 0.12, 0.28, 2.1, 14, { next: 'light3' }),
  light3: m('light3', 'over', 0.24, 0.12, 0.42, 2.2, 24, { poise: 2, step: 1.0 }),
  heavy: m('heavy', 'over', 0.46, 0.14, 0.5, 2.3, 40, { poise: 4, step: 1.1 }),
  dash: m('dash', 'thrust', 0.18, 0.16, 0.42, 2.6, 26, { poise: 2, step: 2.2, angle: 50 }),
  riposte: m('riposte', 'rise', 0.12, 0.14, 0.4, 2.3, 60, { poise: 6, step: 1.0 }),
  // ronin, katana
  cutR: m('cutR', 'slashR', 0.52, 0.14, 0.55, 2.1, 16),
  cutL: m('cutL', 'slashL', 0.34, 0.14, 0.6, 2.1, 14),
  chop: m('chop', 'over', 0.72, 0.14, 0.75, 2.2, 24, { poise: 2, step: 1.1 }),
  // spearman, yari
  stab: m('stab', 'thrust', 0.5, 0.16, 0.6, 3.3, 18, { step: 0.9, angle: 40 }),
  stab2: m('stab2', 'thrust', 0.26, 0.14, 0.7, 3.4, 14, { step: 0.6, angle: 40 }),
  sweep: m('sweep', 'sweep', 0.7, 0.2, 0.8, 3.0, 20, { angle: 170, poise: 2 }),
  // shadow, throws steel stars and keeps away
  star: m('star', 'throw', 0.5, 0.08, 0.5, 16, 11, { step: 0, block: true }),
  kick: m('kick', 'kick', 0.32, 0.12, 0.5, 1.5, 8, { poise: 3 }),
  // Dragon Lord, 2.3 m tall, great sword
  bossR: m('bossR', 'slashR', 0.62, 0.16, 0.35, 3.4, 26, { step: 1.4, poise: 3, angle: 140 }),
  bossL: m('bossL', 'slashL', 0.42, 0.16, 0.5, 3.4, 26, { step: 1.4, poise: 3, angle: 140 }),
  bossOver: m('bossOver', 'over', 0.95, 0.14, 0.95, 3.5, 42, { step: 1.8, poise: 6 }),
  bossThrust: m('bossThrust', 'thrust', 0.8, 0.2, 0.85, 4.2, 36, { step: 3.4, poise: 4, angle: 36, block: false }),
  bossSweep: m('bossSweep', 'sweep', 0.85, 0.22, 0.8, 3.7, 30, { angle: 260, poise: 5, block: false, parry: false }),
  bossLeap: m('bossLeap', 'over', 1.15, 0.12, 1.1, 3.4, 46, { leap: true, poise: 6, block: false }),
  bossSlam: m('bossSlam', 'slam', 1.05, 0.14, 1.1, 3.0, 30, { wave: true, poise: 5, parry: false }),
};
// type: height m, walk / run speed m/s, health, balance (poise) before a stagger
export const KINDS = {
  hero:     { h: 1.78, r: 0.32, walk: 1.9, run: 5.2, hp: 100, balance: 3, weapon: 'katana' },
  ronin:    { h: 1.74, r: 0.34, walk: 1.5, run: 4.2, hp: 62,  balance: 2, weapon: 'katana' },
  spearman: { h: 1.76, r: 0.34, walk: 1.4, run: 3.8, hp: 74,  balance: 3, weapon: 'yari' },
  shadow:   { h: 1.68, r: 0.30, walk: 2.0, run: 5.0, hp: 40,  balance: 1, weapon: 'stars' },
  boss:     { h: 2.30, r: 0.55, walk: 1.7, run: 5.4, hp: 1000, balance: 18, weapon: 'nodachi' },
};
