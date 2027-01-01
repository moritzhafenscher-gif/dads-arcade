// Sun, sky colours, air and shadows for everything that is drawn. Import this before creating materials:
// it replaces parts of three's shaders, so that every material with fog gets the same sunrise haze and every lit
// material the three sun shadow maps, the shade of the mountains and light from the real sky. Nobody has to do anything for it.
//
// For own ShaderMaterials:
//   haze:     put HAZE_GLSL in the fragment shader, then  c = hazeApply(c, worldPos, cameraPosition)   (needs no uniforms)
//   shadow:   put SUN_SHADOW_GLSL in it and SUN_UNIFORMS in the uniforms ({ ...SUN_UNIFORMS, mine: ... }), then
//             float lit = sunShadow(worldPos, worldNormal);   0 = shade .. 1 = sun. No good normal (leaves, dust)? Pass the direction to the sun, SUN_TO.
//   ambient:  vec3 e = skyIrradiance(worldNormal) (from SKY_GLSL, no uniforms): light = albedo / PI * (e * openness + SUN_COLOR * SUN_INTENSITY * ndl * lit)
// Small things do not need the wide shadow maps: limitShadow(object, 0 | 1) keeps their shadow within 8 or 38 m.
import * as THREE from 'three';
const el = 13 * Math.PI / 180, az = 38 * Math.PI / 180; // low sun, ahead and to the left of the path
export const SUN_DIR = new THREE.Vector3(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); // points TO the sun
export const SUN_COLOR = new THREE.Color(1.0, 0.72, 0.44), SUN_INTENSITY = 7.5; // linear; what the air below leaves of white sunlight
export const SKY_COLOR = new THREE.Color(0.36, 0.5, 0.78), GROUND_COLOR = new THREE.Color(0.23, 0.17, 0.12), AMBIENT_INTENSITY = 1.15; // HemisphereLight: its colour and strength against these values tint the light of the sky below
export const EXPOSURE = 0.95;               // renderer.toneMappingExposure with AgXToneMapping

