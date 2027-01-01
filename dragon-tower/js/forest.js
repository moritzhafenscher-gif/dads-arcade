// 200,000 autumn trees. Near ones are real models (two levels of detail), far ones flat pictures of the same models that are
// taken while loading (12 sides, 3 heights, colour and normal) and lit live by the sun. Everything is drawn from lists of 12 bytes a tree.
//   const forest = await createForest(ctx); scene.add(forest.object3D); every picture: forest.update(dt, ctx)
//   forest.stats() -> { trees, near, mid, far, casters, draws, triangles, rebuildMs, rebuilds }
import * as THREE from 'three';
import { SUN_DIR, SUN_UNIFORMS } from './env.js';
import { WIND_GLSL, WIND_DIR } from './wind.js';
import { MODELS, SHAPES } from './forest-trees.js';
import { CELL, CELLS, OX, OZ, QXZ, QY, Y0, SMIN, SQ } from './forest-places.js';
import { rng } from './route.js';
const F = n => { const s = String(n); return /[.e]/.test(s) ? s : s + '.0'; }, V3 = v => `vec3(${v.x.toFixed(5)},${v.y.toFixed(5)},${v.z.toFixed(5)})`;
const SIDES = 12, ELEV = [4, 29, 54], PER_ROW = 32, ROWS = Math.ceil(MODELS * SIDES * 3 / PER_ROW), MARGIN = 4; // MARGIN: metres the camera may move before the lists are written again
const OURS = 'defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3';

// ---- shader parts shared by near and far trees
const DECODE = /* glsl */`
attribute vec4 aA, aB; // x z y yaw+size | model, tint, sun, rank
uniform float uTime; uniform vec3 uCam; uniform vec4 uLod; uniform vec4 uM[${MODELS}];
${WIND_GLSL}
struct Tree { vec3 base; float yaw, size, tint, sun, rank, lone; int model; };
Tree tree() { Tree t; t.base = vec3(${F(OX)} + aA.x * ${F(QXZ)}, ${F(Y0)} + aA.z * ${F(QY)}, ${F(OZ)} + aA.y * ${F(QXZ)}); float y = floor(aA.w / 256.0); t.yaw = y * ${F(Math.PI * 2 / 256)}; t.size = ${F(SMIN)} + (aA.w - y * 256.0) * ${F(SQ)};
  t.lone = step(31.5, aB.x); t.model = int(aB.x - 32.0 * t.lone + 0.5); t.tint = aB.y / 255.0; t.sun = aB.z / 255.0; t.rank = aB.w / 256.0; return t; }
vec3 spin(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
// colour of one tree against its picture: crimson to orange, gold to green gold, blue green to bronze
vec3 treeTint(int m, float t) { int k = m / ${SHAPES}; 
  if (k == 0) return t < 0.55 ? mix(vec3(0.62, 0.75, 1.5), vec3(1.0, 1.5, 1.2), t / 0.55) : mix(vec3(1.0, 1.5, 1.2), vec3(1.12, 6.5, 1.4), (t - 0.55) / 0.45);
  if (k == 1) return mix(vec3(1.05, 0.80, 0.8), vec3(0.78, 1.02, 1.1), t);
  if (k == 2) return mix(vec3(1.06, 0.97, 0.8), vec3(0.80, 1.02, 1.0), t);
  if (k == 3) return mix(vec3(0.80, 0.98, 1.05), vec3(1.10, 1.10, 0.85), t);
  if (k == 4) return mix(vec3(0.80, 1.0, 1.1), vec3(1.65, 1.22, 0.85), t * t);
  return t < 0.6 ? mix(vec3(1.05, 0.62, 0.8), vec3(1.05, 1.15, 0.8), t / 0.6) : mix(vec3(1.05, 1.15, 0.8), vec3(0.50, 1.35, 0.7), (t - 0.6) / 0.4); }
`;
const LIGHT = /* glsl */`
float gLeaf = 0.0, gSun = 1.0, gAO = 1.0; vec3 gThru = vec3(0.0);
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float dissolve() { float n = ign(gl_FragCoord.xy);
#if ${OURS}
  n = fract(n + sunNoise.x);
#endif
  return n; }
// Leaves: light wraps around them and comes through them, most of all when you look towards the sun.
void RE_Direct_Leaf(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight) {
  float nl = dot(geometryNormal, directLight.direction), vl = max(dot(-geometryViewDir, directLight.direction), 0.0);
  float front = mix(max(nl, 0.0), clamp((nl + 0.18) / 1.18, 0.0, 1.0), gLeaf), thru = gLeaf * (0.16 + 0.22 * clamp(0.3 - nl, 0.0, 1.0) + 0.95 * vl * vl * vl * vl) * (0.35 + 0.65 * clamp(0.55 - 0.6 * nl, 0.0, 1.0));
  reflectedLight.directDiffuse += directLight.color * gSun * RECIPROCAL_PI * (front * material.diffuseColor + thru * gThru);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
`;
// needs: albedo, N (world), leaf, ao, sunK, gust
const SHADE = /* glsl */`
  if (leaf > 0.5) albedo = mix(albedo, vec3(dot(albedo, vec3(0.3, 0.6, 0.1))), 0.10) + vec3(0.005, 0.006, 0.009); // no leaf is a pure colour: a thin shine of the sky lies on it
  gLeaf = leaf; gAO = 0.22 + 0.78 * ao; gSun = sunK * mix(1.0, 0.30 + 0.70 * ao, leaf);
  diffuseColor = vec4(albedo * (1.0 + leaf * 0.22 * (gust - 0.35)), 1.0); // leaves turned by a gust show their pale side: that makes the front visible on far slopes
  gThru = pow(max(albedo, 0.0), vec3(0.80)) * vec3(1.18, 1.05, 0.85) * (0.85 + 0.45 * gust);
`;
const mainFragment = (sh, decl, body) => {
  const f = (a, b) => { if (!sh.fragmentShader.includes(a)) console.warn('forest: shader changed', a); sh.fragmentShader = sh.fragmentShader.replace(a, b); };
  f('#include <common>', '#include <common>\n' + decl); f('#include <shadowmap_pars_fragment>', '#include <shadowmap_pars_fragment>\n' + LIGHT);
  f('#include <map_fragment>', body + SHADE); f('#include <normal_fragment_begin>', 'vec3 normal = normalize(mat3(viewMatrix) * N); vec3 nonPerturbedNormal = normal;');
  f('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAO;'); f('#include <envmap_fragment>', '');
};
const sunNormal = v => `#include <shadowmap_vertex>\n#if ${OURS}\n vSunNormal = ${v};\n#endif`, SUNNORMAL = sunNormal(V3(SUN_DIR)); // leaves have no good side for the shadow lookup, wood has

