// Pieces that fly off, fall, jump and come to rest: one instanced draw for a whole game.
import * as THREE from 'three';
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), a = new THREE.Vector3(), b = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
/** floor(x, z) = height of the ground. add(x, y, z, vx, vy, vz, w, h, d, colour, seconds). onHit(x, y, z, force) */
export function createChips(n, material, { floor = () => 0, g = 15, onHit = null, geometry = new THREE.BoxGeometry(1, 1, 1) } = {}) {
  const mesh = new THREE.InstancedMesh(geometry, material, n); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; M.makeScale(0, 0, 0); for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, M); mesh.setColorAt(i, C.set(0xffffff)); } const P = Array.from({ length: n }, () => ({ t: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3(), rest: 0 })); let k = 0, any = false;
  return { mesh,
    add(x, y, z, vx, vy, vz, w, h, d, col, t = 3) { const i = k++ % n, p = P[i], r = Math.random; Object.assign(p, { t, x, y, z, vx, vy, vz, rest: 0 }); p.q.setFromEuler(E.set(r() * 6, r() * 6, r() * 6)); p.w.set(r() - .5, r() - .5, r() - .5).multiplyScalar(20); p.s.set(w, h, d); mesh.setColorAt(i, C.set(col)); mesh.instanceColor.needsUpdate = true; any = true; },
    clear() { for (const p of P) if (p.t > 0) p.t = .01; },
    update(dt) { if (!any || !dt) return; any = false; for (let i = 0; i < n; i++) { const p = P[i]; if (p.t < 0) continue; any = true; p.t -= dt; if (!p.rest) { p.vy -= g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const w = p.w.length(); if (w > .01) p.q.premultiply(Q.setFromAxisAngle(a.copy(p.w).divideScalar(w), w * dt)); const f = floor(p.x, p.z) + p.s.y * .5; if (p.y < f) { p.y = f; if (p.vy < -2.5) onHit?.(p.x, p.y, p.z, Math.min(1, -p.vy / 9)); p.vy *= -.3; p.vx *= .6; p.vz *= .6; p.w.multiplyScalar(.55); if (p.vx * p.vx + p.vy * p.vy + p.vz * p.vz < .3) { p.rest = 1; p.q.premultiply(Q.setFromUnitVectors(a.set(0, 1, 0).applyQuaternion(p.q), UP)); } } }
      const s = Math.min(1, Math.max(0, p.t) * 2.5); mesh.setMatrixAt(i, s ? M.compose(a.set(p.x, p.y, p.z), p.q, b.copy(p.s).multiplyScalar(s)) : M.makeScale(0, 0, 0)); } mesh.instanceMatrix.needsUpdate = true; } };
}
