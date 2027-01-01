// The frame around every game: picture, menu, settings, input, sound, automatic picture quality. A game only brings rules and things to see.
// ?g=girder game, ?bot=1 autopilot, ?q=0..11 fixed picture quality, ?still no own loop (tests), ?mute, and what the game reads from S.par
import * as THREE from 'three';
import { setupEnvironment, SUN_UNIFORMS, SUN_COLOR, SUN_INTENSITY, SKY_COLOR, AMBIENT_INTENSITY } from './env.js';
import { createPost } from './post.js';
import { createFx } from './fx.js';
import { createSky } from './sky.js';
import * as materials from './materials.js';
import { createInput } from './input.js';
import { createSound } from './sound.js';
import { GAMES } from './games.js';
import { SITE } from './route.js';

const par = new URLSearchParams(location.search), $ = id => document.getElementById(id), clamp = (v, a, b) => v < a ? a : v > b ? b : v, ease = (dt, k) => 1 - Math.exp(-dt * k), BOT = par.has('bot'), nap = () => new Promise(r => setTimeout(r));
const opts = { sens: 1, vol: .8, mus: .6, qual: 'auto', level: 1, best: {} }; try { Object.assign(opts, JSON.parse(localStorage.getItem('arcade-3d') || '{}')); } catch {} // only comfort: everything runs without it
const keep = () => { try { const { pause, ...o } = opts; localStorage.setItem('arcade-3d', JSON.stringify(o)); } catch {} };
const canvas = $('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(56, 1, .12, 9000), env = setupEnvironment(renderer, scene);
const quality0 = par.has('q') ? +par.get('q') : opts.qual === 'auto' ? clamp(Math.round(opts.auto ?? 3), 0, 11) : +opts.qual, detailOf = q => clamp((q - 1) / 9, 0, 1);
const post = createPost({ renderer, scene, camera, quality: quality0 }), fx = createFx(), sound = createSound(), input = createInput(canvas, opts);
const fog0 = scene.fog, environment0 = scene.environment, load = {}, ctx = { renderer, scene, camera, detail: Math.max(.4, detailOf(quality0)), time: 5, player: new THREE.Vector3(SITE.x, SITE.y, SITE.z), playerS: 0, sun: env.sun, materials, progress: (n, v) => { load[n] = v; bar(); } };
const NAMES = { materials: 'Mixing colours', land: 'Raising mountains', forest: 'Growing the forest', game: 'Building the game' }, parts = {};
function bar() { let s = 0; for (const n in NAMES) s += load[n] || 0; $('load').querySelector('b').style.transform = `scaleX(${s / 4})`; const n = Object.keys(NAMES).find(n => !(load[n] >= 1)); if (n) $('load').querySelector('span').textContent = NAMES[n]; }

// ---- words and numbers over the picture ----
const old = {}, set = (id, v) => { if (old[id] !== v) { old[id] = v; $(id).textContent = v; } }, num = n => Math.round(n).toString().replace(/\B(?=(\d{3})+$)/g, ' '); let sayT = 0, hintT = 0; const pops = Array.from({ length: 10 }, () => { const e = document.createElement('b'); e.hidden = true; $('pops').append(e); return { e, t: 0, p: new THREE.Vector3() }; }), v1 = new THREE.Vector3();
const hud = { num,
  say(big, small, t = 3.2) { const e = $('say'); if (!big && !small) { sayT = 0; e.classList.remove('on'); return; } e.textContent = big; if (small) { const s = document.createElement('small'); s.textContent = small; e.append(s); } e.classList.add('on'); sayT = t; },
  hint(t, s = 5) { $('hint').textContent = t; $('hint').classList.add('on'); hintT = s; }, clear() { sayT = hintT = 0; $('say').classList.remove('on'); $('hint').classList.remove('on'); for (const p of pops) { p.t = 0; p.e.hidden = true; } },
  score(n) { set('score', num(n)); }, best(n) { set('best', n ? 'Best ' + num(n) : ''); }, lives(n, of) { if (old.lives === n + '/' + of) return; old.lives = n + '/' + of; $('lives').replaceChildren(...Array.from({ length: Math.max(n, of) }, (_, i) => { const e = document.createElement('s'); if (i >= n) e.className = 'no'; return e; })); },
  /** Number on the right with a word below it. */
  right(n, word, low) { const k = n + word + !!low; if (old.right === k) return; old.right = k; const b = document.createElement('b'), p = document.createElement('p'); b.textContent = n; p.textContent = word; $('right').replaceChildren(b, p); $('right').classList.toggle('low', !!low); },
  power(word, u) { const e = $('power'); if (!word) { if (!e.hidden) e.hidden = true; return; } if (e.hidden) e.hidden = false; const s = e.firstElementChild; if (s.textContent !== word) s.textContent = word; e.querySelector('b').style.transform = `scaleX(${clamp(u, 0, 1).toFixed(3)})`; },
  pop(text, x, y, z) { const p = pops.reduce((a, b) => b.t < a.t ? b : a); p.t = 1; p.p.set(x, y + .34 * pops.filter(q => q !== p && q.t > .55).length, z); p.e.textContent = text; p.e.hidden = false; },
  update(dt) { if (sayT > 0 && (sayT -= dt) <= 0) $('say').classList.remove('on'); if (hintT > 0 && (hintT -= dt) <= 0) $('hint').classList.remove('on'); for (const p of pops) if (p.t > 0) { p.t -= dt * 1.1; if (p.t <= 0) { p.e.hidden = true; continue; } v1.copy(p.p); v1.y += (1 - p.t) * .8; v1.project(camera); p.e.style.opacity = v1.z > 1 ? 0 : Math.min(1, p.t * 2.5).toFixed(2); p.e.style.transform = `translate(${((v1.x * .5 + .5) * innerWidth).toFixed(1)}px,${((.5 - v1.y * .5) * innerHeight).toFixed(1)}px) translate(-50%,-50%)`; } } };

// ---- camera that feels blows ----
const shove = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, q: 0 };
function punch(pitch, yaw = 0, roll = 0) { const k = 26 * Math.E; shove.vx += pitch * k; shove.vy += yaw * k; shove.vz += roll * k; }
function shaken(dt) { for (const k of ['x', 'y', 'z']) { const c = shove['v' + k] + 26 * shove[k], x = Math.exp(-26 * dt); shove[k] = (shove[k] + c * dt) * x; shove['v' + k] = (shove['v' + k] - 26 * c * dt) * x; } shove.q *= Math.exp(-dt * 3.5); const q = shove.q * shove.q * .02, t = ctx.time * 31; camera.rotateX(shove.x + Math.sin(t * 1.3) * q); camera.rotateY(shove.y + Math.sin(t * 1.7 + 1) * q); camera.rotateZ(shove.z + Math.sin(t + 2) * q * .7); }

