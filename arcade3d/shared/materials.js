// Stone, brick, wood, tiles ... that map themselves, with no uv. Import env.js before any material (this file does).
//
//   await loadMaterials({ renderer, detail })            small pictures, then the full ones; resolves when all is sharp.
//   await loadMaterials({ renderer, detail, full: false }) resolves after 0.4 MB of small pictures; call `await sharpen()` after the menu.
//   surface(kind, opts) -> MeshStandardMaterial          works before loading too (flat colours until the pictures arrive).
// kinds: brick granite plaster wood rooftile earth rock leaves metal
// opts:
//   space   'world' (default) or 'object' = in the space of the mesh, times the scale of the mesh and instance: for all that moves.
//   tint    'attr' (attribute vec4 aTint), 'glsl' (opts.tintGLSL defines vec4 surfaceTint(), runs in the vertex shader), or null.
//           The seed (4th number) shifts and turns the picture, so every stone is different. It must be the same on all of one stone.
//   bake    attribute vec2 aBake = (sky visibility, bounced sun)
//   moss    0..1, times the age of the stone. Grows only on tops and on sides that face away from the sun.
//   edge    true: rubbed, lighter edges for stones whose geometry fills the box -.5 .. .5 and gets its size from the matrix (InstancedMesh, BatchedMesh).
//           Without it only rounded edges (smooth normals over a bevel) become lighter.
//   courses [length, height, joint] in metres: draws bricks or blocks with mortar on a plain wall, each with its own colour. For big faces without real stones.
//   grain   'x' 'y' 'z' = along which axis wood runs; default: along the longest side of an instance, else x (level).
//   polish  0..1 feet have smoothed the tops (0 = not a floor; above 0 with `edge` also fills the gaps with earth). scale: 2 = pattern twice as big. side. color: multiplies (lacquer, paint).
//   seams   true: rust sits along edges and at the ends of a bar instead of in spots. With paint and edge.
//   paint   true: attribute vec3 aPaint = colour of old paint over steel; chipped on edges, rust below, runs of rust on upright sides. Use with 'metal' and edge.
//   tread   true: raised lozenges of chequer plate on the tops.
// Do not clone() the result, call surface() again: equal options share one shader program.
// Reads per pixel: 4 near (2 without hexagons), 2 far. The kind, moss, scale, polish and colour are only numbers: a new program comes only from another set of space/tint/tintGLSL/bake/edge/courses (or of mesh class).
import * as THREE from 'three';
import { SUN_COLOR, SUN_INTENSITY, SUN_DIR } from './env.js';

// size: metres that one picture covers | turn: how a seed or a hexagon may turn it (4 = freely, 2 = by half turns, 1 = only shift)
// grain: colour and relief of the 2 to 8 mm noise | speck: dark minerals | moss: default | mean: colour while loading
const K = {
  brick:    { size: 1.6, turn: 4, grain: [.24, .34], speck: .3, moss: .35, mean: [.295, .16, .11], rough: .85 },
  granite:  { size: 1.6, turn: 4, grain: [.34, .26], speck: .8, moss: .4, mean: [.292, .279, .249], rough: .83 },
  plaster:  { size: 2.0, turn: 1, grain: [.05, .14], speck: 0, moss: .1, mean: [.55, .49, .40], rough: .88, flake: 1 },
  wood:     { size: 1.6, turn: 2, grain: [.10, .12], speck: 0, moss: 0, mean: [.18, .127, .089], rough: .76, wood: 1 },
  rooftile: { size: 1.6, turn: 4, grain: [.08, .10], speck: .1, moss: .4, mean: [.142, .15, .161], rough: .57 },
  earth:    { size: 1.8, turn: 4, grain: [.22, .35], speck: 0, moss: .3, mean: [.141, .10, .066], rough: .93 },
  rock:     { size: 2.6, turn: 4, grain: [.14, .22], speck: .35, moss: .5, mean: [.252, .239, .206], rough: .85 },
  leaves:   { size: 1.6, turn: 4, grain: [.08, .08], speck: 0, moss: 0, mean: [.169, .084, .042], rough: .83 },
  metal:    { size: 1.0, turn: 4, grain: [.06, .05], speck: 0, moss: 0, mean: [.26, .23, .205], rough: .47, metal: 1 },
};
export const KINDS = Object.keys(K);
const flat = (r, g, b, a, srgb) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t; };
const TEX = {}, c = new THREE.Color();
for (const k of KINDS) { c.setRGB(...K[k].mean).convertLinearToSRGB(); TEX[k] = { c: { value: flat(c.r * 255, c.g * 255, c.b * 255, 255, true) }, n: { value: flat(128, 128, K[k].rough * 255, 128) } }; }

