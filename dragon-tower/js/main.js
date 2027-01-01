// Dragon Tower: puts all parts together. The rules run in fixed steps (sim.js), everything else draws what they say.
// ?bot=1 autopilot, ?q=0..11 fixed picture quality, ?s=metres start further up, ?mute
import * as THREE from 'three';
import * as R from './route.js';
import { setupEnvironment } from './env.js';
import { createSim, DT, FIGHTS, LEVELS, NONE } from './sim.js';
import { createInput } from './input.js';
import { createHud } from './hud.js';
import { createFx } from './fx.js';
import { createPost } from './post.js';
import { createSky } from './sky.js';
import * as materials from './materials.js';
import { createLand } from './land.js';
import { createWall } from './wall.js';
import { createTowers } from './towers.js';
import { createForest } from './forest.js';
import { createPlants } from './plants.js';
import { createCharacters } from './characters.js';
import { createSound } from './sound.js';

const par = new URLSearchParams(location.search), $ = id => document.getElementById(id), clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (dt, k) => 1 - Math.exp(-dt * k), V = () => new THREE.Vector3();
const BOT = par.has('bot'), nap = () => new Promise(r => setTimeout(r));
const opts = { sens: 1, vol: 0.8, mus: 0.6, qual: 'auto', level: 1 }; try { Object.assign(opts, JSON.parse(localStorage.getItem('dragon-tower') || '{}')); if (opts.v !== 2) { opts.v = 2; delete opts.auto; } } catch {} // only comfort: the game runs without it
const keep = () => { try { const { sens, vol, mus, qual, level, auto, v } = opts; localStorage.setItem('dragon-tower', JSON.stringify({ sens, vol, mus, qual, level, auto, v })); } catch {} };

