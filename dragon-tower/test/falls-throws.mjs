// node --import ./test/falls-node.mjs test/falls-throws.mjs [throws=200] [seed=1] [real]
// Throws fighters at different places and speeds. Counts parts in the ground, torn joints, joints bent the wrong way
// and bodies that never lie still. All must be 0. `real` uses js/characters.js instead of the stand-in figure.
import * as THREE from 'three'; import * as R from '../js/route.js'; import { landHeight } from '../js/land-height.js';
import { createFalls } from '../js/falls.js'; import { groundAt, builtLand } from '../js/falls-ground.js'; import { createFigure } from './falls-figure.js';
const count = +process.argv[2] || 200, r = R.rng(+process.argv[3] || 1), only = process.argv[4] ? +process.argv[4] : -1, scene = new THREE.Scene();
let t0 = performance.now(); const falls = await createFalls({ scene }); console.log('engine', falls.engine, 'ready in', (performance.now() - t0 | 0) + ' ms');
{ const e = []; for (let i = 0; i < 4000; i++) { const s = r() * R.LENGTH, p = R.at(s, (r() < 0.5 ? -1 : 1) * (R.halfWidth(s) + 4 + r() * 16)); e.push(Math.abs(landHeight(p.x, p.z) - builtLand(p.x, p.z))); } e.sort((a, b) => a - b); console.log('built land against the exact land, m: middle', e[2000].toFixed(3), '95%', e[3800].toFixed(3), 'worst', e[3999].toFixed(3)); }
const slice = []; for (let s = 0; s < R.LENGTH; s += 10) falls.prepare(s);
while (falls.stats().waiting) { t0 = performance.now(); falls.update(0); slice.push(performance.now() - t0); }
const pct = (a, p) => { const b = [...a].sort((x, y) => x - y); return +(b[Math.min(b.length - 1, Math.floor(b.length * p))] || 0).toFixed(3); };
console.log('ground of the whole path:', slice.length, 'slices, ms middle/99%/worst', pct(slice, .5), pct(slice, .99), pct(slice, 1), '| bodies', falls.stats().bodies);
const { J, figures } = falls.debug, KIND = ['ronin', 'spearman', 'shadow', 'hero', 'boss'], v = () => new THREE.Vector3(), a = v(), b = v(), c = v(), d = v(), q = new THREE.Quaternion();
const bad = { ground: 0, torn: 0, wrong: 0, restless: 0, lost: 0 }, worst = { deep: 0, apart: 0, knee: 0, rest: 0, bone: 0 }, startMs = [], stepMs = [], restT = [], ends = [], notes = [];
const inside = (x, y, z, rad, moving) => { // how deep a ball of a part is in the exact ground, by its middle
  const l = R.locate(x, z, 24); if (!l) return builtLand(x, z) - y; const t = Math.abs(l.t);
  if (l.dist > t + 0.3) return -1; const p = l.piece;
  if (l.on) return groundAt(x, z, y) - (y - rad);
  if (t > l.hw + R.PARAPET_W + 0.02) return p.kind === 'tower' ? -1 : p.kind === 'gap' && t < l.hw + 1.6 ? p.y0 - R.GAP_DEPTH - (y - rad) : builtLand(x, z) - y;
  const top = groundAt(x, z); return p.kind === 'gap' ? -1 : t > l.hw + 0.02 && t < l.hw + R.PARAPET_W - 0.02 && y > l.y - R.WALL_H && y < top ? Math.min(t - l.hw, l.hw + R.PARAPET_W - t, top - y) : -1;
};
function check(f, name, note) {
  let deep = 0, apart = 0, knee = 0, who = '', joint = '';
  for (let i = 0; i < f.n; i++) {
    const k = i * 7, cap = f.cap[i]; a.set(0, cap.half, 0).applyQuaternion(q.fromArray(f.cur, k + 3)); b.fromArray(f.cur, k);
    for (const w of [-1, 0, 1]) { const e = inside(b.x + a.x * w, b.y + a.y * w, b.z + a.z * w, cap.r); if (e > deep) { deep = e; const l = R.locate(b.x + a.x * w, b.z + a.z * w, 24); who = f.parts[i].seg.name + w + ' s' + l?.s.toFixed(2) + ' t' + l?.t.toFixed(2) + ' hw' + l?.hw.toFixed(2) + ' dy' + (b.y + a.y * w - l?.y).toFixed(2); } }
    const con = f.cons[i]; if (!con) continue; const j = con.con, u = f.bodies[f.parts[i].up.i], o = f.bodies[i];
    const L = (m, g) => { const p = m(); return g.set(p.GetX(), p.GetY(), p.GetZ()); };
    L(() => con.hinge ? j.GetLocalSpacePoint1() : j.GetLocalSpacePosition1(), c).applyQuaternion(q.fromArray(f.cur, f.parts[i].up.i * 7 + 3)).add(a.fromArray(f.cur, f.parts[i].up.i * 7));
    L(() => con.hinge ? j.GetLocalSpacePoint2() : j.GetLocalSpacePosition2(), d).applyQuaternion(q.fromArray(f.cur, k + 3)).add(b.fromArray(f.cur, k)); const gapNow = c.distanceTo(d); if (gapNow > apart) { apart = gapNow; joint = f.parts[i].seg.name; }
    if (con.hinge) { const g = j.GetCurrentAngle(); knee = Math.max(knee, -g, g - f.parts[i].joint.max * Math.PI / 180);
      // and once more from the bones alone: the lower limb must be on its natural side of the straight line
      const p = f.parts[i], qa = f.wq[p.up.i], up = a.copy(p.dirUp).applyQuaternion(qa), low = b.copy(p.dirOwn).applyQuaternion(f.wq[i]), ax = d.copy(f.axes[i]).applyQuaternion(qa); c.crossVectors(up, low); if (f.t > 0.6) worst.bone = Math.max(worst.bone, -Math.asin(Math.max(-1, Math.min(1, c.dot(ax)))) ); }
  }
  worst.deep = Math.max(worst.deep, deep); worst.apart = Math.max(worst.apart, apart); if (f.t > 0.5) worst.knee = Math.max(worst.knee, knee);
  return { deep, apart, knee: f.t > 0.5 ? knee : 0, who, joint };
}
for (let n = 0; n < count; n++) {
  const kind = KIND[n % 5 === 4 ? (n % 15 === 14 ? 4 : 3) : n % 3], fig = createFigure(kind, r), place = n % 8;
  // where: stairs up and down, courts, near the parapet, beside the planks, and over the wall
  const st = R.PIECES.filter(p => p.kind === 'stairs'), gapP = R.PIECES.find(p => p.kind === 'gap'); let s = place < 4 ? (p => p.s0 + 1 + r() * (p.len - 1))(st[n % st.length]) : r() * (R.LENGTH - 2) + 1, t = (r() * 2 - 1) * Math.max(0.2, R.halfWidth(s) - 0.4), lift = 0;
  if (place === 6) { s = gapP.s0 + 1.6 + r() * 2.8; t = (r() < 0.5 ? -1 : 1) * (1.2 + r()); lift = R.GAP_DEPTH; } if (place === 7) { t = (r() < 0.5 ? -1 : 1) * (R.halfWidth(s) + 0.1); lift = R.PARAPET_H; if (R.pieceAt(s).kind === 'tower' || R.pieceAt(s).kind === 'gap') { t = 0; lift = 0; } }
  const p = R.at(s, t), yaw = r() * 6.28, sp = r() * 6, dir = r() * 6.28, blow = v().set(Math.cos(dir), 0.15 + r() * 0.5, Math.sin(dir)).multiplyScalar(r() * r() * 11), va = r() * 6.28;
  if (place === 7) blow.set(p.rx * Math.sign(t) * 4, 1, p.rz * Math.sign(t) * 4); if (place === 6) blow.multiplyScalar(0.1);
  const actor = { kind, seed: n, x: p.x, y: p.y + lift + (r() < 0.2 ? r() * 1.5 : 0), z: p.z, yaw, vx: Math.cos(va) * sp, vy: place === 6 ? -2 : 0, vz: Math.sin(va) * sp };
  fig.pose(); fig.object3D.position.set(actor.x, actor.y, actor.z); fig.object3D.rotation.y = yaw; scene.add(fig.object3D);
  const before = fig.segments.map(g => g.bone.quaternion.clone()); if (only >= 0 && n !== only) { scene.remove(fig.object3D); continue; }
  t0 = performance.now(); falls.start(fig, actor, blow); startMs.push(performance.now() - t0); const f = figures.at(-1), rec = { deep: 0, apart: 0, knee: 0 }, when = {};
  let k = 0; for (; k < 60 * 10 && !f.asleep; k++) { t0 = performance.now(); falls.update(1 / 60); stepMs.push(performance.now() - t0); const e = check(f); for (const m in rec) if (e[m] > rec[m]) { rec[m] = e[m]; when[m] = f.t.toFixed(2) + (m === 'deep' ? ' ' + e.who : m === 'apart' ? ' ' + e.joint : ''); } if (only >= 0 && (k < 8 || k % 6 === 0 || k > 590)) console.log(k, e.deep.toFixed(3), e.who, e.apart.toFixed(3), e.joint, e.knee.toFixed(3), [...f.cur.slice(0, 3)].map(x => x.toFixed(2)).join(), 'v', Math.max(...f.parts.map((p, i) => Math.hypot(...[0, 1, 2].map(j => f.cur[i * 7 + j] - f.prev[i * 7 + j])) * 60)).toFixed(2)); }
  const w = { deep: rec.deep > 0.05, apart: rec.apart > 0.03, knee: rec.knee > 4 * Math.PI / 180, rest: !f.asleep }; restT.push(f.t);
  if (w.deep) bad.ground++; if (w.apart) bad.torn++; if (w.knee) bad.wrong++; if (w.rest) { bad.restless++; let m = 0, at = 0; for (let i = 0; i < f.n * 7; i++) if (i % 7 < 3 && Math.abs(f.cur[i] - f.prev[i]) > m) { m = Math.abs(f.cur[i] - f.prev[i]); at = i; } console.log('restless', f.parts[at / 7 | 0].seg.name, (m * 60).toFixed(3), 'm/s, still', f.still, f.parts.map((p, i) => { const l = R.locate(f.cur[i * 7], f.cur[i * 7 + 2], 24); return l ? p.seg.name + ' ' + l.s.toFixed(2) + ' ' + l.t.toFixed(2) + ' ' + (f.cur[i * 7 + 1] - l.y).toFixed(2) + ' v' + ([0, 1, 2].map(j => ((f.cur[i * 7 + j] - f.prev[i * 7 + j]) * 60).toFixed(1))).join() : 'far'; }).join(' | ')); } if (Object.values(w).some(Boolean)) notes.push([n, kind, R.pieceAt(s).id, place, Object.keys(rec).map(m => m + ' ' + rec[m].toFixed(3) + ' @' + when[m]).join(), f.t.toFixed(2)]);
  ends.push([f.cur[0] - actor.x, f.cur[2] - actor.z, f.cur[4]].map(x => x.toFixed(1)).join());
  falls.stop(fig); if (fig.ragdoll || fig.segments.some((g, i) => g.bone.quaternion.angleTo(before[i]) > 1e-3)) bad.lost++; scene.remove(fig.object3D);
}
for (const x of notes.slice(0, 25)) console.log('BAD', JSON.stringify(x));
console.log({ throws: startMs.length, bad, worst, startMs: [pct(startMs, .5), pct(startMs, .95), pct(startMs, 1)], frameMs: [pct(stepMs, .5), pct(stepMs, .99), pct(stepMs, 1)], restSeconds: [pct(restT, .5), pct(restT, .95), pct(restT, 1)], different: new Set(ends).size, stats: falls.stats(), wasmMB: falls.debug.memory() / 1048576 });
if (only < 0) { // six at once, and a pile of loose things
  const ms = [], st = []; for (let round = 0; round < 6; round++) { const o = R.at(20 + round * 80, 0); for (let i = 0; i < 7; i++) { const g = createFigure(KIND[i % 5], r); g.pose(); g.object3D.position.set(o.x + (i % 3 - 1) * 0.9, o.y, o.z + (i / 3 | 0) * 0.9); scene.add(g.object3D); t0 = performance.now(); falls.start(g, { kind: KIND[i % 5], seed: i, x: g.object3D.position.x, y: o.y, z: g.object3D.position.z, vx: 0, vy: 0, vz: 0 }, a.set(r() * 6 - 3, 2, r() * 6 - 3)); st.push(performance.now() - t0); }
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1, 0.008)); m.position.set(o.x, o.y + 1.3, o.z); falls.looseThing(m, a.set(r() * 4 - 2, 2, r() * 4 - 2)); }
    for (let i = 0; i < 400; i++) { t0 = performance.now(); falls.update(1 / 60); ms.push(performance.now() - t0); } }
  let under = 0, awake = 0; for (const g of falls.debug.things) { if (g.cur[1] < groundAt(g.cur[0], g.cur[2]) - 0.03) under++; if (g.body && !g.asleep) awake++; }
  console.log('six at once: ms middle/95%/worst', pct(ms, .5), pct(ms, .95), pct(ms, 1), '| start', pct(st, .5), pct(st, 1), '| things under the ground', under, 'awake', awake, falls.stats());
}
process.exit(Object.values(bad).some(Boolean) ? 1 : 0);
