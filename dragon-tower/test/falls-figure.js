// A stand-in fighter for tests: the same `segments` as js/characters.js, with bones in between (collar bone, neck).
import * as THREE from 'three';
import { KINDS } from '../js/moves.js';
const v = (x, y, z) => new THREE.Vector3(x, y, z);
const COLOR = { hero: 0x39485a, ronin: 0x6a4a34, spearman: 0x5b5f3c, shadow: 0x2c2c33, boss: 0x7a2f22 };
export function createFigure(kind = 'ronin', r = Math.random) {
  const K = KINDS[kind], k = K.h / 1.78, w = kind === 'boss' ? 1.22 : 1, object3D = new THREE.Group(), bones = {}, segments = [];
  const bone = (n, up, x, y, z) => { const b = bones[n] = new THREE.Bone(); b.name = n; b.position.set(x * k, y * k, z * k); (up ? bones[up] : object3D).add(b); return b; };
  const mat = new THREE.MeshStandardMaterial({ color: COLOR[kind], roughness: 0.85 }), skin = new THREE.MeshStandardMaterial({ color: 0xa87a58, roughness: 0.7 });
  const seg = (name, b, ax, ay, az, bx, by, bz, rad, mass, m = mat) => {
    const a = v(ax, ay, az).multiplyScalar(k), e = v(bx, by, bz).multiplyScalar(k), R = rad * k * w; segments.push({ name, bone: bones[b], a, b: e, radius: R, mass });
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(R, a.distanceTo(e), 5, 12), m); mesh.position.lerpVectors(a, e, 0.5); mesh.quaternion.setFromUnitVectors(v(0, 1, 0), e.clone().sub(a).normalize()); mesh.castShadow = mesh.receiveShadow = true; bones[b].add(mesh);
  };
  bone('pelvis', null, 0, 0.98, 0); bone('belly', 'pelvis', 0, 0.1, 0); bone('chest', 'belly', 0, 0.17, 0); bone('neck', 'chest', 0, 0.27, 0); bone('head', 'neck', 0, 0.08, 0);
  seg('pelvis', 'pelvis', -0.07, 0, 0, 0.07, 0, 0, 0.12, 11); seg('belly', 'belly', -0.04, 0.05, 0, 0.04, 0.05, 0, 0.115, 9); seg('chest', 'chest', -0.07, 0.1, 0, 0.07, 0.1, 0, 0.135, 21); seg('head', 'head', 0, 0.06, 0, 0, 0.14, -0.01, 0.095, 6, skin);
  for (const [s, L] of [[-1, 'L'], [1, 'R']]) {
    bone('clavicle' + L, 'chest', 0.05 * s, 0.2, 0); bone('upperArm' + L, 'clavicle' + L, 0.14 * s, 0, 0); bone('forearm' + L, 'upperArm' + L, 0, -0.29, 0); bone('hand' + L, 'forearm' + L, 0, -0.26, 0);
    bone('thigh' + L, 'pelvis', 0.1 * s, -0.05, 0); bone('shin' + L, 'thigh' + L, 0, -0.44, 0); bone('foot' + L, 'shin' + L, 0, -0.42, 0);
    seg('upperArm' + L, 'upperArm' + L, 0, -0.03, 0, 0, -0.26, 0, 0.05, 2.5); seg('forearm' + L, 'forearm' + L, 0, -0.03, 0, 0, -0.23, 0, 0.042, 1.5, skin); seg('hand' + L, 'hand' + L, 0, -0.04, 0, 0, -0.12, 0, 0.038, 0.6, skin);
    seg('thigh' + L, 'thigh' + L, 0, -0.06, 0, 0, -0.38, 0, 0.078, 8.5); seg('shin' + L, 'shin' + L, 0, -0.05, 0, 0, -0.37, 0, 0.055, 3.9); seg('foot' + L, 'foot' + L, 0, -0.03, 0.03, 0, -0.03, -0.15, 0.04, 1.2);
  }
  const list = Object.values(bones), rest = list.map(b => ({ q: b.quaternion.clone(), p: b.position.clone() })); object3D.updateMatrixWorld(true); const skeleton = new THREE.Skeleton(list);
  const turn = (n, x, y, z) => bones[n].quaternion.setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
  return {
    object3D, segments, bones, skeleton, ragdoll: false, update() {}, dispose() {},
    /** A pose of a fight by chance: stride, bent knees and elbows, a turned and leaning trunk. */
    pose(wild = 1) {
      list.forEach((b, i) => { b.quaternion.copy(rest[i].q); b.position.copy(rest[i].p); }); const c = () => (r() - 0.5) * 2 * wild, u = () => r() * wild;
      turn('pelvis', 0.1 * c(), 0.4 * c(), 0.08 * c()); turn('belly', -0.2 * u(), 0.25 * c(), 0.1 * c()); turn('chest', -0.25 * u(), 0.3 * c(), 0.1 * c()); turn('neck', 0.1 * c(), 0.2 * c(), 0); turn('head', 0.15 * c(), 0.4 * c(), 0.1 * c());
      for (const [s, L] of [[-1, 'L'], [1, 'R']]) {
        turn('upperArm' + L, 0.2 + 1.5 * u(), 0.3 * c(), s * (0.15 + 0.9 * u())); turn('forearm' + L, 0.1 + 1.6 * u(), 0, 0); turn('hand' + L, 0.4 * c(), 0, 0.2 * c());
        const h = 0.7 * c(), kn = 0.1 + 0.9 * u(); turn('thigh' + L, h + kn / 2, -s * 0.2 * u(), s * 0.2 * u()); turn('shin' + L, -kn, 0, 0); turn('foot' + L, kn / 2 - h, 0, 0);
      }
      // stand on the lower foot
      object3D.position.set(0, 0, 0); object3D.rotation.set(0, 0, 0); object3D.updateMatrixWorld(true); let low = 9; for (const s of segments) for (const q of [s.a, s.b]) low = Math.min(low, q.clone().applyMatrix4(s.bone.matrixWorld).y - s.radius); bones.pelvis.position.y -= low;
    },
  };
}