const canvas = $('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(56, 1, 0.12, 9000), env = setupEnvironment(renderer, scene);
const quality0 = par.has('q') ? +par.get('q') : opts.qual === 'auto' ? clamp(Math.round(opts.auto ?? 3), 0, 11) : +opts.qual, detailOf = q => clamp((q - 1) / 9, 0, 1);
const post = createPost({ renderer, scene, camera, quality: quality0 }), fx = createFx(), sound = createSound(), hud = createHud(camera), input = createInput(canvas, opts);
const ctx = { renderer, scene, camera, detail: Math.max(0.4, detailOf(quality0)), time: 5, player: V(), playerS: 6, sun: env.sun, materials, progress: (n, v) => { load[n] = v; bar(); } };
const parts = {}, load = {}, NAMES = { materials: 'Cutting stone', land: 'Raising mountains', wall: 'Laying bricks', towers: 'Raising the towers', characters: 'Lacing the armour', forest: 'Growing the forest', plants: 'Sowing grass' };
function bar() { let sum = 0; for (const n in NAMES) sum += load[n] || 0; $('load').querySelector('b').style.transform = `scaleX(${sum / Object.keys(NAMES).length})`; const n = Object.keys(NAMES).find(n => load[n] > 0 && load[n] < 1); if (n) $('load').querySelector('span').textContent = NAMES[n]; }

let sim = null, bot = null, falls = null, state = 'load' /* load, menu, play, pause */, views = new Map(), left = 0, timeScale = 1;
const cam = { yaw: 0, pitch: 0.06, dist: 3.5, y: 0, at: V(), look: V(), fov: 56, side: 0.5, lift: 1.55 }, v1 = V(), v2 = V(), v3 = V(), look = { x: 0, y: 0 }, loc = {}, P = {};

function resize() { const w = innerWidth, h = innerHeight; post.setSize(w, h, Math.min(devicePixelRatio || 1, 2, Math.max(1, 1800 / w))); camera.aspect = w / h; camera.updateProjectionMatrix(); post.cut(); }
addEventListener('resize', resize);

// ---- loading: first only what the first view needs -------------------------------------------------------------------
const T0 = performance.now(), times = {};
async function boot() {
  resize(); $('sens').value = opts.sens; $('vol').value = opts.vol; $('mus').value = opts.mus; $('qual').value = opts.qual;
  const box = $('levels'); LEVELS.forEach((l, i) => { const a = document.createElement('label'), b = document.createElement('input'), c = document.createElement('span'); b.type = 'radio'; b.name = 'level'; b.checked = i === opts.level; b.onchange = () => { opts.level = i; keep(); }; c.textContent = l.name; a.append(b, c); box.append(a); });
  await materials.loadMaterials({ renderer, detail: ctx.detail, full: false, progress: v => ctx.progress('materials', v) }); ctx.progress('materials', 1);
  R.at(6, 0, ctx.player);
  const add = async (n, f) => { const t = performance.now(); const p = await f(ctx); parts[n] = p; if (p.object3D) scene.add(p.object3D); times[n] = Math.round(performance.now() - t); ctx.progress(n, 1); await nap(); return p; };
  scene.add(fx.object3D); const sky = await createSky(ctx); parts.sky = sky; scene.add(sky.object3D);
  await add('land', createLand); await Promise.all([add('wall', createWall), add('towers', createTowers), add('characters', createCharacters)]); await add('forest', createForest); await add('plants', createPlants);
  setDetail(detailOf(quality0)); reset(); menuCamera(0); await post.warm().catch(() => {}); times.menu = Math.round(performance.now() - T0);
  state = 'menu'; last = performance.now(); if (!par.has('still')) requestAnimationFrame(t => frame(t)); $('load').hidden = true; $('start').hidden = false; document.body.classList.remove('loading'); if (!BOT) $('go').focus({ preventScroll: true });
  // after the menu: sharp pictures, the other figures, physics
  await parts.characters.loaded; await parts.characters.warm?.(renderer); await materials.sharpen(); await parts.towers.ready; falls = await (await import('./falls.js')).createFalls(ctx).catch(e => { console.warn('falls', e); return null; });
  if (falls) falls.onImpact = (x, y, z, f, what) => { if (what === 'body') { sound.event('land', { x, y, z, force: f * 0.8, surface: 'stone' }); fx.dust(x, y, z, 3, f * 0.4); if (f > 0.25 && Math.random() < 0.5) mark(0, x, z, 0.3 + Math.random() * 0.35, 5); parts.plants.stir(x, y, z, f * 0.6); } else sound.event(f > 0.3 ? 'armour' : 'step', { x, y, z, force: f * 0.4 }); };
  await firstLook(); times.all = Math.round(performance.now() - T0); window.READY = true; if (BOT || wanted) begin();
}

// ---- a new climb, fighters on the screen -----------------------------------------------------------------------------
const viewOf = a => { let v = views.get(a); if (!v) { v = parts.characters.spawn(a.kind, a.seed); scene.add(v.object3D); v.trail = fx.trail(); views.set(a, v); } return v; };
function drop(a) { const v = views.get(a); if (!v) return; falls?.stop(v); v.weapon?.parent === scene && v.weapon.removeFromParent(); v.trail.dispose(); v.dispose(); views.delete(a); }
function reset() {
  for (const a of [...views.keys()]) drop(a); cine = null; document.body.classList.remove('film'); fx.wipe(); sim = createSim({ level: opts.level, seed: Math.floor(Math.random() * 1e6), obstacles: parts.towers.obstacles }); bot = null;
  if (par.has('s')) { const s = +par.get('s'), p = R.at(s, 0), h = sim.hero; Object.assign(h, { s, x: p.x, y: p.y, z: p.z, yaw: p.heading }); FIGHTS.forEach((F, i) => { if (F.s1 < s) { sim.done[i] = true; sim.gates[F.open] = 1; sim.checkpoint = i + 1; } }); }
  sim.gates.forEach((g, i) => parts.towers.setGate(i, g, true)); viewOf(sim.hero); left = 0; { const h = sim.hero; h.rx = h.x; h.ry = h.y; h.rz = h.z; } cam.y = R.rampY(sim.hero.s); cam.yaw = sim.hero.yaw; cam.pitch = 0.06; ctx.player.set(sim.hero.x, sim.hero.y, sim.hero.z); ctx.playerS = sim.hero.s; post.uniforms.fade.value = 0; post.uniforms.damage.value = 0;
}
/** Every kind of enemy, trail and star is drawn once, tiny, behind the menu: the card builds their shaders now and not in the first fight. */
async function firstLook() {
  const h = sim.hero, tiny = [], t = fx.trail(); for (const kind of ['ronin', 'spearman', 'shadow', 'boss']) { const v = parts.characters.spawn(kind, 1), a = { ...h, kind, foes: null }; v.update(1 / 60, a); v.object3D.scale.setScalar(0.001); scene.add(v.object3D); tiny.push(v); }
  for (let i = 0; i < 5; i++) { v1.set(h.x, h.y - 1, h.z); v2.set(h.x + 0.001, h.y - 1, h.z); t.add(v1, v2); fx.star(0, { x: h.x, y: h.y - 1, z: h.z }); if (par.has('still')) tick(1 / 60); else await new Promise(r => requestAnimationFrame(r)); }
  for (const v of tiny) v.dispose(); t.dispose(); fx.star(0, null); watch.skip = 0.5;
}
let wanted = false;
function begin() {
  if (!window.READY) { wanted = true; $('go').disabled = true; $('go').textContent = 'Lacing the armour of your enemies'; return; } $('go').disabled = false; $('go').textContent = 'Begin the climb';
  $('start').hidden = true; $('pause').hidden = true; reset(); play(); hud.say('', ''); if (!BOT && !par.has('s')) film('opening');
  if (BOT) import('./bot.js').then(m => { bot = m.createBot(sim, { skill: +(par.get('skill') || 0.9) }); }); else tips();
}
function play() { state = 'play'; document.body.classList.add('play'); $('hud').hidden = false; input.on = true; input.grab(); post.cut(); watch.skip = 1.5; if (!par.has('mute')) sound.unlock().then(() => sound.setVolume(opts.vol, opts.mus)).catch(() => {}); last = performance.now(); }
function pause() { if (state !== 'play') return; state = 'pause'; input.on = false; document.exitPointerLock?.(); document.body.classList.remove('play'); $('start').hidden = true; $('pause').hidden = false; $('hud').hidden = true; $('on').focus({ preventScroll: true }); }
opts.pause = pause;
document.addEventListener('pointerlockchange', () => { if (!input.locked() && state === 'play' && !navigator.webdriver && input.had) pause(); input.had = input.locked(); });
addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'play') pause(); else if (state === 'pause' && e.code === 'KeyP') play(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden && !BOT) pause(); });
$('go').onclick = begin; $('on').onclick = play; $('retry').onclick = () => { again(); play(); }; $('quit').onclick = () => { $('pause').hidden = true; $('start').hidden = false; reset(); state = 'menu'; };
for (const [id, k] of [['sens', 'sens'], ['vol', 'vol'], ['mus', 'mus']]) $(id).oninput = e => { opts[k] = +e.target.value; sound.setVolume(opts.vol, opts.mus); keep(); };
$('qual').onchange = e => { opts.qual = e.target.value; keep(); watch.less = 0; setQuality(opts.qual === 'auto' ? opts.auto ?? 3 : +opts.qual); };
const TIPS = [[1.5, 'W A S D to walk, mouse to look'], [9, 'Left click cuts. Three clicks make a series'], [16, 'Hold right click to block. Press it just before the blow lands to parry'], [25, 'Space dodges, E drinks from the gourd'], [34, 'A red flash on a blade means: no guard will hold it. Dodge']]; let tip = 0;
function tips() { tip = 0; }

