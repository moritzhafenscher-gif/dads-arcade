// A man moved by rules, not by recorded clips: feet stay where they touch, knees and elbows are solved, springs carry the weight.
// Every bone stands on its own in the space of the figure (-z = forward, +x = right), so a pose is simply: where are hips, chest, head, hands and feet.
import * as THREE from 'three';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), { min, max, abs, sin, cos, PI, floor, exp, hypot } = Math, lim = (v, a, b) => v < a ? a : v > b ? b : v, ss = u => (u = lim(u, 0, 1)) * u * (3 - 2 * u), mix = (a, b, u) => a + (b - a) * u;
const m1 = new THREE.Matrix4(), X = V(), Y = V(), Z = V(), t1 = V(), t2 = V(), t3 = V(), e1 = new THREE.Euler();
const basis = (dir, pole, out) => { Y.copy(dir).normalize(); X.crossVectors(pole, Y); if (X.lengthSq() < 1e-8) X.set(1, 0, 0); X.normalize(); Z.crossVectors(X, Y); return out.setFromRotationMatrix(m1.makeBasis(X, Y, Z)); };
/** A number that follows its wish like a mass on a damped spring. */
export const spring = (v = 0) => ({ v, d: 0, to(w, k, dt, z = 1) { const n = max(1, Math.ceil(dt * 120)); dt /= n; for (let i = 0; i < n; i++) { this.d += ((w - this.v) * k * k - 2 * z * k * this.d) * dt; this.v += this.d * dt; } return this.v; } });
const FWD = V(0, 0, -1), BACK = V(0, 0, 1);

