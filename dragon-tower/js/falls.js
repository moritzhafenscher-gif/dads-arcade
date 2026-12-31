// Falls with real physics (Jolt). Bodies start from the pose on the screen, with the real speed of the fighter and the
// blow on top, and tumble over the exact stairs. The engine sleeps when nobody falls; the normal game never needs it.
//   const falls = await createFalls(ctx)
//   falls.start(view, actor, impulse)   falls.stop(view, keepPose=false)   falls.looseThing(mesh, velocity)
//   falls.prepare(s)  falls.update(dt)  falls.focus(view, out, dt): soft pelvis for the camera, above the ground
//   falls.onImpact = (x, y, z, force 0..1, 'body'|'thing') => {}   for the sound, optional
import * as THREE from 'three';
import { KINDS } from './moves.js';
import { rng, at, locate, height, rampY, LENGTH, PARAPET_H } from './route.js';
import { loadLand, landHeight } from './land-height.js';
import { CHUNK, TILE, pathBlocks, landBlocks, groundAt, inHole } from './falls-ground.js';

const STEP = 1 / 60, MAX_FIGURES = 6, MAX_THINGS = 24, RELAX = 0.45, D = Math.PI / 180, BUDGET = 1;
const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const v1 = V(), v2 = V(), v3 = V(), v4 = V(), v5 = V(), v6 = V(), q1 = Q(), q2 = Q(), q3 = Q(), m1 = new THREE.Matrix4();
const smooth = u => u * u * (3 - 2 * u), clamp = (v, a, b) => v < a ? a : v > b ? b : v, clock = () => performance.now();

// ---- what a joint may do -------------------------------------------------------------------------------------------
// Directions are [right (away from the middle for limbs), up, forward] of the body. `rest` is the middle of the range,
// `plane` the direction in which the limb swings by `a`; across it swings by `b`. Friction in Nm for a man of 80 kg.
const JOINTS = {
  belly: { rest: [0, 1, 0], plane: [0, 0, 1], a: 28, b: 20, twist: 14, fr: 9 },
  chest: { rest: [0, 1, 0], plane: [0, 0, 1], a: 26, b: 20, twist: 20, fr: 9 },
  head: { rest: [0, 1, 0], plane: [0, 0, 1], a: 42, b: 32, twist: 55, fr: 2.2 },
  upperarm: { rest: [0.72, -0.42, 0.55], plane: [0, 1, 0], a: 74, b: 72, twist: 60, fr: 2.6 },
  hand: { rest: null, plane: [0, 0, 1], a: 48, b: 26, twist: 22, fr: 0.5 },
  thigh: { rest: [0.12, -0.77, 0.63], plane: [0, 0.63, 0.77], a: 62, b: 32, twist: 28, fr: 5 },
  foot: { rest: null, plane: [0, 1, 0], a: 38, b: 22, twist: 20, fr: 1.8 },
  forearm: { hinge: 1, max: 142, fr: 1.4 },   // folds to the front
  shin: { hinge: -1, max: 140, fr: 2.6 },     // folds to the back
};
const MASS = { pelvis: 11, belly: 9, chest: 21, head: 6, upperarm: 2.5, forearm: 1.5, hand: 0.6, thigh: 8.5, shin: 3.9, foot: 1.2 };
function part(name) {
  const n = name.toLowerCase().replace(/[^a-z]/g, '');
  for (const [k, r] of [['forearm', /fore|farm|lowerarm|elbow/], ['hand', /hand|wrist/], ['foot', /foot|ankle/], ['shin', /shin|calf|lowerleg|knee/], ['thigh', /thigh|leg/], ['upperarm', /arm|shoulder/],
    ['head', /head|neck/], ['chest', /chest|torso|ribs/], ['belly', /belly|spine|waist|abdomen/], ['pelvis', /pelvis|hip/]]) if (r.test(n)) return k;
  throw Error('falls: unknown segment ' + name);
}

