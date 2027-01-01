// The fighters on screen: one skinned mesh and one weapon each. pose.js decides how they move; this file loads the
// figures (assets/characters, made by tools/characters-*.py), carries poses to the bones and lets cloth and plates swing.
import { SUN_DIR } from './env.js';
import * as THREE from 'three';
import { KINDS } from './moves.js';
import * as R from './route.js';
import { gust, WIND_DIR } from './wind.js';
import { Poser, BONES, PARENT, JOINTS, LEN, qmul, qinv, rot } from './pose.js';

const BASE = new URL('../assets/characters/', import.meta.url).href;
const SIZE = Object.fromEntries(Object.entries(KINDS).map(([k, v]) => [k, v.h / 1.78]));
const _l = {}; // floor under a foot; beside the path or far from the rules' height the figure trusts the rules
const ground = (x, z, y) => { const l = R.locate(x, z, 24, _l); return l && Math.abs(l.y - y) < 1.2 ? l.y : y; };

// 16 capsules for falls: bone, second point (bone or offset), radius in figure units, mass
const SEG = [['hips', 'hips', [0, 0.0, 0], [0, 0.10, 0], 0.13, 11], ['belly', 'spine', [0, 0.05, 0], [0, 0.16, 0], 0.125, 9], ['chest', 'chest', [0, 0.05, 0], [0, 0.22, 0], 0.15, 17], ['head', 'head', [0, 0.02, -0.01], [0, 0.13, -0.02], 0.105, 6],
  ...['L', 'R'].flatMap(s => [['uarm' + s, 'uarm' + s, null, 'farm' + s, 0.055, 2.6], ['farm' + s, 'farm' + s, null, 'hand' + s, 0.045, 1.8], ['hand' + s, 'hand' + s, null, [s === 'L' ? -0.04 : 0.04, -0.1, -0.1], 0.04, 0.7],
    ['thigh' + s, 'thigh' + s, null, 'shin' + s, 0.08, 8.5], ['shin' + s, 'shin' + s, null, 'foot' + s, 0.055, 4.2], ['foot' + s, 'foot' + s, [0, -0.03, 0.03], [0, -0.05, -0.19], 0.04, 1.1]])];

const v = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), tmp = [0, 0, 0];

/** Plain capsules until (or if) the real figure is not there. */
function standIn(kind, K) {
  const g = [], idx = [];
  const add = (geo, bone) => { const n = geo.attributes.position.count, si = new Uint8Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = bone; sw[i * 4] = 1; } geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.push(geo); };
  for (const [, bone, a, b, r] of SEG) { const i = BONES.indexOf(bone), j = JOINTS[i], p = new THREE.Vector3(...(a || [0, 0, 0])), e = typeof b === 'string' ? new THREE.Vector3(...JOINTS[BONES.indexOf(b)]).sub(v.set(...j)) : new THREE.Vector3(...b), d = e.clone().sub(p), c = new THREE.CapsuleGeometry(r, d.length(), 3, 8); c.applyQuaternion(q.setFromUnitVectors(up, d.clone().normalize())); c.translate(...p.add(e).multiplyScalar(0.5)); c.translate(...j); c.scale(K, K, K); add(c, i); }
  let n = 0, m = 0; for (const x of g) { n += x.attributes.position.count; m += x.index.count; }
  const out = new THREE.BufferGeometry(), index = new Uint16Array(m); let vo = 0, io = 0;
  for (const [name, size, T] of [['position', 3, Float32Array], ['normal', 3, Float32Array], ['skinIndex', 4, Uint8Array], ['skinWeight', 4, Float32Array]]) { const A = new T(n * size); let o = 0; for (const x of g) { A.set(x.attributes[name].array, o); o += x.attributes[name].array.length; } out.setAttribute(name, new THREE.BufferAttribute(A, size)); }
  for (const x of g) { for (const i of x.index.array) index[io++] = i + vo; vo += x.attributes.position.count; } out.setIndex(new THREE.BufferAttribute(index, 1));
  const weapon = new THREE.CylinderGeometry(0.013, 0.016, 1.05, 6).translate(0, 0.27, 0); if (KINDS[kind].weapon === 'yari') weapon.scale(1, 2.3, 1); weapon.scale(K, K, K);
  return { geometry: out, material: new THREE.MeshStandardMaterial({ color: { hero: 0x16292b, ronin: 0x4a4036, spearman: 0x30261e, shadow: 0x14141a, boss: 0x2a0c0a }[kind], roughness: 0.6 }), weapon, weaponMaterial: new THREE.MeshStandardMaterial({ color: 0x999999, metalness: 1, roughness: 0.3 }), extra: [] };
}

