// Height of the ground, no three.js: works in the page, in workers and in node.
//   await loadLand()            the data lies beside this module; the argument is optional and ignored
//   landHeight(x, z)            metres, world y of the ground (about 0.1 us a call)
//   landSlope(x, z)             rise per metre: 0 flat, 1 = 45 degrees (large shape, without the small bumps)
//   landNormal(x, z, out, e)    { x, y, z } with the small bumps, measured over e metres
//   LAKE_Y                      height of the lake; ground below it is under water
// LAND_GLSL is the same function for the graphics card. Change both or none: test/land-node.mjs compares them.
export const LAKE_Y = -85;
export const CX = 0, CZ = -264; // the one centre of all maps
export const MAPS = [{ n: 2048, cell: 2, step: 0.04 }, { n: 1024, cell: 12, step: 0.1 }, { n: 1024, cell: 24, step: 0.3 }];
const FADE = [[1840, 2000], [5500, 6000]]; // where a map gives way to the next, metres from the centre
export const DATA = MAPS.map(m => ({ ...m, base: 0, q: null }));
let ready;
export function loadLand() { return ready ??= load(); }
async function load() {
  const url = new URL('../assets/land/land.bin', import.meta.url); let buf;
  if (url.protocol === 'file:') { const { readFile } = await import(/* only in node */ 'node:fs/promises'); const b = await readFile(url); buf = b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }
  else { const r = await fetch(url); if (!r.ok) throw new Error('land.bin ' + r.status); buf = await r.arrayBuffer(); }
  const head = new Int32Array(buf, 0, MAPS.length * 2); let at = head.byteLength;
  for (let m = 0; m < MAPS.length; m++) {
    const d = DATA[m], n = d.n, q = new Uint16Array(n * n), row = 2 * n, rest = new Uint8Array(row); d.base = head[2 * m];
    const rd = new Blob([new Uint8Array(buf, at, head[2 * m + 1])]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(); at += head[2 * m + 1];
    let have = 0, j = 0, t = performance.now();
    const line = (b, o) => { // each number is a guess from three neighbours plus a small rest; low and high bytes lie apart
      const k = j * n; let west = 0, nw = 0;
      for (let i = 0; i < n; i++) { const e = b[o + i] | b[o + n + i] << 8, north = j ? q[k - n + i] : 0; west = west + north - nw + ((e >>> 1) ^ -(e & 1)); q[k + i] = west; nw = north; } j++;
    };
    for (;;) {
      const { done, value } = await rd.read(); if (done) break; let p = 0;
      while (p < value.length) {
        if (!have && value.length - p >= row) { line(value, p); p += row; } else { const c = Math.min(row - have, value.length - p); rest.set(value.subarray(p, p + c), have); have += c; p += c; if (have === row) { line(rest, 0); have = 0; } }
      }
      if (performance.now() - t > 10) { await new Promise(r => setTimeout(r)); t = performance.now(); } // never block the page
    }
    if (j !== n) throw new Error('land.bin is damaged'); d.q = q;
  }
}

// ---- cubic B-spline over the map: smooth in height and slope. Leaves the slope in SX, SZ.
let SX = 0, SZ = 0;
function cubic(d, x, z) {
  const n = d.n, c = 1 / d.cell, f = (x - CX) * c + n / 2, g = (z - CZ) * c + n / 2; let i = Math.floor(f), j = Math.floor(g);
  i = i < 1 ? 1 : i > n - 3 ? n - 3 : i; j = j < 1 ? 1 : j > n - 3 ? n - 3 : j; let u = f - i, v = g - j; u = u < 0 ? 0 : u > 1 ? 1 : u; v = v < 0 ? 0 : v > 1 ? 1 : v;
  const u2 = u * u, v2 = v * v, p = 1 - u, r = 1 - v, a0 = p * p * p / 6, a3 = u2 * u / 6, a1 = 2 / 3 - u2 + u2 * u * .5, a2 = 1 - a0 - a1 - a3, b0 = r * r * r / 6, b3 = v2 * v / 6, b1 = 2 / 3 - v2 + v2 * v * .5, b2 = 1 - b0 - b1 - b3;
  const e0 = -.5 * p * p, e3 = .5 * u2, e1 = -2 * u + 1.5 * u2, e2 = -e0 - e1 - e3, q = d.q; let k = (j - 1) * n + i - 1;
  const A0 = q[k], A1 = q[k + 1], A2 = q[k + 2], A3 = q[k + 3]; k += n; const B0 = q[k], B1 = q[k + 1], B2 = q[k + 2], B3 = q[k + 3]; k += n; const C0 = q[k], C1 = q[k + 1], C2 = q[k + 2], C3 = q[k + 3]; k += n; const D0 = q[k], D1 = q[k + 1], D2 = q[k + 2], D3 = q[k + 3];
  const h0 = a0 * A0 + a1 * A1 + a2 * A2 + a3 * A3, h1 = a0 * B0 + a1 * B1 + a2 * B2 + a3 * B3, h2 = a0 * C0 + a1 * C1 + a2 * C2 + a3 * C3, h3 = a0 * D0 + a1 * D1 + a2 * D2 + a3 * D3, s = d.step * c;
  SX = s * (b0 * (e0 * A0 + e1 * A1 + e2 * A2 + e3 * A3) + b1 * (e0 * B0 + e1 * B1 + e2 * B2 + e3 * B3) + b2 * (e0 * C0 + e1 * C1 + e2 * C2 + e3 * C3) + b3 * (e0 * D0 + e1 * D1 + e2 * D2 + e3 * D3));
  SZ = s * (h0 * -.5 * r * r + h1 * (1.5 * v2 - 2 * v) + h2 * (.5 + v - 1.5 * v2) + h3 * .5 * v2);
  return d.base + d.step * (b0 * h0 + b1 * h1 + b2 * h2 + b3 * h3);
}
function hash(i, j) { let h = Math.imul(i, 0x9E3779B1) ^ Math.imul(j, 0x85EBCA77); h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D); return h ^ h >>> 13; }
function noise(x, z) { // gradient noise, about -0.8 .. 0.8
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1), K = 1 / 32768;
  const fu = u * u * u * (u * (u * 6 - 15) + 10), fv = v * v * v * (v * (v * 6 - 15) + 10);
  const A = ((a & 65535) * K - 1) * u + ((a >>> 16) * K - 1) * v, B = ((b & 65535) * K - 1) * (u - 1) + ((b >>> 16) * K - 1) * v, C = ((c & 65535) * K - 1) * u + ((c >>> 16) * K - 1) * (v - 1), D = ((d & 65535) * K - 1) * (u - 1) + ((d >>> 16) * K - 1) * (v - 1);
  const p = A + (B - A) * fu; return p + (C + (D - C) * fu - p) * fv;
}
const ss = (a, b, v) => { let u = (v - a) / (b - a); u = u < 0 ? 0 : u > 1 ? 1 : u; return u * u * (3 - 2 * u); };
const wave = p => { const u = (p - Math.floor(p)) * 2 - 1; return 4 * u * (1 - Math.abs(u)); };
function small(x, z, slope, y) { // bumps everywhere; broken rock and ledges (tilted layers of stone) where it is steep
  let h = .22 * noise(x * .19, z * .19) + .09 * noise(x * .53, z * .53); const k = ss(.62, 1.15, slope);
  if (k > 0) h += k * (2.6 * (.24 - Math.abs(noise(x * .083, z * .083))) + 1.3 * (.24 - Math.abs(noise(x * .21 + 7.3, z * .21))) + .5 * (.24 - Math.abs(noise(x * .61, z * .61 + 3.1))));
  if (k > 0) { const q = y + .16 * x + .07 * z, w = noise(x * .021, z * .021); h += k * (.5 * wave(q * .192 + 1.5 * w) + .15 * wave(q * .526 + 3 * w)); }
  return h;
}
export function landHeight(x, z) {
  const ax = Math.abs(x - CX), az = Math.abs(z - CZ), r = ax > az ? ax : az;
  if (r < FADE[0][1]) { const w = r <= FADE[0][0] ? 1 : 1 - ss(FADE[0][0], FADE[0][1], r); let h = cubic(DATA[0], x, z); h += w * small(x, z, Math.sqrt(SX * SX + SZ * SZ), h); return w === 1 ? h : w * h + (1 - w) * cubic(DATA[1], x, z); }
  if (r < FADE[1][1]) { const w = 1 - ss(FADE[1][0], FADE[1][1], r), h = cubic(DATA[1], x, z); return w === 1 ? h : w * h + (1 - w) * cubic(DATA[2], x, z); }
  return cubic(DATA[2], x, z);
}
export function landSlope(x, z) {
  const r = Math.max(Math.abs(x - CX), Math.abs(z - CZ)); cubic(DATA[r < 1920 ? 0 : r < 5750 ? 1 : 2], x, z); return Math.sqrt(SX * SX + SZ * SZ);
}
export function landNormal(x, z, out = {}, e = .3) { const a = (landHeight(x - e, z) - landHeight(x + e, z)) / (2 * e), b = (landHeight(x, z - e) - landHeight(x, z + e)) / (2 * e), l = 1 / Math.sqrt(a * a + b * b + 1); out.x = a * l; out.y = l; out.z = b * l; return out; }

