// What moves on the towers: lanterns that swing, flags in the same wind as the trees, fire and smoke, dust in the sunbeams, and two real lights.
import * as THREE from 'three';
import { SUN_DIR, SUN_COLOR, SUN_INTENSITY, HAZE_GLSL } from './env.js';
import { WIND_GLSL, WIND_DIR, gust } from './wind.js';
import { rng } from './route.js';

const FAR = 130; // metres; beyond this nothing here is drawn
export async function createTowerLife(ctx, parts) {
  const object3D = new THREE.Group(), r = rng(4711), time = { value: 0 }, fade = { value: 1 }, lanterns = [], flags = [], bowls = [], beams = []; object3D.name = 'tower-life';
  const world = (m, p) => new THREE.Vector3().fromArray(p).applyMatrix4(m), dirW = (m, p) => new THREE.Vector3().fromArray(p).transformDirection(m);
  parts.forEach(p => {
    for (const l of p.lanterns || []) lanterns.push({ ...l, p: world(p.matrix, l.p), seed: r() * 100, part: p.name });
    for (const f of p.flags || []) flags.push({ ...f, p: world(p.matrix, f.p), d: dirW(p.matrix, f.d), seed: r() });
    for (const b of p.bowls || []) { bowls.push({ ...b, p: world(p.matrix, b.p), seed: r() * 100 }); }
    for (const b of p.beams || []) beams.push({ ...b, q: b.q.map(q => world(p.matrix, q)), i: +p.name[5] - 1, open: 1 });
  });
  const paper = lanterns.filter(l => l.kind === 'paper'), stone = lanterns.filter(l => l.kind !== 'paper');

  // --- paper lanterns: ribbed paper, dark wooden rings; the paper glows, brightest round the flame
  const lg = new THREE.InstancedBufferGeometry(); {
    const P = [], N = [], G = [], I = [], prof = [[.0, -.262, 0], [.095, -.262, 0], [.1, -.225, 0], [.1, -.224, 1]]; for (let k = 0; k <= 16; k++) { const u = k / 16 * 2 - 1; prof.push([.1 + .085 * Math.sqrt(Math.max(0, 1 - u * u * .98)) + (k % 2 ? .006 : -.002), u * .22, 1]); } prof.push([.1, .224, 1], [.1, .225, 0], [.095, .262, 0], [0, .262, 0]);
    const m = 14; prof.forEach(([q, y, g], k) => { const a = prof[Math.max(0, k - 1)], b = prof[Math.min(prof.length - 1, k + 1)], nx = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nx, ny) || 1; for (let j = 0; j <= m; j++) { const t = j / m * 6.28318, c = Math.cos(t), s = Math.sin(t); P.push(c * q, y, s * q); N.push(c * nx / l, ny / l, s * nx / l); G.push(g * (.45 + .75 * Math.exp(-((y + .05) ** 2) * 42))); if (k && j) { const e = k * (m + 1) + j; I.push(e - m - 2, e - 1, e, e - m - 2, e, e - m - 1); } } });
    lg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); lg.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); lg.setAttribute('aGlow', new THREE.Float32BufferAttribute(G, 1)); lg.setIndex(I);
  }
  const NL = 24, lm = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .85 }); lm.onBeforeCompile = s => {
    s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow; varying float vSeed;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow; vSeed = instanceMatrix[3].x * 3.7 + instanceMatrix[3].z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlow, vSeed; uniform float uT;').replace('#include <color_fragment>', 'diffuseColor.rgb = vGlow > .01 ? vec3(.62, .43, .24) : vec3(.035, .025, .02);')
      .replace('#include <emissivemap_fragment>', 'float fl = .86 + .09 * sin(uT * 9.1 + vSeed) + .05 * sin(uT * 23.0 + vSeed * 2.0); totalEmissiveRadiance = vec3(2.6, .92, .2) * vGlow * vGlow * fl * (.55 + .6 * pow(max(normal.z, 0.0), 1.5));');
  };
  const lamps = new THREE.InstancedMesh(lg, lm, NL); lamps.frustumCulled = false; lamps.count = 0; lamps.castShadow = false; lamps.receiveShadow = true; object3D.add(lamps);

  // --- flags: one plate, many instances. The wave grows away from the pole; the light shines through the cloth
  const tex = await new THREE.TextureLoader().loadAsync(new URL('../assets/towers/flags.webp', import.meta.url).href); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const fg = new THREE.PlaneGeometry(1, 1, 7, 20); fg.translate(.5, -.5, 0); const nf = flags.length, A = new Float32Array(nf * 4), fm = new THREE.InstancedMesh(fg, null, nf), M = new THREE.Matrix4(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  flags.forEach((f, i) => { n.crossVectors(f.d, up).normalize(); M.makeBasis(f.d, up, n).setPosition(f.p); const e = M.elements; for (let k = 0; k < 3; k++) { e[k] *= f.w; e[4 + k] *= f.h; } fm.setMatrixAt(i, M); A.set([f.kind, f.hang, f.seed * 60, f.h], i * 4); });
  fg.setAttribute('aFlag', new THREE.InstancedBufferAttribute(A, 4));
  const FLAG = /* glsl */`attribute vec4 aFlag; uniform float uT; varying vec2 vFlag; ${WIND_GLSL}
    vec3 flagAt(vec2 q) { // q: along the arm 0..1, down 0..1
      vec3 o = instanceMatrix[3].xyz, ex = instanceMatrix[0].xyz, ey = instanceMatrix[1].xyz, ez = instanceMatrix[2].xyz; float g = gust(o.xz, uT), s = aFlag.z, big = aFlag.w * .16;
      float hold = aFlag.y > .5 ? q.y : q.x * (.35 + .65 * q.y), wv = dot(normalize(ez), vec3(WIND_DIR.x, 0., WIND_DIR.y));
      float a = sin(q.y * 5.0 + q.x * 2.5 - uT * (3.0 + 3.0 * g) + s) * .6 + sin(q.y * 9.0 - q.x * 5.0 - uT * 7.3 + s * 1.7) * .25 * g + sin(q.x * 7.0 - uT * 9.0 + s) * .16 * g;
      vec3 p = o + ex * q.x - ey * q.y; p += ez * (a * hold * big * (.35 + .65 * g) + wv * hold * hold * g * big * 1.5) + normalize(ex) * sin(uT * 1.7 + s + q.y * 2.0) * hold * .03; p.y += hold * g * .10 * big * abs(wv); return p; }`;
  const flagPatch = lit => s => {
    s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + FLAG).replace('#include <begin_vertex>', `vec2 fq = vec2(position.x, -position.y); vec3 transformed = flagAt(fq); vFlag = vec2((fq.x * .98 + .01 + aFlag.x) * .25, 1.0 - fq.y);`)
      .replace('#include <beginnormal_vertex>', 'vec2 nq = vec2(position.x, -position.y); vec3 fa = flagAt(nq + vec2(.04, 0.)) - flagAt(nq - vec2(.04, 0.)), fb = flagAt(nq - vec2(0., .02)) - flagAt(nq + vec2(0., .02)); vec3 objectNormal = normalize(cross(fa, fb));')
      .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalMatrix * objectNormal;').replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0); gl_Position = projectionMatrix * mvPosition;').replace('#include <worldpos_vertex>', 'vec4 worldPosition = modelMatrix * vec4(transformed, 1.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlag;').replace('#include <map_fragment>', '#include <map_fragment>\nvec4 cloth = texture2D(uCloth, vFlag); if (cloth.a < .5) discard; ' + (lit ? 'diffuseColor.rgb = cloth.rgb;' : '')); s.uniforms.uCloth = { value: tex }; s.fragmentShader = 'uniform sampler2D uCloth;\n' + s.fragmentShader;
    if (lit) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n vec3 sunV = (viewMatrix * vec4(${SUN_DIR.toArray().map(x => x.toFixed(5)).join(',')}, 0.)).xyz; reflectedLight.directDiffuse += cloth.rgb * cloth.rgb * vec3(${SUN_COLOR.toArray().map(x => (x * SUN_INTENSITY * .16).toFixed(3)).join(',')}) * max(dot(-geometryNormal, sunV), 0.);`);
  };
  fm.material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .95 }); fm.material.onBeforeCompile = flagPatch(true);
  fm.customDepthMaterial = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); fm.customDepthMaterial.onBeforeCompile = flagPatch(false); fm.castShadow = fm.receiveShadow = true; fm.frustumCulled = false; object3D.add(fm);

  // --- fire, smoke, sparks and dust: one draw of soft cards that live in the vertex shader. kind 0 flame, 1 smoke, 2 dust, 3 spark, 4 flame in a stone lantern
  const cards = []; const card = (p, kind, size, seed, a = 1) => cards.push([p.x, p.y, p.z, kind, size, seed, a]);
  bowls.forEach(b => { for (let k = 0; k < 4; k++) card(b.p, 0, b.k * (.62 - k * .07), b.seed + k * 7.7); for (let k = 0; k < 9; k++) card(b.p, 1, b.k, b.seed + k / 9, k / 9); for (let k = 0; k < 7; k++) card(b.p, 3, b.k, b.seed + k * 3.1, k / 7); });
  stone.forEach(l => card(l.p, 4, .24 * (l.k || 1), l.seed));
  const NB = cards.length, dir = new THREE.Vector3(), q = new THREE.Vector3();
  for (const b of beams) { dir.copy(SUN_DIR).multiplyScalar(-b.L); const area = b.q[0].distanceTo(b.q[1]) * b.q[1].distanceTo(b.q[2]); for (let k = 0; k < Math.min(60, 14 + area * b.L * 1.6); k++) { const u = .08 + .84 * r(), v = .08 + .84 * r(); q.copy(b.q[0]).addScaledVector(b.q[1], u).addScaledVector(b.q[0], -u).addScaledVector(b.q[3], v).addScaledVector(b.q[0], -v).addScaledVector(dir, Math.pow(r(), 1.3)); card(q, 2, .006 + .010 * r(), r() * 100, b.gate ? b.i + 1 : 0); } }
  const cg = new THREE.InstancedBufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); cg.setIndex([0, 1, 2, 0, 2, 3]); cg.instanceCount = cards.length;
  cg.setAttribute('aP', new THREE.InstancedBufferAttribute(Float32Array.from(cards.flatMap(c => c.slice(0, 4))), 4)); cg.setAttribute('aQ', new THREE.InstancedBufferAttribute(Float32Array.from(cards.flatMap(c => c.slice(4, 7))), 3));
  const gateU = { value: new Float32Array(7).fill(1) }, cm = new THREE.ShaderMaterial({
    uniforms: { uT: time, uGate: gateU, uFade: fade }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
    vertexShader: /* glsl */`attribute vec4 aP; attribute vec3 aQ; uniform float uT, uFade; uniform float uGate[7]; varying vec2 vU; varying vec4 vK; varying vec3 vW; ${WIND_GLSL}
      float h1(float n) { return fract(sin(n * 91.7) * 43758.5); }
      void main() {
        vU = position.xy; vec3 p = aP.xyz, c = cameraPosition - p; float d = length(c), k = aP.w, g = gust(p.xz, uT), sz = aQ.x, a = 1.0, life = 0.0; vec3 w = vec3(WIND_DIR.x, 0., WIND_DIR.y);
        vec3 right = normalize(cross(vec3(0., 1., 0.), c)), upv = vec3(0., 1., 0.); vec2 s = vec2(sz);
        if (k < .5) { p += right * (h1(aQ.y) - .5) * .35 * sz; s = vec2(.42, .62) * sz * (.8 + .4 * h1(aQ.y + 1.)); p.y += s.y * .72; upv = normalize(upv + w * (.15 + .5 * g)); a = 1.; }
        else if (k < 1.5) { life = fract(uT * .11 + aQ.z); p.y += .55 * sz + life * (3.6 - 1.6 * g); p += w * (life * .8 + life * life * 6.0) * (.3 + g) + vec3(sin(aQ.y * 9. + uT * .6), 0., cos(aQ.y * 7. + uT * .5)) * .22 * life; s = vec2(.22 + life * 1.5) * sz; a = smoothstep(0., .12, life) * pow(1. - life, 1.6); upv = normalize(cross(c, right)); }
        else if (k < 2.5) { p += vec3(sin(uT * .31 + aQ.y), sin(uT * .23 + aQ.y * 1.7), cos(uT * .27 + aQ.y * 2.3)) * .22 + w * sin(uT * .13 + aQ.y) * .3; upv = normalize(cross(c, right)); a = (.35 + .65 * pow(.5 + .5 * sin(uT * (.7 + h1(aQ.y)) + aQ.y * 5.), 3.)) * uGate[int(aQ.z + .5)] * smoothstep(26., 12., d) * smoothstep(.35, 1.1, d); s = vec2(max(sz, d * .0011)); a *= min(1., sz * sz / (s.x * s.x) * 1.5); }
        else if (k < 3.5) { life = fract(uT * (.35 + .3 * h1(aQ.y)) + aQ.z); p += vec3(h1(aQ.y + 2.) - .5, 0., h1(aQ.y + 3.) - .5) * .4 * sz; p.y += life * 2.0 * sz; p += w * life * life * 1.6 * (.4 + g) + right * sin(life * 9. + aQ.y) * .1; s = vec2(.011 * sz * (1.2 - life)); s = max(s, vec2(d * .0008)); a = (1. - life) * step(h1(floor(uT * .5 + aQ.y)), .75); }
        else { s = vec2(.55, .95) * sz; p.y -= .02; a = smoothstep(90., 40., d); }
        if (d > ${FAR}.0) s = vec2(0.); vW = p + right * vU.x * s.x + upv * vU.y * s.y; vK = vec4(k, a * uFade, aQ.y, life); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }`,
    fragmentShader: /* glsl */`uniform float uT; varying vec2 vU; varying vec4 vK; varying vec3 vW; ${HAZE_GLSL}
      float hh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hh(i), hh(i + vec2(1., 0.)), f.x), mix(hh(i + vec2(0., 1.)), hh(i + 1.), f.x), f.y); }
      void main() { vec2 u = vU; float k = vK.x, a = vK.y; vec4 o = vec4(0.);
        if (k < .5 || k > 3.5) { float y = u.y * .5 + .5, n = vn(vec2(u.x * 2.2 + vK.z, y * 2.4 - uT * 2.6)) * .65 + vn(vec2(u.x * 5. - vK.z, y * 5. - uT * 5.2)) * .35; float x = u.x + (n - .5) * 1.1 * y; float w = .62 * pow(max(1. - y, 0.), .55) * smoothstep(0., .16, y); float f = smoothstep(w, w * .25, abs(x)) * smoothstep(1.02, .35, y + (n - .5) * .75); f *= f; o.rgb = mix(vec3(2.2, .42, .05), vec3(5.5, 2.6, .7), smoothstep(.35, 1., f)) * f * a * (k > 3.5 ? .9 : .55); o.a = f * .25 * a; }
        else if (k < 1.5) { float d = length(u), n = vn(u * 1.7 + vK.z + vec2(0., -uT * .3)) * .6 + vn(u * 3.9 - vK.z) * .4, f = smoothstep(1., .1, d + (n - .5) * .9) * a * .17; vec3 c = mix(vec3(.16, .14, .14), vec3(.36, .33, .33), vK.w) + hazeColour(normalize(vW - cameraPosition)) * .22; o = vec4(hazeApply(c, vW, cameraPosition) * f, f); }
        else { float f = smoothstep(1., 0., length(u)) * a; o.rgb = (k < 2.5 ? vec3(1., .70, .42) * 1.5 : vec3(6., 2.2, .5)) * f; }
        if (max(o.a, max(o.r, o.g)) < .002) discard; gl_FragColor = o;
#include <tonemapping_fragment>
#include <colorspace_fragment>
      }` });
  const fx = new THREE.Mesh(cg, cm); fx.frustumCulled = false; fx.renderOrder = 20; object3D.add(fx);

  // --- beams of sun: each a slanted box; the shader measures the way of the view ray through it, so you can walk through one
  const bg = new THREE.BoxGeometry(1, 1, 1); bg.translate(.5, .5, .5); const bmat = new THREE.ShaderMaterial({
    uniforms: { uT: time, uFade: fade }, transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: `attribute vec2 aB; varying vec3 vP; flat varying vec3 vC; flat varying vec2 vB; varying vec3 vW; void main() { mat4 m = modelMatrix * instanceMatrix; vec4 w = m * vec4(position, 1.); vW = w.xyz; vP = position; vC = (inverse(m) * vec4(cameraPosition, 1.)).xyz; vB = aB; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT, uFade; varying vec3 vP; flat varying vec3 vC; flat varying vec2 vB; varying vec3 vW;
      float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); } float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 e = vec2(0., 1.); return mix(mix(mix(h3(i), h3(i + e.yxx), f.x), mix(h3(i + e.xyx), h3(i + e.yyx), f.x), f.y), mix(mix(h3(i + e.xxy), h3(i + e.yxy), f.x), mix(h3(i + e.xyy), h3(i + 1.), f.x), f.y), f.z); }
      void main() { vec3 d = vP - vC, inv = 1. / (sign(d) * max(abs(d), 1e-5)), a = (vec3(0.) - vC) * inv, b = (vec3(1.) - vC) * inv, lo = min(a, b); float t0 = max(max(lo.x, lo.y), max(lo.z, 0.)), t1 = 1.; if (t1 <= t0) discard;
        float len = distance(cameraPosition, vW) * (t1 - t0), s = 0., j = h3(vec3(gl_FragCoord.xy, 1.));
        for (int i = 0; i < 7; i++) { float t = mix(t0, t1, (float(i) + j) / 7.); vec3 p = vC + d * t, w = mix(cameraPosition, vW, t); vec2 e = smoothstep(vec2(0.), vec2(.22), p.xy) * smoothstep(vec2(0.), vec2(.22), 1. - p.xy); s += e.x * e.y * exp(-1.7 * p.z) * smoothstep(1., .75, p.z) * (.45 + .9 * n3(w * 1.6 + vec3(uT * .10, -uT * .05, uT * .07))); }
        vec3 c = vec3(1., .70, .40) * (1. - exp(-s / 7. * len * .20 * vB.x)) * .85 * uFade; gl_FragColor = vec4(c, 0.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
      }` });
  const nb = Math.max(1, beams.length), bm = new THREE.InstancedMesh(bg, bmat, nb), B = new THREE.InstancedBufferAttribute(new Float32Array(nb * 2), 2); bg.setAttribute('aB', B); B.setUsage(THREE.DynamicDrawUsage); bm.count = beams.length;
  beams.forEach((b, i) => { M.makeBasis(b.q[1].clone().sub(b.q[0]), b.q[3].clone().sub(b.q[0]), SUN_DIR.clone().multiplyScalar(-b.L)).setPosition(b.q[0]); bm.setMatrixAt(i, M); B.setXY(i, b.a, i); }); bm.frustumCulled = false; bm.renderOrder = 19; object3D.add(bm);
  bm.computeBoundingSphere();

  // --- two real lights for the nearest lanterns and fires. A light fades out before it moves, so nothing jumps
  const sources = [...lanterns.map(l => ({ p: l.p, k: l.kind === 'paper' ? 1 : .55, seed: l.seed })), ...bowls.map(b => ({ p: b.p.clone().add(new THREE.Vector3(0, .45, 0)), k: 2.2, seed: b.seed }))];
  const lights = [0, 1].map(() => { const l = new THREE.PointLight(new THREE.Color(1, .50, .17), 0, 11, 2); l.castShadow = false; l.userData = { src: -1, want: -1, a: 0 }; object3D.add(l); return l; });
  const cam = new THREE.Vector3(), who = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), one = new THREE.Vector3(), pos = new THREE.Vector3(); let since = 9, near = [], detail = 1;
  const slots = paper.map((l, i) => ({ l, d: 0 }));
  function pick() {
    for (const s of slots) s.d = s.l.p.distanceToSquared(cam); slots.sort(byD); let m = 0; while (m < NL && m < slots.length && slots[m].d < FAR * FAR) m++; lamps.count = m; lamps.visible = m > 0;
    let a = -1, b = -1, da = 1e9, db = 1e9; for (let i = 0; i < sources.length; i++) { let d = sources[i].p.distanceToSquared(who) / sources[i].k; if (i === lights[0].userData.src || i === lights[1].userData.src) d *= .72; if (d < da) { b = a; db = da; a = i; da = d; } else if (d < db) { b = i; db = d; } }
    if (da > 900) a = -1; if (db > 900) b = -1; const [x, y] = lights.map(l => l.userData); if (x.src === b || y.src === a) { const t = a; a = b; b = t; } x.want = a; y.want = b;
    let vis = false; for (const f of flags) if (f.p.distanceToSquared(cam) < FAR * FAR * 2) { vis = true; break; } fm.visible = vis;
    vis = false; for (const e of beams) if (e.q[0].distanceToSquared(cam) < 1600) { vis = true; break; } bm.visible = vis && detail > .15;
  }
  const byD = (a, b) => a.d - b.d;
  return {
    object3D, lights, lanterns,
    gate(i, open) { gateU.value[i + 1] = open; for (let k = 0; k < beams.length; k++) if (beams[k].gate && beams[k].i === i) { B.setX(k, beams[k].a * open); B.needsUpdate = true; } },
    setDetail(d) { detail = d; cg.instanceCount = d < .3 ? NB : cards.length; since = 9; },
    update(dt, c) {
      const t = time.value = c.time ?? time.value + dt; ctx.camera.getWorldPosition(cam); who.copy(c.player || cam); who.y += 1.4; if ((since += dt) > .25) { since = 0; pick(); }
      for (let i = 0; i < lamps.count; i++) { // hung up by a cord: the wind of the place moves them, a little less indoors
        const l = slots[i].l, g = gust(l.p.x, l.p.z, t) * (l.hang > .45 ? .5 : 1), w = Math.sqrt(9.81 / (l.hang || .4)), a = g * .10 + Math.sin(t * w + l.seed) * (.02 + .07 * g), b = Math.sin(t * w * .93 + l.seed * 2) * (.015 + .05 * g);
        E.set(a * WIND_DIR[1] + b * WIND_DIR[0], l.seed, -a * WIND_DIR[0] + b * WIND_DIR[1]); Q.setFromEuler(E); const h = l.hang || .4; pos.copy(l.p); pos.x += Math.sin(-E.z) * -h; pos.z += Math.sin(E.x) * -h; pos.y += h * (1 - Math.cos(a)); one.setScalar(l.k || 1); M.compose(pos, Q, one); lamps.setMatrixAt(i, M);
      }
      if (lamps.count) lamps.instanceMatrix.needsUpdate = true;
      for (const l of lights) { const u = l.userData; if (u.src !== u.want) { u.a = Math.max(0, u.a - dt * 3.5); if (u.a === 0) { u.src = u.want; if (u.src >= 0) l.position.copy(sources[u.src].p); } } else if (u.src >= 0) u.a = Math.min(1, u.a + dt * 2.5); const s = sources[u.src]; l.intensity = s ? 5.5 * s.k * u.a * u.a * (.88 + .07 * Math.sin(t * 9.1 + s.seed) + .05 * Math.sin(t * 21.7 + s.seed * 3)) : 0; }
    },
  };
}