// ---------- loading ----------
let worker, jobs = new Map(), nextId = 0, R = null, skip = 0, sharp = null;
const ask = msg => new Promise((ok, no) => {
  worker ||= Object.assign(new Worker(new URL('./materials-worker.js', import.meta.url), { type: 'module' }), { onmessage: e => { const j = jobs.get(e.data.id); jobs.delete(e.data.id); e.data.error ? j.no(new Error(e.data.error)) : j.ok(e.data.out); }, onerror: e => { for (const j of jobs.values()) j.no(new Error('materials-worker: ' + e.message)); jobs.clear(); } });
  jobs.set(nextId, { ok, no }); worker.postMessage({ ...msg, id: nextId++ });
});
const url = f => new URL('../assets/materials/' + f, import.meta.url).href;
const frame = () => new Promise(r => { let d = 0; const go = () => { if (!d) { d = 1; r(); } }; requestAnimationFrame(go); setTimeout(go, 40); }); // hidden tabs get no animation frames
const box = new THREE.Box2(), at = new THREE.Vector2();
let left = 0;
/** Puts one picture on the card in strips, at most 2 ms of our time per frame, and only then shows it. */
async function upload(slot, mips, srgb) {
  const t = new THREE.DataTexture(mips[0].data, mips[0].width, mips[0].height); t.mipmaps = mips; t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy());
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.source.dataReady = false; t.needsUpdate = true; R.initTexture(t); // room only, no pixels yet
  for (let l = 0; l < mips.length; l++) {
    const m = mips[l], src = new THREE.DataTexture(m.data, m.width, m.height); if (srgb) src.colorSpace = THREE.SRGBColorSpace;
    for (let y = 0; y < m.height; y += 32) {
      if (left <= 0) { await frame(); left = 2; }
      const t0 = performance.now(), h = Math.min(32, m.height - y); box.min.set(0, y); box.max.set(m.width, y + h);
      R.copyTextureToTexture(src, t, box, at.set(0, y), 0, l); left -= performance.now() - t0;
    }
  }
  const old = slot.value; slot.value = t; t.mipmaps = mips.map(m => ({ width: m.width, height: m.height, data: null })); t.image = { width: mips[0].width, height: mips[0].height, data: null }; old.dispose(); // the page keeps no copy
}
export async function loadMaterials({ renderer, detail = 1, full = true, progress } = {}) {
  R = renderer; skip = detail < .25 ? 1 : 0; // weakest machines: 512 instead of 1024
  const out = await ask({ c: url('small.c.webp'), n: url('small.n.webp'), sheet: 3, skip: 0 }); left = 6;
  for (let i = 0; i < KINDS.length; i++) { if (TEX[KINDS[i]].full) continue; await upload(TEX[KINDS[i]].c, out[i].c, true); await upload(TEX[KINDS[i]].n, out[i].n, false); }
  progress?.('materials', full ? .2 : 1); if (full) await sharpen(p => progress?.('materials', .2 + .8 * p));
}
/** Fetches and swaps in the full pictures, what lies closest to the camera first. Safe to call twice. */
export function sharpen(progress) {
  return sharp ||= (async () => {
    const order = ['granite', 'brick', 'wood', 'rooftile', 'plaster', 'leaves', 'earth', 'rock', 'metal']; let n = 0, wait = null;
    for (const k of order) { // one is unpacked while the last one goes to the card
      const [o] = await (wait || ask({ c: url(k + '.c.webp'), n: url(k + '.n.webp'), skip })); const next = order[++n]; wait = next && ask({ c: url(next + '.c.webp'), n: url(next + '.n.webp'), skip }); wait?.catch(() => {});
      TEX[k].full = true; await upload(TEX[k].c, o.c, true); await upload(TEX[k].n, o.n, false); progress?.(n / order.length);
    }
    worker.terminate(); worker = null;
  })().catch(e => { sharp = null; console.warn('materials: staying with small pictures,', e.message); });
}

