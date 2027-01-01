// Reads sculpted figures (tools/sculpt.py writes them) and gives them their surface: colour, gloss, weave of cloth, worn edges, soft inner shade.
import * as THREE from 'three';
import './env.js';
const INV = new THREE.Matrix4();
export async function loadFigures(url) {
  const b = await (await fetch(url)).arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), o = 4 + n, out = { extra: head.extra };
  for (const m of head.models) {
    const g = new THREE.BufferGeometry(), at = (T, off, len) => new T(b, o + off, len); // positions are whole numbers 0..65535; the shader turns them into metres
    const q = at(Uint16Array, m.p, m.n * 4), pos = new Float32Array(m.n * 3); for (let i = 0; i < m.n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = m.lo[k] + q[i * 4 + k] * m.sc;
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(at(Int8Array, m.nn, m.n * 4), 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(at(Uint8Array, m.c, m.n * 4), 4, true)); g.setAttribute('aSkin', new THREE.BufferAttribute(at(Uint8Array, m.s, m.n * 4), 4, true));
    if (m.skin) { g.setAttribute('skinIndex', new THREE.BufferAttribute(at(Uint8Array, m.i, m.n * 4), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(at(Uint8Array, m.w, m.n * 4), 4, true)); }
    g.setIndex(new THREE.BufferAttribute(at(m.big ? Uint32Array : Uint16Array, m.x, m.t), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); out[m.name] = g;
  } return out;
}
/** glow: colour that shines by itself. fine: 1 = a man, smaller = finer grain (kitten), bigger = coarse (robot). */
export function figureMaterial({ glow = null, fine = 1, color = 0xffffff, lit = false, flap = null, fur = null, chips = 0 } = {}) { // fur: [length, layers, tufts per metre], see furCoat. // lit: the second surface channel means glow. flap: [turns per second, height, free from x] wings that beat
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, color }); if (glow || lit) { m.emissive.set(glow || 0xffffff); m.emissiveIntensity = 1; } m.userData.time = { value: 0 };
  m.userData.hot = { value: 1 }; m.customProgramCacheKey = () => 'figure' + (lit ? 'L' : '') + (flap ? 'F' : '') + (fur ? 'H' : ''); const u = { uFur: { value: fur ? new THREE.Vector3(...fur) : null }, uFine: { value: fine }, uChips: { value: chips }, uHot: m.userData.hot, uNow: m.userData.time, uFlap: { value: flap ? new THREE.Vector3(...flap) : null } };
  if (fur) m.userData.fur = u.uFur.value; m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); const put = (t, k, x) => { if (!t.includes(k)) throw new Error('figure: three changed, ' + k); return t.replace(k, k + '\n' + x); };
    s.vertexShader = put(put(s.vertexShader, '#include <common>', 'attribute vec4 aCol, aSkin; varying vec4 vCol, vSkin; varying vec3 vBind, vBindN;' + (flap ? 'uniform vec3 uFlap; uniform float uNow;' : '') + (fur ? 'uniform vec3 uFur; varying float vSh;' : '')), '#include <begin_vertex>', 'vCol = vec4(aCol.rgb * aCol.rgb, aCol.a); vSkin = aSkin; vBind = position; vBindN = normal;' + (fur ? 'vSh = (float(gl_InstanceID) + 1.0) / uFur.y; transformed += step(0.87, aCol.a) * uFur.x * (objectNormal * vSh * 0.8 + vec3(0.0, -0.35, 0.9) * vSh * vSh * 0.7);' : '') + (flap ? 'transformed.y += uFlap.y * pow(max(abs(position.x) - uFlap.z, 0.0), 1.35) * sin(6.2832 * uFlap.x * uNow - abs(position.x) * 0.9 + modelMatrix[3].x * 0.13 + modelMatrix[3].y * 0.21);' : ''));
    let f = put(s.fragmentShader, '#include <common>', `varying vec4 vCol, vSkin; varying vec3 vBind, vBindN; uniform float uFine, uHot, uChips; float fgN(vec3 p) { vec3 i = floor(p), f = p - i; f = f * f * (3.0 - 2.0 * f); uvec3 c = uvec3(ivec3(i)) * uvec3(1597334673u, 3812015801u, 2798796415u);
      #define FGH(a, b, d) (float(((c.x + a * 1597334673u) ^ (c.y + b * 3812015801u) ^ (c.z + d * 2798796415u)) * 1597334673u >> 8) / 16777215.0)
      return mix(mix(mix(FGH(0u,0u,0u), FGH(1u,0u,0u), f.x), mix(FGH(0u,1u,0u), FGH(1u,1u,0u), f.x), f.y), mix(mix(FGH(0u,0u,1u), FGH(1u,0u,1u), f.x), mix(FGH(0u,1u,1u), FGH(1u,1u,1u), f.x), f.y), f.z) * 2.0 - 1.0; }
      float fgRough, fgMetal, fgAO, fgH;${fur ? ' uniform vec3 uFur; varying float vSh;' : ''}`);
    f = put(f, '#include <color_fragment>', `${fur ? '{ if (vCol.a < 0.87) discard; float h = 0.5 + 0.5 * (0.7 * fgN(vBind * uFur.z) + 0.3 * fgN(vBind * uFur.z * 2.3)); if (h < 0.34 + 0.34 * vSh) discard; diffuseColor.rgb *= 0.72 + 0.5 * vSh; }' : ''} { vec3 P = vBind / uFine, N = normalize(vBindN); float w = max(length(dFdx(P)), length(dFdy(P))), f1 = 1.0 - smoothstep(0.0015, 0.004, w), f2 = 1.0 - smoothstep(0.0005, 0.0013, w), cloth = ${lit ? '0.0' : 'vSkin.y'};
      float a = fgN(P * 26.0), b = f1 > 0.0 ? fgN(P * 190.0) * f1 : 0.0, c = f2 > 0.0 ? fgN(P * 620.0) * f2 : 0.0; vec3 col = vCol.rgb * (1.0 + 0.16 * a + 0.10 * b + 0.10 * c);
      // weave: two threads, seen from the side the cloth faces
      vec2 q = abs(N.x) > max(abs(N.y), abs(N.z)) ? P.zy : abs(N.y) > abs(N.z) ? P.xz : P.xy; vec2 k = q * 2300.0; float weave = (sin(k.x + k.y * 0.5) * 0.6 + sin(k.y) * 0.4) * f2 * cloth; col *= 1.0 + 0.16 * weave; 
      // paint: chips with rust and bare steel, most on edges
      float bend = length(fwidth(N)) / max(w, 1e-5), edge = smoothstep(6.0, 30.0, bend / 1.0) * (1.0 - smoothstep(0.004, 0.02, w)), chip = vSkin.z * smoothstep(0.50, 0.58, 0.30 + uChips + 0.30 * fgN(P * 9.0) + 0.20 * fgN(P * 34.0) + 0.14 * b + edge * 0.34); vec3 rust = mix(vec3(0.085, 0.034, 0.016), vec3(0.23, 0.095, 0.035), 0.5 + 0.5 * fgN(P * 48.0)); rust = mix(rust, vec3(0.30, 0.28, 0.26), step(0.86, edge + 0.25 * b) * 0.7);
      col = mix(col, rust, chip); fgRough = mix(vCol.a + 0.07 * a + 0.05 * b, 0.82, chip); fgMetal = vSkin.x * (1.0 - chip); fgAO = vSkin.w; fgH = (b * 0.00022 + c * 0.0002 * (0.4 + cloth) + weave * 0.00022 - chip * 0.0011 * f1 + 0.0005 * a * f1) * uFine; diffuseColor.rgb *= col * mix(vec3(1.0), vec3(0.62 + 0.38 * fgAO) , 0.7); }`);
    f = put(f, '#include <roughnessmap_fragment>', 'roughnessFactor = clamp(fgRough, 0.05, 1.0);'); f = put(f, '#include <metalnessmap_fragment>', 'metalnessFactor = fgMetal;');
    f = put(f, '#include <normal_fragment_maps>', `{ vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float d = dot(sx, r1); vec3 g = sign(d) * (dFdx(fgH) * r1 + dFdy(fgH) * r2); normal = normalize(abs(d) * normal - g); }`);
    f = put(f, '#include <emissivemap_fragment>', lit ? 'totalEmissiveRadiance *= vCol.rgb * uHot * vSkin.y;' : 'totalEmissiveRadiance *= vCol.rgb * uHot;');
    s.fragmentShader = put(f, '#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= fgAO; reflectedLight.indirectSpecular *= fgAO * fgAO; ');
  }; return m;
}
/** Fur: thin layers of tufts over a figure. Returns a second mesh that shares bones and place with the first; its castShadow stays off. setLayers(0) takes it away. */
export function furCoat(mesh, { length = .02, tufts = 130, color = 0xffffff, layers = 9 } = {}) {
  const g = new THREE.InstancedBufferGeometry(), m = figureMaterial({ color, fur: [length, layers, tufts] }); g.index = mesh.geometry.index; for (const k in mesh.geometry.attributes) g.setAttribute(k, mesh.geometry.attributes[k]); g.boundingSphere = mesh.geometry.boundingSphere; g.instanceCount = layers;
  const o = mesh.isSkinnedMesh ? new THREE.SkinnedMesh(g, m) : new THREE.Mesh(g, m); if (mesh.isSkinnedMesh) o.bind(mesh.skeleton, mesh.bindMatrix); o.frustumCulled = false; o.receiveShadow = true; o.userData.base = mesh.geometry; o.userData.swell = length * .9; o.setLayers = n => { n = Math.round(n); o.visible = n > 0; m.userData.fur.y = Math.max(1, n); g.instanceCount = n; }; return o;
}
