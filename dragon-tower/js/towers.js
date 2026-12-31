// Five gatehouses, the great Dragon Tower, courts and arena dressing. Geometry comes packed from tools/towers_build.py.
// createTowers resolves when the far copies stand (0.5 MB); the near ones follow in the background, nearest first (`ready` = all there).
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { at, PIECES } from './route.js';
import { surface as plainSurface } from './materials.js';
import { createTowerLife } from './tower-life.js';

const BASE = new URL('../assets/towers/', import.meta.url), breathe = () => new Promise(r => setTimeout(r));
const C = (r, g, b) => new THREE.Color().setRGB(r, g, b);
const SLOTS = { // name in the file -> material
  granite: ['granite', { moss: .45 }], wood: ['wood', {}], woodv: ['wood', { grain: 'y' }], plaster: ['plaster', {}], earth: ['earth', {}], rooftile: ['rooftile', { moss: .3 }],
  lacquer: ['wood', { color: C(1.75, .50, .36) }], metal: ['metal', { color: C(.95, .88, .72) }], gilt: ['metal', { color: C(2.0, 1.5, .78) }],
};
const GATES = PIECES.filter(p => p.kind === 'tower').map(p => (p.s0 + p.s1) / 2), KEEP = PIECES.find(p => p.kind === 'keep');