// ---- near trees: vertices in the world, wind in three storeys (trunk, branch, leaf)
const NEAR = DECODE + /* glsl */`
attribute vec4 aWind; attribute vec2 aUv; // flex, phase, flutter, open sky
uniform int uWhich;
varying vec2 vU; varying vec4 vK; varying vec3 vW, vTint; flat varying vec2 vKeep; // vK: leaf, ao, sun, gust
vec3 treeNormal, treePos;
void grow() {
  Tree t = tree(); vec3 p = spin(position * t.size, t.yaw); float top = uM[t.model].w * t.size, h = clamp(p.y / top, 0.0, 1.2), own = fract(t.base.x * 0.37 + t.base.z * 0.61), T = uTime;
  float g = gust(t.base.xz, T), late = gust(t.base.xz, T - 0.35 - 0.4 * aWind.y);
  vec2 wd = WIND_DIR, side = vec2(-wd.y, wd.x); float h2 = h * h;
  p.xz += wd * top * 0.020 * h2 * (g + 0.22 * g * sin(T * 1.25 + own * 6.28)); // trunk
  float b = aWind.x * (0.10 + 0.16 * late), a = T * (1.5 + own * 0.5) + aWind.y * 6.28;
  p.xz += b * (wd * (late * 0.9 + 0.45 * sin(a)) + side * 0.5 * sin(a * 1.31 + 1.0)); p.y -= b * (0.35 * late + 0.3 * sin(a * 0.83));
  float fl = aWind.z * (0.012 + 0.036 * late), q = T * 7.5 + aWind.y * 40.0 + p.y * 1.7; p += fl * vec3(sin(q), sin(q * 1.27 + 2.0), cos(q * 0.91));
  treePos = t.base + p; treeNormal = spin(normal, t.yaw);
  float d = distance(t.base + vec3(0.0, top * 0.4, 0.0), uCam), A = smoothstep(uLod.x + uLod.y, uLod.x - uLod.y, d), B = smoothstep(uLod.z + uLod.w, uLod.z - uLod.w, d);
  vKeep = uWhich == 0 ? vec2(0.0, A) : uWhich == 1 ? vec2(A, B) : vec2(0.0, 1.0);
  float leaf = step(aUv.x, 2.0); vU = aUv; vW = treePos; vTint = mix(vec3(1.0), treeTint(t.model, t.tint) * (0.74 + 0.52 * fract(aWind.y * 7.0)), leaf);
  float low = mix(0.34, 1.0, max(t.lone, smoothstep(0.05, 0.62, h))); // the lower half stands in the shade of its neighbours, where the shadow map does not say so itself
  vK = vec4(leaf, aWind.w, t.sun * mix(1.0, low, smoothstep(30.0, 60.0, d)), late);
}
`;
const CUT = /* glsl */`uniform vec3 uCam, uPlayer; uniform float uCut;
bool cutAway(vec3 w, float n) { // the view from the camera to the player stays free
  if (distance(w, uCam) < 0.7 + n * 0.7) return true; vec3 d = uPlayer - uCam; float t = clamp(dot(w - uCam, d) / max(dot(d, d), 0.01), 0.0, 0.94); return uCut > 0.5 && distance(w, uCam + d * t) < 0.35 + 0.75 * n; }
`;
const NEARF = /* glsl */`
uniform sampler2D uLeaf, uLeafN, uBark; varying vec2 vU; varying vec4 vK; varying vec3 vW, vTint; flat varying vec2 vKeep;
` + CUT;
function nearMaterial(U, which) {
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }); m.name = 'tree' + which;
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, { uWhich: { value: which } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + NEAR).replace('#include <beginnormal_vertex>', 'grow(); vec3 objectNormal = treeNormal;').replace('#include <begin_vertex>', 'vec3 transformed = treePos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n if (vKeep.y <= vKeep.x) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);').replace('#include <shadowmap_vertex>', sunNormal(`aUv.x < 2.0 ? ${V3(SUN_DIR)} : treeNormal`));
    mainFragment(sh, NEARF, /* glsl */`
      float n0 = dissolve(); if (n0 < vKeep.x || n0 >= vKeep.y || cutAway(vW, n0)) discard;
      float leaf = step(0.5, vK.x), ao = vK.y, sunK = vK.z, gust = vK.w; vec3 albedo, N = normalize(vNormal * mat3(viewMatrix));
      vec2 dx = dFdx(vU), dy = dFdy(vU);
      if (leaf > 0.5) {
        vec4 c = textureGrad(uLeaf, vU, dx, dy); if (c.a < 0.5) discard; albedo = c.rgb * vTint; vec3 px = dFdx(vW), py = dFdy(vW);
        if (abs(dot(normalize(cross(px, py)), normalize(uCam - vW))) < 0.12 + 0.22 * n0) discard; // cards seen from the side would be streaks
        ${which === 0 ? `vec3 tx = px * dy.y - py * dx.y, ty = py * dx.x - px * dy.x; // the lie of each leaf on the twig, from the picture of normals
        vec3 q = textureGrad(uLeafN, vU, dx, dy).xyz * 2.0 - 1.0; float k = 1.05 / sqrt(max(max(dot(tx, tx), dot(ty, ty)), 1e-20)); N = normalize(N + (tx * q.x - ty * q.y) * k);` : ''}
      } else {
        albedo = textureGrad(uBark, vec2(vU.x - 4.0, vU.y), vec2(clamp(dx.x, -0.02, 0.02), dx.y), vec2(clamp(dy.x, -0.02, 0.02), dy.y)).rgb;
        ${which === 0 ? `vec2 bu = vec2(vU.x - 4.0, vU.y); float bh = albedo.g, bx = textureGrad(uBark, bu + vec2(0.0018, 0.0), dx, dy).g - bh, by = textureGrad(uBark, bu + vec2(0.0, 0.004), dx, dy).g - bh; // relief: dark is deep
        vec3 px = dFdx(vW), py = dFdy(vW), tx = px * dy.y - py * dx.y, ty = py * dx.x - px * dy.x; float ds = sign(dx.x * dy.y - dx.y * dy.x); N = normalize(N - ds * 5.0 * (normalize(tx + 1e-9) * bx + normalize(ty + 1e-9) * by));` : ''}
        albedo = mix(albedo, vec3(0.055, 0.075, 0.025), 0.55 * smoothstep(0.1, -0.7, dot(N, ${V3(SUN_DIR)})) * smoothstep(0.75, 0.3, ao) ); // moss on the side away from the sun
      }`); };
  m.customProgramCacheKey = () => 'forest-near' + which; return m;
}
function depthMaterial(U, vertex, varyings, test, key) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, { uWhich: { value: 2 } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + vertex).replace('#include <begin_vertex>', 'grow(); vec3 transformed = treePos;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + varyings).replace('#include <map_fragment>', test); };
  m.customProgramCacheKey = () => 'forest-depth-' + key; return m;
}

