// The land: one small patch of 20 x 20 squares, drawn some hundred times. A quadtree picks the size (25 cm to 256 m),
// the vertex shader slides every corner into the next coarser grid before that grid takes over, so there is no seam and no pop.
import * as THREE from 'three';
import { loadLand, landHeight, DATA, MAPS, LAND_GLSL, LAKE_Y, CX, CZ } from './land-height.js';
import { SUN_DIR, SUN_COLOR, SUN_INTENSITY, HAZE_GLSL, SKY_GLSL, SKY_TABLE_GLSL, SKY_UNIFORMS, SUN_UNIFORMS } from './env.js';

const SIDE = 25600, X0 = CX - SIDE / 2, Z0 = CZ - SIDE / 2, LEVELS = 11, MAX = 1200; // roots are 5120 m, 5 x 5 of them
const patch = l => 5 * (1 << l), nap = () => new Promise(r => setTimeout(r));
const glf = v => (+v).toFixed(5), sunV = `vec3(${SUN_DIR.toArray().map(glf).join(',')})`;

/** Light of the baked maps, for anything that stands on the land: vec4 landLight(vec2 xz) = normal x, normal z, sun 0..1, sky 0..1. */
export const LAND_LIGHT_GLSL = /* glsl */`
uniform sampler2D uShade0, uShade1, uShade2;
vec4 landLight(vec2 xz) {
  vec2 p = xz - vec2(${glf(CX)}, ${glf(CZ)}), e = abs(p); float r = max(e.x, e.y); vec4 c;
  // half a texel: the first height lies on the corner, not in the middle of a pixel
  if (r < 2000.0) { c = texture2D(uShade0, (p / 2.0 + 0.5) / 2048.0 + 0.5); if (r > 1840.0) c = mix(c, texture2D(uShade1, (p / 12.0 + 0.5) / 1024.0 + 0.5), smoothstep(1840.0, 2000.0, r)); }
  else { c = texture2D(uShade1, (p / 12.0 + 0.5) / 1024.0 + 0.5); if (r > 5500.0) c = mix(c, texture2D(uShade2, clamp((p / 24.0 + 0.5) / 1024.0 + 0.5, 0.0, 1.0)), smoothstep(5500.0, 6000.0, r)); }
  return vec4(c.xy * 2.0 - 1.0, c.zw);
}`;
export const LAND_LIGHT_UNIFORMS = { uShade0: { value: null }, uShade1: { value: null }, uShade2: { value: null } };

const VERT = /* glsl */`
attribute vec4 aPatch; // x, z, size of a square, place in the coarser grids
uniform vec4 uEye; uniform float uReach; // camera x, z, height above the ground; reach of a level in patches
varying vec4 vLand; varying vec3 vFar; // world place and height without the small bumps; place seen from the camera
${LAND_GLSL}
vec2 landGrid() {
  float cell = aPatch.z, odd = floor(aPatch.w / 4.0); vec2 g = position.xz + vec2(aPatch.w - 4.0 * odd, odd), p = aPatch.xy + position.xz * cell; float reach = uReach * 20.0 * cell;
  if (cell > 200.0) return p;
  vec2 s = mod(g, 2.0); p -= s * cell * smoothstep(0.62, 0.92, length(vec3(p - uEye.xy, uEye.z)) / reach);
  s = mod((g - s) * 0.5, 2.0); if (cell < 100.0) p -= s * cell * 2.0 * smoothstep(0.62, 0.92, length(vec3(p - uEye.xy, uEye.z)) / (2.0 * reach)); // the corner may already lie in the next but one
  return p;
}`;

