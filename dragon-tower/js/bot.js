// The autopilot: plays with the same keys as a person (?bot=1 in the page, test/sim.mjs in node). skill 0..1 = how often it reads an attack right.
import * as R from './route.js';
import { NONE } from './sim.js';
export function createBot(sim, { skill = 0.8, seed = 5 } = {}) {
  const r = R.rng(seed), I = { ...NONE }, plan = new Map(); let cool = 0, hold = 0;
  return function think() {
    const h = sim.hero; Object.assign(I, NONE); cool -= 1 / 120; hold -= 1 / 120;
    const foes = sim.foes.filter(f => !f.dead), d = f => Math.hypot(f.x - h.x, f.z - h.z), f = foes.sort((a, b) => d(a) - d(b))[0];
    const p = R.at(Math.min(R.LENGTH, h.s + 2.5), 0), to = (x, z, k = 1) => { const l = Math.hypot(x, z) || 1; I.mx = x / l * k; I.mz = z / l * k; };
    I.camYaw = h.yaw;
    if (!f) { to(p.x - h.x, p.z - h.z); I.sprint = true; if (h.hp < 45 && h.gourds && h.state === 'move') I.drink = true; return I; }
    I.camYaw = Math.atan2(-(f.x - h.x), -(f.z - h.z)); const D = d(f);
    for (const a of foes) if (a.state === 'attack' && a.t < a.move.wind + a.move.active) { // each attack is read once
      const key = a.id + ':' + a.move.name + ':' + Math.round(sim.time - a.t / a.pace); let q = plan.get(key); if (!q) plan.set(key, q = { ok: r() < skill, late: r() * 0.05 });
      const left = (a.move.wind - a.t) / a.pace, near = d(a) < a.move.reach + 1.6 || a.move.leap || a.move.wave; if (!near || !q.ok || a.move.arc === 'throw') continue;
      if (a.move.parry && a.move.block) { if (left < 0.1 - q.late && left > -0.1) { I.block = true; return I; } if (left < 0.35) return I; }
      else if (left < 0.13 - q.late && left > -0.05 && !q.done) { q.done = true; I.dodge = true; const s = r() < 0.5 ? 1 : -1; to((a.z - h.z) * s, -(a.x - h.x) * s); return I; }
      else if (left < 0.5) return I;
    }
    for (const w of sim.shots) if (!w.back) { const e = Math.hypot(w.x - h.x, w.z - h.z); if (w.type === 'star' && e < 1.9) { I.block = true; return I; } if (w.type === 'wave' && e < 2.4 && e > 1 && cool < 0) { I.dodge = true; to(w.vz, -w.vx); cool = 0.6; return I; } }
    if (h.hp < 40 && h.gourds && D > 4 && h.state === 'move') { I.drink = true; return I; }
    if (h.hp < 40 && h.gourds && D < 5) { to(h.x - f.x, h.z - f.z); return I; }
    if (D > 2.3) { to(f.x - h.x, f.z - h.z); I.sprint = D > 6; return I; }
    const open = f.state === 'stagger' || f.state === 'hurt' || (f.state === 'attack' && f.t > f.move.wind + f.move.active) || h.stamina > 70;
    if (cool < 0 && open && h.stamina > 22) { I.light = true; cool = f.state === 'stagger' ? 0.25 : 0.34; } return I;
  };
}