// ---- far trees: a flat picture turned to the viewer. The two nearest pictures blend when the view lies between them.
const FARV = DECODE + /* glsl */`
uniform vec4 uAtlas; uniform vec3 uThin; uniform float uPx; // tiles: 1/columns, 1/rows, texels of a tile | thinning: from, to, share left | pixels per radian
varying vec2 vQ; flat varying vec4 vTile; flat varying vec4 vMix, vS; varying vec3 vTint; varying vec3 vW; // vMix: weight of 2nd, lod, cos, sin | vS: sun, gust, keep from, lone
vec3 treeNormal, treePos;
vec2 tileOf(int m, float side, float el) { float i = float(m) * ${F(SIDES * 3)} + el * ${F(SIDES)} + mod(side + ${F(SIDES * 2)}, ${F(SIDES)}); return vec2(mod(i, ${F(PER_ROW)}), floor(i / ${F(PER_ROW)})); }
void grow() {
  Tree t = tree(); vec4 M = uM[t.model]; bool sunView = projectionMatrix[2][3] == 0.0; float real = distance(t.base + vec3(0.0, M.w * t.size * 0.4, 0.0), uCam);
  float share = sunView ? 1.0 : mix(1.0, uThin.z, smoothstep(uThin.x, uThin.y, real)), s = t.size * (1.0 + 0.28 * (1.0 - share)) * smoothstep(0.0, 0.06, share + 0.06 - t.rank); // thinned out trees shrink away, the rest grow a little
  vec3 mid = t.base + vec3(0.0, M.y * s, 0.0), V = sunView ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - mid);
  float hz = max(length(V.xz), 1e-3), el = atan(V.y, hz); vec3 R = vec3(V.z, 0.0, -V.x) / hz, U = cross(V, R);
  float a = (atan(V.x, V.z) - t.yaw) * ${F(SIDES / (2 * Math.PI))}, a0 = floor(a + 0.5), fa = a - a0, e = clamp((degrees(el) - 4.0) / 25.0, 0.0, 2.0), e0 = floor(e + 0.5), fe = e - e0;
  float wa = smoothstep(0.26, 0.5, abs(fa)) * 0.5, we = smoothstep(0.26, 0.5, abs(fe)) * 0.5; bool side = wa > we;
  vTile = vec4(tileOf(t.model, a0, e0), side ? tileOf(t.model, a0 + sign(fa), e0) : tileOf(t.model, a0, e0 + sign(fe)));
  float H = M.z * cos(el) + M.x * abs(sin(el)), dist = max(distance(cameraPosition, mid), 1.0), px = 2.0 * M.x * s * uPx / dist, lod = sunView ? 0.0 : clamp(log2(uAtlas.z / px) - 0.35, 0.0, 4.0);
  vec2 c = position.xy; treePos = mid + s * (R * M.x * c.x + U * H * c.y);
  float g = gust(t.base.xz, uTime), own = fract(t.base.x * 0.37 + t.base.z * 0.61), h = c.y * 0.5 + 0.5, sway = M.w * s * 0.020 * g * 0.22, most = 0.33 * 60.0 / 1.25 / max(uPx, 1.0) * dist; // swing: never more than a third of a pixel between two pictures
  treePos.xz += WIND_DIR * h * h * (M.w * s * 0.020 * g + min(sway, most) * sin(uTime * 1.25 + own * 6.28));
  float B = smoothstep(uLod.z + uLod.w, uLod.z - uLod.w, real); if (sunView) B = 0.0;
  vQ = c * 0.5 + 0.5; vMix = vec4(max(wa, we), lod, cos(t.yaw), sin(t.yaw)); vS = vec4(t.sun, g, B, t.lone); vTint = treeTint(t.model, t.tint); vW = treePos; treeNormal = vec3(0.0, 1.0, 0.0);
  if (B >= 1.0 || s <= 0.0) treePos = vec3(0.0, -1e5, 0.0);
}
`;
const FARF = /* glsl */`
uniform sampler2D uImpC, uImpN; uniform vec4 uAtlas; varying vec2 vQ; flat varying vec4 vTile; flat varying vec4 vMix, vS; varying vec3 vTint; varying vec3 vW;
vec2 spot(vec2 tile, float lod) { float b = 0.5 * exp2(lod) / uAtlas.z; return (tile + clamp(vQ, b, 1.0 - b)) * uAtlas.xy; }
vec4 look(sampler2D s, float lod) { vec4 c = textureLod(s, spot(vTile.xy, lod), lod); if (vMix.x > 0.02) c = mix(c, textureLod(s, spot(vTile.zw, lod), lod), vMix.x); return c; }
`;
function farMaterial(U) {
  const m = new THREE.MeshLambertMaterial(); m.name = 'treePictures';
  m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + FARV).replace('#include <beginnormal_vertex>', 'grow(); vec3 objectNormal = treeNormal;').replace('#include <begin_vertex>', 'vec3 transformed = treePos;').replace('#include <shadowmap_vertex>', SUNNORMAL);
    mainFragment(sh, FARF, /* glsl */`
      if (vS.z > 0.0 && dissolve() < vS.z) discard;
      vec4 c = look(uImpC, vMix.y); if (c.a * (1.0 + vMix.y * 0.30) < 0.5) discard; // small pictures lose cover, so the limit sinks with them
      vec4 q = look(uImpN, vMix.y); vec3 l = q.xyz * 2.0 - 1.0; vec3 albedo = c.rgb / c.a; albedo *= albedo * vTint; // stored as roots, times alpha
      vec3 N = normalize(vec3(vMix.z * l.x + vMix.w * l.z, l.y, -vMix.w * l.x + vMix.z * l.z) + vec3(0.0, 0.02, 0.0));
      float leaf = 1.0, ao = q.a, gust = vS.y, sunK = vS.x * mix(0.34, 1.0, max(vS.w, smoothstep(0.05, 0.62, vQ.y)));`); };
  m.customProgramCacheKey = () => 'forest-far'; return m;
}