const F = v => { const s = String(v); return /[.e]/.test(s) ? s : s + '.0'; };
/** vec4 landAt(vec2 xz): height, slope in x and z of the large shape, weight of the near map; landSmall(): x height, yz slope of the small bumps. */
export const LAND_GLSL = /* glsl */`
uniform highp usampler2D uLand0, uLand1, uLand2; uniform vec3 uLandBase;
vec3 landCubic(highp usampler2D m, vec2 xz, float cell, float stp, float base) {
  int n = textureSize(m, 0).x; vec2 f = (xz - vec2(${F(CX)}, ${F(CZ)})) / cell + float(n / 2); ivec2 i = clamp(ivec2(floor(f)), 1, n - 3); vec2 t = clamp(f - vec2(i), 0.0, 1.0), s = 1.0 - t, t2 = t * t;
  vec2 w0 = s * s * s / 6.0, w3 = t2 * t / 6.0, w1 = 2.0 / 3.0 - t2 + t2 * t * .5, w2 = 1.0 - w0 - w1 - w3, d0 = -.5 * s * s, d3 = .5 * t2, d1 = 1.5 * t2 - 2.0 * t, d2 = -d0 - d1 - d3;
  vec4 a = vec4(w0.x, w1.x, w2.x, w3.x), d = vec4(d0.x, d1.x, d2.x, d3.x), h, g;
  for (int j = 0; j < 4; j++) { ivec2 p = i + ivec2(-1, j - 1);
    vec4 q = vec4(uvec4(texelFetch(m, p, 0).r, texelFetch(m, p + ivec2(1, 0), 0).r, texelFetch(m, p + ivec2(2, 0), 0).r, texelFetch(m, p + ivec2(3, 0), 0).r)); h[j] = dot(q, a); g[j] = dot(q, d); }
  vec4 b = vec4(w0.y, w1.y, w2.y, w3.y);
  return vec3(base + stp * dot(h, b), stp / cell * dot(g, b), stp / cell * dot(h, vec4(d0.y, d1.y, d2.y, d3.y)));
}
vec2 landHash(ivec2 p) { uint h = uint(p.x) * 0x9E3779B1u ^ uint(p.y) * 0x85EBCA77u; h = (h ^ h >> 15) * 0x2C1B3C6Du; h ^= h >> 13; return vec2(h & 65535u, h >> 16) / 32768.0 - 1.0; }
vec3 landNoise(vec2 p) { // value and slope
  ivec2 i = ivec2(floor(p)); vec2 f = p - vec2(i), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
  vec2 a = landHash(i), b = landHash(i + ivec2(1, 0)), c = landHash(i + ivec2(0, 1)), d = landHash(i + ivec2(1, 1));
  float A = dot(a, f), B = dot(b, f - vec2(1, 0)), C = dot(c, f - vec2(0, 1)), D = dot(d, f - 1.0);
  return vec3(mix(mix(A, B, u.x), mix(C, D, u.x), u.y), mix(mix(a, b, u.x), mix(c, d, u.x), u.y) + du * vec2(mix(B - A, D - C, u.y), mix(C - A, D - B, u.x)));
}
vec3 landRidge(vec2 p) { vec3 n = landNoise(p); return n.x < 0.0 ? vec3(.24 + n.x, n.yz) : vec3(.24 - n.x, -n.yz); }
vec2 landWave(float p) { float u = fract(p) * 2.0 - 1.0; return vec2(4.0 * u * (1.0 - abs(u)), 8.0 * (1.0 - 2.0 * abs(u))); } // value and slope
vec3 landLedges(vec2 p, vec3 big, float fine) { // big: height and slope of the large shape
  float q = big.x + dot(p, vec2(.16, .07)); vec3 w = landNoise(p * .021); vec2 g = big.yz + vec2(.16, .07), a = landWave(q * .192 + 1.5 * w.x), b = landWave(q * .526 + 3.0 * w.x) * fine;
  return vec3(.5 * a.x + .15 * b.x, .5 * a.y * (g * .192 + .0315 * w.yz) + .15 * b.y * (g * .526 + .063 * w.yz));
}
vec3 landSmall(vec2 p, vec3 big) {
  float slope = length(big.yz);
  vec3 h = landNoise(p * .19) * vec3(.22, .0418, .0418) + landNoise(p * .53) * vec3(.09, .0477, .0477); float k = smoothstep(.62, 1.15, slope);
  if (k > 0.0) h += k * (landRidge(p * .083) * vec3(2.6, .2158, .2158) + landRidge(p * .21 + vec2(7.3, 0)) * vec3(1.3, .273, .273) + landRidge(p * .61 + vec2(0, 3.1)) * vec3(.5, .305, .305) + landLedges(p, big, 1.0));
  return h;
}
vec4 landAt(vec2 xz, out vec3 bumps) {
  vec2 e = abs(xz - vec2(${F(CX)}, ${F(CZ)})); float r = max(e.x, e.y); bumps = vec3(0);
  if (r < ${F(FADE[0][1])}) { float w = 1.0 - smoothstep(${F(FADE[0][0])}, ${F(FADE[0][1])}, r); vec3 h = landCubic(uLand0, xz, ${F(MAPS[0].cell)}, ${F(MAPS[0].step)}, uLandBase.x); bumps = w * landSmall(xz, h);
    if (w < 1.0) h = mix(landCubic(uLand1, xz, ${F(MAPS[1].cell)}, ${F(MAPS[1].step)}, uLandBase.y), h, w); return vec4(h.x + bumps.x, h.yz, w); }
  if (r < ${F(FADE[1][1])}) { float w = 1.0 - smoothstep(${F(FADE[1][0])}, ${F(FADE[1][1])}, r); vec3 h = landCubic(uLand1, xz, ${F(MAPS[1].cell)}, ${F(MAPS[1].step)}, uLandBase.y);
    if (w < 1.0) h = mix(landCubic(uLand2, xz, ${F(MAPS[2].cell)}, ${F(MAPS[2].step)}, uLandBase.z), h, w); return vec4(h, 0.0); }
  return vec4(landCubic(uLand2, xz, ${F(MAPS[2].cell)}, ${F(MAPS[2].step)}, uLandBase.z), 0.0);
}`;
