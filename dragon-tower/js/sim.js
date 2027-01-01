// The rules of the game: movement, sword fighting, enemies, gates. No three.js, so node can play it without a picture.
// const sim = createSim({ level, seed, obstacles });  sim.step(input) = exactly 1/120 s.  sim.events: what happened, for sound and picture.
import * as R from './route.js';
import { MOVES, KINDS } from './moves.js';

export const DT = 1 / 120;
const PI = Math.PI, clamp = (v, a, b) => v < a ? a : v > b ? b : v, wrap = a => { a = (a + PI) % (2 * PI); return a < 0 ? a + PI : a - PI; };
const G = 9.81;
/** How hard: damage taken, health and speed of enemies, how often they attack, parry window, gourds. */
export const LEVELS = [
  { name: 'Wanderer', hurt: 0.6, hp: 0.8, pace: 0.86, wait: 1.35, parry: 0.24, gourds: 4, guard: 0.12, pack: 1 },
  { name: 'Samurai', hurt: 1.0, hp: 1.0, pace: 1.0, wait: 1.0, parry: 0.18, gourds: 3, guard: 0.24, pack: 1 },
  { name: 'Dragon', hurt: 1.45, hp: 1.2, pace: 1.13, wait: 0.7, parry: 0.14, gourds: 2, guard: 0.36, pack: 2 },
];
const P = id => R.PIECES.find(p => p.id === id), GATE_AT = 3.35; // the closed door stands this far behind the middle of a gatehouse
export const GATES = [...R.PIECES.filter(p => p.kind === 'tower').map(p => (p.s0 + p.s1) / 2 + GATE_AT), P('keep').s0 + 0.9];
const court = id => ({ s0: P(id).s0, s1: P(id).s1 });
/** Fights along the way. at = where it wakes, back = gate that shuts behind you (-1 none), open = gate it opens. waves: [kind, metres from the start of the place, t] */
export const FIGHTS = [
  { id: 'first', ...court('p1'), at: P('p1').s0 + 3, back: -1, open: 0, waves: [[['ronin', 19, 0.2]]] },
  { id: 'court1', ...court('court1'), at: P('court1').s0 + 1.5, back: 0, open: 1, waves: [[['ronin', 14, -2.5], ['ronin', 17, 2.5]]] },
  { id: 'court2', ...court('court2'), at: P('court2').s0 + 1.5, back: 1, open: 2, waves: [[['spearman', 13, 0.5]], [['ronin', 19, -3], ['shadow', 21, 3]]] },
  { id: 'court3', ...court('court3'), at: P('court3').s0 + 1.5, back: 2, open: 3, waves: [[['ronin', 13, -2], ['spearman', 16, 2.5]], [['shadow', 18, 0], ['spearman', 19, -3.5]]] },
  { id: 'court4', ...court('court4'), at: P('court4').s0 + 1.5, back: 3, open: 4, waves: [[['shadow', 17, -3], ['shadow', 18, 3], ['ronin', 14, 0]], [['spearman', 18, -2], ['ronin', 20, 2.5], ['ronin', 21, -4]]] },
  { id: 'boss', ...court('arena'), at: P('arena').s0 + 5, back: 4, open: 5, boss: true, waves: [[['boss', 22, 0]]] },
];
// where you come back: in front of the fight that beat you
const REST = [6, P('tower1').s0 + 3.5, P('tower2').s0 + 3.5, P('tower3').s0 + 3.5, P('tower4').s0 + 3.5, P('tower5').s0 + 3.5];

