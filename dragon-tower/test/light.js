// Grey scene: boxes, a ball, colour cards, metal, instanced / batched / skinned things. window.shot(name, opts) draws until TAA has settled.
import * as THREE from 'three';
import { setupEnvironment, SUN_DIR, SUN_UNIFORMS, SUN_SHADOW_GLSL, HAZE_GLSL, SUN_COLOR, SUN_INTENSITY, SKY_GLSL } from '../js/env.js';
import { createPost } from '../js/post.js'; import { createSky } from '../js/sky.js'; import { landHeight, loadLand } from '../js/land-height.js'; import { rng } from '../js/route.js';
const par = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' }); document.body.append(renderer.domElement); renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 6000);
let t = performance.now(); const env = setupEnvironment(renderer, scene); console.log('setup ms', performance.now() - t | 0);
const std = (c, r = 0.85, m = 0) => new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...(Array.isArray(c) ? c : [c, c, c])), roughness: r, metalness: m });
const add = (g, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z);
await loadLand();
{ // ground: a platform on the real land
  add(box(26, 1, 70), std(0.3), 0, -0.5, -20);
  const N = 260, S = 2400, g = new THREE.PlaneGeometry(S, S, N, N).rotateX(-Math.PI / 2).translate(-60, 0, -260), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, landHeight(p.getX(i), p.getZ(i)) - (Math.abs(p.getX(i)) < 14 && p.getZ(i) < 16 && p.getZ(i) > -56 ? 3 : 0)); g.computeVertexNormals();
  const l = new THREE.Mesh(g, std([0.12, 0.10, 0.06], 1)); l.receiveShadow = l.castShadow = true; scene.add(l);
}
add(new THREE.SphereGeometry(0.9, 48, 32), std(0.5), 0.2, 0.9, -5);
add(box(1.6, 1.6, 1.6), std(0.4), -2.6, 0.8, -7, 0.4); add(box(1, 5, 1), std(0.35), -5.5, 2.5, -13); add(box(1, 5, 1), std(0.35), 4.5, 2.5, -16); add(box(11, 0.8, 1.3), std(0.35), -0.5, 5.4, -14.5, 0.29);
[[0.8, 0.8, 0.78], [0.55, 0.03, 0.025], [0.75, 0.24, 0.03], [0.05, 0.12, 0.04], [0.03, 0.03, 0.035]].forEach((c, i) => { add(box(0.7, 1, 0.12), std(c, 0.8), 2.2 + i * 0.85, 0.5, -4.2 - i * 0.2, 0.75 + Math.PI); });
add(new THREE.SphereGeometry(0.42, 48, 32), std([0.62, 0.6, 0.56], 0.22, 1), 1.9, 0.42, -2.9); add(new THREE.SphereGeometry(0.42, 48, 32), std([0.5, 0.02, 0.015], 0.18), 2.95, 0.42, -2.7); add(new THREE.SphereGeometry(0.42, 48, 32), std([0.75, 0.5, 0.2], 0.4, 1), 0.95, 0.42, -2.5);
const r = rng(5), M = new THREE.Matrix4(), QQ = new THREE.Quaternion(), E = new THREE.Euler();
{ const im = new THREE.InstancedMesh(box(0.5, 0.9, 0.5), std(0.35), 24); for (let i = 0; i < 24; i++) im.setMatrixAt(i, M.makeTranslation(-9.5, 0.45, 2 - i * 1.05)); im.castShadow = im.receiveShadow = true; scene.add(im); }
{ const bm = new THREE.BatchedMesh(24, 5000, 9000, std(0.35)), id = bm.addGeometry(box(0.5, 0.9, 0.5)); for (let i = 0; i < 24; i++) { const k = bm.addInstance(id); bm.setMatrixAt(k, M.makeTranslation(9.5, 0.45, 2 - i * 1.05)); } bm.castShadow = bm.receiveShadow = true; scene.add(bm); }
let bones; { // a bending pillar with bones and a blade on the last one
  const g = new THREE.CylinderGeometry(0.16, 0.22, 2, 12, 20).translate(0, 1, 0), n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const y = g.attributes.position.getY(i); sw[i * 4 + 1] = THREE.MathUtils.smoothstep(y, 0.7, 1.3); sw[i * 4] = 1 - sw[i * 4 + 1]; si[i * 4 + 1] = 1; }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); bones = [new THREE.Bone(), new THREE.Bone()]; bones[1].position.y = 1; bones[0].add(bones[1]);
  const s = new THREE.SkinnedMesh(g, std([0.05, 0.07, 0.16], 0.7)); s.add(bones[0]); s.bind(new THREE.Skeleton(bones)); s.position.set(-0.9, 0, -2.6); s.castShadow = s.receiveShadow = true; scene.add(s); s.frustumCulled = false;
  const b = new THREE.Mesh(box(0.03, 1, 0.09), std(0.7, 0.2, 1)); b.position.y = 1.4; b.castShadow = true; bones[1].add(b); }
{ // own shader with the shared functions
  const m = new THREE.ShaderMaterial({ uniforms: { ...SUN_UNIFORMS }, vertexShader: 'varying vec3 w, n; void main() { w = (modelMatrix * vec4(position, 1.)).xyz; n = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }',
    fragmentShader: HAZE_GLSL + SKY_GLSL + SUN_SHADOW_GLSL + `varying vec3 w, n; void main() { vec3 N = normalize(n); vec3 e = skyIrradiance(N) + vec3(${SUN_COLOR.toArray().map(c => (c * SUN_INTENSITY).toFixed(3))}) * max(dot(N, SUN_TO), 0.) * sunShadow(w, N); gl_FragColor = vec4(hazeApply(.4 / 3.14159 * e, w, cameraPosition), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }); const o = add(box(1.6, 1.6, 1.6), m, 5.8, 0.8, -9, 0.4); }
if (par.has('trees')) for (let i = 0; i < 40; i++) { const x = (r() - 0.5) * 90, z = -70 - r() * 90, y = landHeight(x, z), h = 7 + r() * 8; add(new THREE.CylinderGeometry(0.2, 0.35, h, 7), std([0.1, 0.07, 0.05]), x, y + h / 2, z); add(new THREE.IcosahedronGeometry(2.6 + r() * 1.5, 1), std([0.25, 0.09, 0.02]), x, y + h, z); }
if (!par.has('nosky')) { const sky = await createSky({ renderer, scene, camera }); scene.add(sky.object3D); await sky.landShade; }
const post = createPost({ renderer, scene, camera, quality: +(par.get('q') ?? 11) }); post.setSize(innerWidth, innerHeight, 1);
const feet = new THREE.Vector3(); let clock = 0;
const views = { hero: [[0.6, 1.75, 2.2], [-0.4, 1.2, -6]], sun: [[1, 1.8, 0], SUN_DIR.toArray().map(v => v * 500)], close: [[1.6, 1.2, -0.2], [2.6, 0.5, -3.5]], cards: [[1.2, 1.5, -6.5], [3.6, 0.4, -4.4]], back: [[-3, 1.8, -18], [2, 1, 0]], shade: [[-1, 1.4, -4], [2, 0.6, -9]], rays: [[30, 12, -40], [-150, 0, -270]], valley: [[-12, 3, -12], [-160, -38, -200]], high: [[0, 40, 20], [-60, 0, -200]] };
/** opts: n pictures, move [x,y,z] metres per picture, turn rad per picture, wave: figure moves, plain: without post, q */
window.shot = async (name, o = {}) => { const [p, l] = views[name] || name; if (o.q !== undefined) post.setQuality(o.q); camera.position.fromArray(p); camera.lookAt(...l); post.cut(); const n = o.n ?? 12;
  for (let i = 0; i < n; i++) { clock += 1 / 60; if (o.move && i) camera.position.add(new THREE.Vector3(...o.move)); if (o.turn && i) camera.rotateY(o.turn); if (o.wave) bones[1].rotation.z = Math.sin(clock * 9) * 1.1; camera.updateMatrixWorld(); feet.copy(camera.position); feet.y = Math.max(0, feet.y - 1.6); env.follow(feet, camera); if (o.plain) { renderer.setRenderTarget(null); renderer.render(scene, camera); } else post.render(1 / 60); }
  const gl = renderer.getContext(); return { err: gl.getError(), calls: renderer.info.render.calls, tris: renderer.info.render.triangles }; };
Object.assign(window, { THREE, post, env, scene, camera, renderer, SUN_UNIFORMS });
window.READY = true;
