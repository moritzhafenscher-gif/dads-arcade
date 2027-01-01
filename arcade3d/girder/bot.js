// Autopilot with the same wishes as a player: steps aside or jumps, waits for platforms, hits with the hammer. For tests and ?bot=1.
import * as W from './level.js';
import { along, NONE } from './sim.js';
export function createBot(sim, { ladders = true } = {}) {
  const I = { ...NONE }, F = {}, P = {}; let hold = 0, lane = 0;
  return () => {
    const h = sim.hero; Object.assign(I, NONE); W.at(h.s, h.t, F); let f = 1, g = 0; I.yaw = F.heading; hold = Math.max(0, hold - 1);
    if (h.climb) { I.mx = F.fx; I.mz = F.fz; return I; }
    const q = W.sideAt(h.s); let dir = 1, aim = null;
    if (sim.ring) { const b = sim.bolts.filter(b => !b.got).sort((a, c) => Math.abs(along(h.s, a.s)) - Math.abs(along(h.s, c.s)))[0]; if (b) { const d = along(h.s, b.s); dir = Math.abs(d) < .3 ? 0 : Math.sign(d); lane = b.t; } f = dir; }
    let jump = false, want = lane;
    for (const a of sim.tires) { if (a.free || a.fly < 1) continue; const d = along(h.s, a.s) * -a.dir, rel = a.v + h.vs * -a.dir, tt = d / Math.max(1, rel); if (d < -.6 || tt > 1.5) continue;
      if (Math.abs(a.t - h.t) < .75) { const side = a.t > 0 ? -1 : 1; want = a.t + side * 1.05; if (Math.abs(want) > 1.35) want = a.t - side * 1.05; aim = a; if (tt < .36 && tt > .05 && Math.abs(a.t - h.t) < .6 && a.y - W.rampY(a.s) < .5) jump = true; if (h.hammer > 0 && d < 2.3) I.hit = true; } }
    for (const a of sim.sparks) { const d = a.s - h.s; if (Math.abs(d) < 2.3) { const rel = h.vs - a.dir * a.v, tt = d / rel; if (tt > 0 && tt < .33) jump = true; } }
    if (dir > 0) { for (const b of sim.balls) { const d = b.s - h.s; if (d > .5 && d < 2.6) { let bad = false; for (let u = (d - .8) / 5.6; u < (d + .8) / 5.6; u += .05) { const o = W.ballAt(b, sim.time + Math.max(0, u), P); if (Math.abs(o.t - h.t) < 1) bad = true; } if (bad) f = d < 1.3 ? -.3 : 0; } } for (const a of sim.drops) { const d = a.s - h.s; if (a.state !== 'down' && Math.abs(a.t - h.t) < 1.1) { const left = a.state === 'warn' ? 1.5 - a.age : .5; if (d > .4 && d < 2.4 && d / 5.6 > left - .55) f = Math.min(f, d < 1.3 ? -1 : 0); } } }
    if (q.gap && dir > 0) { const d = q.gap.s0 - h.s, over = h.s > q.gap.s0 - .1 && h.s < q.gap.s1;
      if (q.lift) { const p = W.lift(q, sim.time, P), onit = h.on === q; if (onit) { const d1 = q.gap.s1 - h.s; f = Math.abs(p.s + .7 - h.s) > .25 ? Math.sign(p.s + .7 - h.s) * .6 : 0; if (d1 < 3.3 && p.y > W.rampY(h.s) - 1.2) { f = 1; if (h.s > p.s + .9) jump = true; } } else if (!over && h.ground && d < 3) { const reach = p.s - p.len / 2 - h.s, near = reach < 3.0 && p.v <= .3 && Math.abs(p.y - h.y) < 1 && (q.lift.axis === 's' || p.vy <= .2); if (near || hold) { hold = 60; f = 1; if (d < .35) jump = true; } else f = d < .9 ? 0 : 1; if (d < .5 && !near && !hold) f = -.5; } }
      else if (d > 0 && d < .35) jump = true; }
    if (ladders && !sim.ring) for (const l of W.LADDERS) if (l.stage === sim.stage && Math.abs(l.s - h.s) < .7 && h.hammer <= 0 && !aim) I.use = true;
    want = Math.max(-1.35, Math.min(1.35, want)); g = Math.max(-1, Math.min(1, (want - h.t) * 3)); if (h.coyote > 0) I.jump = jump; I.hold = true; const l = Math.max(1, Math.hypot(f, g)); I.mx = (F.fx * f + F.rx * g) / l; I.mz = (F.fz * f + F.rz * g) / l; return I;
  };
}