// ---- what the rules have told ----------------------------------------------------------------------------------------
const HEARD = new Set(['step', 'land', 'swing', 'flesh', 'armour', 'clang', 'block', 'break', 'hurt', 'grunt', 'die', 'roar', 'gong', 'shoot', 'whoosh', 'gate', 'warn', 'drink', 'heal', 'victory', 'death', 'ui']), snd = {};
function tell(e) {
  const a = e.actor, view = a && views.get(a);
  if (HEARD.has(e.type)) { snd.x = e.x; snd.y = e.y; snd.z = e.z; snd.force = e.force; snd.surface = e.surface; snd.arc = e.arc; snd.kind = e.attacker || e.kind; if (e.gate !== undefined) { const p = R.at(sim.fight ? sim.fight.s0 : a.s, 0, P); snd.x = p.x; snd.z = p.z; } sound.event(e.type, snd); }
  switch (e.type) {
    case 'clang': bladePoint(a, 0.55); fx.sparks(v1.x, v1.y, v1.z, 46, a.hurtX, a.hurtZ); fx.flash(v1.x, v1.y, v1.z, 0.34); punch(0, -0.014, 0, 1); parts.plants.stir(e.x, a.y, e.z, 0.5); break;
    case 'block': bladePoint(a, 0.45); fx.sparks(v1.x, v1.y, v1.z, 14); fx.flash(v1.x, v1.y, v1.z, 0.26, 0.6); punch(0, a === sim.hero ? 0.012 : 0.005, 0); break;
    case 'flesh': case 'armour': fx.drops(e.x, e.y, e.z, a.hurtX, a.hurtZ, e.force); if (e.type === 'armour') { fx.sparks(e.x, e.y, e.z, 14); fx.flash(e.x, e.y, e.z, 0.2, 0.5); } { const d = 0.5 + Math.random() * 0.9; mark(0, a.x + a.hurtX * d, a.z + a.hurtZ * d, 0.22 + e.force * 0.3); } strikeCamera(e, a); break;
    case 'land': fx.dust(a.x, a.y, a.z, e.force > 0.7 ? 22 : 6, e.force); parts.plants.stir(a.x, a.y, a.z, e.force); if (a.kind === 'boss' && e.force > 0.7) { const q = a.state === 'attack' && a.move.wave ? 2 : 0.3; mark(1, a.x - Math.sin(a.yaw) * q, a.z - Math.cos(a.yaw) * q, 1.9); punch(0, 0.03, 0.01); } break;
    case 'warn': view && (view.warn = 0.45); break;
    case 'stick': fx.sparks(e.x, e.y, e.z, 5); break;
    case 'whoosh': fx.dust(a.x, a.y, a.z, 5, 0.3); parts.plants.stir(a.x, a.y, a.z, 0.4); break;
    case 'die': if (a !== sim.hero && sim.fight && !sim.fight.waves[sim.wave + 1] && !sim.foes.some(f => !f.dead)) film('finish', a); if (view && falls) { falls.prepare(a.s); v2.set(a.impulse.x, a.impulse.y, a.impulse.z); falls.start(view, a, v2); if (a !== sim.hero && view.weapon?.visible) falls.looseThing(view.weapon, v3.set(a.impulse.x * 0.7, 1.4, a.impulse.z * 0.7)); } break;
    case 'plunge': if (view && falls) { falls.prepare(a.s); v2.set(a.impulse.x, 0, a.impulse.z); falls.start(view, a, v2); } break;
    case 'back': if (view) falls?.stop(view); cut(); break;
    case 'death': hud.say('Defeated', ''); break;
    case 'gate': parts.towers.setGate(e.gate, e.open); break;
    case 'clear': if (e.fight < 5) hud.say('', e.fight === 0 ? 'The first gate is open' : 'The way is free'); else hud.say('The Dragon Lord has fallen', 'Walk to the tower'); break;
    case 'roar': if (a.phase > 1 && view) { view.trail.fire = true; fx.dust(a.x, a.y, a.z, 26, 1.2); mark(1, a.x, a.z, 2.2); } punch(0, -0.02, 0, 2); break;
    case 'gong': if (a.kind === 'boss') film('boss', a); if (e.power) hud.hint('The dragon wakes: your cuts are stronger', 3); break;
    case 'spawn': viewOf(a); if (a.kind === 'boss') film('boss', a); break;
    case 'victory': film('victory'); hud.say('Dragon Tower is yours', `${Math.floor(sim.time / 60)} min ${Math.floor(sim.time % 60)} s, ${sim.deaths} defeats, ${sim.parries} parries`); break;
  }
}
/** A mark on the ground below a place, where the ground is even. */
function mark(kind, x, z, size, slow) {
  const l = R.locate(x, z, 24, loc); if (!l || !l.on || l.piece.kind === 'stairs' || l.piece.kind === 'gap') return; const s = l.s, t = l.t, p = l.piece; if (s - p.s0 < 0.5 || p.s1 - s < 0.5) return;
  const dy = (R.rampY(s + 0.4) - R.rampY(s - 0.4)) / 0.8, h = R.headingAt(s), q = 1 / Math.hypot(1, dy); fx.mark(kind, x, R.height(s, t), z, Math.sin(h) * dy * q, q, Math.cos(h) * dy * q, size, slow);
}
// the blow in the camera: short turns along the path of the blade, carried by damped springs
const shove = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, fov: 0 };
function punch(yaw, pitch, roll, fov = 0) { const k = 26 * Math.E; shove.vx += pitch * k; shove.vy += yaw * k; shove.vz += roll * k; shove.fov = Math.max(shove.fov, fov * 1.6); }
function strikeCamera(e, a) { const k = (a === sim.hero ? 2 : 1) * (0.5 + e.force), s = a === sim.hero ? -1 : 1, w = { slashR: [1, 0.2, 1], slashL: [-1, 0.2, -1], sweep: [1, 0, 0.6], over: [0, -1.4, 0.3], slam: [0, -1.4, 0], rise: [0, 1.4, 0], thrust: [0, 0.3, 0] }[e.arc] || [0, 0.8, 0]; punch(w[0] * 0.009 * k * s, w[1] * 0.009 * k, w[2] * 0.011 * k * s, e.force > 0.8 ? 1.6 : 0.5); }