let index = null;
/** Figure from assets/characters: one binary for body and weapon, three textures shared by both. */
async function load(kind, K, renderer) {
  index ??= fetch(BASE + 'characters.json').then(r => r.ok ? r.json() : Promise.reject(new Error('no figures')));
  const all = await index, m = all[kind]; if (!m) throw new Error('no figure ' + kind);
  const picture = async (name, srgb) => { const b = await (await fetch(BASE + kind + '-' + name + '.webp')).blob(), t = new THREE.Texture(await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })); t.flipY = false; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  const [buf, colour, normal, orm] = await Promise.all([fetch(BASE + kind + '.bin').then(r => r.arrayBuffer()), picture('colour', true), picture('normal'), picture('orm')]);
  const shape = (g, skinned) => { let o = g.at; const n = g.verts, take = (T, size) => { const a = new T(buf, o, n * size); o += Math.ceil(a.byteLength / 4) * 4; return a; };
    const q = take(Uint16Array, 4), pos = new Float32Array(n * 3); for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) pos[i * 3 + k] = (g.lo[k] + q[i * 4 + k] / 65535 * g.span[k]) * K;
    const mk = full => { const x = new THREE.BufferGeometry(); x.setAttribute('position', P); x.setAttribute('normal', N); x.setAttribute('uv', U); if (skinned) { x.setAttribute('skinIndex', SI); x.setAttribute('skinWeight', SW); } x.setIndex(new THREE.BufferAttribute(full, 1)); x.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, K, 0), 3 * K); return x; };
    const P = new THREE.BufferAttribute(pos, 3), N = new THREE.BufferAttribute(take(Int8Array, 4), 4, true), U = new THREE.BufferAttribute(take(Uint16Array, 2), 2, true); let SI, SW; if (skinned) { SI = new THREE.BufferAttribute(take(Uint8Array, 4), 4); SW = new THREE.BufferAttribute(take(Uint8Array, 4), 4, true); }
    const T = g.wide ? Uint32Array : Uint16Array, all = new T(buf, o, g.full + g.low); return [mk(all.subarray(0, g.full)), mk(all.subarray(g.full))]; };
  const material = new THREE.MeshStandardMaterial({ map: colour, normalMap: normal, roughnessMap: orm, metalnessMap: orm, aoMap: orm, roughness: 1, metalness: 1, side: THREE.DoubleSide }); material.shadowSide = THREE.DoubleSide; material.name = kind; patchLight(material);
  if (m.glow) { material.emissive = new THREE.Color(...m.glow); material.emissiveMap = await picture('glow', true); }
  const body = shape(m.body, true), weapon = m.weapon ? shape(m.weapon, false) : null; if (weapon) for (const w of weapon) w.computeBoundingSphere();
  return { geometry: body[0], coarse: body[1], material, weapon: weapon?.[0], weaponCoarse: weapon?.[1], weaponMaterial: material, extra: m.extra, ready: true };
}