let game = null, mod = null, state = 'load', left = 0, last = 0, longest = 0, frames = 0, slow = 0, stopped = 0, timeScale = 1, wanted = false;
/** What a game gets to work with. */
const S = { THREE, par, BOT, ctx, renderer, scene, camera, env, post, fx, sound, hud, input, opts, parts, punch, shake(k) { shove.q = Math.max(shove.q, k); }, slow(t) { slow = Math.max(slow, t); }, /** Everything stands still for a blink: a hard hit. */ stop(t) { stopped = Math.max(stopped, t); }, cut() { post.cut(); watch.skip = Math.max(watch.skip, .4); }, film(on) { document.body.classList.toggle('film', on); }, fade: post.uniforms.fade, damage: post.uniforms.damage,
  /** The game has ended: note the points, back to the menu. */
  over(score) { const k = mod.id + opts.level; if (score > (opts.best[k] || 0)) { opts.best[k] = score; keep(); } toMenu(); }, best: () => opts.best[mod.id + opts.level] || 0, get state() { return state; },
  /** Other light than the sunrise. sun, sky: [r, g, b] against the sunrise, air: false = space, environment: what metal mirrors, grade: [r, g, b, colour] of the film, dome: sky and air against the sunrise (dark ones show stars), clear: metres before the camera without ground mist. */
  light({ sun = [1, 1, 1], sky = [1, 1, 1], air = true, environment = null, grade = [1, 1, 1, 1], far = 60, clear = 0, dome = [1, 1, 1], contrast = 0 } = {}) { post.uniforms.contrast.value = contrast; SUN_UNIFORMS.hazeDim.value.set(dome); post.uniforms.clear.value = clear; env.sun.color.setRGB(SUN_COLOR.r * sun[0], SUN_COLOR.g * sun[1], SUN_COLOR.b * sun[2]); env.sun.intensity = SUN_INTENSITY; env.hemi.color.setRGB(SKY_COLOR.r * sky[0], SKY_COLOR.g * sky[1], SKY_COLOR.b * sky[2]); env.hemi.intensity = AMBIENT_INTENSITY; scene.fog = air ? fog0 : null; scene.environment = environment || environment0; post.setAir(air, far); post.uniforms.grade.value.set(...grade); },
  /** Mountains, forest and morning sky, shared by the games that stand in them. */
  async land() { if (parts.land) { for (const k of ['sky', 'land', 'forest']) parts[k].object3D.visible = true; return; } const { createLand } = await import('./land.js'), { createForest } = await import('./forest.js'); parts.sky.object3D.visible = true; await add('land', createLand); await add('forest', createForest); } };
