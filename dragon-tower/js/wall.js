// Draws the path: real stones near the camera, the same stones painted on their dark core farther away.
// Stones are instances straight from the numbers of masonry-layout.js: one draw per chunk, face and material.
// The corners are cut and chipped in the vertex shader from each stone's own seed, so no two are alike.
import * as THREE from 'three';
import * as R from './route.js';
import { CHUNK, CHUNKS, LAYERS, SHEET, SKIN_STRIDE, planks } from './masonry-layout.js';
const TONE = { brick: new THREE.Color(0.80, 0.92, 1.0), granite: new THREE.Color(0.94, 0.96, 0.98) }; // old bricks: less orange than new ones
const GROUP = 4; // chunks per piece of core, 48 m

/** Block with 98, 22 or 10 triangles. position = -1, 0, 1 per axis; aIn = how much of the bevel each axis gives up. */
function blockGeometry(lod) {
  const P = [], N = [], I = [], K = [], add = (p, n, k) => { P.push(...p); N.push(...n); K.push(...k); return P.length / 3 - 1; };
  if (lod === 0) {
    const map = new Map(), nodes = [[-1, 'E'], [-1, 'I'], [0, 'M'], [1, 'I'], [1, 'E']];
    const vert = (axis, sg, a, b, ca, cb) => { // node on the face `axis`, with places a, b on the two other axes
      const A = (axis + 1) % 3, B = (axis + 2) % 3, p = [0, 0, 0], k = [0, 0, 0], n = [0, 0, 0]; p[axis] = sg; p[A] = a; p[B] = b; n[axis] = 1;
      if (A === 1 && ca === 'B') ca = 'F'; if (B === 1 && cb === 'B') cb = 'F'; // the foot is not rounded
      const e = (ca === 'E') + (cb === 'E'), c = e === 2 ? 0.45 : 0.32; if (e) k[axis] = c; if (ca === 'E') { k[A] = c; n[A] = 1; } else if (ca === 'I') k[A] = 1; if (cb === 'E') { k[B] = c; n[B] = 1; } else if (cb === 'I') k[B] = 1;
      n[axis] *= sg; if (a) n[A] *= a; if (b) n[B] *= b; const l = Math.hypot(...n), key = p + '|' + k + '|' + n; let v = map.get(key); if (v === undefined) map.set(key, v = add(p, n.map(x => x / l), k)); return v; };
    const grid = (axis, sg, la, lb) => { for (let i = 0; i + 1 < la.length; i++) for (let j = 0; j + 1 < lb.length; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => vert(axis, sg, la[x][0], lb[y][0], la[x][1], lb[y][1])); if (sg < 0) q.reverse(); I.push(q[0], q[1], q[2], q[0], q[2], q[3]); } };
    const up = [[-1, 'B'], [1, 'I'], [1, 'E']]; grid(1, 1, nodes, nodes); for (const s of [1, -1]) { grid(0, s, up, nodes); grid(2, s, nodes, up); }
  } else {
    const quad = (vs, n) => { const q = vs.map(([p, k]) => add(p, n, k)); I.push(q[0], q[1], q[2]); if (q[3] !== undefined) I.push(q[0], q[2], q[3]); }, b = lod === 1 ? 1 : 0.35, c = lod === 1 ? 1 : 0;
    quad([[[-1, 1, 1], [b, 0, b]], [[1, 1, 1], [b, 0, b]], [[1, 1, -1], [b, 0, b]], [[-1, 1, -1], [b, 0, b]]], [0, 1, 0]);
    for (let a = 0; a < 4; a++) { const x = [1, 0, -1, 0][a], z = [0, 1, 0, -1][a], p = (s, y) => x ? [x, y, -x * s] : [z * s, y, z], w = lod === 1 ? 0.7 : 0, k = y => x ? [0, y, w] : [w, y, 0];
      quad([[p(-1, -1), k(0)], [p(1, -1), k(0)], [p(1, 1), k(c)], [p(-1, 1), k(c)]], [x, 0, z]);
      if (lod === 1) { quad([[p(-1, 1), k(c)], [p(1, 1), k(c)], [p(1, 1), [b, 0, b]], [p(-1, 1), [b, 0, b]]], [x * 0.7071, 0.7071, z * 0.7071]); } }
  }
  if (lod < 2) { const q = [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]].map(p => add(p, [0, -1, 0], [0, 0, 0])); I.push(q[0], q[1], q[2], q[0], q[2], q[3]); } // underside (coping stands over)
  return { position: new THREE.Float32BufferAttribute(P, 3), normal: new THREE.Float32BufferAttribute(N, 3), aIn: new THREE.Float32BufferAttribute(K, 3), index: new THREE.Uint16BufferAttribute(I, 1), tris: I.length / 3 };
}

