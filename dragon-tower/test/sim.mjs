// node test/sim.mjs [runs]  - the autopilot plays the whole path without a picture, on every level and with several skills.
import * as R from '../js/route.js'; import { createSim, LEVELS, FIGHTS } from '../js/sim.js'; import { createBot } from '../js/bot.js';
const runs = +process.argv[2] || 6; let bad = 0;
for (let level = 0; level < 3; level++) for (const skill of [0.5, 0.75, 0.95]) {
  const o = { won: 0, minutes: 0, deaths: 0, falls: 0, parries: 0, stuck: 0, outside: 0, nan: 0 }, at = {};
  for (let k = 0; k < runs; k++) {
    const sim = createSim({ level, seed: k + 1 }), bot = createBot(sim, { skill, seed: k + 3 }); let lastS = 0, still = 0;
    for (let i = 0; i < 120 * 60 * 40 && sim.state !== 'won'; i++) {
      sim.step(bot()); sim.events.length = 0; const h = sim.hero;
      if (sim.state === 'dead' && sim.stateT > 1.25) { const id = sim.fight?.id || 'path'; at[id] = (at[id] || 0) + 1; sim.again(); if (sim.deaths > 60) break; }
      if (i % 60 === 0) { for (const a of [h, ...sim.foes]) { if (![a.x, a.y, a.z, a.yaw, a.hp].every(Number.isFinite)) o.nan++; if (!a.dead && !h.falling && Math.abs(a.tt) > R.halfWidth(a.s) + 0.01) o.outside++; } if (!sim.fight && Math.abs(h.s - lastS) < 0.05 && !h.dead) still++; else still = 0; lastS = h.s; if (still > 40) { o.stuck++; console.log('stuck at', h.s, h.tt, h.state, sim.gates); break; } }
    }
    o.won += sim.state === 'won'; o.minutes += sim.time / 60 / runs; o.deaths += sim.deaths / runs; o.falls += sim.falls / runs; o.parries += sim.parries / runs;
  }
  if (o.nan || o.outside || o.stuck) bad++; for (const n of ['minutes', 'deaths', 'falls', 'parries']) o[n] = +o[n].toFixed(1); console.log(LEVELS[level].name.padEnd(9), 'skill', skill, JSON.stringify(o), 'beaten at', JSON.stringify(at));
}
process.exit(bad ? 1 : 0);