/** The climb leads towards the sun, so the eye always sees the dark side of every fighter. As on a film set: a soft fill from the camera and the sun's warm edge. */
function patchLight(m) {
  m.onBeforeCompile = s => { s.uniforms.uSunW = { value: SUN_DIR }; s.fragmentShader = 'uniform vec3 uSunW;\n' + s.fragmentShader.replace('#include <opaque_fragment>', `{ vec3 V = normalize(vViewPosition), S = normalize((viewMatrix * vec4(uSunW, 0.0)).xyz); float nv = saturate(dot(normal, V)), ao = 1.0;
      #ifdef USE_AOMAP
      ao = ambientOcclusion;
      #endif
      float back = smoothstep(0.1, 0.9, -dot(V, S)), edge = pow(1.0 - nv, 3.0) * smoothstep(-0.35, 0.45, dot(normal, S));
      outgoingLight += (material.diffuseContribution * (0.35 + 0.65 * nv) * vec3(0.27, 0.24, 0.21) + material.specularColorBlended * nv * nv * nv * nv * vec3(0.22, 0.21, 0.2)) * (0.45 + 0.55 * back) * ao + vec3(1.0, 0.66, 0.36) * edge * (0.06 + 0.5 * back) * ao * (0.25 + diffuseColor.rgb) * 1.0; }
    #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => 'fighter';
}

// ---- things that hang: each is a stiff rod on one bone, moved by gravity, wind, its own inertia and the limbs under it
class Hanging {
  constructor(view, list) {
    this.view = view; const K = view.K, id = n => view.bones.find(b => b.name === n), J = n => new THREE.Vector3(...JOINTS[BONES.indexOf(n)]);
    this.rods = list.map(e => { const tip = new THREE.Vector3(...e.tip), side = e.at[0] > 0.03 ? 'R' : e.at[0] < -0.03 ? 'L' : ''; return { e, bone: id(e.name), parent: id(e.parent), rest: tip.clone().normalize(), len: tip.length() * K, dir: tip.clone().normalize(), vel: new THREE.Vector3(), hit: e.hit, side, limbs: (e.hit === 'thigh' ? (side ? ['thigh' + side] : ['thighL', 'thighR']) : e.hit === 'arm' ? ['uarm' + (e.at[0] > 0 ? 'R' : 'L')] : []).map(n => ({ bone: id(n), axis: J(n.startsWith('thigh') ? 'shin' + n.at(-1) : 'farm' + n.at(-1)).sub(J(n)).normalize(), pad: e.hit === 'arm' ? 0.35 : 0.26 })), at: new THREE.Vector3(), last: new THREE.Vector3(), pv: new THREE.Vector3(), front: e.at[2] < -0.03 ? -1 : e.at[2] > 0.03 ? 1 : 0, first: true }; });
  }
  update(dt, a, time) {
    const n = Math.min(3, Math.max(1, Math.ceil(dt / 0.02))), h = dt / n, o = this.view.object3D, w = gust(o.position.x, o.position.z, time) * 2.2;
    for (const r of this.rods) {
      r.parent.getWorldQuaternion(q); up3.copy(r.rest).applyQuaternion(q); // rest direction in the world
      r.bone.getWorldPosition(r.at); if (r.first || dt > 0.09 || r.at.distanceToSquared(r.last) > 1) { r.dir.copy(up3); r.vel.set(0, 0, 0); r.last.copy(r.at); r.pv.set(0, 0, 0); r.first = false; }
      acc.copy(r.at).sub(r.last).divideScalar(Math.max(dt, 1e-4)); r.last.copy(r.at); f3.copy(acc).sub(r.pv).divideScalar(Math.max(dt, 1e-4)); r.pv.copy(acc); if (f3.lengthSq() > 2500) f3.setLength(50); // pull of the moving body
      const L = r.len, stiff = r.e.stiff, damp = r.e.damp;
      for (let i = 0; i < n; i++) {
        force.copy(up3).sub(r.dir).multiplyScalar(stiff); force.y -= 9.8 / L * (r.e.weight ?? 0.5); force.addScaledVector(f3, -0.35 / L * (r.e.inertia ?? 0.6)); // spring to its place, weight, inertia
        wind.set(WIND_DIR[0] * w, 0, WIND_DIR[1] * w).sub(acc).addScaledVector(r.vel, -L); force.addScaledVector(wind, (r.e.air ?? 0.25) / L);
        force.addScaledVector(r.vel, -damp); r.vel.addScaledVector(force, h); r.vel.addScaledVector(r.dir, -r.vel.dot(r.dir)); if (r.vel.lengthSq() > 400) r.vel.setLength(20); r.dir.addScaledVector(r.vel, h).normalize();
      }
      for (const l of r.limbs) { // a raised thigh or arm carries the plate in front of it
        l.bone.getWorldQuaternion(q2); ax.copy(l.axis).applyQuaternion(q2); // outward = away from the limb, on the plate's side of the body
        if (r.hit === 'arm') out3.set(r.e.at[0] > 0 ? 1 : -1, 0.6, 0).applyQuaternion(q); else out3.set(r.e.at[0] * 3, 0, r.e.at[2] * 4).normalize().applyQuaternion(q);
        out3.addScaledVector(ax, -out3.dot(ax)); if (out3.lengthSq() < 1e-4) continue; out3.normalize(); const d = r.dir.dot(out3); if (d < l.pad * 0.25) { r.dir.addScaledVector(out3, l.pad * 0.25 - d).normalize(); const vn = r.vel.dot(out3); if (vn < 0) r.vel.addScaledVector(out3, -vn); }
      }
      const c = r.dir.dot(up3), lim = r.e.limit ?? 0.0; if (c < lim) { r.dir.addScaledVector(up3, lim - c + 0.02).normalize(); }
      q3.setFromUnitVectors(up3, r.dir); q2.copy(q).invert(); r.bone.quaternion.copy(q2).multiply(q3).multiply(q); r.bone.updateMatrixWorld(true);
    }
  }
}
const up3 = new THREE.Vector3(), acc = new THREE.Vector3(), f3 = new THREE.Vector3(), force = new THREE.Vector3(), wind = new THREE.Vector3(), ax = new THREE.Vector3(), out3 = new THREE.Vector3(), q3 = new THREE.Quaternion();

class View {
  constructor(kind, seed, ctx, kit) {
    this.kind = kind; this.ctx = ctx; this.K = SIZE[kind]; this.ragdoll = false; this.wasRagdoll = false; this.blend = 0;
    this.poser = new Poser(kind, KINDS[kind].weapon, this.K, seed, ctx?.ground || ground);
    this.object3D = new THREE.Group(); this.object3D.name = kind; this.kit(kit);
  }
  kit(kit) { // build the skeleton and meshes from loaded parts (again when the real figure arrives)
    const K = this.K, o = this.object3D; o.clear(); this.parts = kit;
    const list = [...BONES.map((name, i) => ({ name, parent: PARENT[i], at: JOINTS[i] })), ...kit.extra.map(e => ({ ...e, parent: 0 }))], id = Object.fromEntries(list.map((b, i) => [b.name, i])); kit.extra.forEach((e, i) => { list[BONES.length + i].parent = id[e.parent]; });
    this.bones = list.map(b => { const x = new THREE.Bone(); x.name = b.name; return x; }); const inv = list.map(b => new THREE.Matrix4().makeTranslation(-b.at[0] * K, -b.at[1] * K, -b.at[2] * K));
    list.forEach((b, i) => { const p = b.parent; if (p < 0) { this.bones[i].position.set(b.at[0], b.at[1], b.at[2]).multiplyScalar(K); o.add(this.bones[i]); } else { this.bones[i].position.set(b.at[0] - list[p].at[0], b.at[1] - list[p].at[1], b.at[2] - list[p].at[2]).multiplyScalar(K); this.bones[p].add(this.bones[i]); } });
    this.skeleton = new THREE.Skeleton(this.bones, inv);
    const m = this.mesh = new THREE.SkinnedMesh(kit.geometry, kit.material); m.bind(this.skeleton, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9 * K, 0), 1.35 * K); o.add(m);
    this.hand = this.bones[id.handR]; const w = this.weapon = new THREE.Mesh(kit.weapon, kit.weaponMaterial); w.castShadow = true; w.receiveShadow = true; this.hand.add(w);
    this.segments = SEG.map(([name, bone, a, b, r, mass]) => { const i = id[bone], j = list[i].at, e = typeof b === 'string' ? list[id[b]].at.map((c, k) => c - j[k]) : b; return { name, bone: this.bones[i], a: new THREE.Vector3(...(a || [0, 0, 0])).multiplyScalar(K), b: new THREE.Vector3(...e).multiplyScalar(K), radius: r * K, mass: mass * K ** 3 }; });
    this.keep = this.bones.slice(0, BONES.length).map(() => new THREE.Quaternion()); this.keepP ??= new THREE.Vector3(); this.hanging = kit.extra.length ? new Hanging(this, kit.extra) : null; this.lod = 0;
  }
  update(dt, a) {
    const { poser, object3D: o, bones, K } = this;
    if (this.ragdoll) { this.wasRagdoll = true; this.after(dt, a); return; } // falls.js writes the bones
    if (this.wasRagdoll) { // take over from the fall: the lying pose melts into the rules' pose
      this.wasRagdoll = false; this.blend = 1; bones[0].getWorldPosition(this.keepP); bones[0].getWorldQuaternion(this.keep[0]); for (let i = 1; i < BONES.length; i++) this.keep[i].copy(bones[i].quaternion); poser.reset(a);
    }
    poser.update(dt, a); const r = poser.root; o.position.set(r.x, r.y, r.z); o.rotation.y = r.yaw;
    const P = poser.P, Q = poser.Q; bones[0].position.set(P[0][0], P[0][1], P[0][2]).multiplyScalar(K); bones[0].quaternion.fromArray(Q[0]);
    for (let i = 1; i < BONES.length; i++) { qinv(tq, Q[PARENT[i]]); qmul(tq, tq, Q[i]); bones[i].quaternion.fromArray(tq); }
    // weapon in the space of the right hand
    qinv(tq, Q[12]); tmp[0] = poser.wp[0] - P[12][0]; tmp[1] = poser.wp[1] - P[12][1]; tmp[2] = poser.wp[2] - P[12][2]; rot(tmp, tq, tmp); this.weapon.position.set(tmp[0] * K, tmp[1] * K, tmp[2] * K); qmul(tq, tq, poser.wq); this.weapon.quaternion.fromArray(tq); this.weapon.visible = poser.release > 0;
    if (this.blend > 0) { this.blend = Math.max(0, this.blend - dt / 0.55); const k = this.blend * this.blend * (3 - 2 * this.blend); o.updateMatrixWorld(true); q.setFromAxisAngle(up, -r.yaw).multiply(this.keep[0]); bones[0].quaternion.slerp(q, k); v.copy(this.keepP); o.worldToLocal(v); if (v.length() < 3) bones[0].position.lerp(v, k); for (let i = 1; i < BONES.length; i++) bones[i].quaternion.slerp(this.keep[i], k); }
    this.after(dt, a);
  }
  after(dt, a) {
    const s = this.mesh.boundingSphere; s.center.copy(this.bones[0].position); this.object3D.updateMatrixWorld(true); this.hanging?.update(dt, a, this.ctx?.time ?? this.poser.time);
    const kit = this.parts, cam = this.ctx?.camera; if (kit.coarse && cam) { const d = cam.position.distanceTo(this.object3D.position) / this.K, lod = d > (this.lod ? 10 : 12) * (0.5 + (this.ctx.detail ?? 1)) ? 1 : 0; if (lod !== this.lod) { this.lod = lod; this.mesh.geometry = lod ? kit.coarse : kit.geometry; this.weapon.geometry = lod ? kit.weaponCoarse : kit.weapon; } }
  }
  /** World points of the edge: near the guard, at the tip. */
  blade(a, b) { const [n, f] = LEN[KINDS[this.kind].weapon], m = this.weapon.matrixWorld; a.set(0, n * this.K, 0).applyMatrix4(m); b.set(0, f * this.K, 0).applyMatrix4(m); }
  dispose() { this.object3D.removeFromParent(); this.skeleton.dispose(); }
}
const tq = [0, 0, 0, 1];

export async function createCharacters(ctx = {}) {
  const kits = {}, views = new Set(), wait = {}, kinds = Object.keys(KINDS);
  const get = k => wait[k] ??= load(k, SIZE[k]).then(kit => { kits[k] = kit; for (const v of views) if (v.kind === k) v.kit(kit); ctx.progress?.('characters', kinds.filter(n => kits[n]?.ready).length / kinds.length); return kit; }, e => { console.warn('figure', k, e.message); return kits[k]; });
  for (const k of kinds) kits[k] = standIn(k, SIZE[k]);
  if (ctx.hero !== false) await get('hero'); // the hero is in the first view, the others follow while the menu is open
  const loaded = kinds.reduce((p, k) => p.then(() => get(k)), Promise.resolve());
  return {
    loaded, ready: get,
    spawn(kind, seed = 1) { const w = new View(kind, seed, ctx, kits[kind]); views.add(w); if (!kits[kind].ready) get(kind); const d = w.dispose.bind(w); w.dispose = () => { views.delete(w); d(); }; return w; },
    /** Compile shaders and send all textures to the card before the first fight. */
    async warm(renderer = ctx.renderer) { await loaded; const s = new THREE.Scene(); for (const k of kinds) s.add(new View(k, 1, ctx, kits[k]).object3D); if (!renderer) return; for (const k of kinds) for (const n of ['map', 'normalMap', 'roughnessMap']) { const t = kits[k].material[n]; if (t) { renderer.initTexture(t); await new Promise(r => setTimeout(r)); } } if (ctx.camera) await renderer.compileAsync(s, ctx.camera, ctx.scene); },
    setDetail(d) { ctx.detail = d; }, stats: () => ({ figures: views.size, triangles: [...views].reduce((n, v) => n + v.mesh.geometry.index.count / 3 + v.weapon.geometry.index.count / 3, 0), draws: views.size * 2 }),
  };
}