export function createBiped(geometry, extra, material) {
  const N = extra.bones, J = {}, bone = {}, root = new THREE.Group(), bones = N.map((n, i) => { J[n] = V(...extra.joints[i]); const b = new THREE.Bone(); b.name = n; root.add(b); return bone[n] = b; });
  const mesh = new THREE.SkinnedMesh(geometry, material); mesh.bind(new THREE.Skeleton(bones, N.map(n => new THREE.Matrix4().makeTranslation(-J[n].x, -J[n].y, -J[n].z))), new THREE.Matrix4()); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; root.add(mesh);
  const limb = (a, b, c, pole) => { const d1 = J[b].clone().sub(J[a]), d2 = J[c].clone().sub(J[b]); return { a, b, c, l1: d1.length(), l2: d2.length(), i1: basis(d1, pole, Q()).invert(), i2: basis(d2, pole, Q()).invert() }; };
  const L = { armL: limb('uarmL', 'farmL', 'handL', BACK), armR: limb('uarmR', 'farmR', 'handR', BACK), legL: limb('thighL', 'shinL', 'footL', FWD), legR: limb('thighR', 'shinR', 'footR', FWD) };
  const q1 = Q();
  /** Bends a limb from where it hangs to the target; pole = side to which knee or elbow points. mid = the joint itself, where known. */
  function reach(l, from, to, pole, mid) {
    t1.subVectors(to, from); let d = t1.length(), D = lim(d, abs(l.l1 - l.l2) + .02, l.l1 + l.l2 - .004); t1.multiplyScalar(1 / max(d, 1e-5)); const k = (l.l1 * l.l1 - l.l2 * l.l2 + D * D) / (2 * D), h = Math.sqrt(max(0, l.l1 * l.l1 - k * k));
    t2.copy(pole).addScaledVector(t1, -pole.dot(t1)); if (t2.lengthSq() < 1e-6) t2.set(0, 0, 1).addScaledVector(t1, -t1.z); t2.normalize(); if (mid) { t3.copy(mid); } else t3.copy(from).addScaledVector(t1, k).addScaledVector(t2, h);
    const p = mid ? t2.subVectors(mid, t1.copy(from).lerp(to, .5)).clone() : t2.clone(); if (mid && p.lengthSq() < 1e-4) p.copy(pole); const A = bone[l.a], B = bone[l.b], C = bone[l.c], end = mid ? to : t1.multiplyScalar(D).add(from);
    A.position.copy(from); A.quaternion.copy(basis(Y.subVectors(t3, from).clone(), p, q1)).multiply(l.i1); B.position.copy(t3); C.position.copy(end); B.quaternion.copy(basis(Y.subVectors(end, t3).clone(), p, q1)).multiply(l.i2);
  }
  // the pose of this picture
  const P = { hip: V(), hq: Q(), sq: Q(), cq: Q(), nq: Q(), hL: V(), hR: V(), fL: V(), fR: V(), pitchL: 0, pitchR: 0, eL: V(-.3, -.2, 1), eR: V(.3, -.2, 1), kL: V(-.1, 0, -1), kR: V(.1, 0, -1), hqL: null, hqR: null, out: 0 }, sh = { L: V(), R: V() };
  const put = (n, from, base, q) => { const b = bone[n]; b.position.copy(J[n]).sub(J[from]).applyQuaternion(base).add(bone[from].position); b.quaternion.copy(q); };
  function trunk() { bone.hips.position.copy(P.hip); bone.hips.quaternion.copy(P.hq); put('spine', 'hips', P.hq, P.sq); put('chest', 'spine', P.sq, P.cq); put('head', 'chest', P.cq, P.nq); for (const s of ['L', 'R']) sh[s].copy(J['uarm' + s]).sub(J.chest).applyQuaternion(P.cq).add(bone.chest.position); }
  function solve() {
    trunk(); for (const s of ['L', 'R']) { const f = t3.copy(J['thigh' + s]).sub(J.hips).applyQuaternion(P.hq).add(P.hip).clone(); reach(L['leg' + s], f, P['f' + s], P['k' + s]); bone['foot' + s].quaternion.setFromEuler(e1.set(P['pitch' + s], (s === 'L' ? 1 : -1) * (.09 + P.out), 0, 'YXZ')); reach(L['arm' + s], sh[s], P['h' + s], P['e' + s]); const h = bone['hand' + s]; h.quaternion.copy(bone['farm' + s].quaternion); if (P['hq' + s]) h.quaternion.slerp(P['hq' + s], .8); }
  }
  const S = { air: spring(), sq: spring(), lean: spring(), side: spring(), run: spring(), climb: spring(), look: spring(), work: spring(), cheer: spring(), crouch: spring() }; let phase = 0, idle = Math.random() * 9, wasGround = true, was = 0, wasYaw = null;
  const legAt = (p, run, st, v) => { // one leg of a step: place, height, pitch
    const D = mix(.62, .36, run), half = st * D / 2; p -= floor(p); let z, y, a; if (p < D) { const u = p / D; z = -half + 2 * half * u; const off = ss((u - .55) / .45); y = .0 + off * (.055 + .05 * run); a = -off * (.55 + .25 * run) + (1 - ss(u / .18)) * .22; } else { const u = (p - D) / (1 - D), w = ss(u); z = half - 2 * half * w + sin(PI * u) * .10 * run; y = (.055 + .05 * run) * (1 - u) + sin(PI * min(1, u * 1.08)) * (.06 + .27 * run * (1 - .45 * u)); a = mix(-(.55 + .25 * run) - .55 * run * sin(PI * min(1, u * 1.6)), .22, ss(u * 1.25)); } return { z: z - .03 * run, y, a }; };
  const euler = (q, x, y, z) => q.setFromEuler(e1.set(x, y, z, 'YXZ'));
  const api = { object3D: root, mesh, bone, J, P, solve, limb: reach, L, sh, springs: S,
    /** a: { speed, ground, vy, yaw, slope (rise per metre ahead), cross (rise per metre to the right), climb: null | metres climbed, tool: null | { a: V, d: V } lower hand and direction of a shaft, look: yaw of the head, cheer, scared } */
    update(dt, a) {
      const v = a.speed || 0, run = ss((v - 1.6) / 3), st = mix(1.15, 2.35, run), air = S.air.to(a.ground || a.climb !== null && a.climb !== undefined ? 0 : 1, 16, dt), cl = S.climb.to(a.climb != null ? 1 : 0, 18, dt), work = S.work.to(a.tool ? 1 : 0, 14, dt), cheer = S.cheer.to(a.cheer ? 1 : 0, 9, dt, .7); idle += dt;
      if (a.ground) phase += v * dt / st; else phase += dt * .25; const mv = ss(v / .8), acc = dt ? lim((v - was) / dt, -25, 25) : 0; was += (v - was) * min(1, dt * 12); const turn = wasYaw === null || !dt ? 0 : lim(((a.yaw - wasYaw + 3 * PI) % (2 * PI) - PI) / dt, -7, 7); wasYaw = a.yaw;
      if (a.ground && !wasGround) S.sq.d -= lim(a.hit || 1, .3, 1.6) * 1.9; wasGround = a.ground; const sq = lim(S.sq.to(0, 15, dt, .75), -.32, .1), lean = S.lean.to(.035 + run * .2 + acc * .010, 11, dt, .8), side = S.side.to(-turn * .035 * (.3 + run), 10, dt), fear = S.crouch.to(a.scared ? 1 : 0, 10, dt);
      const A = phase, l = legAt(A, run, st * mv, v), r = legAt(A + .5, run, st * mv, v), bob = cos(4 * PI * (A - .02)) * mix(.012, .035, run) * mv, sw = sin(2 * PI * (A + .1)), brea = sin(idle * 1.7) * .006, sway = sin(idle * .55) * .018 * (1 - mv);
      // feet
      const up = .085, g = (x, z) => -z * (a.slope || 0) + x * (a.cross || 0), spread = mix(.125, .075, run), feet = [[P.fL, l, -1, 'pitchL'], [P.fR, r, 1, 'pitchR']];
      for (const [f, q, s, pk] of feet) { const still = 1 - mv, x = s * (spread + .03 * still) , z = q.z * mv + .02 * s * still; f.set(x, up + q.y * mv + g(x, z), z); let pa = q.a * mv + Math.atan(a.slope || 0);
        if (air > .01) { const ahead = s > 0 ? 1 : -1, rise = lim((a.vy || 0) / 6, -1, 1), tz = ahead > 0 ? -.26 - .08 * rise : .34 + .06 * rise, ty = .085 + (ahead > 0 ? .36 : .22) * (.55 + .45 * max(rise, -.1)) ; f.lerp(t1.set(s * .1, ty, tz), air); pa = mix(pa, ahead > 0 ? -.15 : -.85, air); }
        if (cl > .01) { const o = s > 0 ? 0 : .3, u = ((a.climb || 0) + o) / .6, k = floor(u), y = (k + ss((u - k - .5) / .5)) * .6 - o - (a.climb || 0) + .42; f.lerp(t1.set(s * .13, y, -.24 + .12 * sin(PI * lim((u - k - .5) / .5, 0, 1))), cl); pa = mix(pa, .1, cl); } P[pk] = pa; }
      // trunk
      const drop = -.022 - .045 * run + bob + sq + brea * .5 - .06 * air - .10 * fear - .07 * work * (1 - mv * .5) - .03 * cl; P.hip.set(sway + side * .25, .95 + drop + (sq < 0 ? 0 : 0), lean * -.05 + (1 - cl) * .0 + cl * .12 - sq * .15);
      const tw = sw * (.10 + .14 * run) * mv * (1 - air), pitch = -lean - .12 * air * lim(1 - (a.vy || 0) / 8, 0, 1.4) + sq * .9 - .16 * fear; const wt = a.twist || 0, wp = a.stoop || 0;
      euler(P.hq, pitch * .45 - wp * .25, tw + wt * .3, side * .5 + sin(2 * PI * A) * .04 * mv); euler(P.sq, pitch * .8 - wp * .6, tw * .2 + wt * .6, side * .8); euler(P.cq, pitch * .95 - wp, -tw * .9 + wt + sway, side - sin(2 * PI * A) * .02 * mv); const look = S.look.to(lim(a.look || 0, -1.1, 1.1), 9, dt); euler(P.nq, pitch * .25 - wp * .45 + (a.nod || 0) + cl * .12, look + wt * .5, side * .4);
      trunk();
      // hands
      for (const s of [-1, 1]) { const k = s < 0 ? 'L' : 'R', H = P['h' + k], w = s * sw * mv, E = P['e' + k], o = sh[k];
        H.set(o.x + s * mix(.07, .03, run) - s * .06 * run * lim(-w, 0, 1), o.y - mix(.53, .30, run) + abs(w) * .05 + lim(-w, -.5, 1) * .12 * run, o.z - mix(.07, .24, run) * (.4 + .6 * mv) + w * mix(.20, .30, run)); E.set(s * .35, -.15, 1);
        if (air > .01) H.lerp(t1.set(o.x + s * .30, o.y + .02 + lim((a.vy || 0) / 9, -.1, .25) * (s > 0 ? 1 : .5), o.z - (s > 0 ? .1 : .32)), air * .9); if (fear > .01) H.lerp(t1.set(s * .13, o.y + .12, o.z - .34), fear);
        if (cheer > .01) { H.lerp(t1.set(o.x + s * .16, o.y + .52 + .06 * sin(idle * 9 + s), o.z - .05), cheer); E.lerp(t1.set(s, 0, -.1), cheer); }
        if (cl > .01) { const q = s > 0 ? .3 : 0, u = ((a.climb || 0) + q) / .6, n = floor(u), y = (n + ss((u - n - .5) / .5)) * .6 - q - (a.climb || 0) + 1.62; H.lerp(t1.set(s * .2, y, -.30 + .08 * sin(PI * lim((u - n - .5) / .5, 0, 1))), cl); E.lerp(t1.set(s * .8, -.8, .6), cl); }
        if (a.tool && work > .01) { t1.copy(a.tool.a).addScaledVector(a.tool.d, s > 0 ? a.tool.grip ?? .3 : .02); H.lerp(t1, work); E.lerp(t2.set(s * .9, -.7, .25), work); } }
      solve();
    },
    /** Places of the joints in the space of the parent of this figure, for a fall. */
    joints(out = []) { root.updateMatrix(); const g = (n, i, o = null) => { const v = out[i] ||= V(); v.copy(o || bone[n].position).applyMatrix4(root.matrix); }; g('hips', 0); g('', 1, t3.copy(J.head).sub(J.chest).applyQuaternion(P.cq).add(bone.chest.position)); g('', 2, t3.set(0, .17, 0).applyQuaternion(P.nq).add(bone.head.position)); ['uarmL', 'uarmR', 'farmL', 'farmR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'].forEach((n, i) => g(n, i + 3)); return out; },
    /** Draws the figure from joints that physics has moved. The root then stands at 0. */
    fromJoints(p) {
      root.position.set(0, 0, 0); root.rotation.set(0, 0, 0); const up = t1.subVectors(p[1], p[0]).clone(), rH = t2.subVectors(p[10], p[9]).clone(), rS = t3.subVectors(p[4], p[3]).clone(), face = (u, r, q) => { Y.copy(u).normalize(); Z.crossVectors(r, Y).normalize(); X.crossVectors(Y, Z); return q.setFromRotationMatrix(m1.makeBasis(X, Y, Z)); };
      face(up, rH, P.hq); face(up, rS, P.cq); P.sq.copy(P.hq).slerp(P.cq, .5); P.hip.copy(J.hips).sub(t1.addVectors(J.thighL, J.thighR).multiplyScalar(.5)).applyQuaternion(P.hq).add(t2.addVectors(p[9], p[10]).multiplyScalar(.5)); face(t1.subVectors(p[2], p[1]).clone(), rS, P.nq); trunk(); bone.head.position.copy(p[1]);
      reach(L.armL, p[3], p[7], BACK, p[5]); reach(L.armR, p[4], p[8], BACK, p[6]); reach(L.legL, p[9], p[13], FWD, p[11]); reach(L.legR, p[10], p[14], FWD, p[12]); for (const s of ['L', 'R']) { bone['hand' + s].quaternion.copy(bone['farm' + s].quaternion); bone['foot' + s].quaternion.copy(bone['shin' + s].quaternion); }
    } };
  return api;
}
/** A body without will: points, kept together by rods, that gravity pulls. floor(x, z, y) gives the height of what is below, or null. */
export function createRagdoll() {
  const R = [.13, .11, .11, .08, .08, .06, .06, .05, .05, .10, .10, .07, .07, .07, .07], RODS = [[0, 1], [1, 2], [1, 3], [1, 4], [3, 4], [0, 9], [0, 10], [9, 10], [3, 9], [4, 10], [3, 10], [4, 9], [3, 5], [5, 7], [4, 6], [6, 8], [9, 11], [11, 13], [10, 12], [12, 14], [2, 3], [2, 4]], FAR = [[3, 7, .28], [4, 8, .28], [9, 13, .38], [10, 14, .38], [11, 12, .14], [13, 14, .14], [7, 0, .22], [8, 0, .22], [2, 0, .58], [11, 1, .42], [12, 1, .42]];
  const p = R.map(() => V()), o = R.map(() => V()), len = RODS.map(() => 0), d = V(); let left = 0; const H = 1 / 180;
  return { p, on: false, hits: [],
    start(joints, vel, spin = 0) { joints.forEach((j, i) => { p[i].copy(j); const rel = j.y - joints[0].y; o[i].copy(j).addScaledVector(vel, -H * (1 + rel * spin) * (.9 + Math.random() * .2)); }); RODS.forEach(([a, b], i) => { len[i] = p[a].distanceTo(p[b]); }); this.on = true; left = 0; },
    update(dt, floor) { this.hits.length = 0; left += min(dt, .1); while (left > H) { left -= H;
        for (let i = 0; i < p.length; i++) { const a = p[i], x = a.x, y = a.y, z = a.z; a.x += (a.x - o[i].x) * .9985; a.y += (a.y - o[i].y) * .9985 - 15 * H * H; a.z += (a.z - o[i].z) * .9985; o[i].set(x, y, z); }
        for (let k = 0; k < 7; k++) { RODS.forEach(([a, b], i) => { d.subVectors(p[b], p[a]); const l = d.length() || 1e-5; d.multiplyScalar((l - len[i]) / l * .5); p[a].add(d); p[b].sub(d); }); for (const [a, b, m] of FAR) { d.subVectors(p[b], p[a]); const l = d.length() || 1e-5; if (l < m) { d.multiplyScalar((l - m) / l * .3); p[a].add(d); p[b].sub(d); } } }
        for (let i = 0; i < p.length; i++) { const y = floor(p[i].x, p[i].z, p[i].y); if (y === null || p[i].y > y + R[i] || p[i].y < y - .8) continue; const vy = (p[i].y - o[i].y) / H; if (vy < -1.6) this.hits.push({ i, x: p[i].x, y, z: p[i].z, f: min(1, -vy / 7) }); p[i].y = y + R[i]; o[i].y = p[i].y + max(0, -vy) * H * -.12; o[i].x += (p[i].x - o[i].x) * .16; o[i].z += (p[i].z - o[i].z) * .16; } } } };
}