export async function createTowers(ctx) {
  const surface = ctx.materials?.surface || plainSurface, object3D = new THREE.Group(), mats = {}, groups = {}, solids = []; object3D.name = 'towers';
  const mat = (slot, far) => mats[slot + (far && slot === 'granite' ? 'F' : '')] ??= surface(SLOTS[slot][0], { tint: 'attr', bake: true, ...SLOTS[slot][1], ...(far && slot === 'granite' ? { courses: [.95, .5, .03] } : {}) });
  const place = (o, s) => { const p = at(s); o.position.set(p.x, p.y, p.z); o.rotation.y = p.heading; o.updateMatrixWorld(true); return o; };

  await MeshoptDecoder.ready;
  async function load(file) {
    const r = await fetch(new URL(file + '.bin', BASE)); if (!r.ok) throw new Error('towers: ' + file + ' ' + r.status);
    const buf = await r.arrayBuffer(), hl = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), at0 = 4 + hl; head.meshes = {};
    for (const p of head.parts) {
      const g = head.meshes[p.name] = new THREE.Group();
      for (const [slot, d] of Object.entries(p.slots)) { g.add(mesh(p, slot, d, new Uint8Array(buf, at0 + d.v[0], d.v[1]), new Uint8Array(buf, at0 + d.i[0], d.i[1]))); await breathe(); }
    }
    return head;
  }
  const HALF = Float32Array.from({ length: 256 }, (_, i) => i / 255), HF = typeof Float16Array !== 'undefined', toHalf = f => HF ? Uint16Array.from(HALF, v => THREE.DataUtils.toHalfFloat(f(v))) : HALF.map(f), T0 = toHalf(v => v * 2), T1 = toHalf(v => v * 2 - 1), T2 = toHalf(v => v), sq = Uint8Array.from(HALF, v => Math.round(v * v * 255));
  function mesh(p, slot, d, v, i) {
    const n = d.n, raw = new Uint8Array(n * 20), wide = n > 65535, idx = new Uint8Array(d.m * (wide ? 4 : 2)); MeshoptDecoder.decodeVertexBuffer(raw, n, 20, v); MeshoptDecoder.decodeIndexBuffer(idx, d.m, wide ? 4 : 2, i);
    const s16 = new Int16Array(raw.buffer), s8 = new Int8Array(raw.buffer), pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), tint = HF ? new Uint16Array(n * 4) : new Float32Array(n * 4), bake = new Uint8Array(n * 4), [ox, oy, oz] = p.off, q = p.q;
    for (let k = 0; k < n; k++) {
      const a = k * 10, b = k * 20, c = k * 3, e = k * 4; pos[c] = s16[a] * q + ox; pos[c + 1] = s16[a + 1] * q + oy; pos[c + 2] = s16[a + 2] * q + oz; nor[e] = s8[b + 8]; nor[e + 1] = s8[b + 9]; nor[e + 2] = s8[b + 10];
      tint[e] = T0[raw[b + 12]]; tint[e + 1] = T1[raw[b + 13]]; tint[e + 2] = T2[raw[b + 14]]; tint[e + 3] = T2[raw[b + 15]]; bake[e] = sq[raw[b + 16]]; bake[e + 1] = sq[raw[b + 17]];
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('aTint', new THREE.BufferAttribute(HF ? new Float16Array(tint.buffer) : tint, 4)); g.setAttribute('aBake', new THREE.BufferAttribute(bake, 4, true));
    g.setIndex(new THREE.BufferAttribute(wide ? new Uint32Array(idx.buffer) : new Uint16Array(idx.buffer), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, mat(slot, p.lod > 0)); m.castShadow = m.receiveShadow = true; m.name = p.name + '-' + slot; m.matrixAutoUpdate = false; return m;
  }

  const first = await load('first'), lifeParts = [];
  for (const [name, m] of Object.entries(first.meta)) {
    const g = groups[name] = place(new THREE.Group(), m.origin.s); g.name = name; g.userData = { s: m.origin.s, near: null, far: null, court: name.startsWith('dress') }; object3D.add(g);
    if (first.meshes[name]) { g.userData[g.userData.court ? 'near' : 'far'] = first.meshes[name]; g.add(first.meshes[name]); }
    const w = new THREE.Vector3(); for (const [x, z, r] of m.obstacles || []) { w.set(x, 0, z).applyMatrix4(g.matrixWorld); solids.push({ x: w.x, z: w.z, r, s: m.origin.s - z }); }
    lifeParts.push({ name, matrix: g.matrixWorld, s: m.origin.s, ...m.life });
  }
  // Doors. Gatehouses: at the way out, they swing forward into the porch. Keep: they swing in, away from the arena.
  const gates = [...GATES.map(s => ({ s, keep: false })), { s: KEEP.s0 + 12.6, keep: true }].map((g, i) => {
    const o = place(new THREE.Group(), g.s), src = first.meshes[g.keep ? 'door1' : 'door0'], leaves = [-1, 1].map(side => {
      const l = new THREE.Group(); for (const m of src.children) { const c = new THREE.Mesh(m.geometry, m.material); c.castShadow = c.receiveShadow = true; l.add(c); }
      l.position.set(side * (g.keep ? 2.2 : 1.655), 0, g.keep ? 11.3 : -3.8); if ((side > 0) !== g.keep) l.scale.x = -1; o.add(l); return l;
    }); object3D.add(o); return { i, o, leaves, keep: g.keep, want: 0, now: -1 };
  });
  function swing(g) { const a = g.now * g.now * (3 - 2 * g.now) * Math.PI / 2; g.leaves[0].rotation.y = g.keep ? Math.PI + a : a; g.leaves[1].rotation.y = g.keep ? Math.PI - a : -a; }

  const life = await createTowerLife(ctx, lifeParts); object3D.add(life.object3D);
  let detail = ctx.detail ?? 1, since = 9; const loaded = new Set(); ctx.progress?.('towers', .3);
  const ready = (async () => { // the rest: nearest to the player first
    const todo = ['tower1', 'tower2', 'tower3', 'tower4', 'tower5', 'keep'];
    while (todo.length) {
      const s = ctx.playerS || 0; todo.sort((a, b) => Math.abs(groups[a].userData.s - s) - Math.abs(groups[b].userData.s - s)); const n = todo.shift(), f = await load(n);
      for (const [name, m] of Object.entries(f.meshes)) { groups[name].userData.near = m; m.visible = false; groups[name].add(m); } loaded.add(n); since = 9; ctx.progress?.('towers', .3 + .7 * loaded.size / 6);
    }
  })(); ready.catch(e => console.error(e));

  const v = new THREE.Vector3();
  function choose() { // near or far copy, with a margin so that it does not flip back and forth
    const cam = ctx.camera.getWorldPosition(v), k = .55 + .45 * detail;
    for (const g of Object.values(groups)) {
      const u = g.userData, d = Math.hypot(g.position.x - cam.x, g.position.z - cam.z), keep = g.name === 'keep', R = (keep ? 118 : u.court ? 90 : 66) * k * (u.on ? 1.08 : 1); u.on = d < R && !!u.near;
      if (u.near) u.near.visible = u.on; if (u.far) u.far.visible = !u.on;
    }
  }
  return {
    object3D, obstacles: solids, ready, lanterns: life.lanterns, lights: life.lights,
    /** i = 0..4 gatehouses, 5 the keep; open 0..1. Moves there like a heavy door, or at once with `now`. */
    setGate(i, open, now = false) { const g = gates[i]; if (!g) return; g.want = Math.min(1, Math.max(0, open)); if (now) { g.now = g.want; swing(g); life.gate(i, g.now); } },
    gateOpen: i => gates[i].now,
    update(dt, c = ctx) {
      if ((since += dt) > .2) { since = 0; choose(); }
      for (const g of gates) if (g.now !== g.want) { const st = Math.min(dt, .1) * .9; g.now = g.now < 0 ? g.want : g.now + Math.max(-st, Math.min(st, g.want - g.now)); swing(g); life.gate(g.i, g.now); }
      life.update(dt, c);
    },
    setDetail(d) { detail = d; since = 9; life.setDetail(d); },
    stats() { let draws = 0, tris = 0; object3D.traverseVisible(o => { if (o.isMesh && o.count !== 0) { draws++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : g.isInstancedBufferGeometry ? g.instanceCount : 1); } }); return { draws, tris: Math.round(tris), loaded: loaded.size }; },
  };
}
