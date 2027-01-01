// Girder Climb: the rules. Fixed steps, no three.js: node plays it without a picture (test/girder.mjs).
import * as W from './level.js';
import { rng } from '../shared/route.js';
export const DT = 1 / 120;
export const LEVELS = [{ name: 'Apprentice', lives: 6, pace: 1.3, speed: .86 }, { name: 'Builder', lives: 4, pace: 1, speed: 1 }, { name: 'Foreman', lives: 3, pace: .78, speed: 1.14 }];
export const NONE = { mx: 0, mz: 0, jump: false, hold: false, use: false, hit: false, yaw: 0 };
const lim = (v, a, b) => v < a ? a : v > b ? b : v, R0 = .47, { RING } = W, RLEN = RING.s1 - RING.s0;
const inRing = s => s >= RING.s0, wrapS = s => RING.s0 + (((s - RING.s0) % RLEN) + RLEN) % RLEN;
/** Shortest way from a to b along s, around the ring too. */
export const along = (a, b) => { let d = b - a; if (inRing(a) && inRing(b)) { if (d > RLEN / 2) d -= RLEN; if (d < -RLEN / 2) d += RLEN; } return d; };

export function createSim({ level = 1, seed = 1, stage = 0 } = {}) {
  const Lv = LEVELS[level], r = rng(seed), F = {}, lp = {};
  const hero = { kind: 'worker', s: 0, t: 0, y: 0, vs: 0, vt: 0, vy: 0, yaw: 0, ground: true, state: 'move', st: 0, hammer: 0, swing: -1, climb: null, x: 0, z: 0, safe: 0, since: 9, buffer: 0, coyote: 0 };
  const robot = { s: 0, y: 0, x: 0, z: 0, yaw: 0, state: 'throw', st: 0, arm: 0, next: 2, angry: 0 };
  const sim = { hero, robot, tires: [], bits: [], sparks: [], events: [], gems: W.GEMS.map(g => ({ ...g, got: false })), hammers: W.HAMMERS.map(h => ({ ...h, got: false, back: 0 })), bolts: W.BOLTS.map(b => ({ ...b, got: false })), lives: Lv.lives, Lv, score: 0, time: 0, stage, prize: 0, state: 'play', stateT: 0, check: 0, smashed: 0, jumped: 0, lost: 0 };
  let id = 1, lastLane = 0, prizeTick = 0;
  const tell = (type, o = {}) => { sim.events.push({ type, x: hero.x, y: hero.y, z: hero.z, ...o }); };
  const place = a => { W.at(a.s, a.t, F); a.x = F.x; a.z = F.z; return F; };
  const points = (n, a = hero) => { sim.score += n; tell('points', { n, x: a.x, y: (a.y || 0) + 1, z: a.z }); };

  function seat(k) { // the robot goes to the end of stage k
    const st = W.STAGES[k]; if (st.ring) { robot.s = RING.s0; robot.x = robot.z = 0; robot.y = W.TOP; robot.ring = true; robot.yaw = 0; } else { robot.ring = false; robot.out = 0; robot.s = st.s1 - W.ARC * .42; W.at(robot.s, 0, F); robot.x = F.x; robot.z = F.z; robot.y = F.y; robot.yaw = F.heading + Math.PI - .35; }
  }
  function startStage(k, first) {
    const st = W.STAGES[k]; sim.stage = k; sim.prize = st.prize; prizeTick = 0; sim.tires.length = 0; sim.sparks = W.SPARKS.filter(q => q.stage === k).map(q => ({ ...q, s: (q.a + q.b) / 2, dir: 1, t: 0, near: false })); sim.check = st.s0 + 1.5; robot.next = 2.2; robot.state = 'throw'; robot.st = 0;
    if (first) { spawn(sim.check); seat(k); } tell('stage', { stage: k });
  }
  function spawn(s) { Object.assign(hero, { s, t: 0, vs: 0, vt: 0, vy: 0, ground: true, state: 'move', st: 0, hammer: 0, swing: -1, climb: null, safe: 2, buffer: 0 }); hero.y = W.rampY(s); hero.yaw = place(hero).heading; hero.px = undefined; }

  function floor(s, t) { // height under a foot, or null over a hole. Sets lp when a platform carries
    hero.on = null; const q = W.sideAt(s); if (W.solid(s)) return W.rampY(s);
    if (q.lift) { W.lift(q, sim.time, lp); if (Math.abs(s - lp.s) < lp.len / 2 + .12) { hero.on = q; return lp.y; } } return null;
  }
  function kill(how, hx = 0, hz = 0) {
    if (hero.state === 'down' || sim.state !== 'play' || hero.safe > 0 && how !== 'fall') return; hero.state = 'down'; hero.st = 0; hero.how = how; hero.hurtX = hx; hero.hurtZ = hz; hero.hammer = 0; hero.swing = -1; hero.climb = null; sim.lives--; sim.lost++; tell('die', { how });
  }
  function roll(o) { const t = { id: id++, s: 0, t: 0, y: 0, vy: 0, v: 6, spin: 0, lean: 0, dir: -1, age: 0, r: R0, over: false, x: 0, z: 0, yaw: 0, bounce: 0, free: null, ...o }; sim.tires.push(t); return t; }
  function throwTire() {
    const st = W.STAGES[sim.stage], v = st.speed * Lv.speed; robot.arm = 1;
    if (robot.ring) { // he rolls them around the ring, mostly from ahead
      const dir = r() < .68 ? -1 : 1, s = wrapS(hero.s - dir * (15 + r() * 7)); W.at(s, 0, F); robot.aim = Math.atan2(-F.x, -F.z); roll({ s, t: lim(hero.t + (r() - .5) * 1.4, -1.1, 1.1), y: W.TOP + 2.6, v: v * (.82 + r() * .25), dir, life: 11, from: [0, W.TOP + 2.4, 0], fly: 0 }); tell('throw', { x: F.x, y: W.TOP, z: F.z }); return;
    }
    let lane = r() < .45 ? lim(hero.t, -1.05, 1.05) : [-.95, 0, .95][Math.floor(r() * 3)]; if (Math.abs(lane - lastLane) < .2 && r() < .5) lane = -lane || .9; lastLane = lane; const s = robot.s - 2.1, hop = sim.stage > 0 && r() < .22;
    roll({ s, t: lane, y: robot.y + 1.5, v: v * (.9 + r() * .2), bounce: hop ? 5.4 : 0 }); if (r() < [0, .1, .16, .1, .28][sim.stage]) roll({ s: s + 1.9, t: lane > .3 ? -.95 : lane < -.3 ? .95 : (r() < .5 ? .95 : -.95), y: robot.y + 1.5, v: v * (.9 + r() * .2) });
    tell('throw', { x: robot.x, y: robot.y + 2, z: robot.z });
  }

  function stepTires(dt) {
    const st = W.STAGES[sim.stage];
    for (const a of sim.tires) {
      a.age += dt;
      if (a.fly !== undefined && a.fly < 1) { a.fly = Math.min(1, a.fly + dt / .85); W.at(a.s, a.t, F); const u = a.fly; a.x = F.x * u; a.z = F.z * u; a.y = W.TOP + 2.4 * (1 - u) + 3.2 * u * (1 - u) * 1.6; a.yaw = F.heading; a.spin += dt * 8; if (u >= 1) { a.y = W.TOP; tell('bump', { x: a.x, y: a.y, z: a.z, force: .8 }); } continue; }
      if (a.free) { const f = a.free; f.vy -= W.G * dt; a.x += f.vx * dt; a.y += f.vy * dt; a.z += f.vz * dt; a.spin += a.v / a.r * dt; if (a.y < -3 || a.age > 60) a.gone = true; continue; }
      const k = a.dir * a.v * dt, old = a.s; a.s += k; if (robot.ring && inRing(a.s + .01)) a.s = wrapS(a.s); a.spin += a.v / a.r * dt;
      a.t += Math.sin(a.age * 1.1 + a.id * 2.4) * .12 * dt; a.t = lim(a.t, -1.25, 1.25);
      W.at(a.s, a.t, F); a.x = F.x; a.z = F.z; a.yaw = F.heading; a.lean += ((F.k ? .22 * a.dir : 0) - a.lean) * Math.min(1, dt * 6);
      const q = W.sideAt(a.s), g = q.gap, was = W.solid(old), is = W.solid(a.s), y = W.rampY(a.s);
      if (was && !is) { const w = g.s1 - g.s0; a.vy = W.G * (w + .3) / a.v / 2 - q.rise / W.L * a.v; a.air = true; tell('bump', { x: a.x, y: a.y, z: a.z, force: .5 }); }
      a.vy -= W.G * dt; a.y += a.vy * dt; if (is && a.y <= y) { a.y = y; if (a.vy < -2.2) tell('bump', { x: a.x, y, z: a.z, force: Math.min(1, -a.vy / 9) }); a.vy = a.bounce && a.vy < -1 ? a.bounce : a.vy < -3 ? -a.vy * .28 : 0; if (a.bounce && !a.vy) a.vy = a.bounce; }
      if (!robot.ring && a.s < st.s0 + .2 || robot.ring && a.age > a.life || a.s < 1) { a.free = { vx: F.fx * a.dir * a.v, vz: F.fz * a.dir * a.v, vy: 2.5 }; if (!robot.ring) { a.free.vx += F.rx * 2.5; a.free.vz += F.rz * 2.5; } else { a.free.vx += F.rx * 6; a.free.vz += F.rz * 6; } }
      // against the builder
      if (hero.state === 'down' || sim.state !== 'play') continue; const ds = along(a.s, hero.s), dtt = hero.t - a.t, dy = hero.y - a.y;
      if (hero.climb) { if (Math.abs(ds) < .5 && a.t < -.95 && dy > -1.7 && dy < .9) kill('tire', F.fx * a.dir, F.fz * a.dir); continue; }
      if (Math.abs(ds) < .5 && Math.abs(dtt) < .46 && dy < a.r * 1.55 && dy > -1.72) { kill('tire', F.fx * a.dir * a.v / 6, F.fz * a.dir * a.v / 6); continue; }
      if (!a.over && Math.abs(ds) < .3 && Math.abs(dtt) < .75 && dy >= a.r * 1.5 && dy < 3 && !hero.ground) { a.over = true; sim.jumped++; points(100); tell('over'); }
    }
    for (let i = sim.tires.length - 1; i >= 0; i--) if (sim.tires[i].gone) sim.tires.splice(i, 1);
  }
  function stepSparks(dt) {
    for (const a of sim.sparks) {
      a.s += a.dir * a.v * Lv.speed * dt; if (a.s > a.b) { a.s = a.b; a.dir = -1; } if (a.s < a.a) { a.s = a.a; a.dir = 1; } a.t = Math.sin(a.s * .9) * .75; W.at(a.s, a.t, F); a.x = F.x; a.z = F.z; a.y = F.y + .28;
      const ds = hero.s - a.s, dy = hero.y - F.y; if (hero.state === 'down') continue; if (Math.abs(ds) < .42 && Math.abs(hero.t - a.t) < .5 && dy > -1.5 && dy < .62) kill('spark', F.fx * a.dir, F.fz * a.dir);
      if (Math.abs(ds) < .3 && dy > .62 && Math.abs(hero.t - a.t) < .8) { if (!a.near) { a.near = true; points(150); } } else if (Math.abs(ds) > 2) a.near = false;
    }
  }
  function swing() {
    hero.swing = 0; tell('swing');
  }
  function stepHero(dt, I) {
    const h = hero; h.st += dt; h.safe = Math.max(0, h.safe - dt); h.since += dt; W.at(h.s, h.t, F); const q = W.sideAt(h.s);
    if (h.state === 'down') { if (h.st > 2.2) { if (sim.lives <= 0) { sim.state = 'over'; sim.stateT = 0; tell('over!'); } else { spawn(sim.check); sim.tires = sim.tires.filter(a => Math.abs(along(a.s, h.s)) > 9 && !a.free); tell('back'); } } else if (h.how === 'fall') { h.vy -= W.G * dt; h.y += h.vy * dt; h.x += h.fx0 * dt; h.z += h.fz0 * dt; } return; }
    if (sim.state !== 'play') { h.vs *= Math.exp(-dt * 8); h.vt *= Math.exp(-dt * 8); h.ground = true; return; }
    if (h.climb) { // on a ladder: forward and back go up and down
      const c = h.climb, f = I.mx * F.fx + I.mz * F.fz, side = -(I.mx * F.rx + I.mz * F.rz), up = Math.abs(f) + Math.abs(side) > .25 ? ((Math.abs(side) > Math.abs(f) ? side : f) > 0 ? 1 : -1) : 0, y1 = W.rampY(c.top), y0 = W.rampY(c.s);
      h.vy = up * 3.1; h.y += h.vy * dt; h.cl = (h.cl || 0) + up * dt * 3.1; h.t = -W.HW - .42; h.yaw = F.heading + Math.PI / 2; place(h); h.vs = h.vt = 0;
      if (Math.floor(h.cl / .32) !== h.rung) { h.rung = Math.floor(h.cl / .32); tell('rung'); }
      if (h.y >= y1) { h.climb = null; h.s = c.top; h.t = -1.1; h.y = y1; h.ground = true; h.safe = Math.max(h.safe, .7); place(h); tell('top'); } else if (h.y <= y0) { h.climb = null; h.y = y0; h.t = -1.2; h.ground = true; place(h); } return;
    }
    // speed along and across
    let f = I.mx * F.fx + I.mz * F.fz, g = I.mx * F.rx + I.mz * F.rz; const k = h.ground ? 14 : 4.5, e = 1 - Math.exp(-dt * k), v = W.RUN; h.vs += (f * v - h.vs) * e; h.vt += (g * v - h.vt) * e;
    let push = 0; if (h.ground) { if (q.belt && h.s > q.belt.s0 && h.s < q.belt.s1) push = q.belt.v; if (h.on?.lift) push = lp.v || 0; h.carry = push; } else push = h.carry || 0;
    const ds = (h.vs + push) * dt / Math.max(.3, 1 + h.t * F.k); h.s += ds; h.t = lim(h.t + h.vt * dt, -W.WALK, W.WALK);
    if (sim.stage === W.STAGES.length - 1 && sim.ring) h.s = wrapS(h.s); else h.s = Math.max(W.STAGES[sim.stage].s0 + .4, h.s);
    place(h); if (I.mx || I.mz) { const w = Math.atan2(-I.mx, -I.mz); let d = w - h.yaw; d -= 2 * Math.PI * Math.round(d / 2 / Math.PI); h.yaw += d * (1 - Math.exp(-dt * 13)); }
    // jump, fall, land
    if (I.jump) h.buffer = .13; h.buffer -= dt; h.coyote = h.ground ? .1 : h.coyote - dt; let y = floor(h.s, h.t);
    if (h.ground && (y === null)) { h.ground = false; h.vy = 0; } // over the edge
    if (h.buffer > 0 && h.coyote > 0) { h.buffer = 0; h.coyote = 0; h.ground = false; h.vy = W.JUMP + (h.on?.lift ? Math.max(0, lp.vy || 0) : 0); h.cutJump = false; h.since = 0; tell('jump'); }
    if (h.ground) { h.y = y; h.vy = 0; } else {
      if (!I.hold && h.vy > 2.4 && !h.cutJump) { h.vy *= .55; h.cutJump = true; } h.vy -= W.G * dt; h.y += h.vy * dt;
      if (y !== null && h.vy <= 0 && h.y <= y && h.y > y - .75) { const force = Math.min(1, -h.vy / 11); h.y = y; h.vy = 0; h.ground = true; tell('land', { force }); }
      if (h.y < W.rampY(h.s) - 2.2) { h.fx0 = F.fx * h.vs; h.fz0 = F.fz * h.vs; h.safe = 0; kill('fall'); return; }
    }
    // ladder, hammer, things to take
    h.near = null; if (h.ground && h.hammer <= 0) for (const l of W.LADDERS) if (l.stage === sim.stage) { if (Math.abs(h.s - l.s) < .8 && h.t < .2) { h.near = l; if (I.use || h.t < -1.3 && Math.abs(h.s - l.s) < .5 && g < -.55) { h.climb = l; h.s = l.s; h.ground = true; h.cl = 0; h.y += .1; tell('ladder'); return; } } }
    for (const m of sim.hammers) { if (m.got) { if ((m.back -= dt) <= 0) m.got = false; continue; } if (m.stage === sim.stage && Math.abs(m.s - h.s) < .75 && Math.abs(m.t - h.t) < .9 && h.y - W.rampY(m.s) < 1.4) { m.got = true; m.back = 45; h.hammer = 13; h.swing = -1; tell('hammer'); } }
    for (const m of sim.gems) if (!m.got && Math.abs(m.s - h.s) < .6 && Math.abs(m.t - h.t) < .7 && h.y - W.rampY(m.s) < 1.3 && h.y - W.rampY(m.s) > -1) { m.got = true; points(50, { x: h.x, y: h.y, z: h.z }); tell('gem'); }
    if (sim.ring) for (const m of sim.bolts) if (!m.got && Math.abs(along(m.s, h.s)) < .75 && Math.abs(m.t - h.t) < .85) { m.got = true; points(500); const left = sim.bolts.filter(b => !b.got).length; robot.angry = 1 - left / 8; sim.check = h.s; tell('bolt', { left }); if (!left) { sim.state = 'won'; sim.stateT = 0; sim.tires.forEach(a => { a.life = 0; }); const bonus = sim.prize; sim.score += bonus; robot.state = 'fall'; robot.st = 0; tell('victory', { bonus }); } }
    if (h.hammer > 0) {
      h.hammer -= dt; if (h.hammer <= 0) tell('hammer gone'); if (I.hit && h.swing < 0) swing();
      if (h.swing >= 0) { h.swing += dt; if (h.swing > .16 && h.swing < .3) { const fx = -Math.sin(h.yaw), fz = -Math.cos(h.yaw); for (const a of sim.tires) if (!a.free && !a.gone && Math.abs(a.y - h.y) < 1.3) { const dx = a.x - h.x, dz = a.z - h.z, d = Math.hypot(dx, dz); if (d < 2.5 && (d < .8 || (dx * fx + dz * fz) / d > .25)) { a.gone = true; sim.smashed++; points(300, a); tell('smash', { x: a.x, y: a.y + .45, z: a.z, vx: fx, vz: fz }); } } } if (h.swing > .5) h.swing = -1; }
    }
    // laps are resting places; the end of the stage
    if (h.ground && !h.on && h.safe <= 0) { const c = Math.floor((h.s - W.L) / W.SIDE); if (h.s - c * W.SIDE > W.L + .5 && h.s - c * W.SIDE < W.SIDE && c * W.SIDE + W.L + 1.5 > sim.check && !sim.ring) { const i = c + 1 - W.STAGES[sim.stage].i0; if (i % 2 === 0 && i < W.STAGES[sim.stage].sides.length) { sim.check = c * W.SIDE + W.L + 1.8; tell('check'); } } }
    const S = W.STAGES[sim.stage]; if (S.ring) { if (!sim.ring && h.s > RING.s0 + .6) { sim.ring = true; sim.tires.length = 0; robot.next = 3; sim.check = RING.s0 + 2; tell('ring'); } }
    else if (h.ground && h.s > robot.s - 5.2) { sim.state = 'up'; sim.stateT = 0; const bonus = Math.round(sim.prize / 10) * 10; sim.score += bonus; robot.state = 'hoist'; robot.st = 0; robot.y0 = robot.y; sim.tires.length = 0; tell('clear', { bonus, stage: sim.stage }); }
  }
  sim.step = (I = NONE) => {
    const dt = DT; sim.time += dt; sim.stateT += dt; robot.st += dt; robot.arm = Math.max(0, robot.arm - dt * 1.6); W.lift; if (hero.on?.lift) W.lift(hero.on, sim.time, lp);
    stepHero(dt, I); stepTires(dt); stepSparks(dt);
    if (sim.state === 'play') {
      if (hero.state !== 'down' && sim.time > 1) { prizeTick += dt; if (prizeTick > .5) { prizeTick -= .5; sim.prize = Math.max(0, sim.prize - 25); if (sim.prize === 1000) tell('hurry'); if (!sim.prize) { sim.prize = 1500; kill('time'); } } }
      const near = robot.ring && !sim.ring; if ((robot.next -= dt) < 0) { const st = W.STAGES[sim.stage]; if (near) { // on the way up to the ring he still rolls them down the ramps
          roll({ s: RING.s0 - 1, t: [-.95, 0, .95][Math.floor(r() * 3)], y: W.TOP + 1, v: st.speed * Lv.speed }); tell('throw', { x: robot.x, y: robot.y, z: robot.z }); } else if (hero.state !== 'down' || r() < .5) throwTire();
        robot.next = st.pace * Lv.pace * (.75 + r() * .5) * (robot.ring && sim.ring ? 1 - .3 * robot.angry : 1); }
      if (!robot.ring) { /* he watches */ } else if (sim.ring) { const w = Math.atan2(-hero.x, -hero.z); let d = w - robot.yaw; d -= 2 * Math.PI * Math.round(d / 2 / Math.PI); robot.yaw += d * Math.min(1, dt * 2.5); }
    } else if (sim.state === 'up') { const u = robot.st, o = lim((u - .35) / 1.15, 0, 1); robot.out = o * o * (3 - 2 * o); W.at(robot.s, 5.6 * robot.out, F); robot.x = F.x; robot.z = F.z; robot.y = robot.y0 + .9 * Math.sin(Math.min(1, u / .5) * Math.PI / 2) + (u > 1.1 ? Math.min(40, 5 * (u - 1.1) ** 2) : 0); if (sim.stateT > 3.6) { sim.state = 'play'; const k = sim.stage + 1; hero.s = Math.max(hero.s, W.STAGES[k].s0 + 1.2); hero.t = 0; hero.y = W.rampY(hero.s); place(hero); startStage(k); seat(k); hero.safe = 1.5; } }
    else if (sim.state === 'won') { robot.y = W.TOP - 7.5 * Math.max(0, robot.st - 1.1) ** 2; }
    return sim;
  };
  /** After the last life: the same stage again with new lives and no points. */
  sim.again = () => { sim.lives = Lv.lives; sim.score = 0; sim.state = 'play'; sim.ring = false; for (const g of sim.gems) if (g.stage === sim.stage) g.got = false; for (const b of sim.bolts) b.got = false; robot.angry = 0; startStage(sim.stage, true); };
  startStage(stage, true); return sim;
}
