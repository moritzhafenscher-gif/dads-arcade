// The final picture: everything is drawn into half floats with real light values, then
// half depth -> ambient shadow (half size) -> valley mist with sun rays (half size) -> put together -> TAA (also enlarges) -> bloom -> film.
// const post = createPost({ renderer, scene, camera, quality });  per picture: env.follow(player, camera); post.render(dt)
// post.uniforms.damage.value, post.uniforms.fade.value: 0..1.   post.cut(): forget the past after a jump of the camera.
// Things that move: figures with bones (and whatever hangs on their bones) get true motion vectors by themselves; for other
// rigid fast things call post.track(mesh) or set mesh.userData.velocity = true. All else is followed by the camera's motion alone.
import * as THREE from 'three';
import { HAZE, HAZE_GLSL, SKY_GLSL, SUN_SHADOW_GLSL, SUN_UNIFORMS, SUN_COLOR, SUN_INTENSITY, EXPOSURE, ENV } from './env.js';
import { rng } from './route.js';

// size = drawn pixels per side against the TAA picture, out = TAA picture against the canvas. Steps for ambient shadow (ao) and mist, 0 = off.
// cost = estimated work of a picture against the best (pixels x texture reads + shadow maps), NOT measured milliseconds.
export const QUALITY = [
  { size: 0.62, out: 1.00, taa: 0, ao: 0, mist: 0, shadow: 1024, rate: [1, 4, 8], bloom: 0, cost: 0.21 },
  { size: 0.75, out: 0.80, taa: 1, ao: 0, mist: 0, shadow: 1024, rate: [1, 4, 8], bloom: 0, cost: 0.31 },
  { size: 0.75, out: 0.85, taa: 1, ao: 6, mist: 0, shadow: 1024, rate: [1, 3, 8], bloom: 1, cost: 0.42 },
  { size: 0.70, out: 0.90, taa: 1, ao: 6, mist: 10, shadow: 1024, rate: [1, 3, 6], bloom: 1, cost: 0.47 },
  { size: 0.67, out: 0.95, taa: 1, ao: 8, mist: 14, shadow: 1536, rate: [1, 3, 6], bloom: 1, cost: 0.52 },
  { size: 0.62, out: 1.00, taa: 1, ao: 8, mist: 16, shadow: 1536, rate: [1, 2, 4], bloom: 1, cost: 0.55 },
  { size: 0.67, out: 1.00, taa: 1, ao: 8, mist: 20, shadow: 1536, rate: [1, 2, 4], bloom: 1, cost: 0.59 },
  { size: 0.70, out: 1.00, taa: 1, ao: 10, mist: 24, shadow: 2048, rate: [1, 2, 4], bloom: 1, cost: 0.66 },
  { size: 0.77, out: 1.00, taa: 1, ao: 12, mist: 28, shadow: 2048, rate: [1, 2, 4], bloom: 1, cost: 0.73 },
  { size: 0.84, out: 1.00, taa: 1, ao: 14, mist: 34, shadow: 2048, rate: [1, 2, 4], bloom: 1, cost: 0.82 },
  { size: 0.92, out: 1.00, taa: 1, ao: 14, mist: 34, shadow: 2048, rate: [1, 2, 4], bloom: 1, cost: 0.90 },
  { size: 1.00, out: 1.00, taa: 1, ao: 14, mist: 34, shadow: 2048, rate: [1, 2, 4], bloom: 1, cost: 1.00 },
];

const V = 'varying vec2 uv0; void main() { uv0 = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const COMMON = /* glsl */`precision highp float; precision highp int; varying vec2 uv0;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;
const LINZ = /* glsl */`uniform vec2 nearFar; float linZ(float d) { return nearFar.x * nearFar.y / (nearFar.y - d * (nearFar.y - nearFar.x)); }\n`;
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