// ---- the air: Rayleigh, Mie and ozone, integrated once into small tables (km) ----
function computeAir() {
  const RG = 6360, RT = 6460, R = [5.802e-3, 13.558e-3, 33.1e-3], O = [0.65e-3, 1.881e-3, 0.085e-3], MS = 5.2e-3, MA = 0.5e-3, G = 0.8, CAM = RG + 0.6, PI = Math.PI;
  const dens = (h, o) => { o[0] = Math.exp(-h / 8); o[1] = Math.exp(-h / 1.2); o[2] = Math.max(0, 1 - Math.abs(h - 25) / 15); return o; }, D = [0, 0, 0];
  const top = (r, mu) => -r * mu + Math.sqrt(Math.max(0, r * r * (mu * mu - 1) + RT * RT)), hit = (r, mu) => { const d = r * r * (mu * mu - 1) + RG * RG; return mu < 0 && d > 0 ? -r * mu - Math.sqrt(d) : -1; };
  const ext = c => R[c] * D[0] + (MS + MA) * D[1] + O[c] * D[2];
  // table 1: how much light from space arrives, by height (32) and cosine to the zenith (64)
  const TH = 20, TM = 40, T = new Float32Array(TH * TM * 3);
  for (let i = 0; i < TH; i++) for (let j = 0; j < TM; j++) {
    const r = RG + 100 * (i / (TH - 1)) ** 2, mu = -0.2 + 1.2 * (j / (TM - 1)) ** 2, L = top(r, mu), od = [0, 0, 0], ds = L / 20, blocked = hit(r, mu) >= 0;
    for (let k = 0; k < 20; k++) { const t = (k + 0.5) * ds; dens(Math.sqrt(r * r + t * t + 2 * r * mu * t) - RG, D); for (let c = 0; c < 3; c++) od[c] += ext(c) * ds; }
    for (let c = 0; c < 3; c++) T[(i * TM + j) * 3 + c] = blocked ? 0 : Math.exp(-od[c]);
  }
  const trans = (h, mu, o) => { const a = Math.min(TH - 1.001, Math.sqrt(Math.max(0, h) / 100) * (TH - 1)), b = Math.min(TM - 1.001, Math.sqrt(Math.max(0, (mu + 0.2) / 1.2)) * (TM - 1)), i = a | 0, j = b | 0, u = a - i, v = b - j;
    for (let c = 0; c < 3; c++) { const q = (x, y) => T[(x * TM + y) * 3 + c]; o[c] = (q(i, j) * (1 - v) + q(i, j + 1) * v) * (1 - u) + (q(i + 1, j) * (1 - v) + q(i + 1, j + 1) * v) * u; } return o; };
  // table 2: light that has been scattered more than once, the same from all sides, by height only (the sun stands still)
  const sinS = Math.sin(el), cosS = Math.cos(el), MH = 7, M = new Float32Array(MH * 3), S = [0, 0, 0];
  for (let i = 0; i < MH; i++) {
    const r = RG + 0.05 + 60 * (i / (MH - 1)) ** 2, L2 = [0, 0, 0], F = [0, 0, 0], n = 6;
    for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
      const mu = 1 - 2 * (a + 0.5) / n, ph = 2 * PI * (b + 0.5) / n, sm = Math.sqrt(1 - mu * mu), cs = mu * sinS + sm * Math.cos(ph) * cosS, g = hit(r, mu), L = g >= 0 ? g : top(r, mu), ds = L / 12, tr = [1, 1, 1];
      for (let k = 0; k < 12; k++) {
        const t = (k + 0.5) * ds, rr = Math.sqrt(r * r + t * t + 2 * r * mu * t), h = rr - RG; dens(h, D); trans(h, (r * sinS + t * cs) / rr, S);
        for (let c = 0; c < 3; c++) { const e = Math.max(1e-9, ext(c)), s = R[c] * D[0] + MS * D[1], st = Math.exp(-e * ds), w = tr[c] * (1 - st) / e * s / (n * n); L2[c] += w * S[c] / (4 * PI); F[c] += w; tr[c] *= st; }
      }
      if (g >= 0) { trans(0, sinS, S); for (let c = 0; c < 3; c++) L2[c] += tr[c] * S[c] * sinS * 0.25 / PI / (n * n); }
    }
    for (let c = 0; c < 3; c++) M[i * 3 + c] = L2[c] / (1 - F[c]);
  }
  const multi = (h, c) => { const a = Math.min(MH - 1.001, Math.sqrt(Math.max(0, h) / 60) * (MH - 1)), i = a | 0; return M[i * 3 + c] * (1 - a + i) + M[i * 3 + 3 + c] * (a - i); };
  const sunT = trans(0.6, sinS, []).slice(), E0 = SUN_INTENSITY / sunT[0];
  /** Light from direction (elevation e, azimuth p away from the sun): blue part in out[0..2], glow around the sun (without its phase) in out[3..5]. */
  const look = (e, p, out, steps = 18) => {
    const mu = Math.sin(e), cs = mu * sinS + Math.cos(e) * Math.cos(p) * cosS, g = hit(CAM, mu), L = g >= 0 ? g : top(CAM, mu), pr = 3 / (16 * PI) * (1 + cs * cs), tr = [1, 1, 1]; let t0 = 0; out.fill(0);
    for (let k = 0; k < steps; k++) {
      const t1 = L * ((k + 1) / steps) ** 2, ds = t1 - t0, t = (t0 + t1) / 2, rr = Math.sqrt(CAM * CAM + t * t + 2 * CAM * mu * t), h = rr - RG; t0 = t1; dens(h, D); trans(h, (CAM * sinS + t * cs) / rr, S);
      for (let c = 0; c < 3; c++) { const e2 = Math.max(1e-9, ext(c)), st = Math.exp(-e2 * ds), w = tr[c] * (1 - st) / e2 * E0; out[c] += w * (R[c] * D[0] * S[c] * pr + (R[c] * D[0] + MS * D[1]) * multi(h, c)); out[3 + c] += w * MS * D[1] * S[c]; tr[c] *= st; }
    }
    return out;
  };
  return { look, sun: sunT.map(v => v * E0), phase: c => 3 / (8 * PI) * (1 - G * G) * (1 + c * c) / ((2 + G * G) * (1 + G * G - 2 * G * c) ** 1.5) };
}
const AIR = computeAir(), TW = 40, TV = 28; // the sky as a table: across = angle from the sun's azimuth, up = elevation, both finer near sun and horizon
const luma = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
const tableA = new Uint16Array(TW * TV * 4), tableB = new Uint16Array(TW * TV * 4), sh = Array.from({ length: 9 }, () => [0, 0, 0]);
const Y9 = (x, y, z) => [0.282095, 0.488603 * y, 0.488603 * z, 0.488603 * x, 1.092548 * x * y, 1.092548 * y * z, 0.315392 * (3 * z * z - 1), 1.092548 * x * z, 0.546274 * (x * x - y * y)];
const FIT = [m => 1, m => m * m, m => Math.max(m, 0) ** 6, m => Math.max(m, 0) ** 48]; // shape of the haze around the sun
let hazeFit;
{
  const o = new Float64Array(6), h = THREE.DataUtils.toHalfFloat, rad = [0, 0, 0], A = FIT.map(() => new Float64Array(FIT.length + 3));
  const add = (x, y, z, w) => { const b = Y9(x, y, z); for (let i = 0; i < 9; i++) for (let c = 0; c < 3; c++) sh[i][c] += b[i] * rad[c] * w; };
  for (let j = 0; j < TV; j++) for (let i = 0; i < TW; i++) {
    const p = Math.PI * (i / (TW - 1)) ** 1.5, e = Math.max(0.004, Math.PI / 2 * (j / (TV - 1)) ** 2), q = (j * TW + i) * 4; AIR.look(e, p, o);
    for (let c = 0; c < 3; c++) { tableA[q + c] = h(o[c]); tableB[q + c] = h(o[3 + c]); } tableA[q + 3] = tableB[q + 3] = h(1);
    // the same light as spherical harmonics, for the ambient light (both halves around the sun)
    const m = Math.sin(e) * SUN_DIR.y + Math.cos(e) * Math.cos(p) * Math.cos(el), f = AIR.phase(m); for (let c = 0; c < 3; c++) rad[c] = o[c] + f * o[3 + c];
    const w = Math.cos(e) * Math.PI / 2 * 2 * Math.max(0.3 / TV, j / (TV - 1)) / (TV - 1) * Math.PI * 1.5 * Math.sqrt(i / (TW - 1)) / (TW - 1);
    for (const s of [-1, 1]) { const a = az + s * p; add(-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e), w); }
    if (j === 4) { const b = FIT.map(g => g(m)); for (let r = 0; r < b.length; r++) { for (let k = 0; k < b.length; k++) A[r][k] += b[r] * b[k]; for (let c = 0; c < 3; c++) A[r][b.length + c] += b[r] * rad[c]; } } // elevation 2 degrees
  }
  for (let a = 0; a < 12; a++) for (let b = 0; b < 24; b++) { // sunlit slopes and mist below the horizon
    const y = -(a + 0.5) / 12, r = Math.sqrt(1 - y * y), g = 2 * Math.PI * b / 24; for (let c = 0; c < 3; c++) rad[c] = [0.115, 0.1, 0.085][c]; add(r * Math.cos(g), y, r * Math.sin(g), 2 * Math.PI / 288);
  }
  const n = FIT.length; for (let k = 0; k < n; k++) { A[k][k] += 1e-4; for (let r = 0; r < n; r++) if (r !== k) { const f = A[r][k] / A[k][k]; for (let c = k; c < n + 3; c++) A[r][c] -= f * A[k][c]; } }
  hazeFit = A.map((r, k) => [0, 1, 2].map(c => r[n + c] / r[k] * (k > 1 ? [1.32, 1.02, 0.74][c] : [1.06, 1, 0.94][c]))); // mist adds warm forward light to that of clear air
  for (const s of sh) { const l = luma(s); for (let c = 0; c < 3; c++) s[c] += (l * [1.08, 1, 0.88][c] - s[c]) * 0.3; } // clouds and slopes mix the blue of the shade a little
}
export const AIR_INFO = { sun: AIR.sun, hazeFit, sh };
const table = (d) => { const t = new THREE.DataTexture(d, TW, TV, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; t.clone = () => t; return t; };
export const SKY_UNIFORMS = { skyA: { value: table(tableA) }, skyB: { value: table(tableB) } };
const far = new THREE.Color(...hazeFit[0]), glow = new THREE.Color(...hazeFit[2].map((v, c) => Math.max(0, v + hazeFit[3][c])));
export const HAZE = { far, sun: glow, density: 0.00032, valley: 0.0013, valleyTop: -14, falloff: 26 };
const f = n => { const s = (+n).toFixed(5); return s; }, v3 = (...a) => `vec3(${a.map(f).join(',')})`, sunV = v3(...SUN_DIR.toArray());
/** vec3 hazeApply(vec3 linearColour, vec3 worldPos, vec3 cameraPos): for own shaders. hazeSky + hazeSun = hazeColour(direction from the camera). */
export const HAZE_GLSL = /* glsl */`
uniform vec3 hazeDim; // sky and air against the sunrise: [1, 1, 1] by day
vec3 hazeSky(vec3 dir) { float m = dot(dir, ${sunV}); return hazeDim * max(${v3(...hazeFit[0])} + ${v3(...hazeFit[1])} * m * m, 0.0) * (0.72 + 0.28 * smoothstep(-0.25, 0.3, dir.y)); }
vec3 hazeSun(vec3 dir) { float m = max(dot(dir, ${sunV}), 0.0), m2 = m * m, m6 = m2 * m2 * m2; return hazeDim * max(${v3(...hazeFit[2])} * m6 + ${v3(...hazeFit[3])} * pow(m6, 8.0), 0.0); }
vec3 hazeColour(vec3 dir) { return hazeSky(dir) + hazeSun(dir); }
float hazeDepth(vec3 wp, vec3 cam) { // optical depth between two points: thin air everywhere, thick air in the valleys
  float dist = distance(wp, cam), k = 1.0 / ${f(HAZE.falloff)};
  float base = exp(-max(cam.y - (${f(HAZE.valleyTop)}), -40.0) * k), x = clamp((wp.y - cam.y) * k, -8.0, 40.0);
  float path = abs(x) < 1e-3 ? 1.0 : (1.0 - exp(-x)) / x;
  return dist * (${f(HAZE.density)} + ${f(HAZE.valley)} * min(base * path, 3.0));
}
const vec3 HAZE_TINT = vec3(0.78, 0.96, 1.26);
vec3 hazeApply(vec3 col, vec3 wp, vec3 cam) {
  return mix(hazeColour(normalize(wp - cam + 1e-5)), col, exp(-hazeDepth(wp, cam) * HAZE_TINT));
}`;
// Ambient light: the sky above and sunlit slopes below as nine numbers per colour. Lifted a little against the bare air: slopes and clouds around give light too.
const LIFT = 1.55, K = [Math.PI, 2 * Math.PI / 3, 2 * Math.PI / 3, 2 * Math.PI / 3, Math.PI / 4, Math.PI / 4, Math.PI / 4, Math.PI / 4, Math.PI / 4], Yk = [0.282095, 0.488603, 0.488603, 0.488603, 1.092548, 1.092548, 0.315392, 1.092548, 0.546274];
const E = sh.map((c, i) => v3(...c.map(v => v * K[i] * Yk[i] * LIFT)));
export const SKY_GLSL = /* glsl */`
vec3 skyIrradiance(vec3 n) {
  return max(${E[0]} + ${E[1]} * n.y + ${E[2]} * n.z + ${E[3]} * n.x + ${E[4]} * n.x * n.y + ${E[5]} * n.y * n.z + ${E[6]} * (3.0 * n.z * n.z - 1.0) + ${E[7]} * n.x * n.z + ${E[8]} * (n.x * n.x - n.y * n.y), vec3(0.03, 0.04, 0.06));
}`;
/** vec3 skyLight(vec3 dir): the sky without sun disc and clouds. Needs SKY_UNIFORMS. */
export const SKY_TABLE_GLSL = /* glsl */`
uniform sampler2D skyA, skyB;
vec3 skyLight(vec3 d) {
  vec2 h = normalize(d.xz + 1e-6); float p = acos(clamp(dot(h, normalize(${sunV}.xz)), -1.0, 1.0)), e = asin(clamp(d.y, 0.0, 1.0)), m = dot(d, ${sunV});
  vec2 uv = (vec2(pow(p / 3.14159265, 1.0 / 1.5) * ${TW - 1}.0, sqrt(e / 1.5707963) * ${TV - 1}.0) + 0.5) / vec2(${TW}.0, ${TV}.0);
  float phase = 3.0 / (8.0 * 3.14159265) * 0.36 * (1.0 + m * m) / (2.64 * pow(1.64 - 1.6 * m, 1.5));
  return (textureLod(skyA, uv, 0.0).rgb + textureLod(skyB, uv, 0.0).rgb * phase) * hazeDim;
}`;

// ---- the shadows of the sun ----
export const RANGES = [8, 38, 190];         // metres to each side of the player
const HIGH = [7, 26, 90], BACK = [90, 260, 520], FRONT = [30, 90, 240]; // light coordinates: half height of the box (the sun is low, so the ground needs little), metres towards the sun and away from it
const SX = new THREE.Vector3(0, 1, 0).cross(SUN_DIR).normalize(), SY = SUN_DIR.clone().cross(SX);
const byRef = t => (t.clone = () => t, t); // three copies the uniforms of its materials; these have to stay the same object
const maps = RANGES.map(() => { const d = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter; return byRef(d); });
const land = byRef(new THREE.DataTexture(new Uint16Array(2).fill(THREE.DataUtils.toHalfFloat(-9999)), 1, 1, THREE.RGFormat, THREE.HalfFloatType)); land.minFilter = land.magFilter = THREE.LinearFilter; land.needsUpdate = true;
export const SUN_UNIFORMS = {
  hazeDim: { value: new Float32Array([1, 1, 1]) }, sunMap0: { value: maps[0] }, sunMap1: { value: maps[1] }, sunMap2: { value: maps[2] }, sunMatrix: { value: new Float32Array(48) },
  sunBox: { value: new Float32Array(12) },            // per map: 1 / width, 1 / height, 1 / depth (per metre), size of a texel in metres
  sunNoise: { value: new Float32Array([0, 1, 0, 0]) }, // turn of the sampling pattern, 1 = soft edges that need TAA, 0 = plain
  landShade: { value: land }, landRect: { value: new Float32Array([0, 0, 0, 0]) }, // height below which the mountains take the sun; ground height
};
export const SUN_SHADOW_GLSL = /* glsl */`
uniform highp sampler2DShadow sunMap0, sunMap1, sunMap2;
uniform highp mat4 sunMatrix[3];
uniform highp vec4 sunBox[3], sunNoise, landRect;
uniform highp sampler2D landShade;
const vec3 SUN_TO = ${sunV}, SUN_AX = ${v3(...SX.toArray())}, SUN_AY = ${v3(...SY.toArray())};
float sunTaps(highp sampler2DShadow map, vec3 c, vec4 box, vec2 slope, float phi, float probe) {
  float r = 1.4 * box.w; vec2 s = vec2(sin(phi), cos(phi));
  vec3 k = vec3(box.xy, box.z); // metres -> map
  #define SUN_AT(off_, up_) texture(map, c + vec3((off_) * k.xy, (dot(off_, slope) - (up_)) * k.z))
  if (sunNoise.y > 0.5 && probe > 0.0) { // how far away is what takes the sun? Three looks for things more than 1, 5 and 16 m away. Far things have soft edges.
    vec2 a = s * probe, b = vec2(-a.y, a.x);
    float D = 0.3 + 3.0 * (1.0 - SUN_AT(a * 0.8, 1.0)) + 8.0 * (1.0 - SUN_AT((b - a) * 0.6, 5.0)) + 14.0 * (1.0 - SUN_AT(-0.8 * b, 16.0));
    r = max(r, min(D * 0.009, probe * 1.6));
  }
  float l = SUN_AT(s * r * 0.32, 0.0); vec2 q = vec2(s.x * -0.737 - s.y * 0.675, s.x * 0.675 - s.y * 0.737) ; // golden angle spiral
  l += SUN_AT(q * r * 0.55, 0.0); q = vec2(q.x * -0.737 - q.y * 0.675, q.x * 0.675 - q.y * 0.737);
  l += SUN_AT(q * r * 0.71, 0.0); q = vec2(q.x * -0.737 - q.y * 0.675, q.x * 0.675 - q.y * 0.737);
  l += SUN_AT(q * r * 0.84, 0.0); q = vec2(q.x * -0.737 - q.y * 0.675, q.x * 0.675 - q.y * 0.737);
  l += SUN_AT(q * r * 0.95, 0.0);
  return l * 0.2;
}
/** 1 where the mountains let the sun through. */
float sunOverLand(vec3 p) { vec2 uv = (p.xz - landRect.xy) * landRect.z; if (landRect.z == 0.0 || any(greaterThan(abs(uv - 0.5), vec2(0.499)))) return 1.0; return smoothstep(-5.0, 7.0, p.y - textureLod(landShade, uv, 0.0).r); }
/** One quick look for mist and dust. */
float sunShadowFast(vec3 p) {
  vec3 c = (sunMatrix[1] * vec4(p, 1.0)).xyz; if (all(lessThan(abs(c - 0.5), vec3(0.49)))) return texture(sunMap1, c);
  c = (sunMatrix[2] * vec4(p, 1.0)).xyz; if (all(lessThan(abs(c - 0.5), vec3(0.49)))) return texture(sunMap2, c) * sunOverLand(p);
  return sunOverLand(p);
}
float sunShadow(vec3 p, vec3 n) {
  float lit = sunOverLand(p); if (lit < 0.004) return 0.0;
  float nz = dot(n, SUN_TO), side = nz < 0.0 ? -1.0 : 1.0; nz = max(abs(nz), 0.12); n *= side;
  vec2 slope = clamp(vec2(dot(n, SUN_AX), dot(n, SUN_AY)) / nz, -6.0, 6.0); // the surface seen from the sun: soft edges must follow it
  float g = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), phi = 6.2831853 * fract(g + sunNoise.x), band = 0.988 - 0.08 * fract(g * 7.0 + sunNoise.x);
  for (int i = 0; i < 3; i++) {
    vec4 box = sunBox[i]; vec3 c = (sunMatrix[i] * vec4(p + (n * 0.4 + SUN_TO * 0.4) * box.w, 1.0)).xyz;
    vec3 e = abs(c - 0.5) * 2.0; if (max(e.x, e.y) > band || e.z > 1.0) continue; // the maps blend into each other as noise, which TAA smooths
    if (i == 0) return lit * sunTaps(sunMap0, c, box, slope, phi, 0.07);
    if (i == 1) return lit * sunTaps(sunMap1, c, box, slope, phi, 0.12);
    return lit * sunTaps(sunMap2, c, box, slope, phi, 0.0);
  }
  return lit;
}`;

// ---- three's shaders ----
const C = THREE.ShaderChunk, swap = (k, a, b) => { if (!C[k].includes(a)) console.warn('env.js: shader chunk changed:', k); C[k] = C[k].replace(a, b); };
C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vHazePos;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vHazePos = mvPosition.xyz * mat3(viewMatrix) + cameraPosition;\n#endif';
C.fog_pars_fragment = '#ifdef USE_FOG\n varying vec3 vHazePos;\n#ifdef FOG_EXP2\n uniform float fogDensity;\n#endif\n' + HAZE_GLSL + '\n#endif';
// With post.js (it raises fogDensity) opaque things write into alpha how much of their light is NOT ambient: the ambient shadow pass darkens only the rest.
C.fog_fragment = `#ifdef USE_FOG
#if defined(OPAQUE) && defined(FOG_EXP2) && (defined(STANDARD) || defined(LAMBERT) || defined(PHONG))
 if (fogDensity > 0.00015) { vec3 amb = reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular;
  gl_FragColor.a = 1.0 - clamp(dot(amb, vec3(0.3, 0.6, 0.1)) / max(dot(gl_FragColor.rgb, vec3(0.3, 0.6, 0.1)), 1e-4), 0.0, 1.0) * exp(-hazeDepth(vHazePos, cameraPosition)); }
#endif
 gl_FragColor.rgb = hazeApply(gl_FragColor.rgb, vHazePos, cameraPosition);
#endif`;
// fog has to act on linear light, before tone mapping (three applies it after)
for (const k of Object.keys(THREE.ShaderLib)) { const l = THREE.ShaderLib[k]; if (l.uniforms) Object.assign(l.uniforms, SUN_UNIFORMS); if (l.fragmentShader && l.fragmentShader.includes('#include <fog_fragment>')) l.fragmentShader = l.fragmentShader.replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', '#include <fog_fragment>\n#include <tonemapping_fragment>'); }
// our three sun maps instead of three's own lookup; any other set of lights keeps the normal way
const OURS = 'defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS == 3';
C.shadowmap_pars_vertex = `#if ${OURS}\n varying vec3 vSunPos, vSunNormal;\n#else\n${C.shadowmap_pars_vertex}\n#endif`;
C.shadowmap_vertex = `#if ${OURS}\n vSunPos = worldPosition.xyz;\n#ifdef HAS_NORMAL\n vSunNormal = transformNormalByInverseViewMatrix(transformedNormal, viewMatrix);\n#else\n vSunNormal = ${sunV};\n#endif\n#else\n${C.shadowmap_vertex}\n#endif`;
C.shadowmap_pars_fragment = `#if ${OURS}\n varying vec3 vSunPos, vSunNormal;\n${SUN_SHADOW_GLSL}\n#else\n${C.shadowmap_pars_fragment}\n#endif`;
C.shadowmask_pars_fragment = `#if ${OURS}\nfloat getShadowMask() { return receiveShadow ? sunShadow(vSunPos, normalize(vSunNormal)) : 1.0; }\n#else\n${C.shadowmask_pars_fragment}\n#endif`;
swap('lights_fragment_begin', '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', `#if ${OURS} && defined( RE_Direct )
	getDirectionalLightInfo( directionalLights[ 0 ], directLight );
	if ( receiveShadow && dot( directLight.color, vec3( 1.0 ) ) > 0.0 ) directLight.color *= sunShadow( vSunPos, normalize( vSunNormal ) );
	RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	#pragma unroll_loop_start
	for ( int i = 3; i < NUM_DIR_LIGHTS; i ++ ) {
		getDirectionalLightInfo( directionalLights[ i ], directLight );
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#elif ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )`);
// ambient light from the sky's nine numbers; reflections get darker where something (aBake) has darkened the ambient light
C.lights_pars_begin = SKY_GLSL + C.lights_pars_begin;
swap('lights_pars_begin', 'vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );', `vec3 irradiance = skyIrradiance( transformDirectionByInverseViewMatrix( normal, viewMatrix ) ) * hemiLight.skyColor * ${v3(...SKY_COLOR.toArray().map(c => 1 / (c * AMBIENT_INTENSITY)))};`);
C.lights_fragment_begin += `\n#if defined( RE_IndirectDiffuse ) && NUM_HEMI_LIGHTS > 0\n float openSky = max( irradiance.g, 1e-3 );\n#endif`;
swap('lights_fragment_maps', 'irradiance += getIBLIrradiance( geometryNormal );', '#if NUM_HEMI_LIGHTS == 0\n irradiance += getIBLIrradiance( geometryNormal );\n#endif');
swap('lights_fragment_maps', 'radiance += iblRadiance;', '#if defined( RE_IndirectDiffuse ) && NUM_HEMI_LIGHTS > 0\n iblRadiance *= smoothstep( 0.0, 0.9, irradiance.g / openSky );\n#endif\n radiance += iblRadiance;');
swap('tonemapping_pars_fragment', 'color = LINEAR_REC2020_TO_LINEAR_SRGB * color;', `color = max( LINEAR_REC2020_TO_LINEAR_SRGB * color, 0.0 );
	float filmY = dot( color, vec3( 0.2126, 0.7152, 0.0722 ) );
	color = mix( color, min( filmIn * ( filmY / max( dot( filmIn, vec3( 0.2126, 0.7152, 0.0722 ) ), 1e-5 ) ), vec3( 1.0 ) ), 0.42 * ( 1.0 - smoothstep( 0.35, 0.8, filmY ) ) );`);
swap('tonemapping_pars_fragment', 'color *= toneMappingExposure;\n\tcolor = LINEAR_SRGB_TO_LINEAR_REC2020', 'color *= toneMappingExposure;\n\tvec3 filmIn = color;\n\tcolor = LINEAR_SRGB_TO_LINEAR_REC2020');
// Film: the camera's white lies between sun and sky; AgX with a little more contrast and saturation. Part of the true hue is put back (above), or red in the sun turns to salmon
swap('tonemapping_pars_fragment', 'color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;', 'color = LINEAR_SRGB_TO_LINEAR_REC2020 * ( color * vec3( 1.36, 1.34, 1.35 ) );');
swap('tonemapping_pars_fragment', 'color = agxDefaultContrastApprox( color );', 'color = agxDefaultContrastApprox( color );\n\tcolor = pow( max( color, 0.0 ), vec3( 1.1 ) );\n\tcolor = max( mix( vec3( dot( color, vec3( 0.2126, 0.7152, 0.0722 ) ) ), color, 1.24 ), 0.0 );');

// ---- lights ----
/** Keep the shadow of small things out of the wide maps. cascade 0: only within 8 m, 1: within 38 m. */
export function limitShadow(object, cascade) {
  const P = Object.getPrototypeOf(object).intersectsFrustum; object.frustumCulled = true;
  object.intersectsFrustum = function (fr) { return !(fr.sunCascade > cascade) && P.call(this, fr); };
  return object;
}
/** What setupEnvironment made last, for post.js. */
export let ENV = null;
let environment = null;
/** A small picture of sky and ground for reflections. Without the sun itself: that is the light's part. */
function makeEnvironment(renderer) {
  const s = new THREE.Scene(), m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { ...SKY_UNIFORMS, hazeDim: { value: new Float32Array([1, 1, 1]) } }, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: HAZE_GLSL + SKY_TABLE_GLSL + `varying vec3 d; void main() { vec3 n = normalize(d); vec3 g = mix(vec3(0.17, 0.15, 0.13), hazeColour(normalize(vec3(n.x, 0.02, n.z))) * 0.75, exp(n.y * 5.0));
      gl_FragColor = vec4(min(n.y > 0.0 ? skyLight(n) * ${f(1.2)} : g, 3.0), 1.0); }` });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(5, 32, 24), m));
  const p = new THREE.PMREMGenerator(renderer), rt = p.fromScene(s, 0, 0.1, 10, { size: 128 }); p.dispose(); m.dispose(); return rt.texture;
}
/** Lights, fog and tone mapping exactly as in the game. Test pages use this too.
 *  Call follow(target, camera?) before every picture. shadowRange widens the widest map if need be. */