export function createSim({ level = 1, seed = 7, obstacles = [] } = {}) {
  const L = LEVELS[level], rand = R.rng(seed * 9973 + 11), rnd = (a, b) => a + rand() * (b - a), events = [];
  let ids = 0; const loc = {}, tmp = {};
  const actor = (kind, s, t) => {
    const p = R.at(s, t), k = KINDS[kind], hp = kind === 'hero' ? k.hp : Math.round(k.hp * L.hp);
    return { id: ++ids, kind, x: p.x, y: p.y, z: p.z, yaw: p.heading, vx: 0, vy: 0, vz: 0, ground: true, state: 'move', t: 0, move: null, combat: false, guard: 1, lookX: p.x + p.fx * 9, lookY: p.y + 1.5, lookZ: p.z + p.fz * 9,
      hp, maxHp: hp, hurtX: 0, hurtZ: 0, hurtF: 0, slope: 0, stairs: false, seed: ids * 17 + 3, s, tt: t, r: k.r, k, poise: 0, stride: 0, hit: new Set(), dead: false, gone: 0, hits: 0, hurtArc: '' };
  };
  const hero = Object.assign(actor('hero', 6, 0), { stamina: 100, rest: 0, gourds: L.gourds, blockT: 9, blocking: false, queue: null, queueT: 0, lock: null, streak: 0, power: 0, sprint: false, sinceHit: 9, falling: 0 });
  const sim = {
    hero, foes: [], shots: [], events, time: 0, level, L, gates: GATES.map(() => 0), fight: null, wave: 0, done: FIGHTS.map(() => false), checkpoint: 0,
    state: 'play' /* play, dead, won */, stateT: 0, bossAwake: false, boss: null, kills: 0, parries: 0, deaths: 0, falls: 0, damage: 0, slow: 0, shake: 0, pause: 0,
  };
  const emit = (type, a, x = {}) => events.push({ type, x: a.x, y: a.y + (x.up ?? 0), z: a.z, kind: a.kind, actor: a, force: 0.5, ...x });
  const set = (a, st, move = null) => { a.state = st; a.t = 0; a.move = move; a.swung = false; a.hit.clear(); };

  // ---- ground and walls ----
  /** Free half width for a body at s. */
  const room = (s, r) => R.halfWidth(s) - r - 0.04;
  function limits(a) { // how far along the path the doors let you go
    let lo = 0.6, hi = R.LENGTH - 3;
    for (let i = 0; i < GATES.length; i++) if (sim.gates[i] < 0.5) { if (a.s <= GATES[i]) hi = Math.min(hi, GATES[i] - a.r - 0.15); else lo = Math.max(lo, GATES[i] + a.r + 0.55); }
    if (a !== hero && a.fight) { lo = Math.max(lo, a.fight.s0 + (a.fight.boss ? 3 : 0)); hi = Math.min(hi, a.fight.s1 - 0.5); }
    return [lo, hi];
  }
  function go(a, dx, dz) {
    let x = a.x + dx, z = a.z + dz; const l = R.locate(x, z, 24, loc); if (!l) return;
    let s = l.s, t = l.t; const [lo, hi] = limits(a); s = clamp(s, lo, hi);
    let w = room(s, a.r); if (Math.abs(t) > w) { // sides: slide along. A sudden narrow place (a gatehouse) stops you and leads you to its middle
      if (Math.abs(t) - w < 0.25) t = clamp(t, -w, w); else { const w0 = room(a.s, a.r); if (room(s, a.r) < w0 - 0.2) { s = a.s; w = w0; t = clamp(t, -w, w) - Math.sign(t) * Math.min(0.022, Math.hypot(dx, dz)); } else t = clamp(t, -w, w); } }
    const p = R.at(s, t, tmp); x = p.x; z = p.z;
    for (const o of obstacles) { const ex = x - o.x, ez = z - o.z, d = Math.hypot(ex, ez), m = o.r + a.r; if (d < m && d > 1e-4) { x = o.x + ex / d * m; z = o.z + ez / d * m; const q = R.locate(x, z, 24, loc); if (q) { s = q.s; t = clamp(q.t, -w, w); const e = R.at(s, t, tmp); x = e.x; z = e.z; } } }
    a.x = x; a.z = z; a.s = s; a.tt = t;
  }
  function stand(a) {
    const y = R.height(a.s, a.tt), pc = R.pieceAt(a.s); a.stairs = pc.kind === 'stairs';
    const ca = Math.cos(a.yaw - R.headingAt(a.s)); a.slope = (R.rampY(a.s + 0.5) - R.rampY(a.s - 0.5)) * ca;
    if (a.ground) { if (a.y - y > 0.6) { a.ground = false; a.vy = 0; } else { a.y = y; a.vy = 0; } }
    if (!a.ground) { a.vy -= G * DT; a.y += a.vy * DT; if (a.y <= y) { const f = clamp(-a.vy / 12, 0, 1); a.y = y; a.ground = true; a.vy = 0; if (f > 0.1) emit('land', a, { force: f, surface: surface(a) }); } }
  }
  const surface = a => { const k = R.pieceAt(a.s).kind; return k === 'stairs' ? 'stairs' : k === 'gap' && Math.abs(a.tt) < R.PLANK_HW + 0.1 ? 'wood' : 'stone'; };
  function apart() { // bodies do not stand in each other
    const all = [hero, ...sim.foes]; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j]; if (a.dead || b.dead || (a === hero && a.state === 'dodge') || b.move?.leap) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3, m = a.r + b.r + 0.12; if (d >= m) continue;
      const k = (m - d) / d, wa = b.kind === 'boss' ? 1 : a === hero ? 0.35 : 0.5; go(a, -dx * k * wa, -dz * k * wa); go(b, dx * k * (1 - wa), dz * k * (1 - wa));
    }
  }
  function drive(a, tx, tz, acc) { // speed follows the wish with weight
    const dx = tx - a.vx, dz = tz - a.vz, d = Math.hypot(dx, dz), m = acc * DT, k = d > m ? m / d : 1; a.vx += dx * k; a.vz += dz * k;
  }
  const turn = (a, want, rate) => { const d = wrap(want - a.yaw); a.yaw = wrap(a.yaw + clamp(d, -rate * DT, rate * DT)); };
  const yawTo = (a, b) => Math.atan2(-(b.x - a.x), -(b.z - a.z)), dist = (a, b) => Math.hypot(b.x - a.x, b.z - a.z);
  function strides(a) {
    const v = Math.hypot(a.vx, a.vz); if (!a.ground || v < 0.4 || a.state === 'dodge') return; a.stride += v * DT;
    const len = (v < 2.4 ? 0.72 : 1.18) * a.k.h / 1.78; if (a.stride > len) { a.stride -= len; emit('step', a, { surface: surface(a), force: clamp(v / 6, 0.15, 1) * (a.kind === 'boss' ? 1 : 0.7) }); }
  }

  // ---- blows ----
  function strike(a) { // one step of the active part of an attack
    const m = a.move; if (a === hero) { for (const f of sim.foes) if (!f.dead && f.state !== 'intro' && !a.hit.has(f.id) && reaches(a, f, m)) { a.hit.add(f.id); hitFoe(f, m); } }
    else if (!hero.dead && !a.hit.has(0) && reaches(a, hero, m)) { a.hit.add(0); hitHero(a, m); }
  }
  function reaches(a, b, m) {
    if (Math.abs(b.y - a.y) > 1.6) return false; const d = dist(a, b); if (d > m.reach + b.r) return false; if (d < a.r + b.r + 0.35) return Math.abs(wrap(yawTo(a, b) - a.yaw)) < 1.9;
    return Math.abs(wrap(yawTo(a, b) - a.yaw)) < m.angle * PI / 360 + Math.atan2(b.r, d);
  }
  const push = (b, x, z, f) => { const d = Math.hypot(b.x - x, b.z - z) || 1; b.hurtX = (b.x - x) / d; b.hurtZ = (b.z - z) / d; b.hurtF = f; };
  function hitFoe(f, m) {
    const facing = Math.abs(wrap(yawTo(f, hero) - f.yaw)) < 1.2, free = f.state === 'move' || f.state === 'block';
    if (free && facing && m.name !== 'riposte' && f.kind !== 'shadow' && f.kind !== 'boss' && (f.state === 'block' || rand() < L.guard + f.took * 0.18)) { // parried by the enemy
      set(f, 'block'); f.took = 0; f.hits++; f.hurtArc = m.arc; f.think = Math.min(f.think, 0.25); push(f, hero.x, hero.z, 0.3); emit('block', f, { up: 1.2, force: 0.6 }); hero.stamina -= 4; sim.pause = 0.04;
      if (m.poise >= 4) { set(f, 'stagger'); f.stag = 0.9; emit('break', f, { up: 1.2 }); } return;
    }
    let dmg = m.dmg * (hero.power > 0 ? 1.5 : 1) * (f.state === 'stagger' && m.name !== 'riposte' ? 1.35 : 1) * rnd(0.93, 1.07);
    f.hp -= dmg; f.took++; f.hits++; f.hurtArc = m.arc; f.lastHit = sim.time; sim.damage += dmg; push(f, hero.x, hero.z, clamp(m.poise / 5, 0.25, 1)); hero.sinceHit = 0;
    const big = m.poise >= 4; sim.pause = big ? 0.09 : 0.05; sim.shake = Math.max(sim.shake, big ? 0.5 : 0.25);
    emit(f.kind === 'boss' || f.kind === 'spearman' ? 'armour' : 'flesh', f, { up: 1.25 * f.k.h / 1.78, force: clamp(dmg / 40, 0.3, 1), arc: m.arc, attacker: 'hero' });
    if (hero.power <= 0 && ++hero.streak >= 8) { hero.streak = 0; hero.power = 9; emit('gong', hero, { force: 0.8, power: true }); }
    if (f.kind === 'boss' && f.phase === 1 && f.hp < f.maxHp * 0.5) { rage(f); return; } // nobody skips the second half
    if (f.hp <= 0) return kill(f, m);
    f.poise += m.poise; const strong = f.poise >= f.k.balance;
    if (strong) { f.poise = 0; set(f, 'stagger'); f.stag = f.kind === 'boss' ? 2.6 : 1.1; emit('break', f, { up: 1.2, force: 1 }); }
    else if (f.kind !== 'boss' && f.state !== 'stagger' && !(f.state === 'attack' && f.t > f.move.wind * 0.75 && m.poise < 2)) { set(f, 'hurt'); emit('hurt', f, { up: 1.5, force: 0.5 }); }
  }
  function rage(f) { f.hp = f.maxHp * 0.5; f.phase = 2; f.poise = 0; f.roared = false; set(f, 'intro'); f.t = 0.7; f.vx = f.vz = 0; f.air = false; f.y0 = 0; sim.shots = sim.shots.filter(s => s.from !== f); emit('gong', f, { force: 1 }); }
  function kill(f, m) {
    f.hp = 0; f.dead = true; f.vx = f.vz = 0; set(f, 'dead'); sim.kills++; const k = m.poise >= 4 ? 4.2 : 2.9; f.impulse = { x: f.hurtX * k, y: m.arc === 'rise' ? 2 : 0.7, z: f.hurtZ * k };
    emit('die', f, { up: 1.4, force: 1 }); if (hero.lock === f) hero.lock = null; if (f.kind === 'boss') { sim.slow = 2.2; sim.shake = 1; }
  }
  function hitHero(a, m, shot) {
    const h = hero, back = Math.abs(wrap(Math.atan2(-(a.x - h.x), -(a.z - h.z)) - h.yaw)) > 1.5;
    if (h.dead || (h.state === 'dodge' && h.t > 0.04 && h.t < 0.4) || h.state === 'getup' || h.falling) { if (h.state === 'dodge' && !shot) sim.slow = Math.max(sim.slow, 0.12); return false; }
    const src = shot ? shot.from : a;
    if (h.blocking && !back && h.blockT < L.parry && m.parry) {
      sim.parries++; set(h, 'parry'); h.stamina = Math.min(100, h.stamina + 18); sim.pause = 0.08; sim.shake = Math.max(sim.shake, 0.35); emit('clang', h, { up: 1.3, force: 1, attacker: a.kind }); h.blockT = 0.0; h.streak++;
      if (shot) return 'parry'; a.poise += a.kind === 'boss' ? 5 : 99; push(a, h.x, h.z, 0.9); a.hits++; a.hurtArc = '';
      if (a.poise >= a.k.balance) { a.poise = 0; set(a, 'stagger'); a.stag = a.kind === 'boss' ? 2.8 : 1.5; emit('break', a, { up: 1.2, force: 1 }); } return 'parry';
    }
    if (h.blocking && !back && m.block) {
      h.stamina -= m.dmg * 1.15 * Math.sqrt(L.hurt); h.rest = 0.7; h.hits++; h.hurtArc = ''; push(h, a.x, a.z, 0.4); h.vx += h.hurtX * 1.6; h.vz += h.hurtZ * 1.6; sim.shake = Math.max(sim.shake, 0.25); emit('block', h, { up: 1.2, force: clamp(m.dmg / 30, 0.3, 1), attacker: a.kind });
      if (h.stamina <= 0) { h.stamina = 0; h.blocking = false; set(h, 'stagger'); h.stag = 1.1; emit('break', h, { up: 1.2, force: 1 }); } return 'block';
    }
    const dmg = m.dmg * L.hurt; h.hp -= dmg; h.streak = 0; h.hits++; h.hurtArc = m.arc; push(h, a.x, a.z, clamp(m.dmg / 34, 0.3, 1)); sim.shake = Math.max(sim.shake, 0.3 + m.dmg / 60); sim.pause = 0.06;
    emit('flesh', h, { up: 1.2, force: clamp(m.dmg / 36, 0.3, 1), arc: m.arc, attacker: src?.kind }); emit('hurt', h, { up: 1.5, force: clamp(m.dmg / 36, 0.3, 1) });
    if (h.hp <= 0) { h.hp = 0; die({ x: h.hurtX * (2 + m.dmg / 16), y: 0.9, z: h.hurtZ * (2 + m.dmg / 16) }); return 'hit'; }
    h.blocking = false; h.queue = null; if (m.dmg >= 40) { set(h, 'stagger'); h.stag = 0.8; } else set(h, 'hurt'); return 'hit';
  }
  function die(impulse) { hero.dead = true; set(hero, 'dead'); hero.impulse = impulse; hero.vx = hero.vz = 0; sim.state = 'dead'; sim.stateT = 0; sim.deaths++; hero.lock = null; emit('die', hero, { up: 1.4, force: 1 }); emit('death', hero, {}); }

  // ---- hero ----
  function nearest(yaw, range, cone) { let best = null, bd = 1e9; for (const f of sim.foes) { if (f.dead || !f.awake) continue; const d = dist(hero, f), a = Math.abs(wrap(yawTo(hero, f) - yaw)); if (d > range || a > cone) continue; const c = d + a * 2.2; if (c < bd) { bd = c; best = f; } } return best; }
  function attack(name) {
    const m = MOVES[name], cost = name === 'heavy' ? 26 : name === 'riposte' ? 0 : name === 'dash' ? 16 : 11; if (hero.stamina <= 0) return;
    hero.stamina = Math.max(0, hero.stamina - cost); hero.rest = 0.55; hero.blocking = false; set(hero, 'attack', m);
    const f = hero.aim = hero.lock || nearest(hero.wish ?? hero.yaw, 5.5, 1.25); hero.aimYaw = f ? yawTo(hero, f) : hero.wish ?? hero.yaw;
  }
  function stepHero(I) {
    const h = hero, mag = Math.hypot(I.mx, I.mz), moving = mag > 0.15; h.t += DT; h.blockT += DT; h.sinceHit += DT; h.queueT -= DT; if (h.power > 0) h.power -= DT;
    h.wish = moving ? Math.atan2(-I.mx, -I.mz) : null;
    if (I.dodge) { h.queue = 'dodge'; h.queueT = 0.28; } else if (I.heavy) { h.queue = 'heavy'; h.queueT = 0.32; } else if (I.light) { h.queue = 'light'; h.queueT = 0.32; } else if (I.drink) { h.queue = 'drink'; h.queueT = 0.3; }
    if (h.queueT <= 0) h.queue = null;
    if (I.lock) { h.lock = h.lock ? null : nearest(I.camYaw, 18, 0.9) || nearest(I.camYaw, 18, PI); }
    if (I.next && h.lock) { let best = null, bd = 9; for (const f of sim.foes) if (!f.dead && f.awake && f !== h.lock) { const a = wrap(yawTo(h, f) - yawTo(h, h.lock)) * -I.next; if (a > 0 && a < bd) { bd = a; best = f; } } if (best) h.lock = best; }
    if (h.lock && (h.lock.dead || dist(h, h.lock) > 22)) h.lock = null;
    h.combat = sim.foes.some(f => !f.dead && f.awake && dist(h, f) < 15) || h.state === 'attack' || h.state === 'block';
    const near = h.lock || (h.combat ? nearest(I.camYaw, 9, 1.4) : null);
    if (near) { h.lookX = near.x; h.lookY = near.y + near.k.h * 0.85; h.lookZ = near.z; } else { const p = R.at(clamp(h.s + 9 * (Math.cos(h.yaw - R.headingAt(h.s)) > 0 ? 1 : -1), 0, R.LENGTH), 0, tmp); h.lookX = p.x; h.lookY = p.y + 1.4; h.lookZ = p.z; }

    // the hole beside the planks
    const pc = R.pieceAt(h.s); if (pc.kind === 'gap' && h.ground && !h.falling && h.s > pc.s0 + 1.1 && h.s < pc.s1 - 1.1 && Math.abs(h.tt) > R.PLANK_HW + 0.12) { h.falling = 1e-4; h.ground = false; h.impulse = { x: h.vx * 0.2, y: 0, z: h.vz * 0.2 }; sim.falls++; emit('grunt', h, { force: 0.8 }); emit('plunge', h); set(h, 'down'); }
    if (h.falling) { h.falling += DT; h.vy -= G * DT; if (h.falling > 1.35) { h.falling = 0; h.hp -= 22 * L.hurt; const p = R.at(P('gap1').s0 - 1.5, 0, tmp); h.x = p.x; h.y = p.y; h.z = p.z; h.s = P('gap1').s0 - 1.5; h.tt = 0; h.yaw = p.heading; h.vx = h.vy = h.vz = 0; h.ground = true; set(h, 'getup'); emit('back', h); if (h.hp <= 0) { h.hp = 0; die({ x: 0, y: 0, z: 0 }); } } return; }

    h.rest -= DT; if (h.rest <= 0 && !(h.sprint && moving)) h.stamina = Math.min(100, h.stamina + (h.blocking ? 14 : 38) * DT);
    const st = h.state, m = h.move; let free = st === 'move' || st === 'block' || st === 'parry';
    if (st === 'attack') {
      const end = m.wind + m.active + m.recover, act = h.t >= m.wind && h.t < m.wind + m.active;
      if (h.t < m.wind) { if (h.aim && !h.aim.dead) h.aimYaw = yawTo(h, h.aim); else if (h.wish !== null) h.aimYaw = h.wish; turn(h, h.aimYaw, 13); }
      const T = m.wind + m.active, reach = h.aim && !h.aim.dead ? clamp(dist(h, h.aim) - h.aim.r - h.r - 0.75, 0, m.step + 0.9) : m.step, v = h.t < T ? Math.max(0, h.aim ? Math.min(m.step / T * 1.7, reach / Math.max(0.05, T - h.t)) : m.step / T) * (h.t > T * 0.25 ? 1 : 0.3) : 0;
      drive(h, -Math.sin(h.yaw) * v, -Math.cos(h.yaw) * v, 50);
      if (act) { if (!h.swung) { h.swung = true; emit('swing', h, { arc: m.arc, force: clamp(m.dmg / 40, 0.3, 1), up: 1.3, power: h.power > 0 }); } strike(h); }
      const k = (h.t - m.wind - m.active) / m.recover;
      if (k > 0.05 && h.queue === 'light' && m.next && h.stamina > 0) { h.queue = null; attack(m.next); } else if (k > 0.35 && h.queue === 'dodge') free = true; else if (k > 0.55 && (h.queue || I.block)) free = true; else if (h.t >= end) { set(h, 'move'); free = true; }
    } else if (st === 'dodge') {
      const u = h.t / 0.5, v = 7.6 * (1 - u * u * 0.75); h.vx = h.dx * v; h.vz = h.dz * v; if (h.t >= 0.5) { set(h, 'move'); h.vx *= 0.5; h.vz *= 0.5; free = true; }
    } else if (st === 'hurt') { const k = Math.max(0, 1 - h.t / 0.2) * 3 * h.hurtF; h.vx = h.hurtX * k; h.vz = h.hurtZ * k; if (h.t > 0.35) set(h, 'move'); }
    else if (st === 'stagger') { const k = Math.max(0, 1 - h.t / 0.35) * 3.2 * h.hurtF; h.vx = h.hurtX * k; h.vz = h.hurtZ * k; if (h.t > h.stag) set(h, 'move'); }
    else if (st === 'getup') { drive(h, 0, 0, 30); if (h.t > 0.9) set(h, 'move'); }
    else if (st === 'drink') { drive(h, I.mx * 1.1, I.mz * 1.1, 14); if (h.t > 0.62 && !h.drunk) { h.drunk = true; h.hp = Math.min(h.maxHp, h.hp + 48); emit('heal', h, { up: 1.4 }); } if (h.t > 1.1) set(h, 'move'); }
    if (st === 'parry' && h.t > 0.2) { set(h, I.block ? 'block' : 'move'); }

    if (free) {
      const q = h.queue; h.queue = null;
      if (q === 'dodge' && h.stamina > 4) {
        h.stamina = Math.max(0, h.stamina - 21); h.rest = 0.6; set(h, 'dodge'); h.blocking = false; const y = h.wish ?? h.yaw + PI; h.dx = -Math.sin(y); h.dz = -Math.cos(y); h.vx = h.dx * 7; h.vz = h.dz * 7; if (!near) h.yaw = h.wish ?? h.yaw; emit('whoosh', h, { up: 0.8, force: 0.5 });
      } else if (q === 'light' || q === 'heavy') {
        const f = h.lock || nearest(h.wish ?? h.yaw, 3.2, 1.5); if (q === 'light' && f && f.state === 'stagger' && dist(h, f) < 3.2) attack('riposte'); else attack(q === 'heavy' ? 'heavy' : h.sprint && Math.hypot(h.vx, h.vz) > 4.4 ? 'dash' : 'light1');
      } else if (q === 'drink') { if (h.gourds > 0 && h.hp < h.maxHp) { h.gourds--; h.drunk = false; h.blocking = false; set(h, 'drink'); emit('drink', h, { up: 1.4 }); } else emit('ui', h, { kind: 'back' }); }
      if (h.state === 'move' || h.state === 'block' || h.state === 'parry' || h.state === 'attack' && st !== 'attack' && false) {
        const press = I.block && !h.blocking; if (press && h.state !== 'parry') { h.blocking = true; h.blockT = sim.time - (h.lastBlock ?? -9) < 0.35 ? 0.5 : 0; h.lastBlock = sim.time; set(h, 'block'); } // hammering the key gives no parry
        if (!I.block) { h.blocking = false; if (h.state === 'block') set(h, 'move'); }
        if (h.state === 'parry' && I.block) h.blocking = true;
        h.sprint = I.sprint && moving && h.stamina > 1 && !h.blocking && (!h.tired || h.stamina > 25); h.tired = h.stamina <= 1 ? true : h.stamina > 25 ? false : h.tired;
        if (h.sprint && h.combat) { h.stamina = Math.max(0, h.stamina - 13 * DT); h.rest = 0.4; }
        const face = near && !h.sprint && (h.lock || h.blocking || (dist(h, near) < 4.5)), sp = h.blocking ? 1.5 : h.sprint ? h.k.run * 1.14 : face ? 2.9 : I.walk ? h.k.walk : 4.3, up = 1 - clamp(h.slope, -0.4, 0.5) * 0.45;
        drive(h, I.mx * sp * up, I.mz * sp * up, moving ? 24 : 30);
        if (face) turn(h, yawTo(h, near), 11); else if (moving) turn(h, h.wish, h.sprint ? 9 : 11);
      }
    }
    h.guard = h.stamina / 100; go(h, h.vx * DT, h.vz * DT); stand(h); strides(h);
  }

  // ---- enemies ----
  const PLAN = { ronin: [['cutR', 0, 2.7, 3], ['cutL', 0, 2.5, 2], ['chop', 0, 2.8, 2]], spearman: [['stab', 1.8, 4, 4], ['sweep', 0, 3, 2]], shadow: [['star', 4, 15, 4], ['kick', 0, 1.7, 5]] };
  const KEEP_OFF = { ronin: [2.6, 4.2], spearman: [3.2, 4.9], shadow: [6.5, 10], boss: [3.4, 6] };
  const FOLLOW = { cutR: ['cutL', 0.62], stab: ['stab2', 0.55], cutL: ['chop', 0.25], bossR: ['bossL', 0.8], bossL: ['bossOver', 0.45] };
  function begin(f, name) { const m = MOVES[name], q = L.pace * (f.kind === 'boss' && f.phase > 1 ? 1.14 : 1); f.pace = q; set(f, 'attack', m); f.sx = f.x; f.sz = f.z; f.next = null; if (!m.block || m.wave) emit('warn', f, { up: 1.6 }); if (f.kind === 'boss' && m.dmg > 35) emit('grunt', f, { up: 2, force: 0.8 }); }
  function choose(f, d) {
    let L0; if (f.kind === 'boss') { const p2 = f.phase > 1; L0 = [['bossR', 0, 4.4, 4], ['bossOver', 0, 4.6, 2], ['bossThrust', 3, 7.5, 3], ['bossSweep', 0, 3.6, p2 ? 3 : 1], ['bossLeap', 4.5, 13, p2 ? 5 : 2], ['bossSlam', 3, 12, p2 ? 5 : 0]]; } else L0 = PLAN[f.kind];
    let sum = 0; for (const p of L0) if (d >= p[1] && d <= p[2]) sum += p[0] === f.lastMove ? p[3] * 0.4 : p[3]; if (!sum) return null;
    let r = rand() * sum; for (const p of L0) if (d >= p[1] && d <= p[2]) { r -= p[0] === f.lastMove ? p[3] * 0.4 : p[3]; if (r <= 0) return p[0]; } return null;
  }
  function stepFoe(f) {
    if (f.dead) { f.gone += DT; return; } const h = hero, d = dist(f, h), pace = f.state === 'attack' ? f.pace : 1; f.t += DT * pace; f.lookX = h.x; f.lookY = h.y + 1.5; f.lookZ = h.z;
    if (sim.time - f.lastHit > 2.2) f.took = 0; if (sim.time - f.lastHit > 3) f.poise = Math.max(0, f.poise - DT * (f.kind === 'boss' ? 1.1 : 1));
    if (f.state === 'intro') { if (f.t > 1.1 && !f.roared) { f.roared = true; emit('roar', f, { up: 2, force: 1 }); sim.shake = 0.7; } drive(f, 0, 0, 20); if (f.t > 3.5) { set(f, 'move'); f.think = 0.4; } stand(f); return; }
    f.combat = true; f.think -= DT;
    const busy = sim.foes.filter(o => o !== f && !o.dead && (o.state === 'attack') && o.kind !== 'shadow').length;
    if (f.state === 'move') {
      turn(f, yawTo(f, h), f.kind === 'boss' ? 4.2 : 6); const [n, x] = KEEP_OFF[f.kind], y = yawTo(f, h), fx = -Math.sin(y), fz = -Math.cos(y);
      if ((f.sideT -= DT) < 0) { f.sideT = rnd(0.9, 2.4); f.side = rand() < 0.5 ? -1 : 1; if (rand() < 0.25) f.side = 0; }
      const go4 = f.kind !== 'shadow' && f.think <= 0 && busy < L.pack && !h.dead; let ahead = d > x + 2.5 ? f.k.run : d > x ? f.k.walk * 1.25 : d < n ? -f.k.walk : 0; if (go4 && d > 2.2 && f.kind !== 'boss') ahead = f.k.run * 0.75; if (f.kind === 'boss' && d > 2.6) ahead = f.phase > 1 ? f.k.run * 0.62 : f.k.walk * 1.35;
      const sw = Math.abs(ahead) < 2.4 ? f.side * f.k.walk * 0.8 : 0; drive(f, fx * ahead - fz * sw, fz * ahead + fx * sw, 12);
      if (f.think <= 0 && !h.dead && !h.falling && (f.kind === 'shadow' || busy < L.pack) && Math.abs(wrap(y - f.yaw)) < 0.6 && Math.abs(h.y - f.y) < 2.5) { const m = choose(f, d); if (m) { f.lastMove = m; begin(f, m); } }
    } else if (f.state === 'attack') {
      const m = f.move, y = yawTo(f, h);
      if (f.t < m.wind) {
        turn(f, y, f.t < m.wind * 0.72 ? (f.kind === 'boss' ? 5 : 6.5) : 1.2);
        if (m.leap) { const u = clamp((f.t - m.wind * 0.42) / (m.wind * 0.58), 0, 1); if (u > 0) { if (!f.air) { f.air = true; f.lx = h.x + h.vx * 0.25; f.lz = h.z + h.vz * 0.25; const e = Math.hypot(f.lx - f.x, f.lz - f.z) || 1, k = Math.max(0, e - 1.7) / e; f.lx = f.x + (f.lx - f.x) * k; f.lz = f.z + (f.lz - f.z) * k; f.sx = f.x; f.sz = f.z; emit('whoosh', f, { up: 1, force: 1 }); } const v = 1 / (m.wind * 0.58 / pace); f.vx = (f.lx - f.sx) * v; f.vz = (f.lz - f.sz) * v; f.y0 = 4 * 2.1 * u * (1 - u); } else drive(f, 0, 0, 30); }
        else { const T = m.wind / pace, want = clamp(d - (m.reach * 0.72), -0.4, m.step + (f.kind === 'boss' ? 1.2 : 0.7)), v = f.t > m.wind * 0.45 ? want / Math.max(0.08, (m.wind - f.t) / pace + 0.05) : 0; const c = clamp(v, -1.5, m.step / T * 2.6 + 1.2); drive(f, -Math.sin(f.yaw) * c, -Math.cos(f.yaw) * c, 26); }
      } else if (f.t < m.wind + m.active) {
        if (!f.swung) { f.swung = true; if (m.leap) { f.air = false; f.y0 = 0; f.vx = f.vz = 0; emit('land', f, { force: 1, surface: 'stone' }); sim.shake = Math.max(sim.shake, 0.7); }
          if (m.arc === 'throw') { const lead = d / 17, tx = h.x + h.vx * lead * 0.6 - f.x, tz = h.z + h.vz * lead * 0.6 - f.z, l = Math.hypot(tx, tz) || 1; sim.shots.push({ id: ++ids, type: 'star', from: f, move: m, x: f.x + tx / l * 0.5, y: f.y + 1.35, z: f.z + tz / l * 0.5, vx: tx / l * 17, vy: (h.y + 1.1 - f.y - 1.35) / (d / 17), vz: tz / l * 17, t: 0 }); emit('shoot', f, { up: 1.3, force: 0.6 }); }
          else emit('swing', f, { arc: m.arc, force: clamp(m.dmg / 40, 0.3, 1), up: 1.3 });
          if (m.wave) { for (const o of f.phase > 1 ? [-0.42, 0, 0.42] : [0]) { const a = f.yaw + o; sim.shots.push({ id: ++ids, type: 'wave', from: f, move: { ...m, dmg: 24, block: false }, x: f.x - Math.sin(a) * 2, y: f.y, z: f.z - Math.cos(a) * 2, vx: -Math.sin(a) * 10.5, vy: 0, vz: -Math.cos(a) * 10.5, t: 0 }); } emit('land', f, { force: 1, surface: 'stone' }); sim.shake = Math.max(sim.shake, 0.6); } }
        if (m.arc !== 'throw') strike(f); drive(f, 0, 0, 22);
      } else {
        drive(f, 0, 0, 26); const fo = FOLLOW[m.name]; if (fo && f.next === null) f.next = rand() < fo[1] * (f.kind === 'boss' ? 1 : 0.6 + level * 0.25) && d < 4.6 ? fo[0] : '';
        if (f.next && f.t > m.wind + m.active + m.recover * 0.3) begin(f, f.next);
        else if (f.t > m.wind + m.active + m.recover) { set(f, 'move'); f.think = (f.kind === 'boss' ? rnd(0.5, 1.3) / (f.phase > 1 ? 1.5 : 1) : f.kind === 'shadow' ? rnd(1, 2) : rnd(0.8, 1.9)) * L.wait; }
      }
    } else if (f.state === 'block') { drive(f, f.hurtX * 0.8, f.hurtZ * 0.8, 12); turn(f, yawTo(f, h), 8); if (f.t > 0.4) { set(f, 'move'); f.think = Math.min(f.think, 0.1); } }
    else if (f.state === 'hurt') { const k = Math.max(0, 1 - f.t / 0.22) * 2.6 * f.hurtF; f.vx = f.hurtX * k; f.vz = f.hurtZ * k; if (f.t > 0.35) { set(f, 'move'); f.think = Math.min(f.think, rnd(0.15, 0.7) * L.wait); } }
    else if (f.state === 'stagger') { const k = Math.max(0, 1 - f.t / 0.4) * 2.4 * f.hurtF; f.vx = f.hurtX * k; f.vz = f.hurtZ * k; if (f.t > f.stag) { set(f, 'move'); f.think = 0.35; } }
    if (f.state !== 'attack') { f.air = false; f.y0 = 0; }
    go(f, f.vx * DT, f.vz * DT); stand(f); if (f.y0) f.y += f.y0; else strides(f);
  }
  function stepShots() {
    for (const p of sim.shots) {
      p.t += DT; p.x += p.vx * DT; p.y += p.vy * DT; p.z += p.vz * DT; const l = R.locate(p.x, p.z, 24, loc);
      if (p.type === 'star') { p.vy -= 1.2 * DT; if (p.t > 2.5 || (l && Math.abs(l.t) <= l.hw && p.y < l.y)) { p.over = true; if (l) emit('stick', p, { force: 0.3 }); continue; } } else { if (l) p.y = l.y; if (p.t > 1.7 || !l || Math.abs(l.t) > l.hw) { p.over = true; continue; } }
      if (p.back) { for (const f of sim.foes) if (!f.dead && Math.hypot(f.x - p.x, f.z - p.z) < f.r + 0.25) { p.over = true; hitFoe(f, { ...MOVES.light1, name: 'riposte', dmg: 24 }); break; } continue; }
      const d = Math.hypot(hero.x - p.x, hero.z - p.z); if (!p.hit && d < hero.r + (p.type === 'wave' ? 0.75 : 0.2) && Math.abs(p.y - hero.y - (p.type === 'wave' ? 0 : 1)) < 1.1) {
        const r = hitHero({ x: p.x - p.vx * 0.05, z: p.z - p.vz * 0.05, kind: p.from.kind, k: p.from.k }, p.move, p); if (r) { p.hit = true; if (r === 'parry' && !p.from.dead) { const e = Math.hypot(p.from.x - p.x, p.from.z - p.z) || 1; p.vx = (p.from.x - p.x) / e * 20; p.vz = (p.from.z - p.z) / e * 20; p.vy = 0.5; p.t = 0; p.back = true; } else if (p.type === 'star') p.over = true; }
      }
    }
    if (sim.shots.some(p => p.over)) sim.shots = sim.shots.filter(p => !p.over);
  }

  // ---- the way up ----
  function summon(F, k) {
    for (const [kind, ds, t] of F.waves[k]) { const f = Object.assign(actor(kind, F.s0 + ds, t), { awake: true, combat: true, fight: F, took: 0, lastHit: -9, think: rnd(0.8, 1.6) + (k ? 0.4 : 0), side: 1, sideT: 1, stag: 1, phase: 1, y0: 0 }); f.yaw = yawTo(f, hero); if (kind === 'boss') { set(f, 'intro'); sim.boss = f; } sim.foes.push(f); emit('spawn', f, { wave: k }); }
  }
  function story() {
    const h = hero; if (!sim.fight) {
      const i = sim.done.findIndex((d, j) => !d && h.s > FIGHTS[j].at && h.s < FIGHTS[j].s1); if (i >= 0) { const F = sim.fight = FIGHTS[i]; sim.fightI = i; sim.wave = 0; if (F.back >= 0) { sim.gates[F.back] = 0; emit('gate', h, { gate: F.back, open: 0 }); } summon(F, 0); if (F.boss) emit('gong', h, { force: 1 }); }
    } else if (!sim.foes.some(f => !f.dead && f.fight === sim.fight)) {
      const F = sim.fight; sim.clearT = (sim.clearT || 0) + DT; if (F.waves[sim.wave + 1]) { if (sim.clearT > 0.9) { sim.clearT = 0; summon(F, ++sim.wave); } }
      else if (sim.clearT > (F.boss ? 2.5 : 0.8)) { sim.clearT = 0; sim.done[sim.fightI] = true; sim.gates[F.open] = 1; emit('gate', h, { gate: F.open, open: 1 }); if (F.back >= 0) sim.gates[F.back] = 1; sim.fight = null; sim.checkpoint = Math.min(REST.length - 1, sim.fightI + 1); emit('clear', h, { fight: sim.fightI }); if (!F.boss) h.gourds = Math.max(h.gourds, Math.min(L.gourds, h.gourds + 1)); }
    }
    if (sim.state === 'play' && h.s > GATES[5] + 5.5) { sim.state = 'won'; sim.stateT = 0; emit('victory', h, {}); }
  }
  /** After a defeat: back in front of the last fight, which starts anew. */
  sim.again = () => {
    const h = hero, s = REST[sim.checkpoint], p = R.at(s, 0); for (const f of sim.foes) f.gone = 99; const old = sim.foes; sim.foes = []; sim.shots = []; if (sim.fight && sim.fight.back >= 0) sim.gates[sim.fight.back] = 1; sim.fight = null; sim.boss = null; sim.clearT = 0;
    Object.assign(h, { x: p.x, y: p.y, z: p.z, yaw: p.heading, s, tt: 0, vx: 0, vy: 0, vz: 0, hp: h.maxHp, stamina: 100, gourds: L.gourds, dead: false, ground: true, lock: null, blocking: false, queue: null, power: 0, streak: 0, falling: 0 }); set(h, 'move'); sim.state = 'play'; sim.stateT = 0; sim.slow = 0; emit('again', h); return old;
  };
  sim.step = I => {
    sim.stateT += DT; if (sim.pause > 0) { sim.pause -= DT; hero.queueT += 0; if (I.light || I.heavy || I.dodge) { hero.queue = I.dodge ? 'dodge' : I.heavy ? 'heavy' : 'light'; hero.queueT = 0.3; } return; } // a breath of standstill makes a hit heavy
    sim.time += DT; sim.shake = Math.max(0, sim.shake - DT * 1.9);
    if (!hero.dead) stepHero(sim.state === 'won' ? NONE : I); else hero.t += DT; for (const f of sim.foes) stepFoe(f); apart(); stepShots(); if (!hero.dead) story();
  };
  return sim;
}
export const NONE = Object.freeze({ mx: 0, mz: 0, camYaw: 0, sprint: false, walk: false, block: false, light: false, heavy: false, dodge: false, drink: false, lock: false, next: 0 });
