// Sun, sky colours and air for everything that is drawn. Import this before creating materials:
// it replaces three's fog so that every material with fog gets the same sunrise haze.
import * as THREE from 'three';
const el = 13 * Math.PI / 180, az = 38 * Math.PI / 180; // low sun, ahead and to the left of the path
export const SUN_DIR = new THREE.Vector3(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)); // points TO the sun
export const SUN_COLOR = new THREE.Color(1.0, 0.72, 0.44), SUN_INTENSITY = 7.5; // linear
export const SKY_COLOR = new THREE.Color(0.36, 0.5, 0.78), GROUND_COLOR = new THREE.Color(0.23, 0.17, 0.12), AMBIENT_INTENSITY = 1.15; // HemisphereLight
export const EXPOSURE = 0.95;               // renderer.toneMappingExposure with AgXToneMapping
export const HAZE = { far: new THREE.Color(0.50, 0.56, 0.68), sun: new THREE.Color(1.55, 0.86, 0.42), density: 0.00042, valley: 0.0042, valleyTop: -14, falloff: 26 };
const v3 = c => `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`, f = n => { const s = String(n); return /[.e]/.test(s) ? s : s + '.0'; };
/** vec3 hazeApply(vec3 linearColour, vec3 worldPos, vec3 cameraPos): for own shaders. */
export const HAZE_GLSL = /* glsl */`
vec3 hazeColour(vec3 dir) {
  float m = max(dot(dir, vec3(${SUN_DIR.toArray().map(n => n.toFixed(5)).join(',')})), 0.0);
  return ${v3(HAZE.far)} * (0.72 + 0.28 * smoothstep(-0.25, 0.3, dir.y)) + ${v3(HAZE.sun)} * (0.30 * pow(m, 4.0) + 0.55 * pow(m, 32.0));
}
vec3 hazeApply(vec3 col, vec3 wp, vec3 cam) {
  vec3 d = wp - cam; float dist = length(d); vec3 dir = d / max(dist, 1e-4);
  float dy = d.y, k = 1.0 / ${f(HAZE.falloff)};
  float base = exp(-max(cam.y - ${f(HAZE.valleyTop)}, -40.0) * k), x = clamp(dy * k, -8.0, 40.0);
  float path = abs(x) < 1e-3 ? 1.0 : (1.0 - exp(-x)) / x;
  float od = dist * (${f(HAZE.density)} + ${f(HAZE.valley)} * min(base * path, 3.0));
  return mix(hazeColour(dir), col, exp(-od * vec3(0.86, 0.95, 1.12)));
}`;
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vHazePos;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\n vHazePos = (inverse(viewMatrix) * mvPosition).xyz;\n#endif';
C.fog_pars_fragment = '#ifdef USE_FOG\n varying vec3 vHazePos;\n' + HAZE_GLSL + '\n#endif';
C.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = hazeApply(gl_FragColor.rgb, vHazePos, cameraPosition);\n#endif';
// fog has to act on linear light, before tone mapping (three applies it after)
for (const k of Object.keys(THREE.ShaderLib)) { const l = THREE.ShaderLib[k]; if (l.fragmentShader && l.fragmentShader.includes('#include <fog_fragment>')) l.fragmentShader = l.fragmentShader.replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', '#include <fog_fragment>\n#include <tonemapping_fragment>'); }

/** Lights, fog and tone mapping exactly as in the game. Test pages use this too. */
export function setupEnvironment(renderer, scene, { shadowSize = 2048, shadowRange = 45 } = {}) {
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = EXPOSURE;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  scene.fog = new THREE.FogExp2(0xffffff, 0.0001); // only switches USE_FOG on; the haze above does the work
  const sun = new THREE.DirectionalLight(SUN_COLOR, SUN_INTENSITY), S = shadowRange;
  sun.castShadow = true; sun.shadow.mapSize.set(shadowSize, shadowSize); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 400 });
  const hemi = new THREE.HemisphereLight(SKY_COLOR, GROUND_COLOR, AMBIENT_INTENSITY);
  scene.add(sun, sun.target, hemi);
  const texel = 2 * S / shadowSize, q = new THREE.Quaternion(), iq = new THREE.Quaternion(), p = new THREE.Vector3();
  q.setFromRotationMatrix(new THREE.Matrix4().lookAt(SUN_DIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0))); iq.copy(q).invert();
  return { sun, hemi, follow(target) { // the shadow box follows in whole texels so that edges do not crawl
    p.copy(target).applyQuaternion(iq); p.x = Math.round(p.x / texel) * texel; p.y = Math.round(p.y / texel) * texel; p.applyQuaternion(q);
    sun.target.position.copy(p); sun.position.copy(p).addScaledVector(SUN_DIR, 180); sun.target.updateMatrixWorld();
  } };
}