// ---- film: for a few seconds the camera belongs to the story. Any key gives it back. -------------------------------------
let cine = null;
const onPath = (o, s, t, up) => { const p = R.at(clamp(s, 0, R.LENGTH), t, P); return o.set(p.x, R.rampY(s) + up, p.z); };
const S = {}; for (const p of R.PIECES) S[p.id] = p; const glide = u => u * u * (3 - 2 * u);
const shot = (c, a, b, la, lb, u, fov) => { c.position.copy(a).lerp(b, u); v3.copy(la).lerp(lb, u); c.up.set(0, 1, 0); c.lookAt(v3); if (c.fov !== fov) { c.fov = fov; c.updateProjectionMatrix(); } };
const A1 = V(), A2 = V(), L1 = V(), L2 = V();
const FILMS = {
  // the tower, the way up, the hero
  opening: { dur: 9.6, hold: true, run(t, c) {
    if (t < 3.4) { onPath(A1, S.arena.s0 - 2, 2.2, 2.0); onPath(A2, S.arena.s0 + 5, 1.2, 3.4); onPath(L1, S.keep.s0 + 10, 0, 9); onPath(L2, S.keep.s0 + 10, 0, 17); shot(c, A1, A2, L1, L2, t / 3.4, 52); return 0; }
    if (t < 6.2) { const u = (t - 3.4) / 2.8; onPath(A1, S.p2.s0 + 2, 5, 7); onPath(A2, S.p2.s0 + 10, 4, 8.5); onPath(L1, S.tower2.s0, 0, 6); onPath(L2, S.tower2.s0, 0, 7); shot(c, A1, A2, L1, L2, u, 44); return 1; }
    const u = (t - 6.2) / 3.4, h = sim.hero, k = glide(u); A2.copy(c.position); L2.set(0, 0, -6).applyQuaternion(c.quaternion).add(c.position); const fov = c.fov; onPath(A1, S.p1.s0 + 4, -3.2, 5.5); L1.set(h.rx ?? h.x, h.y + 1.42 - 0.2 * k, h.rz ?? h.z); // from the front, over the hero's shoulder, into the hands of the player
    const w = Math.PI * (1 - k), d = 2.3 + 1.2 * k + Math.sin(k * Math.PI), yaw = cam.yaw + w * 0.999; v1.set(L1.x + Math.sin(yaw) * d, h.y + 1.25 + Math.sin(k * Math.PI) * 0.5, L1.z + Math.cos(yaw) * d); const e = glide(clamp((u - 0.55) / 0.45, 0, 1)); v1.lerp(A2, e); L1.lerp(L2, e); shot(c, v1, v1, L1, L1, 0, 40 + (fov - 40) * e); return 2; } },
  // the Dragon Lord rises; in the middle of the fight he lights his blade
  boss: { dur: 3.3, run(t, c, a) {
    const p2 = a.phase > 1; if (t > (p2 ? 2.6 : 3.2) || a.dead) return -1; const u = t / 3.2, w = a.yaw + (p2 ? -0.75 + u * 0.35 : 0.62 - 0.3 * glide(u)), d = p2 ? 3.1 + u * 0.7 : 2.3 + 2.0 * glide(u); A1.set(a.x - Math.sin(w) * d, a.y + (p2 ? 0.7 : 0.55 + 0.9 * glide(u)), a.z - Math.cos(w) * d); L1.set(a.x, a.y + (p2 ? 1.75 : 1.35 + 0.45 * glide(u * 1.3 > 1 ? 1 : u * 1.3)), a.z); shot(c, A1, A1, L1, L1, 0, 42); return 0; } },
  // the last blow of a fight, from the side and slowly
  finish: { dur: 1.5, soft: true, start(a) { const h = sim.hero, mx = (h.x + a.x) / 2, mz = (h.z + a.z) / 2, dx = a.x - h.x, dz = a.z - h.z, l = Math.hypot(dx, dz) || 1, big = a.kind === 'boss' ? 1.35 : 1;
      for (const q of [1, -1]) for (const d of [3.4, 2.8]) { const x = mx + (dz / l * q * 0.92 - dx / l * 0.4) * d * big, z = mz + (-dx / l * q * 0.92 - dz / l * 0.4) * d * big; let ok = true; for (let i = 1; i <= 5; i++) { const g = R.locate(mx + (x - mx) * i / 5, mz + (z - mz) * i / 5, 24, loc); if (!g || !g.on || !free(mx + (x - mx) * i / 5, h.y + 1.1, mz + (z - mz) * i / 5)) ok = false; } if (!ok) continue;
        sim.slow = Math.max(sim.slow, a.kind === 'boss' ? 2.6 : 1.25); return { x, z, y: h.y + 0.95, mx, mz, ly: h.y + 1.05 * big, big }; }
      sim.slow = Math.max(sim.slow, 0.8); return null; }, // no room beside the two: only the slow motion
    run(t, c, a, o) { if (t > (a.kind === 'boss' ? 2.9 : 1.4)) return -1; const u = t * 0.16; A1.set(o.x + (o.mx - o.x) * u, o.y, o.z + (o.mz - o.z) * u); L1.set(o.mx + (a.x - o.mx) * 0.4, o.ly, o.mz + (a.z - o.mz) * 0.4); shot(c, A1, A1, L1, L1, 0, 46); return 0; } },
  // the tower in the last light
  victory: { dur: 9, run(t, c) { const u = glide(clamp(t / 9, 0, 1)); onPath(A1, S.arena.s0 + 15, -5, 1.8); onPath(A2, S.arena.s0 + 4, -9, 15); onPath(L1, S.keep.s0 + 6, 0, 4); onPath(L2, S.keep.s0 + 10, 0, 15); shot(c, A1, A2, L1, L2, u, 50); return 0; } },
};
function film(name, a) { const F = FILMS[name], o = F.start ? F.start(a) : {}; if (!o) return; cine = { F, name, a, o, t: 0, part: -2 }; if (name === 'finish' && a.kind === 'boss') F.dur = 3; else if (name === 'finish') F.dur = 1.5; document.body.classList.toggle('film', !F.soft); if (name === 'boss' && !(a.phase > 1)) setTimeout(() => cine?.name === 'boss' && hud.say('The Dragon Lord', ''), 1100); }
function cutFilm() { if (!cine) return; cine = null; document.body.classList.remove('film'); camera.fov = cam.fov; camera.updateProjectionMatrix(); post.cut(); watch.skip = 0.5; }
function runFilm(real) { const q = cine; q.t += real; watch.skip = Math.max(watch.skip, 0.3); const part = q.t >= q.F.dur ? -1 : q.F.run(q.t, camera, q.a, q.o); if (part === -1) { const smooth = q.name === 'opening'; cine = null; document.body.classList.remove('film'); camera.fov = cam.fov; camera.updateProjectionMatrix(); if (q.name === 'boss') hud.say('', ''), cam.yaw = Math.atan2(-(q.a.x - sim.hero.x), -(q.a.z - sim.hero.z)); moveCamera(0, 1e-4); if (!smooth) post.cut(); return; } if (part !== q.part) { q.part = part; post.cut(); } }
for (const n of ['keydown', 'pointerdown']) addEventListener(n, e => { if (cine && cine.t > 0.4 && state === 'play' && !cine.F.soft && cine.name !== 'victory' && !/^(Escape|KeyP|KeyI|KeyW|KeyA|KeyS|KeyD|Shift.*)$/.test(e.code || '')) cutFilm(); });

