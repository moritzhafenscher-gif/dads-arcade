// The scripted 96 s for the sound tests: walk, run, stairs, gatehouse, a fight, planks with a jump, the boss, the end.
import { PIECES, at, pieceAt } from '../js/route.js'; import { MOVES } from '../js/moves.js';
const P = Object.fromEntries(PIECES.map(p => [p.id, p]));
// [from s, seconds, start metre, metres per second]
export const LEGS = [[0, 6, 4, 1.9], [6, 5, P.p1.s0, 5.2], [11, 6, P.s1.s0, 2.6], [17, 5, P.tower1.s0, 3.4], [22, 26, P.court1.s0 + 9, .5], [48, 5, P.court1.s0 + 16, 1.7], [53, 3, P.gap1.s0 - 2, 3], [56, 1, P.gap1.s1 + 1, 5.2], [57, 3, P.p5.s0 + 3, 5.2], [60, 3, P.s6.s1 - 8, 2.7], [63, 26, P.arena.s0 + 12, .3], [89, 7, P.arena.s0 + 22, .6]];
export function script(emit) {
  const ev = [], add = (t, n, e = {}) => ev.push([t, n, e]);
  // one exchange: who swings what at which second, and how it ends
  const cut = (t, who, move, end, x = 0, z = -2) => { const m = MOVES[move], w = Math.min(1, m.dmg / 46), T = t + m.wind; add(T, 'swing', { kind: who, arc: m.arc, force: w, rx: who === 'hero' ? 0 : x, rz: who === 'hero' ? 0 : z }); if (end) add(T + m.active * .6, end, { force: Math.min(1, w + .2), kind: who === 'hero' ? 'ronin' : 'hero', rx: x * .6, rz: z * .6 }); if (end === 'flesh' && w > .3) add(T + .14, 'grunt', { kind: 'ronin', rx: x, rz: z, force: .7 }); };
  let t = 23.2; const E = [['ronin', 1.2, -1.8], ['spearman', -1.6, -2.4], ['shadow', 5, -7]];
  for (let i = 0; i < 10; i++) { const [k, x, z] = E[i % 3]; cut(t, k, ['cutR', 'stab', 'star', 'cutL', 'sweep'][i % 5], ['block', 'clang', 'block', 'hurt', 'clang'][i % 5], x, z); cut(t + .9, 'hero', 'light1', i % 2 ? 'flesh' : 'armour', x, z); cut(t + 1.2, 'hero', 'light2', i % 3 ? 'armour' : 'flesh', x, z); if (i % 2) cut(t + 1.5, 'hero', i % 4 === 1 ? 'heavy' : 'light3', i === 5 ? 'break' : 'flesh', x, z); if (i === 3 || i === 6 || i === 9) add(t + 2.2, 'die', { kind: k, rx: x, rz: z }); t += 2.38; }
  add(49, 'drink'); add(50.2, 'heal'); add(56, 'land', { force: .75, surface: 'stone' }); add(17.2, 'gate', { rx: 0, rz: -12 });
  add(63.4, 'gong', { rx: 0, rz: -14 }); add(65, 'roar', { kind: 'boss', rx: 0, rz: -12, force: 1 }); t = 68.5;
  for (const [m, end] of [['bossR', 'block'], ['bossL', 'clang'], ['bossOver', 'whoosh'], ['bossThrust', 'hurt'], ['bossSlam', 'hit'], ['bossR', 'clang'], ['bossSweep', 'whoosh'], ['bossLeap', 'break']]) { cut(t, 'boss', m, end, .5, -3); if (m === 'bossSlam' || m === 'bossLeap') add(t + MOVES[m].wind + .1, 'land', { kind: 'boss', rx: .5, rz: -3, force: 1 }); cut(t + 1.3, 'hero', 'light1', 'armour', .5, -2.6); cut(t + 1.65, 'hero', 'heavy', 'flesh', .5, -2.6); t += 2.35; }
  add(87.6, 'die', { kind: 'boss', rx: .5, rz: -3 }); add(88.9, 'land', { kind: 'boss', rx: .5, rz: -4, force: .9 }); add(89.6, 'victory');
  for (let k = 0; k < 40; k++) { const u = 23 + k * .62; add(u, 'step', { kind: E[k % 2][0], rx: E[k % 2][1] * 1.3, rz: E[k % 2][2] * 1.3, force: .4 }); } for (let k = 0; k < 26; k++) add(63 + k * .86, 'step', { kind: 'boss', rx: .5 + (k % 5) * .3, rz: -9 + Math.min(6, k * .8), force: .7 });
  ev.sort((a, b) => a[0] - b[0]);
  const a = {}, L = { x: 0, y: 0, z: 0, yaw: 0 }, st = { listener: L }; let i = 0, foot = 0, odo = 0, lastStep = -9;
  return (time, dt) => {
    const leg = LEGS.findLast(l => time >= l[0]) || LEGS[0], s = leg[2] + (time - leg[0]) * leg[3]; at(s, 0, a); const fight = time > 23 && time < 46.6, boss = time > 63.4 && time < 88, speed = fight || boss ? 1.6 + 1.4 * Math.sin(time * 1.7) ** 2 : leg[3], ground = !(time > 55.2 && time < 56);
    L.x = a.x - a.fx * 3.6; L.y = a.y + 1.9; L.z = a.z - a.fz * 3.6; L.yaw = a.heading; const piece = pieceAt(s);
    Object.assign(st, { s, piece, speed: ground ? speed : 6, ground, combat: fight ? Math.min(1, .35 + (time - 23) * .035) : boss && time > 67 ? 1 : 0, boss, hp: time > 84 && time < 88 ? .2 : .8, time: time + 40 });
    const place = e => { if (e.rx !== undefined) { e.x = a.x + a.rx * e.rx - a.fx * e.rz; e.z = a.z + a.rz * e.rx - a.fz * e.rz; } else { e.x = a.x; e.z = a.z; } e.y = a.y + 1; return e; };
    if (ground) odo += speed * dt; const stride = .62 + .16 * speed; if (odo - foot > stride) { foot = odo; emit('step', place({ kind: 'hero', force: Math.min(1, .15 + speed / 7), surface: piece.kind === 'stairs' ? 'stairs' : piece.kind === 'gap' ? 'wood' : time > 57 && time < 60 ? 'leaves' : piece.kind === 'court' ? undefined : 'stone' })); }
    while (i < ev.length && ev[i][0] <= time) { emit(ev[i][1], place(ev[i][2])); i++; } return st;
  };
}