const STONE_VERT = /* glsl */`
attribute vec3 aIn; attribute vec3 iPos; attribute vec4 iQuat; attribute vec3 iSize; attribute float iShape; attribute float iFlags;
uniform float uWallFar; varying float vJoint;
uint wh(uint a, uint b) { a = a * 0x9E3779B1u ^ b * 0x85EBCA6Bu; a = (a ^ a >> 15) * 0x2C1B3C6Du; a = (a ^ a >> 12) * 0x297A2D39u; return a ^ a >> 15; }
float wr(uint b) { return float(wh(floatBitsToUint(aTint.w), b) >> 8) / 16777216.0; }
vec3 wq(vec3 v) { return v + 2.0 * cross(iQuat.xyz, cross(iQuat.xyz, v) + iQuat.w * v); }
vec3 wallNormal() { return wq(normal); }
vec3 wallPosition() {
  float gone = uWallFar * (0.88 + 0.12 * fract(aTint.w * 7.31)); // one stone after the other hands over to its painted twin
  if (distance(iPos, cameraPosition) > gone) { vJoint = 1.0; return iPos; }
  int fl = int(iFlags + 0.5), sh = int(iShape + 0.5) & 3; bool granite = iShape > 3.5;
  vec3 h = iSize * 0.5, l = position * h, sg = sign(position); uint c = uint(dot(position + 1.0, vec3(1.0, 3.0, 9.0)) + 0.5);
  float r0 = wr(c), r1 = wr(c + 40u), lim = 0.33 * min(iSize.x, min(iSize.y, iSize.z));
  float b = granite ? 0.007 + 0.009 * r0 : 0.0035 + 0.005 * r0;
  b += pow(r1, 6.0) * (0.012 + 0.05 * aTint.z); // some corners have lost a chip
  if ((fl & 8) != 0 && position.y > 0.0) b += 0.006 + 0.016 * r1 * r0; // feet have rounded the steps
  if (sh == 3) { b = b * 2.0 + 0.02 * r0; l *= 1.0 - 0.2 * vec3(wr(c + 80u), wr(c + 120u), wr(c + 160u)); }
  b = min(b, lim);
  if (sh == 2 && position.x > 0.0) l.x -= h.x * (0.2 + 0.4 * wr(200u) + 0.24 * wr(201u + uint(position.z + 1.5) + 3u * uint(position.y + 1.5)));
  if (position.x == 0.0) l.x += (wr(300u) - 0.5) * h.x; if (position.z == 0.0) l.z += (wr(301u) - 0.5) * h.z;
  l -= sg * aIn * b;
  // sides down in a joint get no light, sides that stand free do
  int side = abs(normal.x) > 0.8 ? (normal.x > 0.0 ? 32 : 64) : abs(normal.z) > 0.8 ? (normal.z > 0.0 ? 128 : 256) : 0;
  vJoint = side != 0 && (fl & side) == 0 ? (position.y < 0.0 ? 0.0 : 0.62) : 1.0;
  return iPos + wq(l);
}
`;
const SKIN_VERT = /* glsl */`
attribute vec3 aOut; attribute vec3 aSheet; uniform float uWallFar; varying vec3 vSheet; varying float vWallFar;
vec3 wallPosition() { float d = distance(position, cameraPosition); vSheet = aSheet; vWallFar = max(smoothstep(0.55 * uWallFar, 0.8 * uWallFar, d), step(0.1, fract(aSheet.z))); return position + aOut * 0.8 * vWallFar; }
`;
const USE = '#define position wallPosition()\n', MAIN = /void\s+main\s*\(\s*\)\s*\{/; // from main() on, `position` means the finished place in the world
/** wraps a material from materials.js: our lines go in front, theirs stay as they are */
function patch(m, key, uniforms, vert, frag) {
  const before = m.onBeforeCompile, old = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : () => '';
  m.onBeforeCompile = (s, r) => { if (before) before.call(m, s, r); Object.assign(s.uniforms, uniforms); s.vertexShader = vert(s.vertexShader); s.fragmentShader = frag(s.fragmentShader); };
  const k = old() + '|' + key; m.customProgramCacheKey = () => k; return m;
}

export async function createWall(ctx) {
  const { surface } = ctx.materials, object3D = new THREE.Group(); object3D.name = 'wall';
  let detail = ctx.detail ?? 1; const res = detail < 0.35 ? 0.5 : 1;
  const uFar = { value: 50 }, tex = new THREE.DataArrayTexture(new Uint8Array(SHEET.w * res * SHEET.h * res * 4 * LAYERS), SHEET.w * res, SHEET.h * res, LAYERS), uTex = { value: tex };
  tex.format = THREE.RGBAFormat; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = true; tex.anisotropy = Math.min(8, ctx.renderer ? ctx.renderer.capabilities.getMaxAnisotropy() : 1);
  // ---- materials ----
  const stoneMat = ['brick', 'granite'].map(kind => patch(surface(kind, { space: 'world', tint: 'attr', moss: 0.6, color: TONE[kind] }), 'stone', { uWallFar: uFar }, v => {
    // the attribute of the tint must be known to our function: declare it once, in front
    v = v.replace(/attribute\s+vec4\s+aTint\s*;/, ''); return 'attribute vec4 aTint;\n' + STONE_VERT + v.replace(MAIN, USE + '#define normal wallNormal()\n$&');
  }, f => 'varying float vJoint;\n' + f.replace('#include <lights_physical_fragment>', 'diffuseColor.rgb *= mix(0.16, 1.0, vJoint);\n#include <lights_physical_fragment>')));
  const skinMat = ['brick', 'granite'].map(kind => patch(surface(kind, { space: 'world', moss: 0.6, color: TONE[kind] }), 'skin', { uWallFar: uFar, uSheet: uTex }, v => SKIN_VERT + v.replace(MAIN, USE + '$&'), f => {
    // the tint of the painted stone takes the place of the tint per vertex
    const name = (f.match(/varying\s+vec4\s+(vSfT|vTint)\s*;/) || [])[1]; if (!name) throw new Error('wall: materials.js has no varying for the tint any more');
    return 'precision highp sampler2DArray;\nuniform sampler2DArray uSheet; varying vec3 vSheet; varying float vWallFar;\n' + f.replace(new RegExp('varying\\s+vec4\\s+' + name + '\\s*;'), 'vec4 ' + name + ';')
      .replace(MAIN, `$&\n vec4 wT = texture(uSheet, vec3(vSheet.xy, floor(vSheet.z + 0.5))); ${name} = vec4(wT.r * 1.5, wT.g * 2.0 - 1.0, wT.b, 0.5);\n`)
      .replace('#include <lights_physical_fragment>', `{ vec3 mortar = vec3(0.055, 0.046, 0.034) * (0.7 + 0.6 * wT.b) * (vSfN.y > 0.8 ? 1.9 : 1.0); /* dirt lies in the holes of the floor */ diffuseColor.rgb = mix(mortar, mix(mortar * 0.55, diffuseColor.rgb, clamp(1.0 - (1.0 - wT.a) * 1.9, 0.0, 1.0)), vWallFar); }\n#include <lights_physical_fragment>`);
  }));
  for (const m of skinMat) m.shadowSide = THREE.DoubleSide; // back sides alone would let the sun slip along the upper edges of shaded bricks
  const depth = new THREE.MeshDepthMaterial(); // the core, blown up to the faces of the stones, throws the shadow for all of them
  depth.onBeforeCompile = s => { s.vertexShader = 'attribute vec3 aOut;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += aOut * vec3(0.7, 0.92, 0.7); if (aOut.y > 0.0 && dot(aOut.xz, aOut.xz) < 1e-9) transformed.y -= 0.08; /* the floor must not shade its own holes */'); };
  depth.customProgramCacheKey = () => 'wall-depth';

  // ---- the stones of a chunk ----
  const lods = [0, 1, 2].map(blockGeometry), chunks = [], groups = [];
  const buildStones = m => {
    const c = { i: m.i, box: new THREE.Box3(), meshes: [], ready: true }, s0 = m.i * CHUNK, s1 = Math.min(R.LENGTH, s0 + CHUNK), o = {}; c.faces = [null, [], []];
    for (let s = s0; s <= s1 + 0.01; s += 1.5) for (const side of [-1, 1]) { const p = R.at(Math.min(s, R.LENGTH), side * (R.halfWidth(s) + 0.45), o); c.faces[side < 0 ? 1 : 2].push(p.x, p.z, p.rx * side, p.rz * side); }
    for (let g = 0; g < 6; g++) { const n = m.ranges[g * 2 + 1]; if (!n) continue;
      const d = m.data.subarray(m.ranges[g * 2] * 16, (m.ranges[g * 2] + n) * 16), ib = new THREE.InstancedInterleavedBuffer(d, 16), box = new THREE.Box3();
      for (let k = 0; k < d.length; k += 16) { const x = d[k], y = d[k + 1], z = d[k + 2]; box.min.x = Math.min(box.min.x, x); box.min.y = Math.min(box.min.y, y); box.min.z = Math.min(box.min.z, z); box.max.x = Math.max(box.max.x, x); box.max.y = Math.max(box.max.y, y); box.max.z = Math.max(box.max.z, z); }
      box.expandByScalar(0.5); c.box.union(box); const sph = box.getBoundingSphere(new THREE.Sphere()), at = (n, k) => new THREE.InterleavedBufferAttribute(ib, n, k), A = [at(3, 0), at(4, 3), at(3, 7), at(1, 10), at(4, 11), at(1, 15)];
      const geo = lods.map(l => { const q = new THREE.InstancedBufferGeometry(); q.setIndex(l.index); q.setAttribute('position', l.position); q.setAttribute('normal', l.normal); q.setAttribute('aIn', l.aIn); ['iPos', 'iQuat', 'iSize', 'iShape', 'aTint', 'iFlags'].forEach((k, j) => q.setAttribute(k, A[j])); q.instanceCount = n; q.boundingSphere = sph; q.boundingBox = box; return q; });
      const mesh = new THREE.Mesh(geo[2], stoneMat[g & 1]); mesh.name = `stones-${m.i}-${g}`; mesh.receiveShadow = true; mesh.castShadow = false; mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; mesh.visible = false; mesh.userData = { geo, face: g >> 1, n };
      c.meshes.push(mesh); object3D.add(mesh); }
    return c;
  };
  // ---- the core of four chunks ----
  const buildSkin = list => { for (let k = 0; k < 2; k++) {
    const len = list.reduce((a, m) => a + m.skin[k].length, 0); if (!len) continue; const d = new Float32Array(len); let at = 0; for (const m of list) { d.set(m.skin[k], at); at += m.skin[k].length; }
    const nv = len / SKIN_STRIDE, ib = new THREE.InterleavedBuffer(d, SKIN_STRIDE), g = new THREE.BufferGeometry(), I = new Uint32Array(nv / 4 * 6); for (let q = 0, v = 0; v < nv; v += 4, q += 6) { I[q] = v; I[q + 1] = v + 1; I[q + 2] = v + 2; I[q + 3] = v; I[q + 4] = v + 2; I[q + 5] = v + 3; }
    g.setIndex(new THREE.BufferAttribute(I, 1)); [['position', 3, 0], ['normal', 3, 3], ['aOut', 3, 6], ['aSheet', 3, 9]].forEach(([n, c, o]) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, c, o))); g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, skinMat[k]); mesh.name = 'wall-core'; mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = depth; mesh.matrixAutoUpdate = false; mesh.raycast = () => {}; groups.push(mesh); object3D.add(mesh);
  } };
  // ---- boards over the hole ----
  for (const { piece, list } of planks()) {
    const mid = (piece.s0 + piece.s1) / 2, o = R.at(mid, 0), P = [], N = [], T = [], I = [];
    for (const b of list) { // long side = x of the object, so that the grain of the wood follows the board
      const beam = b.wide > 1, L = beam ? b.wide : b.len, W = beam ? b.len : b.wide, H = b.thick, ca = Math.cos(b.turn), sa = Math.sin(b.turn), tw = (b.seed - 0.5) * 0.006, c = 0.006;
      const put = (x, y, z, n) => { const X = x * ca - z * sa, Z = x * sa + z * ca, yy = y + tw * (x / L); if (beam) { P.push(b.t + Z, b.y + yy, -(b.s - mid) + X); N.push(n[2], n[1], n[0]); } else { P.push(b.t + X, b.y + yy, -(b.s - mid) + Z); N.push(...n); } T.push(0.8 + b.seed * 0.35, (b.seed * 7.3 % 1) - 0.5, 0.35 + 0.4 * (b.seed * 3.7 % 1), b.seed); };
      const add = (vs, n) => { const f = P.length / 3; for (const v of vs) put(...v, n); if (beam) I.push(f, f + 2, f + 1, f, f + 3, f + 2); else I.push(f, f + 1, f + 2, f, f + 2, f + 3); };
      const hx = L / 2, hz = W / 2; // a box with a worn upper edge
      add([[-hx + c, 0, hz - c], [hx - c, 0, hz - c], [hx - c, 0, -hz + c], [-hx + c, 0, -hz + c]], [0, 1, 0]);
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const p = (s, y, e) => x ? [x * (hx - e), y, -x * s * (hz - e)] : [z * s * (hx - e), y, z * (hz - e)]; add([p(-1, -c, 0), p(1, -c, 0), p(1, 0, c), p(-1, 0, c)], [x * 0.7, 0.7, z * 0.7]); add([p(-1, -H, 0), p(1, -H, 0), p(1, -c, 0), p(-1, -c, 0)], [x, 0, z]); }
      add([[-hx, -H, -hz], [hx, -H, -hz], [hx, -H, hz], [-hx, -H, hz]], [0, -1, 0]);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aTint', new THREE.Float32BufferAttribute(T, 4)); g.setIndex(I);
    const mesh = new THREE.Mesh(g, surface('wood', { space: 'object', tint: 'attr' })); mesh.name = 'planks'; mesh.position.set(o.x, 0, o.z); mesh.rotation.y = o.heading; mesh.castShadow = mesh.receiveShadow = true; mesh.updateMatrix(); mesh.matrixAutoUpdate = false; object3D.add(mesh);
  }
  // ---- lay everything in workers; the page only wraps the finished numbers ----
  const t0 = performance.now(), got = [], layerBytes = SHEET.w * res * SHEET.h * res * 4; let done = 0, stones = 0, workMs = 0, pageMs = 0;
  await new Promise((ok, fail) => {
    const n = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 2) - 1)), W = [];
    for (let k = 0; k < n; k++) { const w = new Worker(new URL('./masonry-worker.js', import.meta.url), { type: 'module' }); W.push(w); w.onerror = e => { W.forEach(x => x.terminate()); fail(new Error('wall worker: ' + e.message)); };
      w.onmessage = e => { const m = e.data, t = performance.now(); got[m.i] = m; stones += m.count; workMs += m.ms; for (const s of m.sheets) tex.image.data.set(s.data, s.layer * layerBytes); chunks[m.i] = buildStones(m);
        const g = Math.floor(m.i / GROUP) * GROUP, list = Array.from({ length: Math.min(GROUP, CHUNKS - g) }, (_, k) => got[g + k]); m.sheets = null; const end = () => { done++; if (ctx.progress) ctx.progress('wall', done / CHUNKS); if (done === CHUNKS) { W.forEach(x => x.terminate()); ok(); } }; pageMs = Math.max(pageMs, performance.now() - t);
        if (list.every(x => x)) setTimeout(() => { const t = performance.now(); buildSkin(list); list.forEach(x => { x.skin = null; }); pageMs = Math.max(pageMs, performance.now() - t); end(); }); else end(); };
      w.postMessage({ from: k, step: n, res }); }
  });
  // the painted sheets go to the card in slices
  if (ctx.renderer) for (let l = 0; l < LAYERS; l += 8) { if (l) for (let k = l; k < Math.min(LAYERS, l + 8); k++) tex.addLayerUpdate(k); else for (let k = 0; k < 8; k++) tex.addLayerUpdate(k); tex.needsUpdate = true; ctx.renderer.initTexture(tex); await new Promise(r => setTimeout(r)); } else tex.needsUpdate = true;
  if (ctx.renderer) tex.image = { width: SHEET.w * res, height: SHEET.h * res, depth: LAYERS, data: null }; // the card has it now
  const laidMs = performance.now() - t0;

  const p = new THREE.Vector3(); let seen = 0, tris = 0;
  function setDetail(d) { detail = d; uFar.value = 26 + 28 * d; }
  setDetail(detail);
  return { object3D, setDetail,
    update(dt, c) { // which chunks show stones, and how fine
      const cam = (c || ctx).camera, far = uFar.value, k = 0.45 + 0.55 * detail; p.setFromMatrixPosition(cam.matrixWorld); seen = 0; tris = 0;
      for (let i = 0; i < CHUNKS; i++) { const ch = chunks[i], d = ch.box.distanceToPoint(p), lod = d < 6 * k ? 0 : d < 20 * k ? 1 : 2;
        for (const m of ch.meshes) { const u = m.userData; let on = d < far;
          if (on && u.face) { on = false; const f = ch.faces[u.face]; for (let j = 0; j < f.length && !on; j += 4) on = (p.x - f[j]) * f[j + 2] + (p.z - f[j + 1]) * f[j + 3] > -0.6; if (i === 0 || i === CHUNKS - 1) on = true; } // an outer face is only seen from outside
          m.visible = on; if (on) { m.geometry = u.geo[lod]; seen += u.n; tris += u.n * lods[lod].tris; } } }
    },
    stats() { return { stones, stonesDrawn: seen, stoneTriangles: tris, chunks: CHUNKS, layMs: Math.round(laidMs), workerMs: Math.round(workMs), longestPageMs: +pageMs.toFixed(1), coreTriangles: groups.reduce((a, m) => a + m.geometry.index.count / 3, 0), textureMB: +(layerBytes * LAYERS * 1.33 / 1e6).toFixed(1), bufferMB: +(stones * 64 / 1e6).toFixed(1) }; } };
}