function bladePoint(a, u) { viewOf(a).blade(v1, v2); v1.lerp(v2, u); }
function cut() { cam.y = R.rampY(sim.hero.s); cam.yaw = sim.hero.yaw; cam.pitch = 0.06; post.cut(); }
function again() { cine = null; document.body.classList.remove('film'); const old = sim.again(); for (const a of old) drop(a); const v = views.get(sim.hero); falls?.stop(v); sim.gates.forEach((g, i) => parts.towers.setGate(i, g, true)); hud.say('', ''); cut(); }

// ---- camera ----------------------------------------------------------------------------------------------------------
/** Is there room for a camera? Only gatehouses and the ground can be in its way. */
function free(x, y, z) {
  const l = R.locate(x, z, 24, loc); if (!l) return true; const p = l.piece, t = Math.abs(l.t);
  if (p.kind === 'tower' || p.kind === 'keep') { const mid = p.kind === 'tower' ? (p.s0 + p.s1) / 2 : p.s0 + 14, half = p.kind === 'tower' ? R.TOWER_BODY / 2 + 0.7 : 13.2; if (Math.abs(l.s - mid) < half) return p.kind === 'tower' ? t < 1.22 && y < p.y0 + 2.75 : t < 1.9 && y < p.y0 + 3.4; }
  return t > l.hw + 0.5 ? y > R.rampY(l.s) - 1.5 : y > R.height(l.s, l.t) + 0.3;
}
function moveCamera(dt, real) {
  const h = sim.hero; input.look(look, real); if (BOT) { const w = sim.fight && h.lookX !== undefined ? Math.atan2(-(h.lookX - h.x), -(h.lookZ - h.z)) : R.headingAt(Math.min(R.LENGTH, h.s + 4)); look.x = -wrap(w - cam.yaw) * ease(real, 2.2); look.y = (0.14 - cam.pitch) * 0.03; }
  cam.yaw = wrap(cam.yaw - look.x); cam.pitch = clamp(cam.pitch + look.y, -0.62, 1.05); // the mouse moves it 1:1, never smoothed
  if (h.lock) { const f = h.lock, w = Math.atan2(-(f.x - h.x), -(f.z - h.z)); cam.yaw = wrap(cam.yaw + wrap(w - cam.yaw) * ease(real, 5)); cam.pitch += ((f.kind === 'boss' ? 0.02 : 0.12) - cam.pitch) * ease(real, 2); }
  const fell = h.dead || h.falling, soft = views.get(h);
  if (fell && falls && falls.focus(soft, v1, real)) { cam.at.lerp(v1, ease(real, 6)); cam.y = cam.at.y - 0.6; } else { cam.y += (h.ry - cam.y) * ease(dt || real, 9); cam.at.set(h.rx, cam.y + (cam.lift += ((sim.fight ? 1.72 : 1.55) - cam.lift) * ease(real, 3)), h.rz); }
  const boss = sim.boss && !sim.boss.dead, want = boss ? 4.9 : sim.fight ? 4.1 : 3.45, sx = Math.cos(cam.yaw), sz = -Math.sin(cam.yaw), cp = Math.cos(cam.pitch), bx = Math.sin(cam.yaw) * cp, by = Math.sin(cam.pitch), bz = Math.cos(cam.yaw) * cp;
  cam.side += ((sim.fight && !h.falling ? (boss ? 0.95 : 0.82) : 0.5) - cam.side) * ease(real, 3); let side = cam.side; while (side > 0.02 && !free(cam.at.x + sx * side, cam.at.y, cam.at.z + sz * side)) side -= 0.08; const ox = cam.at.x + sx * side, oz = cam.at.z + sz * side, oy = cam.at.y + 0.08; let d = 0.5; while (d < want && free(ox + bx * (d + 0.25), oy + by * (d + 0.25), oz + bz * (d + 0.25))) d += 0.1;
  cam.dist = d < cam.dist ? cam.dist + (d - cam.dist) * ease(real, 22) : cam.dist + (d - cam.dist) * ease(real, 3);
  camera.position.set(ox + bx * cam.dist, oy + by * cam.dist, oz + bz * cam.dist); const g = R.locate(camera.position.x, camera.position.z, 24, loc); if (g && g.on) camera.position.y = Math.max(camera.position.y, R.rampY(g.s) + 0.28);
  for (const k of ['x', 'y', 'z']) { const c = shove['v' + k] + 26 * shove[k], x = Math.exp(-26 * real); shove[k] = (shove[k] + c * real) * x; shove['v' + k] = (shove['v' + k] - 26 * c * real) * x; } shove.fov *= Math.exp(-real * 9);
  camera.rotation.set(-cam.pitch + shove.x, cam.yaw + shove.y, shove.z, 'YXZ'); const q = sim.shake * sim.shake * 0.03, t = ctx.time * 31; if (q) { camera.rotation.x += Math.sin(t * 1.3) * q; camera.rotation.y += Math.sin(t * 1.7 + 1) * q; camera.rotation.z += Math.sin(t + 2) * q * 0.7; }
  const f = 56 + (h.sprint ? 5 : 0); cam.fov += (f - cam.fov) * ease(real, 4); const g2 = cam.fov - shove.fov; if (Math.abs(camera.fov - g2) > 0.02) { camera.fov = g2; camera.updateProjectionMatrix(); }
}
const wrap = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
function menuCamera(t) { // behind the hero, the path and the tower to the right of the text
  const a = R.at(1.6, 0, P); camera.position.set(a.x + 0.7 + Math.sin(t * 0.11) * 0.08, a.y + 1.15, a.z); camera.lookAt(a.x - 2.6 + Math.sin(t * 0.07) * 0.2, a.y + 2.3, a.z - 14); camera.fov = 50; cam.fov = 50; camera.updateProjectionMatrix(); }