async function add(n, f) { const p = await f(ctx); parts[n] = p; scene.add(p.object3D); ctx.progress(n, 1); await nap(); return p; }
function resize() { const w = innerWidth, h = innerHeight; post.setSize(w, h, Math.min(devicePixelRatio || 1, 2, Math.max(1, 1800 / w))); camera.aspect = w / h; camera.updateProjectionMatrix(); post.cut(); } addEventListener('resize', resize);

const T0 = performance.now(), times = {};
async function boot() {
  resize(); for (const k of ['sens', 'vol', 'mus', 'qual']) $(k).value = opts[k]; for (const g of GAMES) { const b = document.createElement('button'); b.textContent = g.title; b.dataset.id = g.id; b.onclick = () => choose(g); $('games').append(b); } if (GAMES.length < 2) $('games').hidden = true;
  await materials.loadMaterials({ renderer, detail: ctx.detail, full: false }); ctx.progress('materials', 1); scene.add(fx.object3D); parts.sky = await createSky(ctx); scene.add(parts.sky.object3D);
  await choose(GAMES.find(g => g.id === (par.get('g') || opts.game)) || GAMES[0]); times.menu = Math.round(performance.now() - T0); last = performance.now(); if (!par.has('still')) requestAnimationFrame(t => frame(t));
  if (!par.has('fast')) await materials.sharpen(); await game.ready?.(); times.all = Math.round(performance.now() - T0); window.READY = true; if (BOT || wanted) begin();
}
/** Puts another game on the stage. */
async function choose(g) {
  if (mod?.id === g.id || state === 'load' && mod) return; state = 'load'; $('start').hidden = true; $('load').hidden = false; load.game = 0; document.body.classList.add('loading'); game?.dispose(); game = null; for (const b of $('games').children) b.setAttribute('aria-pressed', b.dataset.id === g.id);
  const m = (await g.load()).default; mod = { ...m, id: g.id }; opts.game = g.id; keep(); document.querySelector('h1').textContent = m.title; $('lead').textContent = m.lead; $('go').textContent = m.go || 'Start'; document.documentElement.style.setProperty('--main', m.colors[0]); document.documentElement.style.setProperty('--lit', m.colors[1]); $('lives').style.setProperty('--life', `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 22'><path d='${m.life}'/></svg>`)}")`);
  $('levels').querySelectorAll('label').forEach(e => e.remove()); m.levels.forEach((n, i) => { const a = document.createElement('label'), b = document.createElement('input'), c = document.createElement('span'); b.type = 'radio'; b.name = 'level'; b.checked = i === opts.level; b.onchange = () => { opts.level = i; keep(); }; c.textContent = n; a.append(b, c); $('levels').append(a); });
  $('keys').replaceChildren(...[...m.keys, ['I', 'Show frames per second'], ['Esc', 'Pause']].map(([k, t]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = t; d.append(a, b); return d; }));
  for (const k of ['sky', 'land', 'forest']) if (parts[k]) parts[k].object3D.visible = false; fx.wipe(); S.light(); game = await m.create(S); ctx.progress('land', 1); ctx.progress('forest', 1); scene.add(game.object3D); sound.setGame(game.sound); ctx.progress('game', 1); setDetail(detailOf(watch.q)); game.reset(opts.level); game.menu(0); await post.warm().catch(() => {});
  toMenu(); $('load').hidden = true; document.body.classList.remove('loading'); watch.skip = 1;
}
function toMenu() { state = 'menu'; input.on = false; document.exitPointerLock?.(); document.body.classList.remove('play', 'film'); $('hud').hidden = true; $('pause').hidden = true; $('start').hidden = false; $('games').style.visibility = ''; hud.clear(); S.fade.value = 0; S.damage.value = 0; game.reset(opts.level); post.cut(); if (!BOT) $('go').focus({ preventScroll: true }); }
function begin() { if (!window.READY) { wanted = true; $('go').disabled = true; $('go').textContent = 'One moment'; return; } $('go').disabled = false; $('go').textContent = mod.go || 'Start'; $('start').hidden = true; $('games').style.visibility = 'hidden'; game.reset(opts.level); hud.best(S.best()); left = 0; play(); game.begin(); }
function play() { state = 'play'; document.body.classList.add('play'); $('hud').hidden = false; $('pause').hidden = true; input.on = true; input.grab(); post.cut(); watch.skip = 1.2; if (!par.has('mute')) sound.unlock().then(() => sound.setVolume(opts.vol, opts.mus)).catch(() => {}); last = performance.now(); }
function pause() { if (state !== 'play') return; state = 'pause'; input.on = false; document.exitPointerLock?.(); document.body.classList.remove('play'); $('start').hidden = true; $('pause').hidden = false; $('hud').hidden = true; $('on').focus({ preventScroll: true }); } opts.pause = pause;
document.addEventListener('pointerlockchange', () => { if (!input.locked() && state === 'play' && !navigator.webdriver && input.had) pause(); input.had = input.locked(); });
addEventListener('keydown', e => { if (e.code === 'Escape' || e.code === 'KeyP') { if (state === 'play') pause(); else if (state === 'pause' && e.code === 'KeyP') play(); } else if (state === 'play' && !e.repeat) game.key?.(e.code); if (e.code === 'KeyI' && !e.repeat) { shown = !shown; $('fps').hidden = !shown; $('fps').textContent = 'measuring'; } }); addEventListener('pointerdown', () => { if (state === 'play') game.key?.('click'); });
document.addEventListener('visibilitychange', () => { if (document.hidden && !BOT) pause(); }); $('go').onclick = begin; $('on').onclick = play; $('quit').onclick = toMenu;
for (const k of ['sens', 'vol', 'mus']) $(k).oninput = e => { opts[k] = +e.target.value; sound.setVolume(opts.vol, opts.mus); keep(); }; $('qual').onchange = e => { opts.qual = e.target.value; keep(); watch.less = 0; setQuality(opts.qual === 'auto' ? opts.auto ?? 3 : +opts.qual); };