export function setupEnvironment(renderer, scene, { shadowSize = 2048, shadowRange = 190, reflections = true } = {}) {
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = EXPOSURE;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  scene.fog = new THREE.FogExp2(0xffffff, 0.0001); // only switches USE_FOG on; the haze above does the work
  if (reflections) scene.environment = environment ||= makeEnvironment(renderer);
  const hemi = new THREE.HemisphereLight(SKY_COLOR, GROUND_COLOR, AMBIENT_INTENSITY);
  const range = [RANGES[0], RANGES[1], Math.max(RANGES[2], shadowRange)], M = SUN_UNIFORMS.sunMatrix.value, B = SUN_UNIFORMS.sunBox.value, lights = [], centre = range.map(() => new THREE.Vector3(1e9, 0, 0));
  let size = 0, count = 0, every = [1, 2, 4];
  // three draws one map per light. Only the first light shines, the others are there for their maps.
  range.forEach((R, i) => {
    const l = new THREE.DirectionalLight(i ? 0x000000 : SUN_COLOR, i ? 0 : SUN_INTENSITY), s = l.shadow, c = s.camera; l.name = 'sun' + i;
    l.castShadow = true; s.autoUpdate = false; s._frustum.sunCascade = i;
    Object.assign(c, { left: -R, right: R, top: HIGH[i], bottom: -HIGH[i], near: 0, far: BACK[i] + FRONT[i] }); c.updateProjectionMatrix();
    const up = s.updateMatrices; s.updateMatrices = function (light) { up.call(s, light); M.set(s.matrix.elements, i * 16); }; // shaders get the matrix that belongs to the picture in the map
    lights.push(l); scene.add(l, l.target);
  });
  scene.add(hemi);
  function setShadowSize(n) {
    if (n === size) return; size = n;
    lights.forEach((l, i) => {
      const s = l.shadow; s.mapSize.set(n, n);
      if (!s.map) { maps[i].image.width = maps[i].image.height = n; s.map = new THREE.WebGLRenderTarget(n, n, { depthTexture: maps[i] }); } else s.map.setSize(n, n);
      B.set([0.5 / range[i], 0.5 / HIGH[i], 1 / (BACK[i] + FRONT[i]), 2 * range[i] / n], i * 4); centre[i].x = 1e9;
    });
  }
  setShadowSize(shadowSize);
  const p = new THREE.Vector3(), d = new THREE.Vector3(), AHEAD = [2.5, 16, 90];
  return ENV = { sun: lights[0], lights, hemi, setShadowSize,
    /** How often the three maps are drawn, in pictures. */
    setShadowRate(a, b, c) { every = [a, b, c]; },
    follow(target, camera) { // the boxes follow in whole texels so that edges do not crawl
      if (camera) { camera.getWorldDirection(d); d.y = 0; d.normalize(); } else d.set(0, 0, 0);
      count++;
      for (let i = 0; i < 3; i++) {
        p.copy(target).addScaledVector(d, AHEAD[i]); const far = p.distanceTo(centre[i]) > range[i] * 0.3;
        if (!far && (count + i) % every[i]) continue;
        const l = lights[i], tx = 2 * range[i] / size, ty = 2 * HIGH[i] / size, x = Math.round(p.dot(SX) / tx) * tx, y = Math.round(p.dot(SY) / ty) * ty, z = Math.round(p.dot(SUN_DIR) / 4) * 4;
        centre[i].copy(p); l.target.position.set(0, 0, 0).addScaledVector(SX, x).addScaledVector(SY, y).addScaledVector(SUN_DIR, z); l.position.copy(l.target.position).addScaledVector(SUN_DIR, BACK[i]);
        l.updateMatrixWorld(); l.target.updateMatrixWorld(); l.shadow.needsUpdate = true;
      }
    } };
}
/** Bake the shade that mountains throw on each other. height(x, z) in metres. Works in slices of about 6 ms. Things closer than 60 m are left to the shadow maps. */
export async function bakeLandShade(height, { x = -60, z = -260, size = 3200, n = 320 } = {}) {
  const H = new Float32Array(n * n), out = new Uint16Array(n * n * 2), cell = size / n, x0 = x - size / 2, z0 = z - size / 2, tan = Math.tan(el), sx = -Math.sin(az), sz = -Math.cos(az), h = THREE.DataUtils.toHalfFloat;
  let t = performance.now(); const rest = async () => { if (performance.now() - t > 6) { await new Promise(r => setTimeout(r)); t = performance.now(); } };
  for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) H[j * n + i] = height(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell); await rest(); }
  const at = (a, b) => { if (a < 0 || b < 0 || a > n - 1.001 || b > n - 1.001) return -1e4; const i = a | 0, j = b | 0, u = a - i, v = b - j, q = j * n + i; return (H[q] * (1 - u) + H[q + 1] * u) * (1 - v) + (H[q + n] * (1 - u) + H[q + n + 1] * u) * v; };
  for (let j = 0; j < n; j++) { for (let i = 0; i < n; i++) {
    let top = -9999; for (let d = 60; d < size * 0.7; d += Math.max(cell, d * 0.05)) { const v = at(i + sx * d / cell, j + sz * d / cell); if (v < -9e3) break; top = Math.max(top, v - d * tan); }
    const q = (j * n + i) * 2; out[q] = h(Math.max(-9999, top)); out[q + 1] = h(H[j * n + i]);
  } await rest(); }
  land.dispose(); land.image = { data: out, width: n, height: n }; land.needsUpdate = true; SUN_UNIFORMS.landRect.value.set([x0, z0, 1 / size, 1]);
}
