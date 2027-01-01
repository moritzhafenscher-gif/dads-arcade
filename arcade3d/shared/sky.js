// The sky at sunrise: scattered light from the tables of env.js, thin high clouds lit by the low sun, a soft sun. Drawn last, only where nothing else is.
import * as THREE from 'three';
import { SUN_UNIFORMS, SKY_UNIFORMS, SKY_TABLE_GLSL, HAZE_GLSL, SUN_COLOR, SUN_DIR, bakeLandShade } from './env.js';

// wisps of ice cloud, computed once on the graphics card into a tile
const CLOUD = /* glsl */`varying vec2 u; precision highp float;
float h(vec2 p, float k) { p = mod(p, k); vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p, vec2 k) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); vec2 a = mod(i, k), b = mod(i + 1.0, k); return mix(mix(h(a, 997.0), h(vec2(b.x, a.y), 997.0), f.x), mix(h(vec2(a.x, b.y), 997.0), h(b, 997.0), f.x), f.y); }
float fbm(vec2 p, vec2 k) { float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++) { v += a * n(p * k + float(i) * 13.0, k); k *= 2.0; a *= 0.52; } return v; }
void main() { vec2 w = vec2(fbm(u, vec2(3.0)), fbm(u + 0.37, vec2(4.0))) - 0.5;
  float veil = fbm(u + w * 0.16, vec2(3.0, 5.0)), hair = fbm(u + w * 0.10 + vec2(0.0, u.x), vec2(4.0, 34.0)), hair2 = fbm(u + w * 0.05 + vec2(0.0, u.x), vec2(7.0, 80.0)), puff = fbm(u + w * 0.05 + 0.2, vec2(22.0));
  gl_FragColor = vec4(smoothstep(0.47, 0.80, veil), smoothstep(0.30, 0.78, hair) * (0.6 + 0.8 * hair2), smoothstep(0.42, 0.72, puff), 1.0); }`;

export async function createSky(ctx) {
  const { renderer } = ctx;
  const tile = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 4 });
  { const m = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: CLOUD, depthTest: false, depthWrite: false, toneMapped: false }), q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), old = renderer.getRenderTarget(); q.frustumCulled = false;
    renderer.setRenderTarget(tile); renderer.render(q, new THREE.Camera()); renderer.setRenderTarget(old); m.dispose(); q.geometry.dispose(); }
  const uniforms = { ...SKY_UNIFORMS, hazeDim: SUN_UNIFORMS.hazeDim, tile: { value: tile.texture }, time: { value: 0 } };
  const sun = SUN_COLOR.toArray().map(c => c.toFixed(3));
  const material = new THREE.ShaderMaterial({ uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, vertexShader: 'varying vec3 d; void main() { d = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: HAZE_GLSL + SKY_TABLE_GLSL + /* glsl */`varying vec3 d; uniform sampler2D tile; uniform float time;
    void main() { vec3 n = normalize(d); float m = dot(n, vec3(${SUN_DIR.toArray().map(v => v.toFixed(5))})), y = max(n.y, 0.0);
      vec3 c = skyLight(n); float dk = smoothstep(0.30, 0.06, hazeDim.g);
      if (dk > 0.0) { vec3 q = n * 150.0, i = floor(q), h = fract(sin(vec3(dot(i, vec3(127.1, 311.7, 74.7)), dot(i, vec3(269.5, 183.3, 246.1)), dot(i, vec3(113.5, 271.9, 124.6)))) * 43758.5453); // stars
        if (h.x > 0.972) { float r = length(q - i - 0.3 - 0.4 * h.yzx); c += dk * mix(vec3(0.75, 0.85, 1.15), vec3(1.15, 0.9, 0.7), h.z) * pow(h.y, 3.0) * 2.2 * (0.75 + 0.25 * sin(time * 3.0 + h.z * 40.0)) * smoothstep(0.30, 0.0, r) * smoothstep(0.03, 0.25, n.y); } }
      // clouds on a flat layer 9 km up; the bend of the earth keeps them from piling up at the horizon
      vec2 p = n.xz / (y + 0.09); vec3 a = texture2D(tile, p * 0.115 + time * vec2(0.00010, 0.00006)).rgb, b = texture2D(tile, p.yx * 0.33 + vec2(0.31, 0.12) + time * vec2(0.00013, 0.0)).rgb;
      float k = a.r * (a.g * 0.75 + 0.35 * b.g * b.r + 0.35 * a.b * b.r) * smoothstep(0.015, 0.16, y); k = 1.0 - exp(-k * 1.25);
      float g = max(m, 0.0), ph = 0.17 + 0.32 * pow(g, 5.0) + 1.5 * pow(g, 60.0); // ice throws the light forward
      vec3 lit = (vec3(1.0, 0.70, 0.47) * 1.75 * ph + vec3(0.05, 0.055, 0.08)) * hazeDim + c * 0.75; c = mix(c, lit, k * 0.72);
      // the sun: a disc a little darker at its rim, with a soft shine
      float ang = acos(clamp(m, -1.0, 1.0)) / 0.0085; c += vec3(${sun}) * hazeDim * (55.0 * (1.0 - smoothstep(0.65, 1.25, ang)) * (1.0 - 0.3 * min(ang, 1.0)) + 5.0 * exp(-ang * 0.55) + 0.75 * exp(-ang * 0.13) + 0.16 * exp(-ang * 0.040));
      // below and at the horizon the sky ends in the same haze as the land
      c = mix(hazeColour(normalize(vec3(n.x, max(n.y, 0.0), n.z))), c, smoothstep(-0.02, 0.07, n.y));
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const object3D = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material); object3D.name = 'sky'; object3D.frustumCulled = false; object3D.renderOrder = 900; object3D.matrixAutoUpdate = false; object3D.castShadow = false;
  // the shade of the mountains, as soon as the shape of the land is known
  const ready = (async () => { try { const l = await import('./land-height.js'); await l.loadLand(); await bakeLandShade(l.landHeight); } catch (e) { console.warn('sky.js: no shade of the mountains:', e.message); } })();
  ctx.progress?.('sky', 1);
  return { object3D, landShade: ready, update(dt, c) { uniforms.time.value = c?.time ?? uniforms.time.value + dt; }, setDetail() {}, stats: () => ({ draws: 1, triangles: 2976, textureReads: 4 }) };
}