// ---- load ----------------------------------------------------------------------------------------------------------
export async function loadJolt({ embedded = false } = {}) {
  let bytes = null;
  const url = new URL('../vendor/jolt/jolt.wasm', import.meta.url);
  if (!embedded) try {
    if (url.protocol === 'file:' && globalThis.process) bytes = (await import('node:fs')).readFileSync(url);
    else { const r = await fetch(url); if (r.ok) bytes = new Uint8Array(await r.arrayBuffer()); }
    if (bytes && !(bytes[0] === 0 && bytes[1] === 97 && bytes[2] === 115 && bytes[3] === 109)) bytes = null; // an error page, not wasm
  } catch { bytes = null; }
  if (!bytes) { // the packed copy inside a .js file
    const s = atob((await import('../vendor/jolt/jolt-embedded.js')).default), p = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) p[i] = s.charCodeAt(i);
    bytes = new Uint8Array(await new Response(new Blob([p]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
  }
  return (await import('../vendor/jolt/jolt.js')).default({ wasmBinary: bytes });
}

export async function createFalls(ctx = {}) {
  let J = null;
  const land = Promise.resolve(loadLand()).catch(e => console.warn('falls: no land', e));
  try { J = await loadJolt(ctx.falls); } catch (e) { console.warn('falls: no physics engine, simple falls instead.', e); }
  await land;
  return J ? physics(J, ctx) : simple(ctx);
}

// ---- bones: the same for both ways of falling ------------------------------------------------------------------------
/** Everything about a figure that never changes: tree of parts, and the axes of its joints from the bind pose. */
function rig(view) {
  const segs = view.segments, bind = new Map(), byBone = new Map(), parts = [];
  view.object3D.updateWorldMatrix(true, true);
  const read = sk => sk.bones.forEach((b, i) => { if (!bind.has(b)) bind.set(b, sk.boneInverses[i].clone().invert()); });
  if (view.skeleton) read(view.skeleton); view.object3D.traverse(o => { if (o.isSkinnedMesh) read(o.skeleton); });
  for (const s of segs) if (!byBone.has(s.bone)) { const p = { seg: s, bone: s.bone, kind: part(s.name), i: 0, up: null, link: [], bind: bind.get(s.bone) || s.bone.matrixWorld.clone() }; byBone.set(s.bone, p); parts.push(p); }
  const depth = b => { let n = 0; while ((b = b.parent)) n++; return n; };
  parts.sort((a, b) => depth(a.bone) - depth(b.bone));
  const root = parts.find(p => p.kind === 'pelvis') || parts[0]; parts.splice(parts.indexOf(root), 1); parts.unshift(root);
  parts.forEach((p, i) => {
    p.i = i; p.pos = V().setFromMatrixPosition(p.bind); p.q = Q().setFromRotationMatrix(m1.extractRotation(p.bind));
    if (i) { let b = p.bone.parent; while (b && !byBone.has(b)) { p.link.unshift(b); b = b.parent; } p.up = b ? byBone.get(b) : root; if (!b) p.link = null; }
  });
  // which way is up, forward and right, from the shape itself
  const head = parts.find(p => p.kind === 'head') || parts[1], end = (p, k, o) => o.copy(p.seg[k]).applyMatrix4(p.bind);
  const up = V().subVectors(head.pos, root.pos).normalize(), fwd = V(), right = V();
  const far = (p, o) => { end(p, 'a', v1); end(p, 'b', v2); return o.copy(v1.distanceToSquared(p.pos) > v2.distanceToSquared(p.pos) ? v1 : v2).sub(p.pos); };
  for (const p of parts) if (p.kind === 'foot') fwd.add(far(p, v3));
  fwd.addScaledVector(up, -fwd.dot(up)); if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize(); right.crossVectors(fwd, up);
  const world = (d, side) => V().addScaledVector(right, d[0] * side).addScaledVector(up, d[1]).addScaledVector(fwd, d[2]).normalize();
  const flat = (v, n) => v.addScaledVector(n, -v.dot(n)).normalize();
  for (const p of parts) {
    const kid = parts.find(k => k.up === p && (k.kind === 'shin' || k.kind === 'foot' || k.kind === 'forearm' || k.kind === 'hand'));
    p.dir = p.kind === 'pelvis' || p.kind === 'belly' || p.kind === 'chest' || p.kind === 'head' ? up.clone() : kid ? V().subVectors(kid.pos, p.pos).normalize() : far(p, V()).normalize();
    const jt = JOINTS[p.kind]; p.joint = jt; if (!p.up) continue;
    const side = Math.sign(v1.subVectors(p.pos, root.pos).dot(right)) || 1, iq = p.up.q.clone().invert(), ic = p.q.clone().invert();
    if (jt.hinge) { // axis in the parent: bends the lower limb to the front (arm) or to the back (leg)
      p.axis = v1.crossVectors(p.up.dir, v2.copy(fwd).multiplyScalar(jt.hinge)).normalize().clone().applyQuaternion(iq);
      p.dirUp = p.up.dir.clone().applyQuaternion(p.up.q.clone().invert());
    } else {
      const c = jt.rest ? world(jt.rest, side) : p.dir.clone(), pl = flat(world(jt.plane, side), c);
      p.tw2 = p.dir.clone().applyQuaternion(ic); p.pl2 = pl.clone().applyQuaternion(q1.setFromUnitVectors(p.dir, c).invert()).applyQuaternion(ic);
      p.tw1 = c.applyQuaternion(iq); p.pl1 = pl.applyQuaternion(iq);
    }
    p.dirOwn = p.dir.clone().applyQuaternion(ic);
  }
  return { parts, root };
}
const rigs = new WeakMap(), rigOf = view => { let r = rigs.get(view); if (!r) rigs.set(view, r = rig(view)); return r; };
/** Starts a figure: remembers its bones, and reads where every part stands now. */
function take(view, actor) {
  const { parts, root } = rigOf(view), n = parts.length;
  view.object3D.updateWorldMatrix(true, true);
  const f = { view, actor, parts, root, n, t: 0, prev: new Float32Array(n * 7), cur: new Float32Array(n * 7), wq: parts.map(Q), axes: parts.map(p => p.axis), offQ: parts.map(Q), offP: V(), link: parts.map(Q), cap: [], asleep: false, slot: 0, still: 0,
    saved: parts.map(p => ({ q: p.bone.quaternion.clone(), p: p.bone.position.clone() })), culled: [], seen: new THREE.Matrix4(), soft: null };
  view.object3D.traverse(o => { if (o.isMesh && o.frustumCulled) { f.culled.push(o); o.frustumCulled = false; } }); // the body leaves the place of its object
  parts.forEach((p, i) => {
    const a = v1.copy(p.seg.a).applyMatrix4(p.bone.matrixWorld), b = v2.copy(p.seg.b).applyMatrix4(p.bone.matrixWorld), d = v3.subVectors(b, a), len = d.length();
    const bq = Q().setFromRotationMatrix(m1.extractRotation(p.bone.matrixWorld)), scale = p.bone.matrixWorld.getMaxScaleOnAxis();
    const q = len > 1e-4 ? q1.setFromUnitVectors(UP, d.multiplyScalar(1 / len)) : q1.identity(), c = v4.addVectors(a, b).multiplyScalar(0.5);
    f.cur.set([c.x, c.y, c.z, q.x, q.y, q.z, q.w], i * 7); f.wq[i].copy(bq);
    f.offQ[i].copy(q).invert().multiply(bq); f.cap.push({ half: len / 2, r: p.seg.radius * scale, bone: V().setFromMatrixPosition(p.bone.matrixWorld) });
    if (p === root) f.offP.copy(f.cap[i].bone).sub(c).applyQuaternion(q2.copy(q).invert());
    if (i && p.link) for (const l of p.link) f.link[i].multiply(l.quaternion); // bones in between (neck, collar bone) stay as they are
    else if (i) f.link[i].copy(q3.setFromRotationMatrix(m1.extractRotation(root.bone.matrixWorld)).invert()).multiply(q2.setFromRotationMatrix(m1.extractRotation(p.bone.parent.matrixWorld)));
  });
  f.prev.set(f.cur); return f;
}
/** Bodies back to bones. Only turns, and the place of the pelvis: so a joint can never look torn. */
function write(f, u, force) {
  const base = f.root.bone.parent; if (base) base.updateWorldMatrix(true, false);
  const moved = base && !f.seen.equals(base.matrixWorld); if (!moved && !force) return; if (base) f.seen.copy(base.matrixWorld);
  for (let i = 0, k = 0; i < f.n; i++, k += 7) {
    const A = f.prev, B = f.cur, p = f.parts[i], s = A[k + 3] * B[k + 3] + A[k + 4] * B[k + 4] + A[k + 5] * B[k + 5] + A[k + 6] * B[k + 6] < 0 ? -u : u, w = 1 - u;
    q1.set(A[k + 3] * w + B[k + 3] * s, A[k + 4] * w + B[k + 4] * s, A[k + 5] * w + B[k + 5] * s, A[k + 6] * w + B[k + 6] * s).normalize();
    f.wq[i].copy(q1).multiply(f.offQ[i]);
    if (p.up && p.joint.hinge && f.t > RELAX) { // the picture never shows a knee bent the wrong way, not even for the one step in which it lands
      const qa = f.wq[p.up.i], up = v2.copy(p.dirUp).applyQuaternion(qa), low = v3.copy(p.dirOwn).applyQuaternion(f.wq[i]), ax = v4.copy(f.axes[i]).applyQuaternion(qa), g = Math.atan2(v5.crossVectors(up, low).dot(ax), up.dot(low));
      const h = clamp(g, 0, p.joint.max * D); if (h !== g) f.wq[i].premultiply(q2.setFromAxisAngle(ax, h - g));
    }
    if (p === f.root) {
      v1.copy(f.offP).applyQuaternion(q1); v1.x += A[k] * w + B[k] * u; v1.y += A[k + 1] * w + B[k + 1] * u; v1.z += A[k + 2] * w + B[k + 2] * u;
      if (f.shift && f.t < 0.25) v1.addScaledVector(f.shift, -1 + smooth(f.t / 0.25));
      if (base) { p.bone.position.copy(v1).applyMatrix4(m1.copy(base.matrixWorld).invert()); q2.setFromRotationMatrix(m1.extractRotation(base.matrixWorld)).invert(); } else { p.bone.position.copy(v1); q2.identity(); }
      p.bone.quaternion.copy(q2).multiply(f.wq[i]);
    } else p.bone.quaternion.copy(f.wq[p.up.i]).multiply(f.link[i]).invert().multiply(f.wq[i]);
  }
}
function release(f, keep) {
  f.view.ragdoll = false; for (const o of f.culled) o.frustumCulled = true;
  if (!keep) f.parts.forEach((p, i) => { p.bone.quaternion.copy(f.saved[i].q); p.bone.position.copy(f.saved[i].p); });
}
function focusOf(f, out, dt) { // soft, and never under the ground
  const k = f.root.i * 7; v1.set(f.cur[k], f.cur[k + 1], f.cur[k + 2]);
  if (!f.soft) f.soft = v1.clone(); else f.soft.lerp(v1, 1 - Math.exp(-9 * dt));
  out.copy(f.soft); out.y = Math.max(out.y, groundAt(out.x, out.z, out.y) + 0.25); return out;
}
const bodyMass = actor => { const h = (KINDS[actor.kind] || KINDS.hero).h / KINDS.hero.h; return 80 * h ** 3 * (actor.kind === 'boss' ? 1.2 : 1); }; // the giant also wears heavy armour

// ---- the real thing --------------------------------------------------------------------------------------------------
const T = { sub: 2, vel: 10, pos: 5, cast: 1.5, fast: 2.5, max: 6, inr: 2, prio: 0, ...JSON.parse(globalThis.process?.env.FT || '{}') };
function physics(J, ctx) {
  const jv = new J.Vec3(), jr = new J.RVec3(), jq = new J.Quat();
  const FIX = 0, BODY = 1, THING = 2, pairs = new J.ObjectLayerPairFilterTable(3), broad = new J.BroadPhaseLayerInterfaceTable(3, 2), b0 = new J.BroadPhaseLayer(0), b1 = new J.BroadPhaseLayer(1);
  for (const [a, b] of [[FIX, BODY], [FIX, THING], [BODY, BODY], [BODY, THING], [THING, THING]]) pairs.EnableCollision(a, b);
  broad.MapObjectToBroadPhaseLayer(FIX, b0); broad.MapObjectToBroadPhaseLayer(BODY, b1); broad.MapObjectToBroadPhaseLayer(THING, b1);
  const set = new J.JoltSettings(); set.mMaxBodies = 1024; set.mMaxBodyPairs = 4096; set.mMaxContactConstraints = 2048; set.mMaxWorkerThreads = 0;
  set.mObjectLayerPairFilter = pairs; set.mBroadPhaseLayerInterface = broad; set.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(broad, 2, pairs, 3);
  const jolt = new J.JoltInterface(set); J.destroy(set);
  const sys = jolt.GetPhysicsSystem(), bodies = sys.GetBodyInterfaceNoLock();
  jv.Set(0, -9.81, 0); sys.SetGravity(jv);
  const ps = sys.GetPhysicsSettings(); ps.mNumVelocitySteps = T.vel; ps.mNumPositionSteps = T.pos; ps.mTimeBeforeSleep = 0.4; ps.mPointVelocitySleepThreshold = 0.07; ps.mPenetrationSlop = 0.01; ps.mLinearCastThreshold = T.cast; sys.SetPhysicsSettings(ps);
  const bcs = new J.BodyCreationSettings(), hinge = new J.HingeConstraintSettings(), cone = new J.SwingTwistConstraintSettings(); hinge.AddRef(); cone.AddRef();
  hinge.mSpace = cone.mSpace = J.EConstraintSpace_WorldSpace; cone.mSwingType = J.ESwingType_Cone;
  const setR = (o, k, v) => { jr.Set(v.x, v.y, v.z); o[k] = jr; }, setV = (o, k, v) => { jv.Set(v.x, v.y, v.z); o[k] = jv; };
  const pull = (b, A, k) => { let p = J.getPointer(b.GetPosition()) >> 2; let H = J.HEAPF32; A[k] = H[p]; A[k + 1] = H[p + 1]; A[k + 2] = H[p + 2]; p = J.getPointer(b.GetRotation()) >> 2; H = J.HEAPF32; A[k + 3] = H[p]; A[k + 4] = H[p + 1]; A[k + 5] = H[p + 2]; A[k + 6] = H[p + 3]; };
  const body = (shape, type, layer, x, y, z, q) => {
    jr.Set(x, y, z); jq.Set(q.x, q.y, q.z, q.w); bcs.SetShape(shape); bcs.mPosition = jr; bcs.mRotation = jq; bcs.mMotionType = type; bcs.mObjectLayer = layer;
  };

  // -- ground, in slices of 1 ms --
  const queue = [], done = new Set(), pts = new J.ArrayVec3(), hullSet = new J.ConvexHullShapeSettings(); hullSet.AddRef(); hullSet.mMaxConvexRadius = 0.02;
  const hull = list => {
    pts.clear(); for (const p of list) { jv.Set(p.x, p.y, p.z); pts.push_back(jv); }
    hullSet.mPoints = pts; hullSet.ClearCachedResult(); const r = hullSet.Create(); if (r.HasError()) { console.warn('falls: hull', r.GetError().c_str()); return null; } return r.Get();
  };
  const fix = (shape, x, y, z) => { body(shape, J.EMotionType_Static, FIX, x, y, z, q1.identity()); bcs.mFriction = 0.75; bcs.mRestitution = 0; return bodies.CreateAndAddBody(bcs, J.EActivation_DontActivate); };
  const lands = []; // tiles of land in use, the ones far away are thrown out again
  function* solid(source, tile) { // one static body out of many blocks
    const all = new J.StaticCompoundShapeSettings(); all.AddRef(); let o = null, id = null;
    const idle = new J.Quat(0, 0, 0, 1), zero = new J.Vec3(0, 0, 0);
    yield* source(P => { if (!o) o = P[0]; const h = hull(P.map(p => ({ x: p.x - o.x, y: p.y - o.y, z: p.z - o.z }))); if (h) all.AddShapeShape(zero, idle, h, 0); });
    const r = all.Create(); if (r.HasError()) console.warn('falls: ground', r.GetError().c_str()); else id = fix(r.Get(), o.x, o.y, o.z);
    all.Release(); J.destroy(idle); J.destroy(zero);
    if (tile && id) { lands.push({ ...tile, id: new J.BodyID(id.GetIndexAndSequenceNumber()) }); if (lands.length > 64) drop(tile); }
  }
  function drop(near) {
    let far = -1, d = 0; lands.forEach((l, i) => { const e = Math.hypot(l.x - near.x, l.z - near.z); if (e > d && !figures.some(f => f.bodies && !f.asleep && Math.hypot(f.cur[0] / TILE - l.x, f.cur[2] / TILE - l.z) < 3)) { d = e; far = i; } });
    if (far < 0 || d < 3) return; const [l] = lands.splice(far, 1); bodies.RemoveBody(l.id); bodies.DestroyBody(l.id); J.destroy(l.id); done.delete('l' + l.x + ',' + l.z);
  }
  const buildPath = c => solid(add => pathBlocks(c * CHUNK, Math.min(LENGTH, (c + 1) * CHUNK), add)), buildLand = (x, z) => solid(add => landBlocks(x, z, add), { x, z });
  const want = (key, make, first) => { if (done.has(key)) return; done.add(key); const job = { key, it: null, make }; first ? queue.splice(queue.length && queue[0].it ? 1 : 0, 0, job) : queue.push(job); };
  const run = job => { if (!job.it) job.it = job.make(); return job.it.next().done; };
  function work(ms) { if (!queue.length) return; const e = clock() + ms; while (queue.length && clock() < e) if (run(queue[0])) queue.shift(); }
  const wantPath = (s, first) => { const c = clamp(Math.floor(s / CHUNK), 0, Math.ceil(LENGTH / CHUNK) - 1); want('p' + c, () => buildPath(c), first); };
  function around(x, z, r, first) { for (let i = Math.floor((x - r) / TILE); i <= Math.floor((x + r) / TILE); i++) for (let j = Math.floor((z - r) / TILE); j <= Math.floor((z + r) / TILE); j++) want('l' + i + ',' + j, () => buildLand(i, j), first); }
  const need = s => { // the floor under a fall must stand before the first step
    for (const c of [Math.floor((s - 3) / CHUNK), Math.floor((s + 3) / CHUNK)]) { const k = 'p' + clamp(c, 0, Math.ceil(LENGTH / CHUNK) - 1); wantPath(clamp(c, 0, 99) * CHUNK, true); const i = queue.findIndex(q => q.key === k); if (i >= 0) { const [job] = queue.splice(i, 1); while (!run(job)); } }
  };

  // -- figures --
  const figures = [], things = [], jobs = []; let group = 0, left = 0, seed = 0;
  function destroy(f) {
    if (!f.bodies) return;
    for (const c of f.cons) if (c) sys.RemoveConstraint(c.con); for (const b of f.bodies) { const id = b.GetID(); bodies.RemoveBody(id); bodies.DestroyBody(id); }
    f.bodies = f.cons = null;
  }
  function start(view, actor, impulse) {
    const old = figures.findIndex(f => f.view === view); if (old >= 0) { release(figures[old], false); destroy(figures[old]); figures.splice(old, 1); }
    const live = figures.filter(f => f.bodies); // six bodies at once: one that already lies still gives way first, then the oldest
    if (live.length >= MAX_FIGURES) destroy(live.find(f => f.asleep) || live[0]);
    const place = locate(actor.x, actor.z, 40); if (place) need(place.s); around(actor.x, actor.z, 6, true);
    const f = take(view, actor), r = rng(((actor.seed || 0) * 7919 + ++seed * 104729) >>> 0), n = f.n, P = f.parts;
    f.mass = bodyMass(actor); f.size = (KINDS[actor.kind] || KINDS.hero).h / 1.78; f.tough = f.mass / 80 * f.size;
    const own = P.reduce((a, p) => a + (p.seg.mass || MASS[p.kind]), 0); f.m = P.map(p => (p.seg.mass || MASS[p.kind]) / own * f.mass);
    // parts that already touch in this pose (and neighbours) do not push each other apart, all others do collide
    const table = new J.GroupFilterTable(n), com = V(), ends = [];
    for (let i = 0; i < n; i++) { const k = i * 7, c = f.cap[i]; com.addScaledVector(v1.fromArray(f.cur, k), f.m[i] / f.mass); q1.fromArray(f.cur, k + 3); v2.copy(UP).applyQuaternion(q1).multiplyScalar(c.half); ends.push([V().copy(v1).sub(v2), V().add(v1).add(v2)]); }
    for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) if (P[i].up === P[j] || (P[i].up && P[i].up === P[j].up) || (P[i].up && P[i].up.up === P[j]) || gap(ends[i], ends[j]) < f.cap[i].r + f.cap[j].r + 0.005) table.DisableCollision(i, j);
    // a foot of the animation may stand inside a step, a hand inside the parapet: the bodies start clear of it, the picture follows softly
    // one common turning speed for the whole body: the blow lands high, so the feet stay behind and he topples. A common
    // turn keeps every joint together in the first step, which single speeds for single parts would tear.
    const off = clear(f); for (let i = 0; i < n; i++) { f.cur[i * 7] += off.x; f.cur[i * 7 + 1] += off.y; f.cur[i * 7 + 2] += off.z; f.cap[i].bone.add(off); } com.add(off); f.prev.set(f.cur); f.shift = off;
    const imp = impulse || v6.set(0, 0, 0), side = r() < 0.5 ? -1 : 1, hor = Math.hypot(imp.x, imp.z), power = Math.min(1, hor / 4), tip = Math.min(8, hor * (0.6 + r() * 0.5) / f.size) / (hor || 1);
    const spin = v5.set((r() - 0.5) * 1.6 + imp.z * tip, side * (0.4 + r() * 2.4) * (0.4 + power), (r() - 0.5) * 1.6 - imp.x * tip);
    const id = ++group; f.slot = id % 8;
    f.bodies = P.map((p, i) => {
      const k = i * 7, c = f.cap[i]; q1.fromArray(f.cur, k + 3);
      body(c.half > 0.005 ? new J.CapsuleShape(c.half, c.r) : new J.SphereShape(c.r), J.EMotionType_Dynamic, BODY, f.cur[k], f.cur[k + 1], f.cur[k + 2], q1);
      v1.fromArray(f.cur, k).sub(com); v2.crossVectors(spin, v1);
      jv.Set((actor.vx || 0) + imp.x + v2.x, (actor.vy || 0) + imp.y + v2.y, (actor.vz || 0) + imp.z + v2.z); bcs.mLinearVelocity = jv; jv.Set(spin.x, spin.y, spin.z); bcs.mAngularVelocity = jv;
      bcs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; bcs.mMassPropertiesOverride.mMass = f.m[i]; bcs.mInertiaMultiplier = (p.kind === 'hand' || p.kind === 'foot' ? 4 : p.kind === 'forearm' || p.kind === 'shin' || p.kind === 'head' ? 2 : 1.4) * T.inr;
      bcs.mFriction = 0.7; bcs.mRestitution = 0.04; bcs.mLinearDamping = 0.05; bcs.mAngularDamping = 0.35; bcs.mMotionQuality = J.EMotionQuality_LinearCast; bcs.mEnhancedInternalEdgeRemoval = false; bcs.mMaxAngularVelocity = 28; bcs.mMaxLinearVelocity = 45; bcs.mAllowSleeping = true;
      bcs.mCollisionGroup.SetGroupFilter(table); bcs.mCollisionGroup.SetGroupID(id); bcs.mCollisionGroup.SetSubGroupID(i);
      return bodies.CreateBody(bcs);
    });
    bcs.mCollisionGroup.SetGroupFilter(empty); bcs.mCollisionGroup.SetGroupID(0xffffffff);
    f.cons = P.map((p, i) => p.up ? joint(f, p, i) : null); if (T.prio) f.cons.forEach((c, i) => { if (c) c.con.SetConstraintPriority(T.prio > 0 ? n - i : i); });
    for (const b of f.bodies) bodies.AddBody(b.GetID(), J.EActivation_Activate);
    figures.push(f); view.ragdoll = true; write(f, 1, true);
    if (figures.length > 40) figures.shift(); // long frozen, only its bones remain
    return true;
  }
  const empty = new J.GroupFilterTable(1); empty.AddRef();
  function clear(f) { // how far the whole figure has to move so that no ball of a part starts inside of stone
    const o = V(), w = {};
    for (let pass = 0; pass < 3; pass++) for (let i = 0; i < f.n; i++) for (const e of [-1, 1]) {
      const k = i * 7, r = f.cap[i].r; v2.copy(UP).applyQuaternion(q1.fromArray(f.cur, k + 3)).multiplyScalar(f.cap[i].half * e);
      let x = f.cur[k] + v2.x + o.x, z = f.cur[k + 2] + v2.z + o.z; const y = f.cur[k + 1] + v2.y + o.y, l = locate(x, z, 24); if (!l || l.dist > Math.abs(l.t) + 0.3) continue;
      const into = Math.abs(l.t) + r - l.hw, tower = l.piece.kind === 'tower', s = l.s, sg = Math.sign(l.t); let floor = l.y; at(s, 0, w);
      if (into > 0 && into < 0.45 && y - r < (tower ? l.y + 3 : rampY(s) + PARAPET_H - 0.02) && !inHole(s, l.piece)) { o.x -= w.rx * sg * into; o.z -= w.rz * sg * into; x -= w.rx * sg * into; z -= w.rz * sg * into; } // beside: the parapet
      else if (into >= 0.45) continue;
      if (l.piece.kind === 'stairs' && height(s + r) > y - r * 0.4 && height(s) < y - r * 0.4) { let b = r; while (b > 0 && height(s + b) > y - r * 0.4) b -= 0.01; b = r - b; o.x -= w.fx * b; o.z -= w.fz * b; floor = height(s - b); } // ahead: the next step
      const d = groundAt(x, z, y); if (d === l.y) { const up = floor - (y - r); if (up > 0 && up < 0.6) o.y += up; }
    }
    return o;
  }
  function gap([a, b], [c, d]) { // shortest way between two capsule axes, close enough with a few samples
    let m = 1e9; for (let i = 0; i <= 4; i++) { v1.lerpVectors(a, b, i / 4); v2.subVectors(d, c); const l = v2.lengthSq(), t = l > 1e-9 ? clamp(v3.subVectors(v1, c).dot(v2) / l, 0, 1) : 0; m = Math.min(m, v3.copy(c).addScaledVector(v2, t).distanceTo(v1)); } return m;
  }
  function joint(f, p, i) {
    const a = f.bodies[p.up.i], b = f.bodies[i], jt = p.joint, at = f.cap[i].bone, qa = f.wq[p.up.i], qb = f.wq[i], fr = jt.fr * f.tough;
    if (jt.hinge) {
      const up = v1.copy(p.dirUp).applyQuaternion(qa), low = v2.copy(p.dirOwn).applyQuaternion(qb), ax = v3.copy(p.axis).applyQuaternion(qa);
      const real = v4.crossVectors(up, low), bent = real.length(); // the animation decides the plane of the bend when there is one
      if (bent > 0.17 && real.multiplyScalar(1 / bent).dot(ax) > 0.25) ax.copy(real); else ax.addScaledVector(up, -ax.dot(up)).normalize();
      low.addScaledVector(ax, -low.dot(ax)).normalize(); const now = Math.atan2(v5.crossVectors(up, low).dot(ax), up.dot(low));
      setR(hinge, 'mPoint1', at); setR(hinge, 'mPoint2', at); setV(hinge, 'mHingeAxis1', ax); setV(hinge, 'mHingeAxis2', ax); setV(hinge, 'mNormalAxis1', up); setV(hinge, 'mNormalAxis2', low);
      const lo = Math.min(0, now), hi = Math.max((jt.max - 8) * D, now); hinge.mLimitsMin = Math.min(now, 5 * D); hinge.mLimitsMax = hi; hinge.mMaxFrictionTorque = fr * 4;
      const con = J.castObject(hinge.Create(a, b), J.HingeConstraint); sys.AddConstraint(con); f.axes[i] = ax.clone().applyQuaternion(q1.copy(qa).invert()); return { con, hinge: true, now, lo, hi, max: (jt.max - 8) * D, fr };
    }
    const t1 = v1.copy(p.tw1).applyQuaternion(qa), p1 = v2.copy(p.pl1).applyQuaternion(qa), t2 = v3.copy(p.tw2).applyQuaternion(qb), p2 = v4.copy(p.pl2).applyQuaternion(qb);
    setR(cone, 'mPosition1', at); setR(cone, 'mPosition2', at); setV(cone, 'mTwistAxis1', t1); setV(cone, 'mPlaneAxis1', p1); setV(cone, 'mTwistAxis2', t2); setV(cone, 'mPlaneAxis2', p2);
    // where the limb is now: outside of the natural range the range opens to it, and closes softly in the first half second
    const A = q1.setFromRotationMatrix(m1.makeBasis(t1, v5.crossVectors(p1, t1), p1)), B = q2.setFromRotationMatrix(m1.makeBasis(t2, v6.crossVectors(p2, t2), p2)), q = A.invert().multiply(B); if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w);
    const tl = Math.hypot(q.x, q.w) || 1e-9, tx = q.x / tl, tw = q.w / tl, sy = 2 * Math.atan2(q.y * tw - q.z * tx, tl), sz = 2 * Math.atan2(q.z * tw + q.y * tx, tl), twist = 2 * Math.atan2(tx, tw);
    const ra = jt.a * D, rb = jt.b * D, over = Math.max(1, Math.hypot(Math.tan(sy / 4) / Math.tan(ra / 4), Math.tan(sz / 4) / Math.tan(rb / 4)) * 1.02);
    const wide = Math.min(over, Math.PI / ra), widb = Math.min(over, Math.PI / rb), lo = Math.min(-jt.twist * D, twist), hi = Math.max(jt.twist * D, twist);
    cone.mPlaneHalfConeAngle = ra * wide; cone.mNormalHalfConeAngle = rb * widb; cone.mTwistMinAngle = lo; cone.mTwistMaxAngle = hi; cone.mMaxFrictionTorque = fr * 4;
    const con = J.castObject(cone.Create(a, b), J.SwingTwistConstraint); sys.AddConstraint(con);
    return { con, ra, rb, wide, widb, lo, hi, tw: jt.twist * D, fr };
  }
  function relax(f) { // muscles let go: friction fades, and every joint returns into its natural range
    const u = Math.min(1, f.t / RELAX), w = 1 - u, k = 1 + 3 * w;
    for (const c of f.cons) { if (!c) continue; c.con.SetMaxFrictionTorque(c.fr * k);
      if (c.hinge) { if (c.now < 5 * D || c.hi > c.max) c.con.SetLimits(Math.min(5 * D, c.now * w + 5 * D * u), c.max + (c.hi - c.max) * w); }
      else { if (c.wide > 1 || c.widb > 1) { c.con.SetPlaneHalfConeAngle(c.ra * (1 + (c.wide - 1) * w)); c.con.SetNormalHalfConeAngle(c.rb * (1 + (c.widb - 1) * w)); } if (c.lo < -c.tw) c.con.SetTwistMinAngle(-c.tw + (c.lo + c.tw) * w); if (c.hi > c.tw) c.con.SetTwistMaxAngle(c.tw + (c.hi - c.tw) * w); } }
  }
  function damp(f, d) { for (const b of f.bodies) { const m = b.GetMotionProperties(); m.SetLinearDamping(d); m.SetAngularDamping(d * 2); } }
  let late = 0;
  const soon = (x, z, y) => { // a fast body may come to a tile of land before its slices are done: finish it now
    if (!queue.length) return; const key = 'l' + Math.floor(x / TILE) + ',' + Math.floor(z / TILE); if (!done.has(key)) around(x, z, 0, true);
    const i = queue.findIndex(q => q.key === key); if (i < 0 || y > landHeight(x, z) + 1) return; late++;
    if (i && queue[0].it) while (!run(queue[0])); if (i && queue[0].it) queue.shift(); const k = queue.findIndex(q => q.key === key); while (!run(queue[k])); queue.splice(k, 1);
  };
  const ahead = f => { for (let i = 0; i < f.n; i += 5) { const k = i * 7, x = f.cur[k], z = f.cur[k + 2], l = locate(x, z, 24); if (!l || Math.abs(l.t) > l.hw + 0.5) soon(x, z, f.cur[k + 1]); } };
  function settled(f) { // looks at the places, not the speeds: a jammed body can tremble for ever without going anywhere
    if (Math.round(f.t * 60) % 30) return false; let far = 0; f.mark ||= new Float32Array(f.n * 3).fill(1e9);
    for (let i = 0; i < f.n; i++) for (let j = 0; j < 3; j++) { far = Math.max(far, Math.abs(f.cur[i * 7 + j] - f.mark[i * 3 + j])); f.mark[i * 3 + j] = f.cur[i * 7 + j]; }
    f.still = far < 0.02 + 0.01 * Math.max(0, f.t - 3) ? f.still + 1 : 0; return f.still >= 2;
  }
  let lifts = 0;
  function rescue(f) { // never needed so far: a part under the ground lifts the whole figure, so no joint is torn
    let up = 0; for (let i = 0; i < f.n; i++) { const k = i * 7, g = groundAt(f.cur[k], f.cur[k + 2], f.cur[k + 1]), d = g - f.cur[k + 1]; if (d > 0.12 && d < 3) { const l = locate(f.cur[k], f.cur[k + 2], 24); if (!l || l.on || Math.abs(l.t) > l.hw + 1.2) up = Math.max(up, d + 0.05); } }
    if (!up) return; lifts++; if (globalThis.process?.env.WHY) { const i = 0; console.log("lift", up.toFixed(2), f.t.toFixed(2), f.actor.seed, [...f.cur.slice(0, 3)].map(v => v.toFixed(2)).join(), JSON.stringify(locate(f.cur[0], f.cur[2], 24), (k, v) => k === "piece" ? v.id : v)); }
    f.bodies.forEach((b, i) => { const k = i * 7; f.cur[k + 1] += up; f.prev[k + 1] += up; jr.Set(f.cur[k], f.cur[k + 1], f.cur[k + 2]); bodies.SetPosition(b.GetID(), jr, J.EActivation_Activate); });
  }
  const sound = (f, k, was) => { const dv = Math.hypot(was[0] - f.sp[0], was[1] - f.sp[1], was[2] - f.sp[2]); if (dv > 1.6 && f.t > (f.quiet || 0)) { f.quiet = f.t + 0.12; api.onImpact(f.cur[k], f.cur[k + 1], f.cur[k + 2], Math.min(1, dv / 8), f.view ? 'body' : 'thing'); } };
  function one() {
    // more small steps while something is fast: this holds the joints together when he lands
    let top = 0; for (const f of figures) if (f.bodies && !f.asleep) for (let k = 0; k < f.n * 7; k += 7) top = Math.max(top, (f.cur[k] - f.prev[k]) ** 2 + (f.cur[k + 1] - f.prev[k + 1]) ** 2 + (f.cur[k + 2] - f.prev[k + 2]) ** 2);
    top = Math.sqrt(top) / STEP; jolt.Step(STEP, clamp(Math.ceil(top / T.fast), T.sub, T.max));
    for (const f of figures) {
      if (!f.bodies || f.asleep) continue; const was = f.t; f.t += STEP;
      const live = f.bodies[0].IsActive(), t = f.prev; f.prev = f.cur; f.cur = t; for (let i = 0; i < f.n; i++) pull(f.bodies[i], f.cur, i * 7);
      if (was < RELAX) relax(f); if (was < 3 && f.t >= 3) damp(f, 0.8); if (was < 5 && f.t >= 5) damp(f, 4); // nobody rocks for ever
      if (api.onImpact) speak(f, 0);
      if (!live) { f.asleep = true; f.prev.set(f.cur); f.fresh = true; } else { ahead(f); if (settled(f)) for (const b of f.bodies) bodies.DeactivateBody(b.GetID()); if ((Math.round(f.t * 60) + f.slot) % 8 === 0) rescue(f); }
    }
    for (const g of things) if (g.body && !g.asleep) {
      const t = g.prev; g.prev = g.cur; g.cur = t; pull(g.body, g.cur, 0); const was = g.t; g.t += STEP; if (api.onImpact) speak(g, 0);
      if (was < 5 && g.t >= 5) { const m = g.body.GetMotionProperties(); m.SetLinearDamping(1); m.SetAngularDamping(4); }
      if (!g.body.IsActive()) { g.asleep = true; g.prev.set(g.cur); g.fresh = true; }
    }
  }
  const was3 = [0, 0, 0];
  function speak(f, k) { if (!f.sp) f.sp = [0, 0, 0]; for (let j = 0; j < 3; j++) { was3[j] = f.sp[j]; f.sp[j] = (f.cur[k + j] - f.prev[k + j]) / STEP; } if (f.t > STEP * 2) sound(f, k, was3); }

  // -- loose things --
  function removeThing(g) { if (g.body) { const id = g.body.GetID(); bodies.RemoveBody(id); bodies.DestroyBody(id); g.body = null; } }
  /** The mesh leaves its parent (a hand, a head, a hook) and falls. userData.mass (kg) and userData.spin (rad/s) are optional. */
  function looseThing(mesh, velocity) {
    const scene = ctx.scene || topOf(mesh); scene.updateMatrixWorld && mesh.updateWorldMatrix(true, true); if (mesh.parent !== scene) scene.attach(mesh); mesh.updateWorldMatrix(true, true);
    const old = things.findIndex(g => g.mesh === mesh); if (old >= 0) { removeThing(things[old]); things.splice(old, 1); }
    const live = things.filter(g => g.body); if (live.length >= MAX_THINGS) removeThing(live.find(g => g.asleep) || live[0]); if (things.length > 80) things.shift();
    const h = hull(support(mesh)) || new J.SphereShape(0.08), l = locate(mesh.position.x, mesh.position.z, 40), r = rng(++seed * 7907); if (l) need(l.s); around(mesh.position.x, mesh.position.z, 6, true);
    const mass = mesh.userData.mass || clamp(h.GetVolume() * 500, 0.15, 30), v = velocity || v6.set(0, 0, 0), sp = mesh.userData.spin ?? 3 + r() * 5;
    v1.setFromMatrixPosition(mesh.matrixWorld); q1.setFromRotationMatrix(m1.extractRotation(mesh.matrixWorld));
    body(h, J.EMotionType_Dynamic, THING, v1.x, v1.y, v1.z, q1); jv.Set(v.x, v.y, v.z); bcs.mLinearVelocity = jv; v2.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(sp); jv.Set(v2.x, v2.y, v2.z); bcs.mAngularVelocity = jv;
    bcs.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia; bcs.mMassPropertiesOverride.mMass = mass; bcs.mInertiaMultiplier = 1.5; bcs.mFriction = 0.55; bcs.mRestitution = 0.18; bcs.mLinearDamping = 0.05; bcs.mAngularDamping = 0.4; bcs.mMaxAngularVelocity = 25; bcs.mMaxLinearVelocity = 45; bcs.mMotionQuality = J.EMotionQuality_LinearCast; bcs.mAllowSleeping = true;
    const g = { mesh, body: bodies.CreateBody(bcs), prev: new Float32Array(7), cur: new Float32Array(7), asleep: false, t: 0, inv: null }; bodies.AddBody(g.body.GetID(), J.EActivation_Activate);
    pull(g.body, g.cur, 0); g.prev.set(g.cur); things.push(g);
    return { mesh, remove() { removeThing(g); const i = things.indexOf(g); if (i >= 0) things.splice(i, 1); } };
  }

  const api = {
    ready: true, engine: 'jolt', onImpact: null, start, looseThing,
    stop(view, keepPose = false) { const i = figures.findIndex(f => f.view === view); if (i < 0) return; const f = figures[i]; destroy(f); release(f, keepPose); figures.splice(i, 1); },
    prepare(s) { for (let q = clamp(s - 12, 0, LENGTH); q < Math.min(LENGTH, s + 34); q += CHUNK / 2) wantPath(q); for (const q of [s, s + 18]) { const p = locatePoint(q); around(p.x, p.z, 16); } },
    /** Builds everything that prepare() has asked for, now. For tests and loading screens. */
    finish() { while (queue.length) work(1e3); },
    update(dt) {
      work(BUDGET);
      let busy = false; for (const f of figures) if (f.bodies && !f.asleep) { busy = true; const k = 0; around(f.cur[k] + (f.cur[k] - f.prev[k]) * 40, f.cur[k + 2] + (f.cur[k + 2] - f.prev[k + 2]) * 40, 8, true); }
      for (const g of things) if (g.body && !g.asleep) busy = true;
      if (busy) { left = Math.min(left + dt, STEP * 3); while (left >= STEP) { left -= STEP; one(); } }
      const u = left / STEP;
      for (const f of figures) { write(f, f.asleep || !f.bodies ? 1 : u, f.fresh || (f.bodies && !f.asleep)); f.fresh = false; }
      for (const g of things) if ((g.body && !g.asleep) || g.fresh) { g.fresh = false; const A = g.prev, B = g.cur, w = g.asleep ? 1 : u; g.mesh.position.set(A[0] + (B[0] - A[0]) * w, A[1] + (B[1] - A[1]) * w, A[2] + (B[2] - A[2]) * w); g.mesh.quaternion.fromArray(A, 3).slerp(q1.fromArray(B, 3), w); }
    },
    focus(view, out, dt = STEP) { const f = figures.find(f => f.view === view); return f ? focusOf(f, out, dt) : null; },
    stats: () => ({ figures: figures.filter(f => f.bodies).length, moving: figures.filter(f => f.bodies && !f.asleep).length, things: things.length, bodies: sys.GetNumBodies(), waiting: queue.length, rescued: lifts, late }),
    debug: { J, sys, figures, things, step: one, memory: () => J.HEAPF32.byteLength },
  };
  return api;
}
const _p = {}, locatePoint = s => at(clamp(s, 0, LENGTH), 0, _p);
const topOf = o => { while (o.parent) o = o.parent; return o; };
/** A few dozen outermost points of a mesh and its children, in its own space with its scale, at least 2.4 cm thick. */
const DIRS = []; for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++) if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) === 2 && (x + y + z) % 2 === 0) DIRS.push(new THREE.Vector3(x, y, z).normalize());
function support(mesh) {
  const inv = new THREE.Matrix4().compose(v1.setFromMatrixPosition(mesh.matrixWorld), q1.setFromRotationMatrix(m1.extractRotation(mesh.matrixWorld)), v2.set(1, 1, 1)).invert(), best = DIRS.map(() => ({ d: -1e9, p: V() })), lo = V().setScalar(1e9), hi = V().setScalar(-1e9), m = new THREE.Matrix4();
  mesh.traverse(o => { const a = o.isMesh && o.geometry?.attributes.position; if (!a) return; m.multiplyMatrices(inv, o.matrixWorld); const stride = Math.max(1, Math.floor(a.count / 1500));
    for (let i = 0; i < a.count; i += stride) { v3.fromBufferAttribute(a, i).applyMatrix4(m); lo.min(v3); hi.max(v3); for (let k = 0; k < DIRS.length; k++) { const d = v3.dot(DIRS[k]); if (d > best[k].d) { best[k].d = d; best[k].p.copy(v3); } } } });
  if (lo.x > hi.x) { lo.setScalar(-0.05); hi.setScalar(0.05); best.forEach((b, k) => b.p.copy(DIRS[k]).multiplyScalar(0.05)); }
  const out = best.map(b => b.p), size = v4.subVectors(hi, lo);
  for (const ax of ['x', 'y', 'z']) if (size[ax] < 0.024) { const c = (lo[ax] + hi[ax]) / 2, n = out.length; for (let i = 0; i < n; i++) { const p = out[i].clone(); p[ax] = c + 0.012; out[i][ax] = c - 0.012; out.push(p); } }
  return out;
}