// ---- a list of trees on the graphics card
function list(cap) { const a = new THREE.InstancedBufferAttribute(new Uint16Array(cap * 4), 4), b = new THREE.InstancedBufferAttribute(new Uint8Array(cap * 4), 4); for (const q of [a, b]) q.setUsage(THREE.DynamicDrawUsage); return { a, b, A: new Uint32Array(a.array.buffer), B: new Uint32Array(b.array.buffer), n: 0, cap, mesh: null }; }
function listMesh(geo, l, material, cascade) {
  const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.setAttribute('aA', l.a); g.setAttribute('aB', l.b); g.instanceCount = 0;
  const m = new THREE.Mesh(g, material); m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; m.renderOrder = 5; l.mesh = m;
  if (cascade !== undefined) { m.castShadow = true; m.frustumCulled = true; m.intersectsFrustum = fr => fr.sunCascade === cascade; } // draws only into its own map of the sun (env.js), never into the picture
  else { m.receiveShadow = true; }
  return m;
}
const close = l => { const g = l.mesh.geometry; g.instanceCount = l.n; l.mesh.visible = l.n > 0; if (l.n) for (const q of [l.a, l.b]) { q.clearUpdateRanges(); q.addUpdateRange(0, l.n * 4); q.needsUpdate = true; } };
const rest = () => new Promise(r => setTimeout(r));