// ---------- shader ----------
const v3 = a => `vec3(${a.map(n => n.toFixed(5)).join(',')})`, SUN = v3(SUN_DIR.toArray()), BOUNCE = v3(SUN_COLOR.toArray().map(x => x * SUN_INTENSITY * .16));
const VARY = `
varying vec3 vSfP; varying vec3 vSfN; varying vec4 vSfT; flat varying vec4 vSfS;
#ifdef SF_OBJECT
 varying vec3 vSfW;
#endif
#ifdef SF_EDGE
 varying vec3 vSfE; flat varying vec3 vSfH;
#endif
#ifdef SF_BAKE
 varying vec2 vSfB;
#endif
#ifdef SF_PAINT
 varying vec3 vSfC;
#endif
`;
const VERT = `
{
  mat4 sfM = modelMatrix;
  #ifdef USE_BATCHING
    sfM = sfM * batchingMatrix;
  #endif
  #ifdef USE_INSTANCING
    sfM = sfM * instanceMatrix;
  #endif
  vec3 sfS = vec3(length(sfM[0].xyz), length(sfM[1].xyz), length(sfM[2].xyz));
  vec3 sfWN = (vec4(transformedNormal, 0.0) * viewMatrix).xyz;
  float sfG = uSfM.w; // wood along its longest side
  #ifdef SF_OBJECT
    vSfP = position * sfS; vSfN = normal / max(sfS, vec3(1e-5)); vSfN *= inversesqrt(max(dot(vSfN, vSfN), 1e-12)); vSfW = sfWN;
    if (sfG < 0.0) { float l = max(sfS.x, max(sfS.y, sfS.z)); sfG = l > 1.3 * sfS.x ? (sfS.y >= sfS.z ? 1.0 : 2.0) : 0.0; }
  #else
    vSfP = (sfM * vec4(transformed, 1.0)).xyz;
    vSfN = sfWN;
  #endif
  #ifdef SF_TINT
    vSfT = SF_TINT; if (vSfT.x <= 0.0) vSfT.x = 1.0;
  #else
    vSfT = vec4(1.0, 0.0, 0.35, 0.0);
  #endif
  // the seed becomes a shift and a turn; done here and passed flat, because it would jitter as an interpolated number
  vec3 sfh = fract(sin(vec3(1.0, 2.0, 3.0) + vSfT.w * vec3(917.13, 577.71, 331.91)) * 4375.85);
  vSfS = vec4(sfh.xy * 7.0, floor(sfh.z * 4.0), max(sfG, 0.0));
  #ifndef SF_SEED
    vSfS.xyz = vec3(0.0);
  #endif
  #ifdef SF_EDGE
    vSfE = position * sfS; vSfH = sfS * 0.5;
  #endif
  #ifdef SF_BAKE
    vSfB = aBake;
  #endif
  #ifdef SF_PAINT
    vSfC = aPaint;
  #endif
}
`;
const FRAG_PARS = `
uniform sampler2D uSfC, uSfR; uniform vec4 uSfK, uSfM, uSfO; uniform vec3 uSfL; // K: 1/size, grain colour, grain relief, specks | M: moss, polish, turn, grain axis | O: metal, is wood, flakes off, mean roughness | L: courses
vec2 sfNxy = vec2(0.0); vec3 sfTx, sfTy; float up0(float y) { return smoothstep(0.5, 0.9, y); } float sfR = 1.0, sfAO = 1.0, sfMetal = 0.0, sfFar = 0.0;
uint sfI(ivec2 c) { uvec2 q = uvec2(c) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2246822519u; return n ^ (n >> 13); }
vec4 sfHash(ivec2 c) { uint n = sfI(c); return vec4(n & 255u, (n >> 8) & 255u, (n >> 16) & 255u, n >> 24) / 255.0; }
vec3 sfNoise(vec2 p) { // value -1..1 and its slope
  vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f), d = 6.0 * f * (1.0 - f); ivec2 c = ivec2(i);
  vec4 h = vec4(sfI(c) >> 8, sfI(c + ivec2(1, 0)) >> 8, sfI(c + ivec2(0, 1)) >> 8, sfI(c + ivec2(1, 1)) >> 8) / 8388607.5 - 1.0;
  float k = h.x - h.y - h.z + h.w;
  return vec3(h.x + (h.y - h.x) * u.x + (h.z - h.x) * u.y + k * u.x * u.y, d * (vec2(h.y - h.x, h.z - h.x) + k * u.yx));
}
void sfTap(vec2 uv, vec2 dx, vec2 dy, float a, vec2 off, bool detail, out vec3 col, out vec4 nrh) {
  float s = sin(a), c = cos(a); mat2 r = mat2(c, s, -s, c); uv = r * uv + off; dx = r * dx; dy = r * dy;
  col = textureGrad(uSfC, uv, dx, dy).rgb;
  nrh = detail ? textureGrad(uSfR, uv, dx, dy) : vec4(0.5, 0.5, uSfO.w, 0.5);
  nrh.xy = (nrh.xy * 2.0 - 1.0) * r; // turned back
}
void sfMain(inout vec3 albedo) {
  vec3 P = vSfP, N = normalize(vSfN), px = dFdx(P), py = dFdy(P);
  // 1. One projection instead of three: from above, or from one of four compass directions. Between them the border is ragged, in the place where it lies on the stone, so nothing swims.
  float lx = length(px), ly = length(py), far = max(lx, ly), fw = max(min(lx, ly), far * 0.4); // metres per pixel
  float rag = sfNoise(P.xz * 31.0 + P.y * vec2(17.0, 29.0)).x * 0.10;
  bool top = abs(N.y) > 0.70 + rag; vec3 T, B;
  if (top) { T = vec3(1.0, 0.0, 0.0); B = vec3(0.0, 0.0, 1.0); if (abs(vSfS.w - 2.0) < 0.5) { B = T; T = vec3(0.0, 0.0, 1.0); } }
  else {
    float q = floor(atan(N.x, N.z) / 0.785398 + 0.5 + rag) * 0.785398; T = vec3(cos(q), 0.0, -sin(q)); B = vec3(0.0, -1.0, 0.0);
    if (abs(vSfS.w - 1.0) < 0.5) { B = T; T = vec3(0.0, 1.0, 0.0); }
  }
  vec2 p = vec2(dot(P, T), dot(P, B)), dx = vec2(dot(px, T), dot(px, B)), dy = vec2(dot(py, T), dot(py, B));
  vec4 tint = vSfT; vec3 shift = vSfS.xyz; if (!top) shift.xy += 0.37;
  // big slow changes of tone, so that far away nothing repeats
  float big = sfNoise(p * 0.31).x * 0.6 + sfNoise(p * 1.27 + 7.0).x * 0.4;
  float joint = 0.0, rim = 1.0; vec2 bevel = vec2(0.0);
  #ifdef SF_COURSES
  {
    float row = floor(p.y / uSfL.y); vec4 rh = sfHash(ivec2(int(row), 91)); float cx = p.x / uSfL.x + 0.5 * mod(row, 2.0) + (rh.x - 0.5) * 0.16, cl = floor(cx);
    vec4 h = sfHash(ivec2(int(cl), int(row))); vec2 q = (vec2(cx - cl, p.y / uSfL.y - row) - 0.5) * uSfL.xy; vec3 wob = sfNoise(p * 38.0); q += wob.yz * 0.0011;
    vec2 e = uSfL.xy * 0.5 - uSfL.z * (0.4 + 0.35 * h.w) - abs(q); float d = min(e.x, e.y), soft = 0.012; if (max(e.x, e.y) < soft) d = soft - length(soft - e); d += wob.x * 0.0018;
    joint = 1.0 - smoothstep(-fw * 0.7 - 0.001, fw * 0.7 + 0.001, d); rim = smoothstep(0.0, 0.016, d);
    float bv = (1.0 - rim) * step(-0.004, d) * (1.0 - smoothstep(0.004, 0.012, fw)); bevel = (e.x < e.y ? vec2(sign(q.x), 0.0) : vec2(0.0, sign(q.y))) * bv * 0.75;
    tint.x *= 0.82 + 0.36 * h.x; tint.y += (h.y - 0.5) * 1.3; tint.z = clamp(tint.z + (h.z - 0.5) * 0.5, 0.0, 1.0); shift = vec3(h.zw * 7.0, floor(h.y * 3.99)); bevel += (h.xy - 0.5) * 0.07;
  }
  #endif
  // 2. Colour, normal, roughness, height
  vec2 uv = p * uSfK.x, ux = dx * uSfK.x, uy = dy * uSfK.x; vec3 col; vec4 n; float near = 1.0 - smoothstep(0.018, 0.05, fw); bool det = near > 0.0; // farther off the relief is smaller than a pixel: not read at all
  #ifdef SF_HEX
  { // hexagons, each turned and shifted. Two of the three that meet are enough when the third fades out before it changes places.
    vec2 g = mat2(1.0, 0.0, -0.57735027, 1.15470054) * uv * 2.6; vec2 ip = floor(g), f = g - ip; float up = step(1.0, f.x + f.y);
    ivec2 c0 = ivec2(ip), a = c0 + ivec2(1, 0), b = c0 + ivec2(0, 1), c = up > 0.5 ? c0 + 1 : c0; vec3 w = up > 0.5 ? vec3(1.0 - f.y, 1.0 - f.x, f.x + f.y - 1.0) : vec3(f.x, f.y, 1.0 - f.x - f.y);
    if (w.x < w.y) { w = w.yxz; ivec2 t = a; a = b; b = t; } if (w.y < w.z) { w = w.xzy; ivec2 t = b; b = c; c = t; } if (w.x < w.y) { w = w.yxz; ivec2 t = a; a = b; b = t; }
    vec2 k = w.xy - w.z; vec4 h1 = sfHash(a), h2 = sfHash(b); vec3 c1, c2; vec4 n1, n2;
    sfTap(uv, ux, uy, h1.x > 0.5 || uSfM.z > 3.5 ? (uSfM.z > 3.5 ? h1.x * 6.2832 : uSfM.z > 1.5 ? 3.1415927 : 0.0) : 0.0, h1.yz * 5.0, det, c1, n1); k = k * k * k;
    if (k.y > 0.0005 * k.x) {
      sfTap(uv, ux, uy, h2.x > 0.5 || uSfM.z > 3.5 ? (uSfM.z > 3.5 ? h2.x * 6.2832 : uSfM.z > 1.5 ? 3.1415927 : 0.0) : 0.0, h2.yz * 5.0, det, c2, n2);
      vec2 hh = det ? vec2(n1.a, n2.a) : vec2(dot(c1, vec3(1.5)), dot(c2, vec3(1.5))); hh = 0.03 + hh * hh * hh; k *= hh; k /= k.x + k.y; // the higher one wins: stone over gap
      col = c1 * k.x + c2 * k.y; n = n1 * k.x + n2 * k.y;
    } else { col = c1; n = n1; }
  }
  #else
  sfTap(uv, ux, uy, uSfM.z > 3.5 ? shift.z * 1.5707963 : uSfM.z > 1.5 ? mod(shift.z, 2.0) * 3.1415927 : 0.0, shift.xy, det, col, n);
  #endif
  float h = mix(0.5, n.a, near), rough = mix(uSfO.w, n.b, near); vec2 nxy = n.xy * near / max(0.3, sqrt(1.0 - min(dot(n.xy, n.xy), 0.9)));
  // 3. Grain of 8 and 2.4 mm that is not in the picture; each fades out before it gets smaller than a pixel
  float f1 = 1.0 - smoothstep(0.0022, 0.0048, fw), f2 = 1.0 - smoothstep(0.0008, 0.0017, fw), g = 0.0;
  if (f1 > 0.0) {
    vec2 st = uSfO.y > 0.5 ? vec2(9.0, 1.0) : vec2(1.0); // wood: long fibres
    vec3 a = sfNoise(p / (0.0072 * st) + shift.xy * 13.0); vec3 b = f2 > 0.0 ? sfNoise(p / (0.0023 * st)) : vec3(0.0);
    g = a.x * f1 * 0.6 + b.x * f2 * 0.7; col *= 1.0 + uSfK.y * g; nxy -= (a.yz * f1 * 0.5 + b.yz * f2 * 0.6) / st * uSfK.z * 0.6; rough += g * 0.05;
    col *= 1.0 + uSfK.w * (0.45 * smoothstep(0.30, 0.42, a.x) * f1 - 0.65 * smoothstep(0.38, 0.50, b.x) * f2); // feldspar and black mica
  }
  if (uSfO.z > 0.5) { // lime plaster that has come off in patches of its own, down to the clay; more with age. In the picture they would repeat.
    vec3 a = sfNoise(p * 0.83 + shift.xy), b = sfNoise(p * 3.7), c = sfNoise(p * 19.0); float v = a.x * 0.62 + b.x * 0.34 + c.x * 0.10 - 0.80 + 0.75 * clamp(tint.z, 0.0, 1.0), e = max(0.012, fw * 3.0);
    float off = smoothstep(-e, e, v), lip = (1.0 - smoothstep(0.0, 0.045, abs(v))) * near; vec2 gr = a.yz * 0.51 + b.yz * 1.26 + c.yz * 1.9;
    vec3 clay = vec3(0.24, 0.165, 0.10) * (0.8 + 0.4 * h + 0.25 * c.x + 0.2 * g + 0.25 * sfNoise(p * vec2(47.0, 160.0)).x * (1.0 - smoothstep(0.002, 0.006, fw)));
    col = mix(col, clay, off) * (1.0 - 0.45 * lip * off); rough = mix(rough, 0.96, off); nxy = nxy * (1.0 + 2.0 * off) + gr / max(length(gr), 0.5) * lip * 0.55; h = mix(h, 0.45, off);
  }
  // 4. The stone: its own brightness and warmth, light rubbed edges, dirt in the pits
  col *= tint.x * (1.0 + 0.16 * big) * (1.0 + tint.y * vec3(0.13, 0.0, -0.17));
  float age = clamp(tint.z, 0.0, 1.0); vec3 grime = vec3(0.075, 0.062, 0.047);
  col = mix(col, grime, (1.0 - smoothstep(0.05, 0.42, h)) * (0.18 + 0.5 * age) * (1.0 - uSfO.x) * (1.0 - 0.8 * uSfO.z));
  #ifdef SF_OBJECT
    vec3 W = normalize(vSfW);
  #else
    vec3 W = N;
  #endif
  float wear = 0.0, deep = 0.0;
  #ifdef SF_EDGE
    { vec3 e = vSfH - abs(vSfE); float d = max(min(e.x, e.y), min(max(e.x, e.y), e.z)); // second smallest = distance from the nearest edge
      wear = 1.0 - smoothstep(0.0, 0.003 + 0.011 * h + fw * 0.6, d + big * 0.004 + g * 0.002);
      if (uSfM.y > 0.0 && W.y < 0.6) { deep = smoothstep(0.002, 0.022, vSfH.y - vSfE.y); col = mix(col, grime * 0.8, deep * 0.9); wear *= 1.0 - deep; }
      float wide = 0.004 + 0.010 * h, D = dx.x * dy.y - dx.y * dy.x, d1 = dFdx(d), d2 = dFdy(d); // chipped, rounded edge on plain boxes
      if (abs(D) > 1e-14) bevel -= clamp(vec2(d1 * dy.y - d2 * dx.y, d2 * dx.x - d1 * dy.x) / D, -1.0, 1.0) * (1.0 - smoothstep(0.0, wide, d)) * 0.7 * (1.0 - smoothstep(0.003, 0.009, fw)); } // paving: the gap is full of earth
  #else
    { float bend = length(fwidth(N)) / max(far, 1e-5); wear = smoothstep(14.0, 70.0, bend) * (1.0 - smoothstep(0.004, 0.012, fw)); }
  #endif
  wear = max(wear, (1.0 - rim) * (1.0 - joint) * 0.8) * (0.45 + 0.55 * h);
  col = mix(col, min(col * 1.42 + 0.018, vec3(0.75)), wear * 0.62); rough = mix(rough, rough * 0.9, wear);
  float bare = 1.0;
  #ifdef SF_PAINT
  { vec3 a = sfNoise(p * 4.3 + shift.xy * 3.0), b = sfNoise(p * 17.0 + shift.yx), d = sfNoise(p * 61.0); float f3 = 1.0 - smoothstep(0.004, 0.014, fw);
    float v = a.x * 0.40 + b.x * 0.34 + d.x * 0.16 * f3 + wear * 0.62 + age * 0.55 - 0.66, e = 0.02 + fw * 3.0;
    #if defined(SF_SEAMS) && defined(SF_EDGE)
    { vec3 q = vSfH - abs(vSfE); float rimD = max(min(q.x, q.y), min(max(q.x, q.y), q.z)), endD = vSfH.x > vSfH.y && vSfH.x > vSfH.z ? q.x : vSfH.y > vSfH.z ? q.y : q.z; // rust starts where water sits: along edges and at the joints
      v = a.x * 0.26 + b.x * 0.22 + d.x * 0.15 * f3 + wear * 0.40 + (1.0 - smoothstep(0.0, 0.035, rimD)) * 0.20 + (1.0 - smoothstep(0.02, 0.26, endD)) * 0.30 + age * 0.40 - 0.70; }
    #endif
    bare = smoothstep(-e, e, v); float lip = smoothstep(-0.16, 0.0, v) * (1.0 - bare);
    vec3 rust = mix(vec3(0.060, 0.024, 0.012), vec3(0.205, 0.082, 0.030), clamp(0.5 + 0.35 * b.x + 0.4 * d.x * f3 + (h - 0.5) * 0.6, 0.0, 1.0)); rust = mix(rust, vec3(0.30, 0.285, 0.265), smoothstep(0.75, 0.95, wear + 0.2 * d.x) * 0.55);
    float run = W.y > 0.6 ? 0.0 : smoothstep(0.25, 0.85, sfNoise(vec2(dot(P, T) * 21.0 + shift.x * 9.0, P.y * 1.1)).x * 0.7 + a.x * 0.5) * (0.25 + 0.6 * age); // water carries rust down
    vec3 pt = vSfC * (0.90 + 0.14 * big + 0.05 * g) * tint.x; pt = mix(pt, pt * 0.55 + vec3(0.030, 0.021, 0.013), 0.30 * smoothstep(-0.2, 0.7, a.x + big) + 0.25 * up0(W.y)); pt = mix(pt, vec3(0.13, 0.055, 0.024), run * 0.55 + lip * 0.5);
    col = mix(pt, rust * (0.75 + 0.5 * h), bare); rough = mix(0.46 + 0.10 * a.x + 0.05 * b.x + 0.25 * run, 0.90, bare); nxy = mix(nxy * 0.18, nxy * 1.5 + b.yz * 0.05, bare) + lip * bare * 0.4; h = mix(0.62, h * 0.8, bare); }
  #endif
  #ifdef SF_TREAD
  if (top) { float k = 1.0 - smoothstep(0.003, 0.012, fw); vec2 c = p / 0.052, i = floor(c), f = c - i - 0.5; f = mod(i.x + i.y, 2.0) > 0.5 ? vec2(f.x + f.y, f.y - f.x) * 0.7071 : vec2(f.x - f.y, f.y + f.x) * 0.7071; bool od = mod(i.x + i.y, 2.0) > 0.5;
    vec2 q = f / vec2(0.46, 0.13); float d = dot(q, q), m = smoothstep(1.25, 0.55, d); vec2 gr = 2.0 * q / vec2(0.46, 0.13) * smoothstep(1.4, 1.0, d) * smoothstep(0.35, 0.9, d); gr = od ? vec2(gr.x - gr.y, gr.x + gr.y) * 0.7071 : vec2(gr.x + gr.y, gr.y - gr.x) * 0.7071; nxy += gr * 0.045 * k;
    float pol2 = m * (0.55 + 0.45 * sfNoise(p * 1.7).x); col = mix(col, vec3(0.30, 0.285, 0.26) * (0.8 + 0.4 * h), pol2 * 0.62 * k); rough = mix(rough, 0.38, pol2 * 0.7 * k); bare = max(bare, pol2 * k); col = mix(col, vec3(0.055, 0.042, 0.030), (1.0 - m) * 0.40 * smoothstep(-0.5, 0.6, big) * k); }
  #endif
  // 5. Dry lichen anywhere, moss only where water stays or no sun comes
  float up = smoothstep(0.35, 0.85, W.y), shade = smoothstep(0.05, -0.45, dot(W, ${SUN})), spot = sfNoise(p * 5.3 + shift.xy).x * 0.55 + sfNoise(p * 17.0).x * 0.45;
  float dry = uSfM.x * smoothstep(0.30, 0.42, spot * 0.75 + sfNoise(p * 71.0 + 3.0).x * 0.28 * (1.0 - smoothstep(0.004, 0.014, fw)) + (age - 0.75) * 0.5) * (1.0 - wear * 0.6);
  col = mix(col, mix(vec3(0.33, 0.335, 0.25), vec3(0.42, 0.25, 0.07), step(0.62, fract(shift.x * 1.7 + floor(p.x * 3.1) * 0.37))) * (0.75 + 0.5 * h), dry * 0.6); rough = mix(rough, 0.95, dry);
  float wet = uSfM.x * (0.3 + 1.1 * age) * max(up * 0.75, shade), fine = sfNoise(p * 43.0 + 5.0).x * (1.0 - smoothstep(0.006, 0.02, fw)), mo = smoothstep(0.0, 0.34, wet - 0.44 + (1.0 - rim) * 0.2 - (spot * 0.30 + fine * 0.17 + (h - 0.42) * 0.85 + g * 0.14 + big * 0.12)) * step(0.001, uSfM.x);
  col = mix(col, mix(vec3(0.052, 0.050, 0.018), vec3(0.175, 0.165, 0.050), clamp(h * 0.6 + 0.35 + g * 0.45 + fine * 0.3 + spot * 0.2, 0.0, 1.0)), mo * 0.86); rough = mix(rough, 1.0, mo); nxy = mix(nxy, nxy * 0.5, mo);
  // damp foot of old walls and tops that shoes polished
  col *= 1.0 - 0.16 * age * shade * (0.5 + 0.5 * big);
  float pol = uSfM.y * up * smoothstep(0.35, 0.75, h) * (1.0 - mo); rough = mix(rough, rough * 0.62, pol); nxy *= 1.0 - 0.45 * pol; col *= 1.0 - 0.10 * pol;
  sfFar = 1.0 - near;
  sfAO = mix(1.0, mix(0.45, 1.0, smoothstep(0.02, 0.5, h)), near) * (1.0 - 0.75 * deep);
  #ifdef SF_COURSES
    float ml = 0.8 + 0.35 * h + g * 0.2; col = mix(col, mix(vec3(0.235, 0.205, 0.165) * ml, vec3(0.045, 0.06, 0.018), clamp(mo + wet * 0.35, 0.0, 0.8)), joint); rough = mix(rough, 0.96, joint); sfAO *= mix(1.0, 0.5, joint); nxy = mix(nxy + bevel, nxy * 0.7, joint);
  #else
    nxy += bevel;
  #endif
  sfMetal = uSfO.x * (1.0 - smoothstep(0.55, 0.75, rough)) * step(0.5, bare); // rust is no metal, paint neither
  sfNxy = nxy; sfR = clamp(rough, 0.2, 1.0); albedo *= clamp(col, 0.004, 0.8);
  #ifdef SF_OBJECT
    { // the picture's directions in view space from screen slopes: right for skinned and turning things too
      vec3 M = normalize(vNormal), sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, M), r2 = cross(M, sx); float dt = dot(sx, r1); dt = abs(dt) < 1e-14 ? 1e-14 : dt;
      sfTx = (dx.x * r1 + dy.x * r2) / dt; sfTy = (dx.y * r1 + dy.y * r2) / dt; }
  #else
    sfTx = mat3(viewMatrix) * T; sfTy = mat3(viewMatrix) * B;
  #endif
}
`;
const NORMAL = `
{ vec3 a = sfTx - normal * dot(sfTx, normal), b = sfTy - normal * dot(sfTy, normal); normal = normalize(normal + a * sfNxy.x + b * sfNxy.y); }
`;
const LIGHT = `
#ifdef SF_BAKE
  irradiance = irradiance * vSfB.x + ${BOUNCE} * vSfB.y;
#endif
`;
const AO = `
reflectedLight.indirectDiffuse *= sfAO; reflectedLight.indirectSpecular *= sfAO;
#if NUM_DIR_LIGHTS > 0
  { // pits lie in the shade of their own rim when the sun is this low
    float sfC = clamp(dot(nonPerturbedNormal, directionalLights[0].direction) * 1.6 + 2.0 * sfAO * sfAO - 0.75, 0.25, 1.0);
    sfC *= 1.0 - sfFar * 0.34 * smoothstep(0.3, -0.9, dot(geometryViewDir, directionalLights[0].direction)) * step(uSfO.x, 0.5); // against the sun we see the shaded side of every grain, also where it is too small to draw
    reflectedLight.directDiffuse *= sfC; reflectedLight.directSpecular *= sfC * sfAO; }
#endif
`;
const after = (s, inc, add) => { const k = `#include <${inc}>`; if (!s.includes(k)) throw new Error('materials: three changed, no ' + inc); return s.replace(k, k + '\n' + add); };