// ---- quality: find the brake first ---------------------------------------------------------------------------------------
let detail = ctx.detail; const watch = { late: 0, cpu: 0, t: 0, dts: [], q: quality0, calm: 0, skip: 1.5, less: 0, top: 11, worst: 0, mid: 0 };
/** One number for both: how many pixels (post.js) and how many things (detail) are drawn. */
function setQuality(q) { watch.q = clamp(q, 0, 11); post.setQuality(watch.q); post.cut(); setDetail(detailOf(watch.q) - watch.less); watch.skip = 0.5; }
function setDetail(d) { detail = ctx.detail = clamp(d, 0, 1); for (const p of Object.values(parts)) p.setDetail?.(detail); parts.land?.setTreeReach(700 + 800 * detail); }
const gl = renderer.getContext(), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), queries = []; let gpu = 0, asked = 0;
function gpuBegin() { if (!timer || queries.length > 3 || (asked++ & 3)) return null; const q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); return q; }
function gpuEnd(q) { if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); queries.push(q); } while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) { const a = queries.shift(); if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(a, gl.QUERY_RESULT) / 1e6; gpu = gpu ? gpu + (ms - gpu) * 0.15 : ms; } gl.deleteQuery(a); } }
const cardName = () => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/^ANGLE \(|\)$/g, '').slice(0, 60); };
function judge(dt, cpu) {
  watch.cpu += (cpu - watch.cpu) * 0.1; if (watch.skip > 0) { watch.skip -= dt; watch.dts.length = 0; watch.t = 0; return; } // building new pictures is not a sign of a slow machine
  watch.dts.push(dt * 1000); watch.t += dt; if (watch.t < (state === 'play' ? watch.mid > 30 ? 0.5 : 0.8 : 0.6) || watch.dts.length < 4) return; watch.t = 0; const a = watch.dts.sort((x, y) => x - y), mid = watch.mid = a[a.length >> 1]; watch.worst = a[a.length - 1]; watch.late = a.filter(x => x > 21.5).length / a.length; watch.dts = []; tell60();
  if (par.has('q') || opts.qual !== 'auto' || navigator.webdriver && !par.has('judge')) return;
  if (watch.late > 0.25) { watch.calm = 0;
    if (watch.cpu > 11 && detail > 0) { watch.less += 0.2; setDetail(detail - 0.2); watch.skip = 0.5; } // the page is slow: fewer things
    else if (watch.q > 0) { if (state === 'menu') watch.top = Math.max(0, watch.q - 2); setQuality(Math.min(state === 'menu' ? watch.top : 11, watch.q - (mid > 45 ? 4 : mid > 30 ? 3 : mid > 24 ? 2 : 1))); opts.auto = watch.q; keep(); } // the card is slow: fewer pixels and things
  } else if (state === 'menu' && watch.q < Math.min(watch.top, timer ? 11 : 5) && watch.late < 0.06 && (timer ? gpu > 0 && gpu < 8 : true) && ++watch.calm >= 2) { watch.calm = 0; setQuality(watch.q + 1); opts.auto = watch.q; keep(); } // up only in the menu, and only where the card has time to spare: fights need more than the menu
}
let shown = false; function tell60() { if (!shown) return; const s = renderer.getDrawingBufferSize(new THREE.Vector2()), i = renderer.info.render; $('fps').textContent = `${Math.round(1000 / watch.mid)} fps, slowest ${Math.round(watch.worst)} ms\ncard ${gpu ? gpu.toFixed(1) + ' ms' : 'unknown'}, page ${watch.cpu.toFixed(1)} ms\nquality ${watch.q} of 11, detail ${detail.toFixed(2)}\n${s.x} x ${s.y}, ${(i.triangles / 1e6).toFixed(1)} M triangles, ${i.calls} draws\n${cardName()}`; }
addEventListener('keydown', e => { if (e.code === 'KeyI' && !e.repeat) { shown = !shown; $('fps').hidden = !shown; $('fps').textContent = 'measuring'; } });