// ---- without WebAssembly: the figure tips over like a tree and lies on the ground -------------------------------------
function simple(ctx) {
  const figures = [], things = [], g0 = V();
  const place = (f, a, drop) => { // the whole pose turned by `a` around the feet, then lifted until nothing is under the ground
    q3.setFromAxisAngle(f.axis, a); let lift = -1e9;
    for (let i = 0; i < f.n; i++) { const k = i * 7; v1.fromArray(f.first, k).sub(f.foot).applyQuaternion(q3).add(f.foot).addScaledVector(f.drift, Math.min(f.t, 0.6)); q1.fromArray(f.first, k + 3).premultiply(q3); v1.toArray(f.cur, k); q1.toArray(f.cur, k + 3);
      const e = Math.abs(v2.copy(UP).applyQuaternion(q1).y) * f.cap[i].half + f.cap[i].r; lift = Math.max(lift, groundAt(v1.x, v1.z) - (v1.y - e)); }
    f.y = Math.max(lift, f.y - drop); for (let i = 0; i < f.n; i++) f.cur[i * 7 + 1] += f.y; f.prev.set(f.cur);
  };
  return {
    ready: true, engine: 'simple', onImpact: null, prepare() {}, finish() {}, stats: () => ({ figures: figures.length, moving: figures.filter(f => !f.asleep).length, things: things.length }),
    start(view, actor, impulse) {
      this.stop(view); const f = take(view, actor); f.first = f.cur.slice(); f.foot = V().set(actor.x, actor.y, actor.z); f.y = 0; f.vy = 0;
      const d = v1.set((actor.vx || 0) + (impulse?.x || 0), 0, (actor.vz || 0) + (impulse?.z || 0)); f.drift = d.clone().clampLength(0, 3); if (d.lengthSq() < 0.01) d.set(Math.sin(actor.yaw || 0), 0, Math.cos(actor.yaw || 0)); f.axis = V().crossVectors(UP, d.normalize());
      figures.push(f); view.ragdoll = true; if (figures.length > 40) figures.shift(); return true;
    },
    stop(view, keep) { const i = figures.findIndex(f => f.view === view); if (i >= 0) { release(figures[i], keep); figures.splice(i, 1); } },
    update(dt) {
      for (const f of figures) { if (!f.asleep) { f.t += dt; f.vy += 9.81 * dt; const y = f.y; place(f, Math.min(1, f.t / 0.75) ** 2.2 * Math.PI / 2, f.vy * dt); if (f.y > y - f.vy * dt * 0.9) f.vy = 0; if (f.t > 0.8 && !f.vy) f.asleep = true; write(f, 1, true); } else write(f, 1, false); }
      for (const t of things) if (!t.done) { t.v.y -= 9.81 * dt; t.mesh.position.addScaledVector(t.v, dt); const y = groundAt(t.mesh.position.x, t.mesh.position.z) + 0.03; if (t.mesh.position.y < y) { t.mesh.position.y = y; t.done = true; } }
    },
    looseThing(mesh, velocity) { const scene = ctx.scene || topOf(mesh); scene.attach(mesh); const t = { mesh, v: (velocity || g0).clone(), done: false }; things.push(t); return { mesh, remove() { t.done = true; } }; },
    focus(view, out, dt = STEP) { const f = figures.find(f => f.view === view); return f ? focusOf(f, out, dt) : null; },
  };
}