export function createPost({ renderer, scene, camera, quality = 11 }) {
  const half = THREE.HalfFloatType, tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(tri), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad.frustumCulled = false; quad.matrixAutoUpdate = false;
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: half, depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, ...o });
  const pass = (uniforms, frag) => new THREE.ShaderMaterial({ uniforms, vertexShader: V, fragmentShader: COMMON + frag, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending });
  const run = (m, target) => { quad.material = m; renderer.setRenderTarget(target); renderer.render(quad, flat); };

  // small tiling noise for drifting mist
  const noise = (() => {
    const n = 64, d = new Uint8Array(n * n), r = rng(77), layers = [4, 8, 16].map(k => ({ k, g: Float32Array.from({ length: k * k }, r) }));
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0, a = 0.57; for (const { k, g } of layers) { const u = x * k / n, w = y * k / n, i = u | 0, j = w | 0, s = t => t * t * (3 - 2 * t), p = s(u - i), q = s(w - j), G = (a, b) => g[(b % k) * k + a % k]; v += a * ((G(i, j) * (1 - p) + G(i + 1, j) * p) * (1 - q) + (G(i, j + 1) * (1 - p) + G(i + 1, j + 1) * p) * q); a *= 0.5; } d[y * n + x] = v * 255; }
    const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  })();

  const U = { // shared by the passes
    color: { value: null }, depth: { value: null }, halfZ: { value: null }, ao: { value: null }, mist: { value: null }, clear: { value: 0 }, vel: { value: null }, history: { value: null }, current: { value: null }, bloom: { value: null }, noise: { value: noise },
    nearFar: { value: new THREE.Vector2() }, size: { value: new THREE.Vector2() }, halfSize: { value: new THREE.Vector2() }, outSize: { value: new THREE.Vector2() }, jitter: { value: new THREE.Vector2() }, ray: { value: new THREE.Vector4() },
    camWorld: { value: new THREE.Matrix4() }, camPos: { value: new THREE.Vector3() }, back: { value: new THREE.Matrix4() }, frame: { value: 0 }, time: { value: 0 }, aoSteps: { value: 14 }, mistSteps: { value: 34 }, keep: { value: 0 }, step: { value: new THREE.Vector2() },
    grade: { value: new THREE.Vector4(1, 1, 1, 1) }, contrast: { value: 0 }, exposure: { value: EXPOSURE }, damage: { value: 0 }, fade: { value: 0 }, sharpen: { value: 0.5 }, bloomOn: { value: 1 }, grain: { value: 1 }, edgeAA: { value: 0 }, aoOn: { value: 1 }, mistOn: { value: 1 },
  };
  const pick = (...k) => Object.fromEntries(k.map(n => [n, U[n]]));

  // depth at half size in metres; near and far take turns, so that both sides of an edge survive
  const mHalf = pass(pick('depth', 'nearFar'), LINZ + /* glsl */`uniform highp sampler2D depth; void main() { ivec2 p = ivec2(gl_FragCoord.xy), q = p * 2, m = textureSize(depth, 0) - 1;
    vec4 d = vec4(texelFetch(depth, min(q, m), 0).r, texelFetch(depth, min(q + ivec2(1, 0), m), 0).r, texelFetch(depth, min(q + ivec2(0, 1), m), 0).r, texelFetch(depth, min(q + 1, m), 0).r);
    float a = min(min(d.x, d.y), min(d.z, d.w)), b = max(max(d.x, d.y), max(d.z, d.w)); gl_FragColor = vec4(linZ(((p.x + p.y) & 1) == 0 ? a : b), 0.0, 0.0, 1.0); }`);

  const VIEW = /* glsl */`uniform highp sampler2D halfZ; uniform vec4 ray; // ray = half size of the view at 1 m, shift of the jitter
    vec3 viewPos(vec2 uv, float z) { return vec3(((uv * 2.0 - 1.0) * ray.xy + ray.zw) * z, -z); }\n`;
  // ambient shadow: how much of the half sphere over a point is closed by things nearby
  const mAO = pass(pick('halfZ', 'halfSize', 'ray', 'aoSteps', 'frame'), VIEW + /* glsl */`uniform vec2 halfSize; uniform int aoSteps; uniform float frame;
    void main() { ivec2 p = ivec2(gl_FragCoord.xy), m = ivec2(halfSize) - 1; float z = texelFetch(halfZ, p, 0).r; if (z > 400.0) { gl_FragColor = vec4(1.0, z, 0.0, 1.0); return; }
      float l = texelFetch(halfZ, clamp(p - ivec2(1, 0), ivec2(0), m), 0).r, r = texelFetch(halfZ, clamp(p + ivec2(1, 0), ivec2(0), m), 0).r, d = texelFetch(halfZ, clamp(p - ivec2(0, 1), ivec2(0), m), 0).r, u = texelFetch(halfZ, clamp(p + ivec2(0, 1), ivec2(0), m), 0).r;
      vec2 px = 1.0 / halfSize; vec3 P = viewPos(uv0, z);
      vec3 dx = abs(l - z) < abs(r - z) ? P - viewPos(uv0 - vec2(px.x, 0.0), l) : viewPos(uv0 + vec2(px.x, 0.0), r) - P, dy = abs(d - z) < abs(u - z) ? P - viewPos(uv0 - vec2(0.0, px.y), d) : viewPos(uv0 + vec2(0.0, px.y), u) - P;
      vec3 n = normalize(cross(dx, dy)); float R = 0.55 + z * 0.018; vec2 rs = min(R / (z * ray.xy) * 0.5, vec2(0.16)); // R metres on the picture
      ivec2 k = p & 3; int o = ((k.x ^ k.y) & 1) * 8 + (k.y & 1) * 4 + (((k.x ^ k.y) >> 1) & 1) * 2 + (k.y >> 1); // 16 different turns in every 4 x 4 pixels, which the next pass averages
      float a = 6.2831853 * fract((float(o) + 0.5) / 16.0 + frame * 0.6180340), s = 0.0, off = fract((float((o * 7) & 15) + 0.5) / 16.0 + frame * 0.7548777);
      for (int i = 0; i < aoSteps; i++) { float f = (float(i) + off) / float(aoSteps), t = a + float(i) * 2.3999632; vec2 q = uv0 + vec2(cos(t), sin(t)) * rs * (0.04 + 0.96 * f);
        if (any(greaterThan(abs(q - 0.5), vec2(0.5)))) continue; ivec2 iq = ivec2(q * halfSize); vec2 qc = (vec2(iq) + 0.5) * px;
        vec3 v = viewPos(qc, texelFetch(halfZ, iq, 0).r) - P; float vv = dot(v, v); s += max(dot(v, n) - 0.004 * z - 0.006, 0.0) / (sqrt(vv) + 0.02) * smoothstep(R * R * 1.6, R * R * 0.3, vv); }
      float ao = 1.0 - 2.5 * s / float(aoSteps); gl_FragColor = vec4(clamp(ao, 0.0, 1.0), z, 0.0, 1.0); }`);

  // mist in the valleys. hazeApply in the materials holds the even, thin air. This adds the banks that lie on the ground, lit by the sun
  // where the shadow maps let it through, and takes the sun's share out of the even air where it is in shade: rays.
  const mMist = pass({ ...pick('halfZ', 'halfSize', 'ray', 'mistSteps', 'frame', 'camWorld', 'camPos', 'time', 'noise', 'clear'), ...SUN_UNIFORMS }, HAZE_GLSL + SKY_GLSL + SUN_SHADOW_GLSL + VIEW + /* glsl */`
    uniform vec2 halfSize; uniform int mistSteps; uniform float frame, time; uniform mat4 camWorld; uniform vec3 camPos; uniform sampler2D noise; uniform float clear;
    float bank(vec3 p) { // the fog lies in the low ground and thins out upwards
      vec2 uv = (p.xz - landRect.xy) * landRect.z; float G = landRect.z > 0.0 ? max(textureLod(landShade, uv, 0.0).g, -86.0) : -40.0;
      float low = smoothstep(4.0, -46.0, G), a = max(p.y - G, 0.0), damp = 0.0016 * exp(-a / 12.0); if (low <= 0.0) return damp; // a breath of morning damp over all ground: rays between trees and towers
      float n = textureLod(noise, p.xz * 0.0045 + vec2(time * 0.0011, time * 0.0007), 0.0).r + 0.5 * textureLod(noise, p.xz * 0.017 - vec2(time * 0.0031, -p.y * 0.006), 0.0).r;
      return damp + 0.018 * low * exp(-a / (4.0 + 15.0 * n * low)) * smoothstep(0.50, 1.10, n);
    }
    void main() { float z = texelFetch(halfZ, ivec2(gl_FragCoord.xy), 0).r; vec3 v = viewPos(uv0, 1.0); float k = length(v), D = min(z * k, 620.0); vec3 dir = mat3(camWorld) * v / k;
      float m = dot(dir, SUN_TO), g = fract(ign(gl_FragCoord.xy) + frame * 0.6180340), ph = 0.0796 * (0.55 * (1.0 - 0.49) / pow(1.49 - 1.4 * m, 1.5) + 0.45); // forward lobe and an even part (light scattered twice)
      vec3 sun = ${`vec3(${SUN_COLOR.toArray().map(c => (c * SUN_INTENSITY).toFixed(3))})`} * hazeDim * ph, sky = hazeDim * skyIrradiance(vec3(0.0, 1.0, 0.0)) * 0.17, hs0 = hazeSun(dir), hs = mix(vec3(lum(hs0)), hs0, 0.35), L = vec3(0.0); float T = 1.0, B = 0.0, t0 = 0.0;
      for (int i = 0; i < mistSteps; i++) { float u = (float(i) + 1.0) / float(mistSteps), t1 = D * u * (0.25 + 0.75 * u), dt = t1 - t0; vec3 p = camPos + dir * (t0 + dt * g); t0 = t1;
        float s = sunShadowFast(p), b = bank(p) * smoothstep(clear, clear * 3.0 + 0.01, t0 - dt + dt * g), air = ${HAZE.density.toFixed(5)} + ${HAZE.valley.toFixed(5)} * min(exp(-(p.y - (${HAZE.valleyTop.toFixed(1)})) / ${HAZE.falloff.toFixed(1)}), 3.0);
        float q = exp(-b * dt); L += T * (1.0 - q) * (sun * s + sky); T *= q; L -= hs * (1.0 - s) * air * dt * exp(-B) * T; B += air * dt; }
      gl_FragColor = vec4(L, T); }`);

  // smooth away the patterns of the noise, but not over edges
  const mBlurAO = pass(pick('ao', 'halfSize'), /* glsl */`uniform sampler2D ao; uniform vec2 halfSize; void main() { ivec2 p = ivec2(gl_FragCoord.xy), m = ivec2(halfSize) - 1; float z = texelFetch(ao, p, 0).g, W = 1e-4, s = W;
    for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) { vec2 t = texelFetch(ao, clamp(p + ivec2(x, y), ivec2(0), m), 0).rg; float w = max(0.0, 1.0 - abs(t.g - z) / (0.05 * z + 0.05)); s += t.r * w; W += w; } gl_FragColor = vec4(s / W); }`);
  const mBlurMist = pass(pick('mist', 'halfZ', 'halfSize'), /* glsl */`uniform sampler2D mist; uniform highp sampler2D halfZ; uniform vec2 halfSize; void main() { ivec2 p = ivec2(gl_FragCoord.xy), m = ivec2(halfSize) - 1; float z = texelFetch(halfZ, p, 0).r, W = 0.0; vec4 s = vec4(0.0);
    for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { ivec2 q = clamp(p + ivec2(x, y), ivec2(0), m); float w = exp(-abs(texelFetch(halfZ, q, 0).r - z) / (0.05 * z + 0.02)) * (x == 0 ? 1.5 : 1.0) * (y == 0 ? 1.5 : 1.0); s += texelFetch(mist, q, 0) * w; W += w; } gl_FragColor = s / W; }`);

  // everything together at the size of the drawing; alpha = distance in metres for the next pass
  const mMix = pass(pick('color', 'depth', 'halfZ', 'ao', 'mist', 'nearFar', 'halfSize', 'aoOn', 'mistOn'), LINZ + /* glsl */`uniform sampler2D color, ao, mist; uniform highp sampler2D depth, halfZ; uniform vec2 halfSize; uniform float aoOn, mistOn;
    void main() { ivec2 p = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(color, p, 0); float z = linZ(texelFetch(depth, p, 0).r);
      if (aoOn + mistOn > 0.0) { vec2 q = uv0 * halfSize - 0.5, f = fract(q); ivec2 b = ivec2(floor(q)), m = ivec2(halfSize) - 1; float A = 0.0, W = 0.0; vec4 M = vec4(0.0); // the half size passes, enlarged along the edges
        for (int i = 0; i < 4; i++) { ivec2 o = ivec2(i & 1, i >> 1), t = clamp(b + o, ivec2(0), m); float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) + 0.001; w *= 1.0 / (0.004 * z + 0.01 + abs(texelFetch(halfZ, t, 0).r - z)); if (aoOn > 0.0) A += w * texelFetch(ao, t, 0).r; if (mistOn > 0.0) M += w * texelFetch(mist, t, 0); W += w; }
        if (aoOn > 0.0) { A = A / W; vec3 a3 = mix(vec3(0.24, 0.22, 0.21), vec3(1.0), A * A * (1.6 - 0.6 * A)); c.rgb *= mix(a3, vec3(1.0), clamp(c.a, 0.0, 1.0)); } // light bounces in corners: never black, a little warm
        if (mistOn > 0.0) { M /= W; c.rgb = c.rgb * M.a + M.rgb; } }
      c.rgb = clamp(c.rgb, 0.0, 60.0); if (!(c.r + c.g + c.b >= 0.0)) c.rgb = vec3(0.0); gl_FragColor = vec4(c.rgb, min(z, 60000.0)); }`);

  // TAA: lay the pictures over each other. Works at the size of the output, so it also enlarges.
  const mTAA = pass(pick('current', 'history', 'vel', 'size', 'outSize', 'jitter', 'back', 'nearFar', 'keep'), /* glsl */`uniform highp sampler2D current, history, vel; uniform vec2 size, outSize, jitter, nearFar; uniform mat4 back; uniform float keep;
    vec3 enc(vec3 c) { c /= 1.0 + lum(c); return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
    vec3 dec(vec3 c) { vec3 r = vec3(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); return max(r, 0.0) / max(1.0 - lum(max(r, 0.0)), 0.004); }
    vec3 old(vec2 uv) { vec2 p = uv * outSize, c = floor(p - 0.5) + 0.5, f = p - c, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w = w1 + w2; // Catmull-Rom, 5 looks: stays sharp
      vec2 a = (c - 1.0) / outSize, b = (c + w2 / w) / outSize, d = (c + 2.0) / outSize; float k0 = w.x * w0.y, k1 = w0.x * w.y, k2 = w.x * w.y, k3 = w3.x * w.y, k4 = w.x * w3.y;
      vec3 s = texture(history, vec2(b.x, a.y)).rgb * k0 + texture(history, vec2(a.x, b.y)).rgb * k1 + texture(history, b).rgb * k2 + texture(history, vec2(d.x, b.y)).rgb * k3 + texture(history, vec2(b.x, d.y)).rgb * k4; return max(s / (k0 + k1 + k2 + k3 + k4), 0.0); }
    void main() { vec2 p = uv0 * size + jitter; ivec2 c = ivec2(floor(p)), m = ivec2(size) - 1, near = c; float zn = 1e9, W = 0.0, zc = texelFetch(current, clamp(c, ivec2(0), m), 0).a, top = 0.0; vec3 s = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0), lo = vec3(1e9), hi = vec3(-1e9);
      float sharp = 2.0 * min(1.6, outSize.x / size.x * outSize.x / size.x);
      for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { ivec2 q = clamp(c + ivec2(x, y), ivec2(0), m); vec4 t = texelFetch(current, q, 0); vec3 e = enc(t.rgb); vec2 d = vec2(c + ivec2(x, y)) + 0.5 - p; float w = exp(-dot(d, d) * sharp); s += e * w; W += w; top = max(top, w); m1 += e; m2 += e * e; lo = min(lo, e); hi = max(hi, e); if (t.a < zn) { zn = t.a; near = q; } }
      s /= W; m1 /= 9.0; vec3 dev = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
      // where was this point in the last picture? The nearest neighbour decides, so that edges move with the thing in front
      vec2 un = (vec2(near) + 0.5 - jitter) / size, was; vec4 v = texelFetch(vel, near, 0); float zOld = zn; bool moving = v.b > 0.5;
      float dn = (nearFar.y - nearFar.x * nearFar.y / min(zn, nearFar.y)) / (nearFar.y - nearFar.x); vec4 h = back * vec4(un * 2.0 - 1.0, dn * 2.0 - 1.0, 1.0); if (moving) was = v.rg; else { was = h.xy / h.w * 0.5 + 0.5 - un; zOld = h.w; }
      vec2 uv = uv0 + was; float speed = length(was * outSize);
      if (keep < 0.5 || any(greaterThan(abs(uv - 0.5), vec2(0.5)))) { gl_FragColor = vec4(dec(s), zc); return; }
      vec3 o = enc(old(uv)); float oz = texture(history, uv).a;
      float g = mix(1.5, 1.0, clamp(speed * 0.25, 0.0, 1.0)); vec3 bl = max(lo, m1 - g * dev), bh = min(hi, m1 + g * dev), cc = 0.5 * (bl + bh), he = 0.5 * (bh - bl) + 0.0008, dd = o - cc, ab = abs(dd / he); float far = max(ab.x, max(ab.y, ab.z)); if (far > 1.0) o = cc + dd / far; // the past must look like something that is there now
      float a = mix(0.055, 0.13, clamp(speed * 0.06, 0.0, 1.0)) * mix(0.45, 1.0, top); a = max(max(a, 1.0 / (keep + 1.0)), 0.30 * smoothstep(2.0, 9.0, far)); // things that changed fast: trust the new picture more
      if (!moving && oz < zOld * 0.93 - 0.15 && speed > 0.3) a = 1.0; // something stood in front of it a moment ago: no smear behind figures and blades
      gl_FragColor = vec4(dec(mix(o, s, a)), zc); }`);

  const mDown0 = pass(pick('current', 'step'), /* glsl */`uniform sampler2D current; uniform vec2 step; vec3 g(vec2 o) { vec3 c = texture(current, uv0 + o * step).rgb; float l = max(c.r, max(c.g, c.b)), k = max(l - 2.6, 0.0); c *= k * k / (k + 1.5) / max(l, 1e-3); return c / (1.0 + lum(c) * 0.25); } void main() { gl_FragColor = vec4((g(vec2(-1.0, -1.0)) + g(vec2(1.0, -1.0)) + g(vec2(-1.0, 1.0)) + g(vec2(1.0, 1.0))) * 0.25, 1.0); }`);
  const mDown = pass(pick('current', 'step'), /* glsl */`uniform sampler2D current; uniform vec2 step; void main() { vec3 c = texture(current, uv0).rgb * 0.4; for (int i = 0; i < 4; i++) c += 0.15 * texture(current, uv0 + vec2(i & 1, i >> 1) * 2.4 * step - 1.2 * step).rgb; gl_FragColor = vec4(c, 1.0); }`);
  const mUp = pass(pick('current', 'step'), /* glsl */`uniform sampler2D current; uniform vec2 step; void main() { vec3 c = vec3(0.0); for (int i = 0; i < 4; i++) c += 0.25 * texture(current, uv0 + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * step).rgb; gl_FragColor = vec4(c * 0.72, 1.0); }`); mUp.blending = THREE.CustomBlending; mUp.blendSrc = mUp.blendDst = THREE.OneFactor; mUp.transparent = true;

  // film: sharpening with a limit, bloom, AgX, damage, grain, sRGB
  const mFilm = pass({ ...pick('current', 'bloom', 'outSize', 'sharpen', 'bloomOn', 'grain', 'frame', 'damage', 'fade', 'edgeAA', 'grade', 'contrast'), toneMappingExposure: U.exposure }, THREE.ShaderChunk.tonemapping_pars_fragment.replace(/#ifndef saturate[\s\S]*?#endif/, '') .replace(/^/, '#define saturate(a) clamp(a, 0.0, 1.0)\n') + /* glsl */`
    uniform sampler2D current, bloom; uniform vec2 outSize; uniform vec4 grade; uniform float sharpen, bloomOn, grain, frame, damage, fade, edgeAA, contrast;
    vec3 T(vec2 o) { vec3 c = texture(current, uv0 + o / outSize).rgb; return c / (1.0 + max(c.r, max(c.g, c.b))); }
    float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main() { vec3 c = T(vec2(0.0)), n = T(vec2(0.0, 1.0)), s = T(vec2(0.0, -1.0)), e = T(vec2(1.0, 0.0)), w = T(vec2(-1.0, 0.0));
      if (edgeAA > 0.5) { // without TAA: look along the edge and mix
        float ln = lum(n), ls = lum(s), le = lum(e), lw = lum(w), lc = lum(c), lo = min(lc, min(min(ln, ls), min(le, lw))), hi = max(lc, max(max(ln, ls), max(le, lw)));
        if (hi - lo > max(0.02, hi * 0.12)) { vec2 d = vec2(ln - ls, le - lw); d = vec2(-d.x, d.y).xy; d = d / (max(abs(d.x), abs(d.y)) + 1e-4); vec3 a = 0.5 * (T(d * 0.5) + T(-d * 0.5)), b = 0.5 * a + 0.25 * (T(d * 1.6) + T(-d * 1.6)); float lb = lum(b); c = lb < lo || lb > hi ? a : b; }
      } else { vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w))), k = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-3), 0.0, 1.0)) * -0.19 * sharpen; float q = min(k.r, min(k.g, k.b)); c = clamp((c + (n + s + e + w) * q) / (1.0 + 4.0 * q), lo * 0.92, hi * 1.05); } // never far past what is around it
      c /= max(1.0 - max(c.r, max(c.g, c.b)), 0.008); if (bloomOn > 0.5) c += texture(bloom, uv0).rgb * 0.16;
      c = mix(vec3(lum(c)), c, grade.w) * grade.rgb; c = AgXToneMapping(c); vec2 q = uv0 - 0.5; float edge = dot(q * vec2(1.05, 1.0), q); c *= 1.0 - 0.22 * edge;
      c = mix(c, vec3(lum(c)) * vec3(1.0, 0.95, 0.93), damage * 0.5); c *= 1.0 - damage * smoothstep(0.04, 0.42, edge) * 0.85;
      if (contrast > 0.0) { vec3 k = pow(clamp(c, 0.0, 1.0), vec3(0.4545)); k = mix(k, k * k * (3.0 - 2.0 * k), contrast); c = pow(k, vec3(2.2)); } // deeper shade, clearer light
      float g = hash(gl_FragCoord.xy + fract(frame * 0.6180340) * 517.0) + hash(gl_FragCoord.yx + fract(frame * 0.7548777) * 911.0) - 1.0, l = lum(c);
      c = mix(c * 12.92, 1.055 * pow(max(c, 0.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); c += g * (0.004 + 0.013 * grain * sqrt(l) * (1.0 - 0.7 * l)); gl_FragColor = vec4(c * (1.0 - fade), 1.0); }`);

  // ---- true motion for figures ----
  const VEL_V = /* glsl */`#include <common>\n#include <skinning_pars_vertex>\nuniform float swell; uniform mat4 was, wasView, nowView; uniform highp sampler2D oldBones; varying vec4 a, b;
    #ifdef USE_SKINNING
    mat4 oldBone(float i) { int s = textureSize(oldBones, 0).x, j = int(i) * 4, x = j % s, y = j / s; return mat4(texelFetch(oldBones, ivec2(x, y), 0), texelFetch(oldBones, ivec2(x + 1, y), 0), texelFetch(oldBones, ivec2(x + 2, y), 0), texelFetch(oldBones, ivec2(x + 3, y), 0)); }
    #endif
    void main() { vec3 transformed = position + normal * swell; vec4 o = vec4(transformed, 1.0);
    #ifdef USE_SKINNING
      vec4 v = bindMatrix * o; o = bindMatrixInverse * ((oldBone(skinIndex.x) * skinWeight.x + oldBone(skinIndex.y) * skinWeight.y + oldBone(skinIndex.z) * skinWeight.z + oldBone(skinIndex.w) * skinWeight.w) * v);
    #endif
      #include <skinbase_vertex>\n#include <skinning_vertex>
      vec4 w = modelMatrix * vec4(transformed, 1.0); a = nowView * w; b = wasView * (was * o); gl_Position = projectionMatrix * viewMatrix * w; }`;
  const VEL_F = 'varying vec4 a, b; void main() { gl_FragColor = vec4((b.xy / b.w - a.xy / a.w) * 0.5, 1.0, 1.0); }';
  const velScene = new THREE.Scene(), tracked = new Map(), nowView = new THREE.Matrix4(), wasView = new THREE.Matrix4(); velScene.matrixWorldAutoUpdate = false;
  function track(src) {
    if (tracked.has(src) || src.isInstancedMesh || src.isBatchedMesh || !src.geometry) return;
    const m = new THREE.ShaderMaterial({ vertexShader: VEL_V, fragmentShader: VEL_F, side: THREE.DoubleSide, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4,
      uniforms: { swell: { value: src.userData.swell || 0 }, was: { value: new THREE.Matrix4() }, wasView: { value: wasView }, nowView: { value: nowView }, oldBones: { value: null } } });
    const p = src.isSkinnedMesh ? new THREE.SkinnedMesh(src.geometry, m) : new THREE.Mesh(src.geometry, m); p.frustumCulled = false; p.matrixAutoUpdate = false; p.matrixWorld = src.matrixWorld;
    if (src.isSkinnedMesh) { p.skeleton = src.skeleton; p.bindMatrix = src.bindMatrix; p.bindMatrixInverse = src.bindMatrixInverse; }
    p.userData.first = true; tracked.set(src, p); velScene.add(p);
  }
  function untrack(src) { const p = tracked.get(src); if (!p) return; velScene.remove(p); p.material.uniforms.oldBones.value?.dispose(); p.material.dispose(); tracked.delete(src); }
  const scan = (o, onBone) => { if (o.isInstancedMesh || o.isBatchedMesh) return; if (o.isMesh && (o.isSkinnedMesh || onBone || o.userData.velocity)) track(o); for (const c of o.children) scan(c, onBone || o.isBone); };
  function remember() { // keep this picture's bones and places for the next one
    for (const [src, p] of tracked) { const u = p.material.uniforms; u.was.value.copy(src.matrixWorld); p.userData.first = !p.visible;
      if (p.isSkinnedMesh && p.skeleton.boneTexture) { const now = p.skeleton.boneTexture.image; let t = u.oldBones.value; if (!t || t.image.width !== now.width) { t?.dispose(); t = u.oldBones.value = new THREE.DataTexture(new Float32Array(now.data.length), now.width, now.height, THREE.RGBAFormat, THREE.FloatType); } t.image.data.set(p.skeleton.boneMatrices); t.needsUpdate = true; } }
  }
  function drawVelocity() {
    let any = false;
    for (const [src, p] of tracked) { let o = src, vis = true; while (o.parent) { vis &&= o.visible; o = o.parent; } if (o !== scene) { untrack(src); continue; }
      if (src.isSkinnedMesh) { p.skeleton = src.skeleton; p.bindMatrix = src.bindMatrix; p.bindMatrixInverse = src.bindMatrixInverse; } p.geometry = src.userData.base || src.geometry;
      p.visible = vis && !p.userData.first && (!p.isSkinnedMesh || !!p.material.uniforms.oldBones.value) && camera.position.distanceToSquared(v3.setFromMatrixPosition(src.matrixWorld)) < far2; any ||= p.visible; if (!p.visible) p.userData.first = !vis; }
    renderer.setRenderTarget(T.vel); renderer.setClearColor(0x000000, 0); renderer.clear(true, false, false);
    if (any) { const auto = renderer.autoClear; renderer.autoClear = false; renderer.render(velScene, camera); renderer.autoClear = auto; }
  }

  // ---- sizes ----
  let air = true, far2 = 3600, W = 1, H = 1, T = null, Q = null, q = -1, frame = 0, fresh = true, seen = 0, time = 0; const v3 = new THREE.Vector3(), view = new THREE.Matrix4(), P0 = new THREE.Matrix4(), last = new THREE.Matrix4(), oldClear = new THREE.Color(), chain = [];
  function build() {
    if (T) for (const k in T) { T[k]?.depthTexture?.dispose(); T[k]?.dispose?.(); } chain.length = 0;
    const ow = Math.max(8, Math.round(W * Q.out)), oh = Math.max(8, Math.round(H * Q.out)), w = Math.max(8, Math.round(ow * Q.size)), h = Math.max(8, Math.round(oh * Q.size)), hw = Math.ceil(w / 2), hh = Math.ceil(h / 2);
    const depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    T = { scene: rt(w, h, { depthBuffer: true, depthTexture, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), mix: rt(w, h), vel: Q.taa ? rt(w, h, { depthBuffer: true, depthTexture, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }) : null,
      halfZ: Q.ao || Q.mist ? rt(hw, hh, { type: THREE.FloatType, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }) : null };
    const r8 = { type: THREE.UnsignedByteType, format: THREE.RedFormat }; if (Q.ao) { T.ao0 = rt(hw, hh, { format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); T.ao1 = rt(hw, hh, r8); } if (Q.mist) { T.mist0 = rt(hw, hh); T.mist1 = rt(hw, hh); } if (Q.taa) { T.h0 = rt(ow, oh); T.h1 = rt(ow, oh); }
    if (Q.bloom) for (let i = 0, a = ow, b = oh; i < 5; i++) { a = Math.max(1, a >> 1); b = Math.max(1, b >> 1); chain.push(T['b' + i] = rt(a, b)); }
    U.size.value.set(w, h); U.halfSize.value.set(hw, hh); U.outSize.value.set(Q.taa ? ow : w, Q.taa ? oh : h); U.color.value = T.scene.texture; U.depth.value = depthTexture; U.halfZ.value = T.halfZ?.texture; U.vel.value = T.vel?.texture; fresh = true;
  }
  function setQuality(n) {
    n = Math.max(0, Math.min(QUALITY.length - 1, Math.round(n))); if (n === q) return; q = n; Q = air ? QUALITY[n] : { ...QUALITY[n], ao: 0, mist: 0 };
    U.aoSteps.value = Q.ao; U.mistSteps.value = Q.mist; U.aoOn.value = Q.ao ? 1 : 0; U.mistOn.value = Q.mist ? 1 : 0; U.bloomOn.value = Q.bloom; U.edgeAA.value = Q.taa ? 0 : 1; U.sharpen.value = 0.45 + 0.5 * (1 - Q.size * Q.out);
    SUN_UNIFORMS.sunNoise.value[1] = Q.taa; if (!Q.taa) SUN_UNIFORMS.sunNoise.value[0] = 0; ENV?.setShadowSize(Q.shadow); ENV?.setShadowRate(...Q.rate); if (T) build();
  }
  /** Size of the canvas in CSS pixels. Sets the size of the renderer too, not the camera's aspect. */
  function setSize(w, h, pixelRatio = 1) { renderer.setPixelRatio(pixelRatio); renderer.setSize(w, h, false); const a = Math.floor(w * pixelRatio), b = Math.floor(h * pixelRatio); if (a === W && b === H && T) return; W = a; H = b; build(); }

  function render(dt = 1 / 60) {
    if (!T) { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); W = s.x; H = s.y; build(); }
    const info = renderer.info; info.autoReset = false; info.reset(); time = (time + dt) % 3600; frame = (frame + 1) % 4096; U.frame.value = Q.taa ? frame % 64 : 0; U.time.value = time;
    if (!camera.parent) camera.updateMatrixWorld(); else camera.updateWorldMatrix(true, false);
    const w = T.scene.width, h = T.scene.height, e = camera.projectionMatrix.elements, i = frame % 16 + 1, jx = Q.taa ? halton(i, 2) - 0.5 : 0, jy = Q.taa ? halton(i, 3) - 0.5 : 0;
    view.copy(camera.matrixWorld).invert(); P0.copy(camera.projectionMatrix); wasView.copy(nowView); nowView.multiplyMatrices(P0, view); U.back.value.copy(nowView).invert().premultiply(wasView);
    if (fresh) { scan(scene, false); }  else if (frame % 20 === 0) scan(scene, false);
    U.jitter.value.set(jx, jy); e[8] -= 2 * jx / w; e[9] -= 2 * jy / h; camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert(); // a point of the picture moves by +jitter pixels
    U.nearFar.value.set(camera.near, camera.far); U.ray.value.set(1 / e[0], 1 / e[5], e[8] / e[0], e[9] / e[5]); U.camWorld.value.copy(camera.matrixWorld); U.camPos.value.setFromMatrixPosition(camera.matrixWorld);
    if (Q.taa) SUN_UNIFORMS.sunNoise.value[0] = frame * 0.6180340 % 1;
    const tone = renderer.toneMapping, fog = scene.fog, dens = fog?.density, clearA = renderer.getClearAlpha(); renderer.getClearColor(oldClear); renderer.toneMapping = THREE.NoToneMapping; if (fog) fog.density = 0.0002; // tells the materials to write their share of ambient light
    renderer.setRenderTarget(T.scene); renderer.setClearColor(oldClear, 1); renderer.render(scene, camera); if (fog) fog.density = dens;
    if (Q.taa) { drawVelocity(); remember(); }
    if (T.halfZ) run(mHalf, T.halfZ);
    if (Q.ao) { run(mAO, T.ao0); U.ao.value = T.ao0.texture; run(mBlurAO, T.ao1); U.ao.value = T.ao1.texture; }
    if (Q.mist) { run(mMist, T.mist0); U.mist.value = T.mist0.texture; run(mBlurMist, T.mist1); U.mist.value = T.mist1.texture; }
    run(mMix, T.mix); let out = T.mix;
    if (Q.taa) { const a = frame & 1 ? T.h1 : T.h0, b = frame & 1 ? T.h0 : T.h1; U.current.value = T.mix.texture; U.history.value = b.texture; seen = fresh ? 0 : seen + 1; U.keep.value = seen; run(mTAA, a); out = a; }
    fresh = false;
    if (Q.bloom) { let src = out; for (const [i, t] of chain.entries()) { U.current.value = src.texture; U.step.value.set(1 / src.width, 1 / src.height); run(i ? mDown : mDown0, t); src = t; }
      const auto = renderer.autoClear; renderer.autoClear = false; for (let i = chain.length - 1; i > 0; i--) { U.current.value = chain[i].texture; U.step.value.set(1 / chain[i].width, 1 / chain[i].height); run(mUp, chain[i - 1]); } renderer.autoClear = auto; U.bloom.value = chain[0].texture; }
    U.current.value = out.texture; U.exposure.value = renderer.toneMappingExposure; run(mFilm, null);
    renderer.toneMapping = tone; renderer.setClearColor(oldClear, clearA); camera.projectionMatrix.copy(P0); camera.projectionMatrixInverse.copy(P0).invert();
  }
  setQuality(quality);
  return { render, setSize, setQuality, track, untrack, QUALITY, uniforms: { damage: U.damage, fade: U.fade, grade: U.grade, contrast: U.contrast, clear: U.clear, grain: U.grain, sharpen: U.sharpen }, targets: () => T, get quality() { return q; },
    cut() { fresh = true; },
    /** false in space: no mist, no ambient shade. far = how far away figures keep their true motion. */
    setAir(on, far = 60) { far2 = far * far; if (on !== air) { air = on; const n = q; q = -1; setQuality(n); fresh = true; } },
    /** Build all shaders of the scene in the variant this pipeline draws with, without stopping the page. Then draw one picture behind the menu. */
    async warm() { if (!T) { const s = renderer.getDrawingBufferSize(new THREE.Vector2()); W = s.x; H = s.y; build(); } const old = renderer.getRenderTarget(); renderer.setRenderTarget(T.scene); const p = renderer.compileAsync(scene, camera); renderer.setRenderTarget(old); await p; },
  };
}