// Colour and surface of the ground. Rock is mapped from the side, everything else from above.
const FRAG = /* glsl */`
varying vec4 vLand; varying vec3 vFar;
uniform sampler2D uRockC, uRockN, uEarthC, uEarthN, uLeafC, uLeafN; uniform float uTrees;
${LAND_LIGHT_GLSL}
float gSun, gSky, gRough; vec3 gN;
struct Ground { vec3 c; vec2 n; float r, h; };
Ground ground(sampler2D C, sampler2D S, vec2 p, vec2 dx, vec2 dy, float far) { // two sizes of the same picture hide the repeat
  Ground g; vec4 n = textureGrad(S, p, dx, dy);
  g.c = textureGrad(C, p, dx, dy).rgb; g.h = n.a; g.n = n.xy * 2.0 - 1.0; g.r = n.z;
  if (far > 0.01) { mat2 t = mat2(0.164, -0.115, 0.115, 0.164); vec2 q = t * p; n = textureGrad(S, q, t * dx, t * dy);
    g.c = mix(g.c, textureGrad(C, q, t * dx, t * dy).rgb, far * 0.65); g.h = mix(g.h, n.a, far * 0.6); g.n = mix(g.n, (n.xy * 2.0 - 1.0) * 1.9 * mat2(0.82, 0.575, -0.575, 0.82), far * 0.6); }
  return g;
}
vec3 crowns(vec2 p, float px, float where, out vec2 tilt, out float shade) { // the forest from far away
  vec2 q = p * 0.135, i = floor(q), f = q - i; float best = 9.0; vec2 id = i, off = vec2(0); // round crowns, about 7 m wide
  for (int a = 0; a < 9; a++) { vec2 c = vec2(a % 3 - 1, a / 3 - 1), h = landHash(ivec2(i + c)) * 0.5 + 0.5, d = c + 0.15 + 0.7 * h - f; float l = dot(d, d) - 0.25 * h.x; if (l < best) { best = l; id = i + c; off = d; } }
  float keep = 1.0 - smoothstep(0.12, 0.45, px * 0.135); vec2 h = landHash(ivec2(id) + 77) * 0.5 + 0.5;
  tilt = -off * 1.5 * keep; shade = mix(0.72, 0.35 + 0.65 * smoothstep(0.75, 0.05, best), keep);
  float wood = landNoise(p * 0.006 + 3.0).x + 0.5 * landNoise(p * 0.021).x + where, k = mix(0.5, h.x, max(keep, 0.25)) + wood * 1.1;
  vec3 pine = vec3(0.022, 0.038, 0.020), gold = vec3(0.30, 0.155, 0.032), red = vec3(0.235, 0.048, 0.018), brown = vec3(0.13, 0.075, 0.035);
  vec3 c = mix(pine, brown, smoothstep(0.18, 0.34, k)); c = mix(c, gold, smoothstep(0.38, 0.52, k)); return mix(c, red, smoothstep(0.72, 0.88, k)) * (0.75 + 0.5 * h.y);
}
void landSurface(inout vec3 colour) {
  vec3 p = vLand.xyz; vec2 xz = p.xz; float dist = length(vFar);
  vec3 dx = dFdx(vFar), dy = dFdy(vFar); float px = max(length(dx.xz), length(dy.xz)); // metres per pixel
  vec4 L = landLight(xz); float up = sqrt(max(1.0 - dot(L.xy, L.xy), 0.02)); vec2 big = -L.xy / up; float slope = length(big);
  vec3 wide = landNoise(xz * 0.0137) * 0.6 + landNoise(xz * 0.047) * 0.4; float patchy = wide.x; // -0.6 .. 0.6
  // far from the path the crowns of the forest are drawn as part of the ground
  float cover = smoothstep(1.05, 0.72, slope + 0.25 * patchy) * smoothstep(420.0, 250.0, p.y + 200.0 * patchy) * smoothstep(${glf(LAKE_Y + 1)}, ${glf(LAKE_Y + 5)}, p.y), veil = cover * smoothstep(uTrees * 0.3, uTrees, dist), under = 1.0 - 0.45 * cover * smoothstep(90.0, 260.0, dist) * (1.0 - veil);
  gSun = L.z; gSky = L.w;
  if (veil > 0.985) { vec2 tilt; float sh; colour = crowns(xz, px, -0.10 * smoothstep(-60.0, 200.0, p.y) + 0.05, tilt, sh); gN = normalize(normalize(vec3(-big.x, 1.0, -big.y)) + vec3(tilt.x, 0.25, tilt.y)); gSky *= sh; gSun *= sh; gRough = 0.95; return; } // nothing of the ground shows here: most of the mountains are this cheap
  // the small bumps of the height function, only where a pixel can show them
  vec2 e = abs(xz - vec2(${glf(CX)}, ${glf(CZ)})); float near = 1.0 - smoothstep(1840.0, 2000.0, max(e.x, e.y)), steep = near * smoothstep(0.62, 1.15, slope); vec2 bump = vec2(0);
  #define SEEN(f) (1.0 - smoothstep(0.12, 0.42, px * f))
  if (px < 0.8) { bump += landNoise(xz * 0.19).yz * 0.0418 * near * SEEN(0.53); if (px < 0.4) bump += landNoise(xz * 0.53).yz * 0.0477 * near * SEEN(1.0); }
  if (steep > 0.0) { if (px < 5.0) bump += steep * SEEN(0.083) * landRidge(xz * 0.083).yz * 0.2158; if (px < 2.0) bump += steep * SEEN(0.21) * landRidge(xz * 0.21 + vec2(7.3, 0)).yz * 0.273; if (px < 0.7) bump += steep * SEEN(0.61) * landRidge(xz * 0.61 + vec2(0, 3.1)).yz * 0.305; if (px < 2.0) bump += steep * SEEN(0.192) * landLedges(xz, vec3(vLand.w, big), SEEN(0.526)).yz; }
  vec3 N = normalize(vec3(-big.x - bump.x, 1.0, -big.y - bump.y)); float steepness = length(big + bump * 0.8);
  float far = smoothstep(5.0, 45.0, dist);
  // rock where it is steep: seen from the side that it faces
  float edge = 0.80 + 0.22 * patchy, rocky = smoothstep(edge - 0.16, edge + 0.20, steepness); Ground R, E; R.c = vec3(0.2); vec3 n = N; float rough = 0.95;
  E.c = vec3(0.1); E.h = 0.5; float leaf = 0.0;
  if (rocky < 0.995) {
    leaf = smoothstep(-0.30, 0.16, patchy + 0.25 * (0.9 - slope) - 0.12);
    float s = 0.55; vec2 q = xz * s; vec2 ex = dx.xz * s, ey = dy.xz * s; if (leaf < 0.99) E = ground(uEarthC, uEarthN, q, ex, ey, far);
    if (leaf > 0.01) { Ground F = ground(uLeafC, uLeafN, xz * 0.62, dx.xz * 0.62, dy.xz * 0.62, far); float t = smoothstep(0.35, 0.65, leaf + (F.h - 0.5) * 0.7); if (leaf >= 0.99) E = F; E.c = mix(E.c, F.c, t); E.n = mix(E.n, F.n, t); E.r = mix(E.r, F.r, t); E.h = mix(E.h, F.h, t); }
    E.c *= mix(vec3(1.0), vec3(0.72, 0.98, 0.50), smoothstep(-0.05, 0.35, -patchy + 0.25 * landNoise(xz * 0.31).x) * 0.85); // old grass and moss in it
    E.c = mix(E.c, vec3(dot(E.c, vec3(0.33))) * vec3(1.10, 0.96, 0.66), 0.45 * far); // from afar the bright leaves drown in brown
    n = normalize(N + vec3(E.n.x, 0.0, E.n.y) * 0.9); rough = E.r; colour = E.c;
  }
  if (rocky > 0.005) {
    vec3 w = abs(N); float s = 0.385, side = smoothstep(-0.12, 0.12, w.x - w.z + 0.15 * patchy); vec2 a = vec2(p.z, -p.y) * s, b = vec2(p.x, -p.y) * s; vec3 nr = N;
    if (side > 0.01) { R = ground(uRockC, uRockN, a, vec2(dx.z, -dx.y) * s, vec2(dy.z, -dy.y) * s, far); nr = N + vec3(0.0, -R.n.y, R.n.x) * 1.1; }
    if (side < 0.99) { Ground Q = ground(uRockC, uRockN, b + 0.37, vec2(dx.x, -dx.y) * s, vec2(dy.x, -dy.y) * s, far); vec3 nq = N + vec3(Q.n.x, -Q.n.y, 0.0) * 1.1; if (side > 0.01) { R.c = mix(Q.c, R.c, side); R.h = mix(Q.h, R.h, side); R.r = mix(Q.r, R.r, side); nr = mix(nq, nr, side); } else { R = Q; nr = nq; } }
    float bed = landNoise(vec2(p.y * 0.42 + 0.6 * wide.y * 40.0, 3.0 + xz.x * 0.011 + xz.y * 0.007)).x; // layers of the stone
    R.c *= (0.80 + 0.35 * bed) * mix(vec3(1.0), vec3(1.10, 0.97, 0.84), smoothstep(-0.2, 0.4, patchy));
    float t = smoothstep(0.25, 0.75, rocky + (R.h - E.h) * 0.45); colour = mix(colour, R.c, t); n = normalize(mix(n, normalize(nr), t)); rough = mix(rough, R.r, t);
  }
  colour *= mix(1.0, clamp(textureGrad(uEarthC, xz * 0.021, dx.xz * 0.021, dy.xz * 0.021).g * 10.0, 0.45, 1.7), 0.75 * far); // hides the repeat, stains of 10 to 50 m
  gSun *= under; gSky *= under; // beyond the shadow maps: shade of the real trees
  if (veil > 0.003) { vec2 tilt; float sh; vec3 c = crowns(xz, px, -0.10 * smoothstep(-60.0, 200.0, p.y) + 0.05, tilt, sh); colour = mix(colour, c, veil); n = normalize(mix(n, normalize(N + vec3(tilt.x, 0.25, tilt.y)), veil)); gSky *= mix(1.0, sh, veil); gSun *= mix(1.0, sh, veil); rough = mix(rough, 0.95, veil); }
  float wet = 1.0 - smoothstep(0.2, 2.5, p.y - (${glf(LAKE_Y)})); colour *= 1.0 - 0.45 * wet; rough = mix(rough, 0.45, wet * 0.8);
  gRough = rough; gN = n;
}`;

