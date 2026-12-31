// The score: decides which note sounds when. It never repeats itself exactly: phrases, bars and rests are drawn with a seed.
// play(name, take, when, gain, pan, { rate, bend: [half tones, start s, length s] }) is given by sound.js.
import { rng } from './route.js';
import { KOTO } from './sound-dsp.js';
const FLUTES = 8;
// 16 steps a bar. Letters: x hit, X accent, . rest
const GROOVE = {
  odaiko: ['X.......x.......', 'X.....x...x.....', 'X.........x..x..', 'X.....x.......x.'],
  chu: ['..x.x..x..x.x..x', 'x..x..X...x.x.X.', '....x.xx....X.x.', 'x.x...X.x..x..X.', '..x...X.....xxX.'],
  shime: ['x.xxx.xxx.xxx.xx', 'xxx.xxx.xxx.X.X.', 'x.x.xxx.x.x.xxxx', 'X..xX..xX..xXxxx'],
  rim: ['....x.......x...', '..x...x...x...x.', '......x.......xx'],
  biwa: ['0.......4..3....', '0...0..1....0...', '0......0..3.4...', '0.0...1.0.......'],
};
const BOSS = {
  odaiko: ['X..x..X.....x...', 'X..x..x...X.x...', 'X.....X..x..X...'],
  chu: ['x..X..x.x.X.x.xx', '..xx..X...xx..X.', 'x.x.X.x.x.x.X.xx'],
  shime: ['X.xxX.xxX.xxX.xx', 'x.x.X.x.x.x.Xxxx', 'xxXxxXxxXxxXxxXx'],
  rim: ['....x.......x...', '..x..x..x.....x.'],
  biwa: ['0..0..1.0..0..4.', '0..0..3.....1...', '0.00..0.4..3..1.', '1..1..0.0..0....'],
};
const FILL = { chu: 'x.xxX.xxX.X.XXXX', odaiko: 'X.......X...X.X.', shime: 'xxxxxxxxxxxxXXXX' }, OFF = '................';
export function createMusic(play, seed) {
  const r = rng(seed), rnd = (a, b) => a + (b - a) * r(), last = {};
  const pick = (id, n) => { let k = Math.floor(r() * n); if (k === last[id]) k = (k + 1 + Math.floor(r() * (n - 1))) % n; return last[id] = k; };
  let nextKoto = -1, nextFlute = -1, fluteEnd = 0, fight = false, quietSince = -1, barAt = 0, bar = 0, level = 0, wasBoss = false, silentUntil = 0;
  const hum = () => rnd(-.005, .007);
  // ---- dawn: three to seven plucks that walk along the scale, then a long rest ----
  function kotoPhrase(t, now) {
    let i = 2 + Math.floor(r() * 6), g = rnd(.55, .8); const n = 3 + Math.floor(r() * 5), slow = rnd(.55, .95), up = r() < .4 ? 1 : -1;
    if (r() < .5) play('koto', r() < .6 ? 0 : 2, t, .5, -.2, {});
    for (let k = 0; k < n; k++) {
      const end = k === n - 1, up1 = { 0: 1, 5: 2, 7: 1, 12: 1 }[KOTO[i]], bend = end && up1 && r() < .45 ? [up1, .32, .16] : null; // press the string behind the bridge
      play('koto', i, t + hum() * 2, g * rnd(.75, 1), -.25 + i * .045, { bend }); if (end && r() < .35) play('koto', Math.max(0, i - 5), t + .045, g * .6, -.3, {});
      t += slow * (k === n - 2 ? 1.7 : [1, 1, .5, 1.5][Math.floor(r() * 4)]); i = Math.max(1, Math.min(KOTO.length - 1, i + up * (r() < .75 ? 1 : -2))); g *= .95;
    }
    return t + rnd(6, 15);
  }
  function dawn(now, ahead) {
    if (nextKoto < 0) { nextKoto = now + rnd(1.5, 3); nextFlute = now + rnd(11, 16); }
    if (nextKoto < now + ahead) nextKoto = nextKoto < now - .5 ? now + rnd(1, 4) : kotoPhrase(nextKoto, now);
    if (nextFlute < now + ahead) { const k = pick('flute', FLUTES), low = r() < .3; play('flute', k, Math.max(now, nextFlute), low ? .62 : .5, .22, { rate: low ? .749 : 1 }); fluteEnd = nextFlute + (low ? 13 : 10); nextFlute = fluteEnd + rnd(16, 38); nextKoto = Math.max(nextKoto, nextFlute < 0 ? 0 : fluteEnd - rnd(1, 5)); }
  }
  // ---- fight: a bar is written just before it starts ----
  function row(name, line, t, step, g, pan, takes) { for (let i = 0; i < 16; i++) { const c = line[i]; if (c === '.') continue; const deg = name === 'biwa' ? +c : Math.floor(r() * takes); play(name, deg, t + i * step + (i ? hum() : 0), g * (name === 'biwa' ? (i ? .8 : 1) : c === 'X' ? 1 : i % 4 ? .5 : .66) * rnd(.86, 1), pan, name === 'biwa' ? {} : { rate: rnd(.985, 1.015) }); } }
  function writeBar(t, boss) {
    const step = 60 / (boss ? 92 : 100) / 4, G = boss ? BOSS : GROOVE, inPhrase = bar % 8, breath = bar > 8 && (bar >> 3) % 3 === 2 && inPhrase < 2, fill = inPhrase === 7;
    const P = id => G[id][bar % 2 && r() < .55 ? last[id] ?? 0 : pick(id, G[id].length)] || G[id][0], L = breath ? .2 : level + (boss ? .35 : 0);
    row('odaiko', fill && L > .3 ? FILL.odaiko : P('odaiko'), t, step, boss ? .74 : .78, 0, 3);
    if (L > .3) row('chu', fill ? FILL.chu : P('chu'), t, step, .55 + .2 * level, -.28, 4);
    if (L > .6) row('shime', fill ? FILL.shime : P('shime'), t, step, .3 + .16 * level, .34, 4); else if (L > .15) row('rim', P('rim'), t, step, .3, .4, 2);
    if (L > .42 && !fill) row('biwa', P('biwa'), t, step, boss ? .62 : .46, .1, 5);
    // high answer of the koto, only now and then
    if (L > .5 && inPhrase === 4 && r() < .7) { const i = 6 + Math.floor(r() * 3); [0, 3, 6, 10].forEach((q, k) => play('koto', Math.max(3, i - k + (k === 2 ? 2 : 0)), t + q * step + hum(), .5, -.35, {})); }
    if (boss && inPhrase === 0 && (bar >> 3) % 2) play('conch', 0, t, .42, -.1, {}); else if (boss && inPhrase === 2 && (bar >> 3) % 2 === 0 && bar) play('flute', pick('flute', FLUTES), t, .5, .25, {});
    bar++; return t + 16 * step;
  }
  return {
    /** Writes everything that starts before now + ahead. */
    tick(now, ahead, combat, boss) {
      level += (combat - level) * .02;
      if (combat > .06 || boss) {
        quietSince = -1; if (!fight || (boss && !wasBoss)) { if (!fight) level = Math.max(level, combat * .6); fight = true; bar = 0; barAt = now + .06; } if (combat > level) level = Math.min(combat, level + .01);
      } else if (fight) { if (quietSince < 0) quietSince = now; if (now - quietSince > 1.6 && barAt - now < ahead) { play('odaiko', 0, barAt, .7, 0, {}); play('odaiko', 1, barAt + .62, .4, 0, {}); fight = false; nextKoto = barAt + rnd(6, 10); nextFlute = barAt + rnd(14, 26); } }
      wasBoss = boss; if (now < silentUntil) { barAt = Math.max(barAt, silentUntil); nextKoto = Math.max(nextKoto, silentUntil + 1); return; }
      if (fight) { if (barAt < now) barAt = now + .05; while (barAt < now + ahead) barAt = writeBar(barAt, boss); } else dawn(now, ahead);
    },
    sting(kind, now) {
      fight = false; level = 0; const t = now + .25; silentUntil = now + (kind === 'gong' ? 2.6 : 9);
      if (kind === 'victory') { play('odaiko', 0, t, .9, 0, {}); [0, 2, 4, 5, 7, 8].forEach((i, k) => play('koto', i, t + .5 + k * .16, .75, -.3 + k * .08, {})); play('koto', 4, t + 2.2, .7, 0, {}); play('flute', 3, t + 2.3, .6, .2, {}); silentUntil = now + 15; }
      if (kind === 'death') { play('odaiko', 0, t, .9, 0, {}); play('odaiko', 1, t + 1.1, .55, 0, {}); play('biwa', 1, t + .02, .7, 0, {}); play('biwa', 0, t + 1.12, .8, 0, {}); play('flute', 4, t + 2.4, .5, .2, { rate: .749 }); silentUntil = now + 14; }
      if (kind === 'gong') { let q = t + .2, d = .42; for (let i = 0; i < 9; i++) { play('clap', 0, q, .5 + .04 * i, .1, {}); q += d; d *= .8; } } // clappers get faster, as before a curtain
    },
  };
}
