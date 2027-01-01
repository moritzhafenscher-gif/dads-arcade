// Building blocks for every game: thousands of boxes, tubes and sculpted things become a few instanced draws, cut into chunks so that what is out of sight costs nothing.
import * as THREE from 'three';
import { surface } from './materials.js';
import { rng } from './route.js';
import { limitShadow } from './env.js';
const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
const BOX = new THREE.BoxGeometry(1, 1, 1), TUBE = new THREE.CylinderGeometry(1, 1, 1, 10, 1, false), ROUND = new THREE.CylinderGeometry(1, 1, 1, 28, 1, false);
export function createKit({ seed = 5 } = {}) {
  const r = rng(seed), lots = new Map(), group = new THREE.Group(), mats = {};
  const kit = {
    group, mats, r, chunk: 0, age: .35,
    /** name -> material. shape: 'box' | 'tube' | 'round' | geometry. shadow: 2 all maps, 1 near 38 m, 0 near 8 m, -1 none */
    def(name, kind, o = {}, { shape = 'box', shadow = 2 } = {}) { const geo = shape === 'box' ? BOX : shape === 'tube' ? TUBE : shape === 'round' ? ROUND : shape; mats[name] = { m: kind.isMaterial ? kind : surface(kind, { space: 'object', tint: 'attr', edge: shape === 'box', ...o }), geo, shadow, paint: !!o.paint }; return kit; },
    put(name, m, paint, age = kit.age) { const k = name + '|' + kit.chunk; let l = lots.get(k); if (!l) lots.set(k, l = { name, m: [], t: [], p: [] }); l.m.push(...m.elements); l.t.push(.88 + r() * .24, r() * 1.2 - .6, age + (r() - .5) * .3, Math.floor(r() * 997)); if (paint !== undefined) C.set(paint); else C.setRGB(.3, .3, .3); l.p.push(C.r, C.g, C.b); return kit; },
    /** Box with its middle at x y z; w along ax, h along ay, d along az = ax x ay. */
    box(name, x, y, z, w, h, d, paint, yaw = 0, age) { const c = Math.cos(yaw), s = Math.sin(yaw); M.set(c * w, 0, s * d, x, 0, h, 0, y, -s * w, 0, c * d, z, 0, 0, 0, 1); return kit.put(name, M, paint, age); },
    /** Bar from a to b: w = level width, h = height of the section. Its length lies on local z. */
    bar(name, a, b, w, h, paint, up = UP, age, dx = 0, dy = 0) { Z.subVectors(b, a); const l = Z.length(); Z.divideScalar(l); X.crossVectors(up, Z); if (X.lengthSq() < 1e-6) X.set(1, 0, 0); X.normalize(); Y.crossVectors(Z, X); const cx = (a.x + b.x) / 2 + X.x * dx + Y.x * dy, cy = (a.y + b.y) / 2 + X.y * dx + Y.y * dy, cz = (a.z + b.z) / 2 + X.z * dx + Y.z * dy; M.set(X.x * w, Y.x * h, Z.x * l, cx, X.y * w, Y.y * h, Z.y * l, cy, X.z * w, Y.z * h, Z.z * l, cz, 0, 0, 0, 1); return kit.put(name, M, paint, age); },
    /** I-beam: web and two flanges. */
    beam(name, a, b, w, h, paint, up = UP, age, t = .018) { kit.bar(name, a, b, t, h - 2 * t, paint, up, age); kit.bar(name, a, b, w, t * 1.3, paint, up, age, 0, h / 2 - t / 2); return kit.bar(name, a, b, w, t * 1.3, paint, up, age, 0, -h / 2 + t / 2); },
    tube(name, a, b, rad, paint, age) { Y.subVectors(b, a); const l = Y.length(); Y.divideScalar(l); X.crossVectors(Y, Math.abs(Y.y) > .9 ? Z.set(0, 0, 1) : UP).normalize(); Z.crossVectors(X, Y); M.set(X.x * rad, Y.x * l, Z.x * rad, (a.x + b.x) / 2, X.y * rad, Y.y * l, Z.y * rad, (a.y + b.y) / 2, X.z * rad, Y.z * l, Z.z * rad, (a.z + b.z) / 2, 0, 0, 0, 1); return kit.put(name, M, paint, age); },
    at(name, x, y, z, yaw = 0, s = 1, paint) { const c = Math.cos(yaw) * s, n = Math.sin(yaw) * s; M.set(c, 0, n, x, 0, s, 0, y, -n, 0, c, z, 0, 0, 0, 1); return kit.put(name, M, paint); },
    /** Makes the meshes. */
    done() {
      for (const l of lots.values()) { const d = mats[l.name], n = l.m.length / 16, g = new THREE.BufferGeometry().copy(d.geo); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(l.t), 4)); if (d.paint) g.setAttribute('aPaint', new THREE.InstancedBufferAttribute(new Float32Array(l.p), 3));
        const m = new THREE.InstancedMesh(g, d.m, n); m.instanceMatrix.array.set(l.m); m.castShadow = d.shadow >= 0; m.receiveShadow = true; m.computeBoundingSphere(); if (d.shadow < 2) limitShadow(m, Math.max(0, d.shadow)); m.matrixAutoUpdate = false; group.add(m); } lots.clear(); return group;
    },
  }; return kit;
}