// ---- every picture -------------------------------------------------------------------------------------------------------
let last = 0, longest = 0, frames = 0; const listener = {}, heard = { listener };
function advance(real) { // the rules catch up in whole steps
  timeScale += ((sim.slow > 0 ? 0.3 : 1) - timeScale) * ease(real, sim.slow > 0 ? 30 : 6); sim.slow = Math.max(0, sim.slow - real); left += Math.min(real, 0.1) * timeScale; let n = 0;
  const all = [sim.hero, ...sim.foes]; while (left >= DT) { for (const a of all) { a.px = a.x; a.py = a.y; a.pz = a.z; } { const I = bot ? bot() : input.read(cam.yaw); sim.step(cine && !cine.F.soft && !bot ? NONE : I); } input.seen(); left -= DT; n++; }
  const u = left / DT; for (const a of [sim.hero, ...sim.foes]) { if (a.px === undefined || Math.abs(a.x - a.px) > 1) { a.rx = a.x; a.ry = a.y; a.rz = a.z; } else { a.rx = a.px + (a.x - a.px) * u; a.ry = a.stairs || !a.ground ? a.y : a.py + (a.y - a.py) * u; a.rz = a.pz + (a.z - a.pz) * u; } }
}
function draw(real, silent) {
  const h = sim.hero, dt = state === 'pause' ? 0 : real * timeScale; ctx.time = (ctx.time + dt) % 3600;
  for (const [a, v] of views) { const x = a.x, y = a.y, z = a.z; if (a.rx !== undefined) { a.x = a.rx; a.y = a.ry; a.z = a.rz; } if (dt || !v.shown) v.update(dt, a); v.shown = true; a.x = x; a.y = y; a.z = z;
    if (a.state === 'attack' && a.t > a.move.wind * 0.82 && a.t < a.move.wind + a.move.active + 0.07 && a.move.arc !== 'throw' && a.move.arc !== 'kick') { v.blade(v1, v2); v.trail.power = a === h && h.power > 0; v.trail.add(v1, v2); }
    if (a !== h && a.state === 'attack' && !a.dead && v.weapon?.visible) { const m = a.move, left = (m.wind - a.t) / (a.pace || 1), red = !m.block || m.wave; // steel gives the blow away: white can be parried, red cannot be stopped
      if (left > 0 && red) { v.warn = Math.max(0, (v.warn || 0) - dt); v.blade(v1, v2); const k = v.warn > 0 ? Math.sin(Math.PI * (1 - v.warn / 0.45)) : 0; v1.lerp(v2, 0.55); if (k > 0) fx.glint(v1.x, v1.y, v1.z, 0.35 + 0.75 * k, 26 * k, 1.6 * k, 0.8 * k); v.blade(v1, v2); for (let i = 0; i < 2; i++) { v3.copy(v1).lerp(v2, Math.random()); fx.ember(v3.x, v3.y, v3.z); } }
      else if (!red && left > 0.06 && left < 0.24) { const k = Math.sin(Math.PI * (0.24 - left) / 0.18); v.blade(v1, v2); v1.lerp(v2, 0.6); fx.glint(v1.x, v1.y, v1.z, 0.12 + 0.3 * k, 9 * k, 8.4 * k, 7.4 * k); } }
    if (v.trail.fire && !a.dead && dt) { v.blade(v1, v2); for (v.burn = (v.burn || 0) + dt * 190; v.burn > 1; v.burn--) { v3.copy(v1).lerp(v2, 0.1 + 0.9 * Math.random()); fx.flame(v3.x, v3.y, v3.z, 1.1); } }
    if (a === h && h.power > 0 && Math.random() < 0.5) { v.blade(v1, v2); v1.lerp(v2, Math.random()); fx.ember(v1.x, v1.y, v1.z); }
    if (a.dead && a !== h && (a.gone > 14 && Math.abs(a.s - h.s) > 45)) drop(a); }
  for (let i = 0; i < 6; i++) fx.star(i, sim.shots[i]?.type === 'star' ? sim.shots[i] : null); if (dt) for (const s of sim.shots) if (s.type === 'wave') { fx.fire(s.x, s.y, s.z); if (Math.random() < 0.4) fx.dust(s.x, s.y, s.z, 1, 0.6); }
  falls?.update(dt); if (state === 'menu') menuCamera(ctx.time); else { moveCamera(dt, real); if (cine) runFilm(state === 'pause' ? 0 : real); } window.game.hook?.(camera); camera.updateMatrixWorld();
  ctx.player.set(h.rx ?? h.x, h.ry ?? h.y, h.rz ?? h.z); ctx.playerS = h.s; for (const k in parts) parts[k].update?.(dt, ctx); fx.update(dt, camera);
  const low = clamp(1 - h.hp / h.maxHp / 0.35, 0, 1), hurt = h.state === 'hurt' || h.state === 'stagger' ? 0.55 * Math.max(0, 1 - h.t / 0.5) : 0, D = post.uniforms.damage; D.value += (Math.max(low * 0.55, hurt, h.dead ? 0.8 : 0) - D.value) * ease(real, 8);
  const F = post.uniforms.fade, dark = sim.state === 'dead' ? clamp((sim.stateT - 1.5) / 0.45, 0, 1) : h.falling > 1.05 ? 1 : 0; F.value += (dark - F.value) * ease(real, dark ? 14 : 5);
  env.follow(ctx.player, camera); const q = gpuBegin(); post.render(real); gpuEnd(q); if (silent) return;
  listener.x = camera.position.x; listener.y = camera.position.y; listener.z = camera.position.z; listener.yaw = cam.yaw; let near = 0; for (const f of sim.foes) if (!f.dead) near = Math.max(near, clamp(1.4 - Math.hypot(f.x - h.x, f.z - h.z) / 16, 0, 1));
  heard.s = h.s; heard.piece = R.pieceAt(h.s); heard.speed = Math.hypot(h.vx, h.vz); heard.ground = h.ground; heard.combat = sim.fight ? Math.max(0.35, near) * (0.6 + 0.2 * sim.foes.filter(f => !f.dead).length) : 0; heard.boss = !!(sim.boss && !sim.boss.dead); heard.hp = h.hp / h.maxHp; heard.time = ctx.time; sound.update(real, heard);
}
let frame = now => {
  requestAnimationFrame(t => frame(t)); const real = Math.min((now - last) / 1000, 0.25); last = now; if (real <= 0) return; const t = performance.now(); if (frames++ > 60) longest = Math.max(longest, real * 1000);
  tick(real); judge(real, performance.now() - t);
};
function tick(real) {
  if (state === 'play') {
    if (!cine?.F.hold) advance(real); for (const e of sim.events) tell(e); sim.events.length = 0;
    if (sim.state === 'dead' && sim.stateT > 2.1) again(); if (sim.state === 'won' && sim.stateT > 9 && !BOT) { hud.say('', ''); state = 'menu'; input.on = false; document.exitPointerLock?.(); document.body.classList.remove('play'); $('hud').hidden = true; $('start').hidden = false; reset(); }
    if (!BOT && sim.done[0] === false && tip < TIPS.length && sim.time > TIPS[tip][0]) hud.hint(TIPS[tip++][1], 6);
    if (falls && (frames & 15) === 0) falls.prepare(sim.hero.s); hud.update(sim, real);
  } else if (state === 'menu') { sim.hero.t += real; }
  draw(real);
}
// for tests: numbers, and pictures of a chosen moment without waiting for real time
window.game = { tick, film, get cine() { return cine; }, setBot(b) { bot = b; }, again, get sim() { return sim; }, get state() { return state; }, parts, post, camera, cam, times, views, ctx, begin, setQuality, setDetail, renderer, THREE, get falls() { return falls; },
  stats: () => ({ times, q: watch.q, detail, mid: watch.mid, cpu: +watch.cpu.toFixed(2), gpu: +gpu.toFixed(2), longest: Math.round(longest), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, s: +sim.hero.s.toFixed(1), hp: Math.round(sim.hero.hp), kills: sim.kills, state: sim.state, deaths: sim.deaths }),
  /** Runs the rules and figures for t seconds without drawing, then draws n pictures. */
  skip(t, n = 6, dt = 1 / 60) { const r = post.render, f = post.uniforms; post.render = () => {}; for (let i = 0; i < t / dt; i++) tick(dt); post.render = r; post.cut(); for (let i = 0; i < n; i++) tick(dt); return this.stats(); }, stop() { frame = () => {}; } };
boot().catch(e => { console.error(e); window.FAILED = true; $('load').querySelector('span').textContent = 'This browser could not start the game: ' + e.message; });