// ---- quality: find the brake first. Slow card: fewer pixels and things. Slow page: fewer things. ----
let detail = ctx.detail, shown = false; const watch = { late: 0, cpu: 0, t: 0, dts: [], q: quality0, calm: 0, skip: 1.5, less: 0, top: 11, worst: 0, mid: 0 };
function setQuality(q) { watch.q = clamp(q, 0, 11); post.setQuality(watch.q); post.cut(); setDetail(detailOf(watch.q) - watch.less); watch.skip = .5; }
function setDetail(d) { detail = ctx.detail = clamp(d, 0, 1); for (const p of Object.values(parts)) p.setDetail?.(detail); game?.setDetail?.(detail); }
const gl = renderer.getContext(), timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), queries = []; let gpu = 0, asked = 0;
function gpuBegin() { if (!timer || queries.length > 3 || (asked++ & 3)) return null; const q = gl.createQuery(); gl.beginQuery(timer.TIME_ELAPSED_EXT, q); return q; }
function gpuEnd(q) { if (q) { gl.endQuery(timer.TIME_ELAPSED_EXT); queries.push(q); } while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) { const a = queries.shift(); if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) { const ms = gl.getQueryParameter(a, gl.QUERY_RESULT) / 1e6; gpu = gpu ? gpu + (ms - gpu) * .15 : ms; } gl.deleteQuery(a); } }
const cardName = () => { const e = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)).replace(/^ANGLE \(|\)$/g, '').slice(0, 60); };
function judge(dt, cpu) {
  watch.cpu += (cpu - watch.cpu) * .1; if (watch.skip > 0) { watch.skip -= dt; watch.dts.length = 0; watch.t = 0; return; }
  watch.dts.push(dt * 1000); watch.t += dt; if (watch.t < (state === 'play' ? 1 : .6) || watch.dts.length < 4) return; watch.t = 0; const a = watch.dts.sort((x, y) => x - y), mid = watch.mid = a[a.length >> 1]; watch.worst = a[a.length - 1]; watch.late = a.filter(x => x > 21.5).length / a.length; watch.dts = []; tell();
  if (par.has('q') || opts.qual !== 'auto' || navigator.webdriver && !par.has('judge')) return;
  if (watch.late > .25) { watch.calm = 0; if (watch.cpu > 11 && detail > 0) { watch.less += .2; setDetail(detail - .2); watch.skip = .5; } else if (watch.q > 0) { if (state === 'menu') watch.top = Math.max(0, watch.q - 2); setQuality(Math.min(state === 'menu' ? watch.top : 11, watch.q - (mid > 45 ? 4 : mid > 30 ? 3 : mid > 24 ? 2 : 1))); opts.auto = watch.q; keep(); } }
  else if (state === 'menu' && watch.q < Math.min(watch.top, timer ? 11 : 5) && watch.late < .06 && (timer ? gpu > 0 && gpu < 8 : true) && ++watch.calm >= 2) { watch.calm = 0; setQuality(watch.q + 1); opts.auto = watch.q; keep(); }
}
function tell() { if (!shown) return; const s = renderer.getDrawingBufferSize(new THREE.Vector2()), i = renderer.info.render; $('fps').textContent = `${Math.round(1000 / watch.mid)} fps, slowest ${Math.round(watch.worst)} ms\ncard ${gpu ? gpu.toFixed(1) + ' ms' : 'unknown'}, page ${watch.cpu.toFixed(1)} ms\nquality ${watch.q} of 11, detail ${detail.toFixed(2)}\n${s.x} x ${s.y}, ${(i.triangles / 1e6).toFixed(1)} M triangles, ${i.calls} draws\n${cardName()}`; }