export function surface(kind, o = {}) {
  const k = K[kind]; if (!k) throw new Error('surface: unknown kind ' + kind);
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: o.side ?? THREE.FrontSide }); if (o.color !== undefined) m.color.set(o.color);
  const tint = o.tint || (o.tintGLSL ? 'glsl' : ''), seeded = !!tint, scale = o.scale ?? o.mapScale ?? 1, defs = [];
  if (o.space === 'object') defs.push('SF_OBJECT'); if (o.bake) defs.push('SF_BAKE'); if (o.edge) defs.push('SF_EDGE'); if (o.courses) defs.push('SF_COURSES'); if (o.paint) defs.push('SF_PAINT'); if (o.tread) defs.push('SF_TREAD'); if (o.seams) defs.push('SF_SEAMS'); if (seeded) defs.push('SF_SEED');
  if (!seeded && !o.courses) defs.push('SF_HEX');
  const head = defs.map(d => `#define ${d}\n`).join('') + (tint ? `#define SF_TINT ${tint === 'attr' ? 'aTint' : 'surfaceTint()'}\n` : '');
  const u = {
    uSfC: TEX[kind].c, uSfR: TEX[kind].n, uSfK: { value: new THREE.Vector4(1 / (k.size * scale), k.grain[0], k.grain[1], k.speck) },
    uSfM: { value: new THREE.Vector4(o.moss ?? k.moss, o.polish ?? 0, k.turn, k.wood ? { x: 0, y: 1, z: 2 }[o.grain] ?? -1 : 0) },
    uSfO: { value: new THREE.Vector4(k.metal || 0, k.wood || 0, k.flake || 0, k.rough) }, uSfL: { value: new THREE.Vector3(...(o.courses || [1, 1, 1])) },
  };
  m.name = 'surface-' + kind; m.userData.surface = kind;
  m.customProgramCacheKey = () => 'sf|' + head + (tint === 'glsl' ? o.tintGLSL : '');
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.vertexShader = after(after(s.vertexShader, 'batching_pars_vertex', head + 'uniform vec4 uSfM;\n' + VARY + (tint === 'attr' ? 'attribute vec4 aTint;\n' : tint ? o.tintGLSL + '\n' : '') + (o.bake ? 'attribute vec2 aBake;\n' : '') + (o.paint ? 'attribute vec3 aPaint;\n' : '')), 'project_vertex', VERT);
    let f = after(s.fragmentShader, 'lights_physical_pars_fragment', head + VARY + FRAG_PARS);
    f = after(f, 'color_fragment', 'sfMain(diffuseColor.rgb);'); f = after(f, 'roughnessmap_fragment', 'roughnessFactor *= sfR;'); f = after(f, 'metalnessmap_fragment', 'metalnessFactor = max(metalnessFactor, sfMetal);');
    f = after(f, 'normal_fragment_maps', NORMAL); f = after(f, 'lights_fragment_begin', LIGHT); s.fragmentShader = after(f, 'aomap_fragment', AO);
  };
  return m;
}