// ---- take the pictures: 4 x 4 samples a texel, then smaller
async function takePictures(renderer, geos, params, tex, T, progress) {
  const W = PER_ROW * T, H = ROWS * T, opt = { type: THREE.UnsignedByteType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter };
  const big = new THREE.WebGLRenderTarget(T * 4, T * 4, { ...opt, depthBuffer: true, count: 2 }), out = [new THREE.WebGLRenderTarget(W, H, opt), new THREE.WebGLRenderTarget(W, H, opt)];
  const shot = new THREE.ShaderMaterial({ side: THREE.DoubleSide, toneMapped: false, glslVersion: THREE.GLSL3, blending: THREE.NoBlending, uniforms: tex, vertexShader: 'in vec2 aUv; in vec4 aWind; out vec2 vU; out vec3 vN; out float vA, vB; void main() { vU = aUv; vN = normal; vA = aWind.w; vB = aUv.x < 2.0 ? 0.74 + 0.52 * fract(aWind.y * 7.0) : 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); if (position.y < -0.5) gl_Position.z = 2.0; }',
    fragmentShader: `layout(location = 0) out vec4 oC; layout(location = 1) out vec4 oN; in vec2 vU; in vec3 vN; in float vA, vB; uniform sampler2D uLeaf, uBark;
      void main() { vec2 dx = dFdx(vU), dy = dFdy(vU); float ao = vA; vec3 c; if (vU.x < 2.0) { vec4 t = textureGrad(uLeaf, vU, dx, dy); if (t.a < 0.5) discard; c = t.rgb; } else { c = textureGrad(uBark, vec2(vU.x - 4.0, vU.y), dx, dy).rgb; ao *= 0.45; }
        oC = vec4(sqrt(min(c * vB, 1.0)), 1.0); oN = vec4(normalize(vN) * 0.5 + 0.5, ao); }` });
  const copy = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, uniforms: { t: { value: null }, empty: { value: new THREE.Vector4() } }, vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform vec4 empty; void main() { vec2 h = vec2(1.0) / vec2(textureSize(t, 1)); vec4 c = vec4(0.0); for (int i = 0; i < 4; i++) c += textureLod(t, u + (vec2(i & 1, i >> 1) - 0.5) * h, 1.0); gl_FragColor = c * 0.25; }' });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copy), scene = new THREE.Scene(), mesh = new THREE.Mesh(geos[0], shot), cam = new THREE.OrthographicCamera(), none = new THREE.Camera(), d = new THREE.Vector3(); quad.frustumCulled = mesh.frustumCulled = false; scene.add(mesh);
  const col = new THREE.Color(); let t0 = performance.now(), k = 0;
  const own = f => { const rt = renderer.getRenderTarget(), al = renderer.getClearAlpha(), ac = renderer.autoClear, sh = renderer.shadowMap.autoUpdate; renderer.getClearColor(col); renderer.shadowMap.autoUpdate = false; renderer.autoClear = false; f(); renderer.setRenderTarget(rt); renderer.setClearColor(col, al); renderer.autoClear = ac; renderer.shadowMap.autoUpdate = sh; };
  for (const o of out) o.texture.mipmapsAutoUpdate = false;
  own(() => { renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(out[0]); renderer.clear(); renderer.setClearColor(new THREE.Color(.5, .5, .5), .6); renderer.setRenderTarget(out[1]); renderer.clear(); });
  for (let m = 0; m < MODELS; m++) for (let e = 0; e < 3; e++) for (let a = 0; a < SIDES; a++, k++) {
    const P = params[m], el = ELEV[e] * Math.PI / 180, az = a * 2 * Math.PI / SIDES, hh = P.z * Math.cos(el) + P.x * Math.sin(el), x = k % PER_ROW * T, y = Math.floor(k / PER_ROW) * T;
    own(() => {
      cam.left = -P.x; cam.right = P.x; cam.top = hh; cam.bottom = -hh; cam.near = 1; cam.far = 120; cam.updateProjectionMatrix(); d.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)); cam.position.set(0, P.y, 0).addScaledVector(d, 60); cam.lookAt(0, P.y, 0);
      mesh.geometry = geos[m]; renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(big); renderer.clear(); renderer.render(scene, cam);
      for (let i = 0; i < 2; i++) { const o = out[i]; o.viewport.set(x, y, T, T); o.scissor.set(x, y, T, T); o.scissorTest = true; copy.uniforms.t.value = big.textures[i]; if (k === MODELS * SIDES * 3 - 1) o.texture.mipmapsAutoUpdate = true; renderer.setRenderTarget(o); renderer.render(quad, none); }
    });
    if (performance.now() - t0 > 9) { progress(k / (MODELS * SIDES * 3)); await rest(); t0 = performance.now(); }
  }
  for (const o of out) { o.viewport.set(0, 0, W, H); o.scissorTest = false; } big.dispose(); shot.dispose(); copy.dispose(); quad.geometry.dispose(); return out;
}