// ---- every picture ----
const ear = { x: 0, y: 0, z: 0, yaw: 0 };
function tick(real) {
  const playing = state === 'play'; slow = Math.max(0, slow - real); timeScale += ((slow > 0 ? .3 : 1) - timeScale) * ease(real, slow > 0 ? 30 : 6); if (stopped > 0) { stopped -= real; timeScale = stopped > 0 ? .02 : .45; } const dt = state === 'pause' ? 0 : real * timeScale; ctx.time = (ctx.time + dt) % 3600;
  if (playing) { left += Math.min(real, .1) * timeScale; const DT = game.DT; if (!game.hold?.()) while (left >= DT) { game.before?.(); game.step(input); input.seen(); left -= DT; if (state !== 'play') break; } else left = 0; game.between?.(left / DT); }
  if (state === 'menu') { game.draw(dt, real, ctx.time); game.menu(ctx.time); } else game.draw(dt, real, ctx.time); window.game.hook?.(camera); shaken(real); camera.updateMatrixWorld(); fx.update(dt, camera); hud.update(real);
  for (const k in parts) if (parts[k].object3D?.visible !== false) parts[k].update?.(dt, ctx); env.follow(ctx.player, camera); const q = gpuBegin(); post.render(real); gpuEnd(q);
  camera.getWorldDirection(v1); ear.x = camera.position.x; ear.y = camera.position.y; ear.z = camera.position.z; ear.yaw = Math.atan2(-v1.x, -v1.z); sound.update(real, ear, playing ? game.mood?.() ?? .5 : -1); game.hear?.(playing, ctx.time);
}
let frame = now => { requestAnimationFrame(t => frame(t)); const real = Math.min((now - last) / 1000, .25); last = now; if (real <= 0 || state === 'load' || !game) return; const t = performance.now(); if (frames++ > 60) longest = Math.max(longest, real * 1000); tick(real); judge(real, performance.now() - t); };
window.game = { tick, get api() { return game; }, get state() { return state; }, parts, post, camera, ctx, begin, toMenu, choose, GAMES, setQuality, setDetail, renderer, THREE, sound, S, times,
  stats: () => ({ times, state, q: watch.q, detail, mid: watch.mid, cpu: +watch.cpu.toFixed(2), gpu: +gpu.toFixed(2), longest: Math.round(longest), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, ...game.stats?.() }),
  /** Runs the rules and figures for t seconds without drawing, then draws n pictures. */
  skip(t, n = 6, dt = 1 / 60) { const r = post.render; post.render = () => {}; for (let i = 0; i < t / dt; i++) tick(dt); post.render = r; post.cut(); for (let i = 0; i < n; i++) tick(dt); return this.stats(); }, stop() { frame = () => {}; } };
boot().catch(e => { console.error(e); window.FAILED = true; $('load').querySelector('span').textContent = 'This browser could not start the game: ' + e.message; });