export async function createLand(ctx) {
  const { renderer } = ctx, say = v => ctx.progress?.('land', v), t0 = performance.now(); let jsMs = 0, maxStep = 0, readyMs = 0;
  await loadLand(); say(.3);
  const worker = new Worker(new URL('./land-worker.js', import.meta.url), { type: 'module' }), maps = [];
  for (const d of DATA) { maps.push(d.q.slice()); await nap(); }
  const tex = (data, w, h, format, type, internal, filter, mips) => { const t = new THREE.DataTexture(data, w, h, format, type); if (internal) t.internalFormat = internal; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : filter; t.magFilter = filter; t.generateMipmaps = !!mips; t.unpackAlignment = 1; if (mips) t.anisotropy = 4; t.needsUpdate = true; return t; };
  const up = async t => { const a = performance.now(); renderer.initTexture(t); maxStep = Math.max(maxStep, performance.now() - a); await nap(); return t; };
  const U = { uLandBase: { value: new THREE.Vector3(...DATA.map(d => d.base)) }, uEye: { value: new THREE.Vector4() }, uReach: { value: 2.6 }, uTrees: { value: 1500 }, ...LAND_LIGHT_UNIFORMS };
  for (let m = 0; m < 3; m++) U['uLand' + m] = { value: await up(tex(DATA[m].q, MAPS[m].n, MAPS[m].n, THREE.RedIntegerFormat, THREE.UnsignedShortType, 'R16UI', THREE.NearestFilter)) };
  for (const [kind, name] of [['rock', 'Rock'], ['earth', 'Earth'], ['leaves', 'Leaf']]) { // the pictures of the materials part, shared: they get sharper there and so here
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader }; ctx.materials.surface(kind).onBeforeCompile(s); U[`u${name}C`] = s.uniforms.uSfC; U[`u${name}N`] = s.uniforms.uSfR; }
  const shades = []; let done;
  await new Promise((ok, no) => {
    worker.onerror = e => no(new Error('land-worker: ' + e.message));
    worker.onmessage = ({ data: d }) => { if (d.data) { shades[d.shade] = d.data; say(.4 + .1 * (2 - d.shade)); } else if (d.done) done = d; if (done) ok(); };
    worker.postMessage({ maps, bases: DATA.map(d => d.base), sun: SUN_DIR.toArray() }, maps.map(m => m.buffer));
  });
  worker.terminate(); say(.8);
  for (let m = 0; m < 3; m++) LAND_LIGHT_UNIFORMS['uShade' + m].value = await up(tex(shades[m], MAPS[m].n, MAPS[m].n, THREE.RGBAFormat, THREE.UnsignedByteType, null, THREE.LinearFilter, true));
  say(.95);

  // ---- the patch and its instances: whole patches, and quarters (10 x 10 squares) where only a part of a node is near enough for the next level
  const grid = n => { const g = new THREE.InstancedBufferGeometry(), v = [], ix = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) v.push(i, 0, j); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setIndex(ix); const p = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); p.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aPatch', p); g.instanceCount = 0; return g; };
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  mat.customProgramCacheKey = () => 'land';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT)
      .replace('#include <beginnormal_vertex>', `vec2 landP = landGrid(); vec3 landB; vec4 landH = landAt(landP, landB); vec3 objectNormal = normalize(vec3(-landH.y - landB.y, 1.0, -landH.z - landB.z));`)
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(landP.x, landH.x, landP.y); vLand = vec4(transformed, landH.x - landB.x); vFar = transformed - cameraPosition;`);
    const light = THREE.ShaderChunk.lights_fragment_begin.replace(/getDirectionalLightInfo\([^;]*;/g, '$& directLight.color *= gSun;') + '\n#if defined( RE_IndirectDiffuse )\n irradiance *= gSky;\n#endif\n';
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + LAND_GLSL + FRAG)
      .replace('#include <map_fragment>', 'landSurface(diffuseColor.rgb);').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);').replace('#include <lights_fragment_begin>', light);
  };
  const G = [grid(20), grid(10)], meshes = G.map(g => { const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = 10; return m; });
  const object3D = new THREE.Group(); object3D.name = 'land'; object3D.add(...meshes);
  const lake = makeLake(done, U); object3D.add(lake); await nap();

  // ---- lowest and highest ground of every node from 80 m up
  const LO = [], HI = []; for (let l = 4; l < LEVELS; l++) { const n = 320 >> (l - 4); if (l === 4) { LO[l] = done.lo; HI[l] = done.hi; continue; } const a = LO[l] = new Float32Array(n * n), b = HI[l] = new Float32Array(n * n), pl = LO[l - 1], ph = HI[l - 1], w = n * 2; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = 2 * j * w + 2 * i; a[j * n + i] = Math.min(pl[k], pl[k + 1], pl[k + w], pl[k + w + 1]); b[j * n + i] = Math.max(ph[k], ph[k + 1], ph[k + w], ph[k + w + 1]); } }
  const planes = Array.from({ length: 5 }, () => new Float32Array(4)), fr = new THREE.Frustum(), pv = new THREE.Matrix4(), count = [0, 0], arrs = G.map(g => g.attributes.aPatch.array); let ex = 0, ez = 0, ey = 0, reach = 2.6, finest = 0;
  const seen = (x, z, s, lo, hi) => { for (let i = 0; i < 5; i++) { const p = planes[i]; if (p[0] * (p[0] > 0 ? x + s : x) + p[1] * (p[1] > 0 ? hi : lo) + p[2] * (p[2] > 0 ? z + s : z) + p[3] < 0) return false; } return true; };
  const put = (g, x, z, cell, code) => { const n = count[g]; if (n >= MAX) return; const a = arrs[g], k = 4 * n; a[k] = x; a[k + 1] = z; a[k + 2] = cell; a[k + 3] = code; count[g] = n + 1; };
  const inside = (x, z, s, r) => { const dx = ex < x ? x - ex : ex > x + s ? ex - x - s : 0, dz = ez < z ? z - ez : ez > z + s ? ez - z - s : 0; return dx * dx + dz * dz + ey * ey < r * r; };
  const bounds = (l, i, j) => { let a = l, x = i, z = j; if (a < 4) { x >>= 4 - a; z >>= 4 - a; a = 4; } const n = 320 >> (a - 4), k = z * n + x; bl = LO[a][k] - 1; bh = HI[a][k] + 2; }; let bl = 0, bh = 0;
  function visit(l, i, j) {
    const s = patch(l), x = X0 + i * s, z = Z0 + j * s; bounds(l, i, j); if (!seen(x, z, s, bl, bh)) return;
    if (l <= finest || !inside(x, z, s, reach * s / 2)) return put(0, x, z, s / 20, 0);
    const h = s / 2; for (let q = 0; q < 4; q++) { const a = q & 1, b = q >> 1, cx = x + a * h, cz = z + b * h; if (inside(cx, cz, h, reach * h)) visit(l - 1, 2 * i + a, 2 * j + b); else { bounds(l - 1, 2 * i + a, 2 * j + b); if (seen(cx, cz, h, bl, bh)) put(1, cx, cz, s / 20, (a ? 2 : 0) + (b ? 8 : 0)); } }
  }
  function update(dt, c = ctx) {
    const t = performance.now(), cam = c.camera; cam.updateMatrixWorld(); ex = cam.position.x; ez = cam.position.z; ey = Math.max(0, cam.position.y - landHeight(ex, ez)); U.uEye.value.set(ex, ez, ey, 0);
    fr.setFromProjectionMatrix(pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); for (let i = 0, k = 0; i < 6; i++) { if (i === 4) continue; const p = fr.planes[i], o = planes[k++]; o[0] = p.normal.x; o[1] = p.normal.y; o[2] = p.normal.z; o[3] = p.constant; } // without the far plane
    count[0] = count[1] = 0; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) visit(LEVELS - 1, i, j);
    for (let g = 0; g < 2; g++) { const a = G[g].attributes.aPatch; G[g].instanceCount = count[g]; meshes[g].visible = count[g] > 0; a.clearUpdateRanges(); a.addUpdateRange(0, count[g] * 4); a.needsUpdate = true; }
    lake.material.uniforms.uTime.value = c.time ?? 0; jsMs = performance.now() - t;
  }
  const setDetail = d => { reach = U.uReach.value = 2.2 + .9 * d; finest = d < .35 ? 1 : 0; }; setDetail(ctx.detail ?? 1); readyMs = performance.now() - t0; say(1);
  return { object3D, update, setDetail, uniforms: U,
    /** Metres from the camera at which the ground itself starts to look like forest: the reach of the real trees. */
    setTreeReach(m) { U.uTrees.value = m; },
    stats: () => ({ draws: 3, patches: count[0], quarters: count[1], triangles: count[0] * 800 + count[1] * 200 + 2, jsMs, maxUploadMs: maxStep, readyMs }) };
}

/** Calm water: the sky and the mountains around it in the mirror, the sun as glitter, clear at the shore. */
function makeLake({ low, box }, U) {
  const n = 512, half = new Uint16Array(low.length); for (let i = 0; i < low.length; i++) half[i] = THREE.DataUtils.toHalfFloat(low[i]);
  const t = new THREE.DataTexture(half, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  const w = box[2] - box[0] + 24, d = box[3] - box[1] + 24, g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2).translate((box[0] + box[2]) / 2, LAKE_Y, (box[1] + box[3]) / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, uniforms: { ...U, ...SKY_UNIFORMS, uLow: { value: t }, uTime: { value: 0 } },
    vertexShader: `varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`precision highp float; varying vec3 vP; uniform sampler2D uLow; uniform float uTime;
${HAZE_GLSL}${SKY_GLSL}${SKY_TABLE_GLSL}${LAND_GLSL}${LAND_LIGHT_GLSL}
float low(vec2 xz) { return texture2D(uLow, (xz - vec2(${glf(CX)}, ${glf(CZ)})) / 4096.0 + 0.5).r; }
void main() {
  vec3 v = vP - cameraPosition; float dist = length(v); v /= dist; vec2 p = vP.xz; float px = max(length(dFdx(p)), length(dFdy(p)));
  float deep = ${glf(LAKE_Y)} - landCubic(uLand0, p, 2.0, ${glf(MAPS[0].step)}, uLandBase.x).x; if (deep < -0.3) discard;
  // small waves; what a pixel cannot show goes into the width of the glitter
  vec2 s = vec2(0); float hidden = 0.00004, calm = 0.45 + 0.55 * smoothstep(-0.25, 0.35, landNoise(p * 0.008 + vec2(uTime * 0.006, 0)).x + 0.4 * landNoise(p * 0.031 - uTime * 0.01).x);
  vec4 W = vec4(0.09, 0.27, 0.8, 2.3), A = vec4(0.12, 0.060, 0.030, 0.012);
  for (int i = 0; i < 4; i++) { float f = W[i], a = A[i] * calm, see = 1.0 - smoothstep(0.15, 0.6, px * f); hidden += a * a * f * f * 0.55 * (1.0 - see); if (see > 0.0) s += see * a * f * landNoise(p * f + uTime * vec2(0.30, 0.21) * (0.3 + 0.6 * f) + float(i) * 7.7).yz; }
  vec3 n = normalize(vec3(-s.x, 1.0, -s.y)), r = reflect(v, n); r.y = abs(r.y); float fres = 0.02 + 0.98 * pow(1.0 - max(dot(-v, n), 0.0), 5.0);
  // mirror: walk along the ray over the small height map until a mountain stands in the way
  vec3 sky = skyLight(r) * 1.2, mirror = sky; float l = 25.0, before = 0.0; bool hit = false;
  for (int i = 0; i < 18; i++) { vec3 q = vP + r * l; if (abs(q.x - (${glf(CX)})) > 2040.0 || abs(q.z - (${glf(CZ)})) > 2040.0) break; if (low(q.xz) > q.y) { hit = true; break; } before = l; l *= 1.29; }
  if (hit) { for (int i = 0; i < 4; i++) { float m = 0.5 * (before + l); vec3 q = vP + r * m; if (low(q.xz) > q.y) l = m; else before = m; }
    vec3 q = vP + r * l; vec4 L = landLight(q.xz); vec3 N = vec3(L.x, sqrt(max(0.05, 1.0 - dot(L.xy, L.xy))), L.y); vec3 c = mix(vec3(0.10, 0.065, 0.032), vec3(0.17, 0.16, 0.14), smoothstep(0.75, 0.6, N.y));
    mirror = hazeApply(c / 3.14159 * (skyIrradiance(N) * L.w + vec3(${SUN_COLOR.toArray().map(k => glf(k * SUN_INTENSITY)).join(',')}) * max(dot(N, ${sunV}), 0.0) * L.z), q, vP); }
  // the sun on the waves
  vec3 h = normalize(${sunV} - v); vec2 hs = h.xz / h.y - n.xz / n.y; float var = hidden + 0.00006, D = exp(-dot(hs, hs) / (2.0 * var)) / (6.28318 * var * pow(h.y, 4.0));
  float fh = 0.02 + 0.98 * pow(1.0 - max(dot(h, -v), 0.0), 5.0), lit = landLight(p).z; vec2 cell = floor(p * 1.4); float tw = landHash(ivec2(cell) + int(uTime * 5.0) * 31).x * 0.5 + 0.5; float spark = mix(1.0, pow(tw, 9.0) * 10.0, 0.8);
  vec3 sun = vec3(${SUN_COLOR.toArray().map(k => glf(k * SUN_INTENSITY)).join(',')}) * lit * min(D * fh / (4.0 * max(-v.y, 0.03)), 7.0) * spark;
  vec3 body = vec3(0.010, 0.022, 0.022) * (skyIrradiance(vec3(0, 1, 0)) + vec3(2.0, 1.5, 0.9) * lit); // what comes back out of the water
  vec3 c = mix(body, mirror, fres) + sun; float a = mix(clamp(fres * 1.5 + 0.15, 0.0, 1.0), 1.0, smoothstep(0.0, 1.8, deep)) * smoothstep(-0.12, 0.08, deep);
  gl_FragColor = vec4(hazeApply(c, vP, cameraPosition), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` });
  const mesh = new THREE.Mesh(g, m); mesh.name = 'lake'; mesh.renderOrder = 2; return mesh;
}