export async function createForest(ctx) {
  const { renderer } = ctx, say = v => ctx.progress && ctx.progress('forest', v), object3D = new THREE.Group(), T0 = performance.now(), small = ctx.detail < .4, TILE = ctx.detail < .5 ? 64 : 128; object3D.name = 'forest';
  // ---- two workers: models and places in one, pictures of leaves in the other
  const url = new URL('./forest-worker.js', import.meta.url), run = (msg, on) => new Promise((ok, no) => { const w = new Worker(url, { type: 'module' }); w.onerror = e => { w.terminate(); no(new Error('forest worker: ' + e.message)); }; w.onmessage = e => { if (e.data.error) { w.terminate(); no(new Error(e.data.error)); } else if (on(e.data)) { w.terminate(); ok(); } }; w.postMessage(msg); });
  const trees = []; let places, leaves; const barkUrl = new URL('../assets/forest/bark.webp', import.meta.url).href;
  const [, , bark] = await Promise.all([run({ job: 'trees', want: ctx.trees ?? 200000 }, d => { if (d.places) { places = d.places; return true; } trees[d.tree] = d; say(.02 * trees.length); }), run({ job: 'leaves', small }, d => (leaves = d, true)),
    fetch(barkUrl).then(r => { if (!r.ok) throw new Error('bark.webp ' + r.status); return r.blob(); }).then(b => createImageBitmap(b, { colorSpaceConversion: 'none' }))]);
  say(.5); const workMs = performance.now() - T0;
  const setup = (t, o) => Object.assign(t, { magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, flipY: false, needsUpdate: true }, o), aniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const L0 = leaves.leaves[0], leafT = setup(new THREE.DataTexture(L0.data, L0.width, L0.height), { mipmaps: leaves.leaves, generateMipmaps: false, colorSpace: THREE.SRGBColorSpace, anisotropy: aniso });
  const leafN = setup(new THREE.DataTexture(leaves.normal.data, leaves.normal.width, leaves.normal.height), { generateMipmaps: true }), barkT = setup(new THREE.Texture(bark), { generateMipmaps: true, colorSpace: THREE.SRGBColorSpace, wrapT: THREE.RepeatWrapping, anisotropy: aniso });
  for (const t of [leafT, leafN, barkT]) { renderer.initTexture(t); await rest(); }
  const geos = trees.map(t => t.lods.map(l => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(l.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(l.nor, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(l.uv, 2)); g.setAttribute('aWind', new THREE.BufferAttribute(l.wind, 4, true)); g.setIndex(new THREE.BufferAttribute(l.idx, 1)); return g; }));
  const params = trees.map(t => new THREE.Vector4(t.radius * 1.03, (t.top + .25 - .5) / 2, (t.top + .25 + .5) / 2, t.top)); // half width, middle, half height, top
  const U = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uPlayer: { value: new THREE.Vector3() }, uCut: { value: 0 }, uLod: { value: new THREE.Vector4() }, uM: { value: params }, uThin: { value: new THREE.Vector3() }, uPx: { value: 900 }, uAtlas: { value: new THREE.Vector4(1 / PER_ROW, 1 / ROWS, TILE, 0) },
    uLeaf: { value: leafT }, uLeafN: { value: leafN }, uBark: { value: barkT }, uImpC: { value: null }, uImpN: { value: null } };
  const pics = await takePictures(renderer, geos.map(g => g[0]), params, { uLeaf: U.uLeaf, uBark: U.uBark }, TILE, v => say(.5 + .45 * v)); U.uImpC.value = pics[0].texture; U.uImpN.value = pics[1].texture;

  // ---- meshes
  const m0 = nearMaterial(U, 0), m1 = nearMaterial(U, 1), mF = farMaterial(U), dNear = depthMaterial(U, NEAR, 'uniform sampler2D uLeaf; varying vec2 vU; varying vec3 vW;\n' + CUT, 'if (vU.x < 2.0 && texture2D(uLeaf, vU).a < 0.45) discard;', 'near');
  const dFar = depthMaterial(U, FARV, FARF, 'if (look(uImpC, 0.0).a < 0.5) discard;', 'far'), blank = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); quad.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0]), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const A32 = new Uint32Array(places.A.buffer), B32 = new Uint32Array(places.B.buffer), PA = places.A, PB = places.B, big = Array.from({ length: 4 }, () => []), plain = [], fine = [] /* shadows close by: simple or full trees */, add = (geo, l, mat, depth, c) => { const m = listMesh(geo, l, mat, c); if (depth) m.customDepthMaterial = depth; object3D.add(m); return l; };
  for (let m = 0; m < MODELS; m++) { big[0].push(add(geos[m][0], list(256), m0)); big[1].push(add(geos[m][1], list(768), m1)); big[2].push(add(geos[m][0], list(96), blank, dNear, 0)); plain.push(listMesh(geos[m][1], { ...big[2][m], mesh: null }, blank, 0)); plain[m].customDepthMaterial = dNear; fine.push(big[2][m].mesh); object3D.add(plain[m]); big[3].push(add(geos[m][1], list(256), blank, dNear, 1)); }
  const farL = add(quad, list(places.n), mF), farS = add(quad, list(16384), blank, dFar, 2), all = [...big.flat(), farL, farS];
  // cells that hold trees
  const cells = []; for (let c = 0; c < CELLS * CELLS; c++) { const a = places.start[c], b = places.start[c + 1]; if (b > a) { const y0 = places.yr[2 * c], y1 = places.yr[2 * c + 1]; cells.push({ x: OX + (c % CELLS + .5) * CELL, z: OZ + (Math.floor(c / CELLS) + .5) * CELL, y: (y0 + y1) / 2, r: Math.hypot(CELL * .7072 + 5, (y1 - y0) / 2), a, n: b - a, d: 0, next: -1 }); } }
  const CX = Float32Array.from(cells, c => c.x), CY = Float32Array.from(cells, c => c.y), CZ = Float32Array.from(cells, c => c.z), CR = Float32Array.from(cells, c => c.r), CA = Uint32Array.from(cells, c => c.a), CN = Uint32Array.from(cells, c => c.n), NEXT = new Int32Array(cells.length), DIST = new Float32Array(cells.length), BUCKETS = 160, HEAD = new Int32Array(BUCKETS), NC = cells.length; cells.length = 0;

  // ---- leaves in the air
  const LEAVES = 260, lg = new THREE.InstancedBufferGeometry(), seeds = new Float32Array(LEAVES * 4), R = rng(77); for (let i = 0; i < seeds.length; i++) seeds[i] = R();
  lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 0, -1, -.25, 1, -1, 0, -1, 1, .1, 0, 1, -.15, 1, 1, .1]), 3)); lg.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(18), 3)); lg.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 4)); lg.setIndex([0, 1, 3, 3, 1, 4, 1, 2, 4, 4, 2, 5]); lg.instanceCount = LEAVES;
  const mL = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), UL = { uTime: U.uTime, uLeaf: U.uLeaf, uAir: { value: new THREE.Vector4(0, 0, 0, 1) } }; mL.name = 'fallingLeaves';
  mL.onBeforeCompile = sh => { Object.assign(sh.uniforms, UL);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${WIND_GLSL}\nattribute vec4 seed; uniform float uTime; uniform vec4 uAir; varying vec2 vU; varying vec3 vT; vec3 lp, ln;
      vec3 turn(vec3 p, vec3 a, float w) { float c = cos(w), s = sin(w); return p * c + cross(a, p) * s + a * dot(a, p) * (1.0 - c); }
      void leafy() { float T = uTime, k = seed.w, v = 0.45 + 0.5 * seed.y; vec3 box = vec3(30.0, 13.0, 30.0), p = seed.xyz * box; p.y -= T * v; p.xz += WIND_DIR * T * (0.9 + 0.8 * k); // drifts with the mean wind, gusts push it ahead
        float g = gust(uAir.xz + seed.xz * 30.0 - 15.0, T); p.xz += WIND_DIR * g * 2.6; p.y += g * 1.1; float w = T * (1.6 + 1.5 * seed.x) + k * 40.0; p.xz += vec2(sin(w), cos(w * 0.83)) * 0.38; p.y += 0.12 * sin(w * 2.0);
        p = mod(p - uAir.xyz + box * 0.5, box) - box * 0.5; vec3 edge = smoothstep(box * 0.5, box * 0.42, abs(p)); float s = 0.034 * (0.8 + 0.5 * k) * edge.x * edge.y * edge.z * step(seed.z, uAir.w);
        vec3 ax = normalize(vec3(sin(k * 50.0), 0.35, cos(k * 50.0))); float spinA = w * 1.35 + 1.2 * sin(w); vec3 q = turn(vec3(position.x, position.z, position.y), ax, spinA); ln = turn(vec3(0.0, 1.0, 0.0), ax, spinA); lp = uAir.xyz + p + q * s;
        float r = fract(k * 7.3), kind = r < 0.55 ? 0.0 : r < 0.75 ? 1.0 : r < 0.88 ? 2.0 : 3.0; vU = vec2(0.75 + 0.125 * (mod(kind, 2.0) + position.x * 0.47 + 0.5), 0.75 + 0.125 * (floor(kind / 2.0) + 0.5 - position.y * 0.47)); vT = kind == 0.0 ? mix(vec3(0.7, 0.8, 1.2), vec3(1.05, 3.0, 1.2), fract(k * 31.0)) : vec3(1.0); }`)
      .replace('#include <beginnormal_vertex>', 'leafy(); vec3 objectNormal = ln;').replace('#include <begin_vertex>', 'vec3 transformed = lp;').replace('#include <shadowmap_vertex>', SUNNORMAL);
    mainFragment(sh, 'uniform sampler2D uLeaf; varying vec2 vU; varying vec3 vT;', 'vec4 c = texture2D(uLeaf, vU); if (c.a < 0.45) discard; vec3 albedo = c.rgb * vT, N = normalize(vNormal * mat3(viewMatrix)) * (gl_FrontFacing ? 1.0 : -1.0); float leaf = 1.0, ao = 1.0, sunK = 1.0, gust = 0.5;'); };
  mL.customProgramCacheKey = () => 'forest-air'; const air = new THREE.Mesh(lg, mL); air.frustumCulled = false; air.matrixAutoUpdate = false; air.receiveShadow = true; object3D.add(air);

  // ---- writing the lists
  const cam = new THREE.Vector3(1e9, 0, 0), dir = new THREE.Vector3(), now = new THREE.Vector3(), look = new THREE.Vector3(), size = new THREE.Vector2(), H = Math.hypot(SUN_DIR.x, SUN_DIR.z), sx = SUN_DIR.x / H, sz = SUN_DIR.z / H; let fovWas = 0, dirty = true, builds = 0, buildMs = 0, detail = 1, lost = 0;
  const put = (l, i) => { const n = l.n; if (n >= l.cap) { lost++; return; } l.A[2 * n] = A32[2 * i]; l.A[2 * n + 1] = A32[2 * i + 1]; l.B[n] = B32[i]; l.n = n + 1; };
  function gather(half) {
    const x = cam.x, y = cam.y, z = cam.z, r0 = U.uLod.value.x, w0 = U.uLod.value.y, r1 = U.uLod.value.z, w1 = U.uLod.value.w, RS = 300, thin = U.uThin.value, dl = Math.hypot(dir.x, dir.z), whole = dl < .7 || half > 1.5, fx = dir.x / dl, fz = dir.z / dl, ch = Math.cos(half), shh = Math.sin(half);
    for (let i = 0; i < all.length; i++) all[i].n = 0; HEAD.fill(-1); lost = 0;
    const inView = (px, pz, r) => { if (whole) return true; const dx = px - x, dz = pz - z, f = dx * fx + dz * fz, s = Math.abs(dx * fz - dz * fx); return s * ch - f * shh < r; }; // the wedge of the picture, seen from above
    for (let c = 0; c < NC; c++) {
      const dx = CX[c] - x, dy = CY[c] - y, dz = CZ[c] - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), r = CR[c], view = inView(CX[c], CZ[c], r); DIST[c] = d;
      if (d - r < RS) { // near cells tree by tree
        for (let i = CA[c], e = i + CN[c]; i < e; i++) {
          const px = OX + PA[4 * i] * QXZ - x, pz = OZ + PA[4 * i + 1] * QXZ - z, m = PB[4 * i] & 31, sizeT = SMIN + (PA[4 * i + 3] & 255) * SQ, py = Y0 + PA[4 * i + 2] * QY - y, td = Math.sqrt(px * px + (py + params[m].w * sizeT * .4) ** 2 + pz * pz);
          if (td < RS) put(farS, i);
          if (td < r1 + w1 + MARGIN) { const across = Math.abs(px * sz - pz * sx), along = px * sx + pz * sz, rad = params[m].x * sizeT + 5; // who can throw a shadow into the two near maps
            if (along < 95 && along > -14) { if (across < 11 + rad && td < 60) put(big[2][m], i); } if (across < 54 + rad && along > -60) put(big[3][m], i); }
          if (!view || !inView(px + x, pz + z, params[m].x * sizeT + 2)) continue;
          if (td < r0 + w0 + MARGIN) put(big[0][m], i);
          if (td > r0 - w0 - MARGIN && td < r1 + w1 + MARGIN) put(big[1][m], i);
          if (td > r1 - w1 - MARGIN && d - r < 60 + r1) put(farL, i); // the first pictures stand in front of all the others in the list
        }
      }
      if (view && d - r >= 60 + r1) { const b = Math.min(BUCKETS - 1, d / 18 | 0); NEXT[c] = HEAD[b]; HEAD[b] = c; }
    }
    // far cells, near ones first, so that the depth test saves the hidden ones
    for (let b = 0; b < BUCKETS; b++) for (let c = HEAD[b]; c >= 0; c = NEXT[c]) {
      const u = Math.min(1, Math.max(0, (DIST[c] - CR[c] - MARGIN - thin.x) / (thin.y - thin.x))), share = 1 + (thin.z - 1) * u * u * (3 - 2 * u); let n = Math.min(CN[c], Math.ceil((share + .07) * CN[c])), i = CA[c], o = farL.n; n = Math.min(n, farL.cap - o);
      for (let k = 0; k < n; k++, i++, o++) { farL.A[2 * o] = A32[2 * i]; farL.A[2 * o + 1] = A32[2 * i + 1]; farL.B[o] = B32[i]; } farL.n = o;
    }
    for (let i = 0; i < all.length; i++) close(all[i]);
  }
  function update(dt, c = ctx) {
    const camera = c.camera; camera.getWorldPosition(now); camera.getWorldDirection(look); U.uTime.value = c.time; U.uCam.value.copy(now);
    if (c.player) { U.uPlayer.value.set(c.player.x, c.player.y + 1.1, c.player.z); U.uCut.value = now.distanceToSquared(U.uPlayer.value) < 100 ? 1 : 0; UL.uAir.value.set(now.x + look.x * 9, now.y + 1.5, now.z + look.z * 9, UL.uAir.value.w); }
    renderer.getDrawingBufferSize(size); U.uPx.value = camera.projectionMatrix.elements[5] * size.y / 2;
    // the lists are written again only after a real change of the view
    const turned = dir.dot(look) < .9945; // 6 degrees
    if (dirty || turned || fovWas !== camera.fov * camera.aspect || cam.distanceToSquared(now) > (MARGIN * .7) ** 2) {
      const t = performance.now(); cam.copy(now); dir.copy(look); fovWas = camera.fov * camera.aspect; dirty = false; const v = Math.tan(camera.fov * Math.PI / 360), tilt = Math.abs(dir.y);
      gather(Math.atan(v * camera.aspect * (1 + tilt * v * 1.2)) + 7.5 * Math.PI / 180); buildMs = performance.now() - t; builds++;
    }
  }
  function setDetail(d) { detail = Math.min(1, Math.max(0, d)); big[2].forEach((l, m) => { fine[m].visible = plain[m].visible = false; l.mesh = detail < .5 ? plain[m] : fine[m]; }); U.uLod.value.set(6 + 18 * detail, 2 + 2 * detail, 34 + 38 * detail, 3 + 4 * detail); U.uThin.value.set(220 + 480 * detail, 800 + 1200 * detail, .30 + .55 * detail); UL.uAir.value.w = .3 + .7 * detail; dirty = true; }
  setDetail(ctx.detail ?? 1); say(1);
  const loadMs = performance.now() - T0, sum = a => a.reduce((s, l) => s + l.n, 0), tri = (a, k) => a.reduce((s, l, m) => s + l.n * (k < 2 ? geos[m][k].index.count / 3 : 2), 0);
  return { object3D, update, setDetail, uniforms: U,
    /** For tests. */ pictures: pics, places,
    stats: () => ({ trees: places.n, near: sum(big[0]), mid: sum(big[1]), far: farL.n, casters: [sum(big[2]), sum(big[3]), farS.n], draws: [...big[0], ...big[1], farL].filter(l => l.n).length + 1, shadowDraws: [2, 3].map(k => big[k].filter(l => l.n).length).concat(1), triangles: Math.round(tri(big[0], 0) + tri(big[1], 1) + tri([farL], 2)), shadowTriangles: [tri(big[2], 0), tri(big[3], 1), farS.n * 2], lost, rebuilds: builds, rebuildMs: +buildMs.toFixed(2), loadMs: Math.round(loadMs), workerMs: Math.round(workMs), info: places.info }) };
}
