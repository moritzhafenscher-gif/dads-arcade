// Small things of a fight: the shine that follows a blade, sparks, dust, drops, throwing stars. All in few draws, no memory while playing.
import * as THREE from 'three';
import { SUN_DIR } from './env.js';
import { rng } from './route.js';
const MAX = 520, LONG = 18;

export function createFx() {
  const object3D = new THREE.Group(), r = rng(404), R = (a, b) => a + r() * (b - a);
  // particles: quads that face the camera, stretched along their speed. alpha 0 = glows (added), 1 = covers
  const base = new THREE.InstancedBufferGeometry(); base.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); base.setIndex([0, 1, 2, 0, 2, 3]);
  const mk = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; }, aPos = mk(4), aVel = mk(4), aCol = mk(4); base.setAttribute('aPos', aPos); base.setAttribute('aVel', aVel); base.setAttribute('aCol', aCol); base.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false,
    vertexShader: `attribute vec4 aPos, aVel, aCol; varying vec2 q; varying vec4 c; varying float k; void main() { q = position.xy; c = aCol; k = aVel.w;
      vec4 v = viewMatrix * vec4(aPos.xyz, 1.0); vec3 d = mat3(viewMatrix) * aVel.xyz; float l = length(d.xy); vec2 u = l > 0.01 ? d.xy / l : vec2(0.0, 1.0); float s = aPos.w, st = max(s, l * 0.022 * step(aVel.w, 0.5));
      v.xy += u * q.y * st + vec2(u.y, -u.x) * q.x * s; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 q; varying vec4 c; varying float k; void main() { float d = dot(q, q); if (d > 1.0) discard; float a = k > 1.5 ? (1.0 - d) * (1.0 - d) : smoothstep(1.0, 0.4, d); gl_FragColor = vec4(c.rgb * a, c.a * a); }` });
  const cloud = new THREE.Mesh(base, mat); cloud.frustumCulled = false; cloud.renderOrder = 5; object3D.add(cloud);
  const P = Array.from({ length: MAX }, () => ({ on: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 1, size: 0.01, grow: 0, g: 0, drag: 0, r: 0, gr: 0, b: 0, a: 0, kind: 0, floor: -1e9 })); let next = 0;
  const put = (x, y, z, vx, vy, vz, life, size, kind, cr, cg, cb, a, g = 9, drag = 1, grow = 0, floor = -1e9) => { const p = P[next]; next = (next + 1) % MAX; p.on = life; p.life = life; p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.size = size; p.kind = kind; p.r = cr; p.gr = cg; p.b = cb; p.a = a; p.g = g; p.drag = drag; p.grow = grow; p.floor = floor; };
  const api = {
    object3D,
    sparks(x, y, z, n = 26, dx = 0, dz = 0) { for (let i = 0; i < n; i++) { const a = R(0, 6.28), e = R(-0.5, 1.2), s = R(1.5, 7.5); put(x, y, z, Math.cos(a) * s + dx * 2, e * s * 0.8, Math.sin(a) * s + dz * 2, R(0.15, 0.55), R(0.003, 0.007), 0, 16, R(6, 9), 1.8, 0, 9, 1.4, 0, y - 1.3); } put(x, y, z, 0, 0, 0, 0.09, 0.22, 2, 9, 5, 1.8, 0, 0, 0); },
    drops(x, y, z, hx, hz, f) { const n = 6 + f * 16; for (let i = 0; i < n; i++) { const s = R(0.6, 3.6); put(x, y + R(-0.1, 0.1), z, hx * s + R(-0.9, 0.9), R(-0.2, 2.2), hz * s + R(-0.9, 0.9), R(0.3, 0.7), R(0.005, 0.014), 1, 0.055, 0.006, 0.004, 0.95, 9.8, 0.4); } },
    dust(x, y, z, n = 8, f = 0.5) { for (let i = 0; i < n; i++) { const a = R(0, 6.28), s = R(0.3, 1.8) * (0.5 + f); put(x + Math.cos(a) * 0.2, y + 0.06, z + Math.sin(a) * 0.2, Math.cos(a) * s, R(0.1, 0.7) * (0.4 + f), Math.sin(a) * s, R(0.5, 1.3), R(0.05, 0.13), 2, 0.46, 0.34, 0.23, R(0.1, 0.22), -0.05, 2.6, R(0.3, 0.8) * (0.4 + f)); } },
    fire(x, y, z) { for (let i = 0; i < 3; i++) put(x + R(-0.45, 0.45), y + R(0, 0.15), z + R(-0.45, 0.45), R(-0.3, 0.3), R(1.2, 3.2), R(-0.3, 0.3), R(0.18, 0.42), R(0.07, 0.17), 2, R(3, 6), R(0.9, 1.7), 0.18, 0, -2, 1, -0.1); if (r() < 0.6) put(x, y + 0.05, z, R(-1, 1), R(1, 4), R(-1, 1), R(0.3, 0.8), 0.006, 0, 14, 5, 1, 0, 6, 1); },
    ember(x, y, z) { put(x, y, z, R(-0.2, 0.5), R(0.3, 1), R(-0.2, 0.5), R(0.4, 1.1), R(0.003, 0.006), 0, 11, 3.6, 0.7, 0, -1.2, 1); },
    update(dt, cam) {
      let n = 0; for (const p of P) { if (p.on <= 0) continue; p.on -= dt; if (p.on <= 0) continue; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.size = Math.max(0.001, p.size + p.grow * dt); if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.4; }
        const u = p.on / p.life, f = p.kind === 2 ? Math.min(1, u * 1.4) * Math.min(1, (1 - u) * 9 + 0.15) : Math.min(1, u * 2.5), i = n * 4, k = p.kind === 0 || p.a === 0 ? f : p.a * f; // covering ones are premultiplied
        aPos.array[i] = p.x; aPos.array[i + 1] = p.y; aPos.array[i + 2] = p.z; aPos.array[i + 3] = p.size; aVel.array[i] = p.vx; aVel.array[i + 1] = p.vy; aVel.array[i + 2] = p.vz; aVel.array[i + 3] = p.kind; aCol.array[i] = p.r * k; aCol.array[i + 1] = p.gr * k; aCol.array[i + 2] = p.b * k; aCol.array[i + 3] = p.a * f; n++; }
      base.instanceCount = n; cloud.visible = n > 0; if (n) for (const a of [aPos, aVel, aCol]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; }
      for (const t of trails) t.update(dt);
      for (const m of stars) if (m.visible) m.rotation.y += dt * 38;
    },
    /** One shine per fighter: call add(a, b) in every picture of the cut. */
    trail() {
      const g = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(new Float32Array(LONG * 6), 3), al = new THREE.BufferAttribute(new Float32Array(LONG * 4), 2), ix = []; for (let i = 0; i < LONG - 1; i++) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setIndex(ix); g.setAttribute('position', pos); g.setAttribute('al', al); pos.setUsage(THREE.DynamicDrawUsage); al.setUsage(THREE.DynamicDrawUsage);
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { col: { value: new THREE.Color(1.1, 1.0, 0.86) } }, vertexShader: 'attribute vec2 al; varying vec2 v; void main() { v = al; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }', fragmentShader: 'uniform vec3 col; varying vec2 v; void main() { float e = smoothstep(0.25, 0.98, v.y); gl_FragColor = vec4(col * e * e * v.x * v.x * 0.24, 1.0); }' })); m.frustumCulled = false; m.visible = false; m.renderOrder = 4; object3D.add(m);
      const pts = []; const t = { mesh: m, power: false, add(a, b) { const p = pts.length >= LONG ? pts.pop() : { a: new THREE.Vector3(), b: new THREE.Vector3(), t: 0 }; p.a.copy(a); p.b.copy(b); p.t = 0; pts.unshift(p); },
        update(dt) { for (const p of pts) p.t += dt; while (pts.length && pts[pts.length - 1].t > 0.16) pts.pop(); m.visible = pts.length > 1; if (!m.visible) return; if (t.power) m.material.uniforms.col.value.setRGB(7, 2.2, 0.4); else m.material.uniforms.col.value.setRGB(1.1, 1.0, 0.86);
          for (let i = 0; i < LONG; i++) { const p = pts[Math.min(i, pts.length - 1)], k = Math.max(0, 1 - p.t / 0.16); p.a.toArray(pos.array, i * 6); p.b.toArray(pos.array, i * 6 + 3); al.array[i * 4] = k; al.array[i * 4 + 1] = 0; al.array[i * 4 + 2] = k; al.array[i * 4 + 3] = 1; } pos.needsUpdate = al.needsUpdate = true; },
        dispose() { m.removeFromParent(); g.dispose(); m.material.dispose(); trails.delete(t); } }; trails.add(t); return t;
    },
    /** Steel stars in the air: one mesh for each, taken from a small store. */
    star(i, s) { const m = stars[i]; if (!s) { m.visible = false; return; } m.visible = true; m.position.set(s.x, s.y, s.z); },
  };
  const trails = new Set(), sh = new THREE.Shape(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? 0.022 : 0.085; sh[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } sh.closePath(); const sg = new THREE.ExtrudeGeometry(sh, { depth: 0.004, bevelEnabled: false }).rotateX(Math.PI / 2), sm = new THREE.MeshStandardMaterial({ color: 0x777b80, metalness: 1, roughness: 0.32 });
  const stars = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(sg, sm); m.castShadow = true; m.visible = false; object3D.add(m); return m; });
  return api;
}
