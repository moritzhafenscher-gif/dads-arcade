// Girder Climb: puts rules, tower and figures on the stage of shared/shell.js.
import * as THREE from 'three';
import * as W from './level.js';
import { createSim, DT, LEVELS, NONE } from './sim.js';
import { createTower, P } from './build.js';
import { createActors } from './actors.js';
import { createMusic } from '../shared/sound.js';
import { loadFigures, figureMaterial } from '../shared/figure.js';
const { PI, sin, cos, max, min, abs } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lim = (v, a, b) => v < a ? a : v > b ? b : v, ease = (dt, k) => 1 - Math.exp(-dt * k), ss = u => (u = lim(u, 0, 1)) * u * (3 - 2 * u), wrap = a => a - 2 * PI * Math.round(a / 2 / PI), F = {}, v1 = V(), v2 = V(), v3 = V(), v4 = V();
export const MUSIC = { bpm: 112, swing: .16, slow: 1, chords: [[0, 3, 7, 10], [0, 3, 7, 10], [5, 8, 12, 15], [-2, 2, 5, 10]], parts: [
  { inst: 'bass', g: .62, lines: ['0..0..2.0...3.1.', '0...0..3..2...1.', '0..0....2.3.0...'] }, { inst: 'barrel', g: .7, lines: ['X.......X..x....', 'X.....x.X.......'], fill: 'X..x..X.X.x.X.XX' }, { inst: 'pipe', g: .34, pan: .2, from: .25, lines: ['....X.......X...', '....X..x....X...'], fill: '....X..xX.x.XxXX' }, { inst: 'chain', g: .3, pan: -.3, from: .15, lines: ['x.x.X.x.x.x.X.x.', 'x.xxX.x.x.xxX.x.'] },
  { inst: 'bars', g: .30, pan: -.15, from: .3, lines: ['4..5..6...5.4...', '................', '..6...5.4...3...', '4.4..3....5.6...'] }, { inst: 'horn', g: .24, pan: .25, from: .62, lines: ['0.....0.........', '................', '2.....2...3.....', '................'] } ] };

export default {
  title: 'Girder Climb', lead: 'An old demolition robot has carried the kitten up the tower. Sixty metres of steel, five building sites, and he has a lot of tires.', go: 'Start the climb', levels: LEVELS.map(l => l.name), colors: ['#a8431a', '#c9562a'], life: 'M3 14a9 9 0 0 1 6-8.4V12h1.5V4.6h3V12H15V5.6A9 9 0 0 1 21 14zM1 15.5h22V18H1z',
  keys: [['W A S D', 'Run. The camera follows the way'], ['Mouse', 'Look around'], ['Space', 'Jump, hold for higher'], ['E', 'Climb a ladder'], ['Left click', 'Swing the hammer, when you have one']],
  async create(S) {
    const { ctx, fx, hud, sound, par, camera } = S; await S.land();
    const figs = await loadFigures(new URL('../assets/girder/figures.bin', import.meta.url)), mat = figureMaterial(), matRobot = figureMaterial({ fine: 1.7 }), eyeMat = figureMaterial({ glow: 0xffffff }); Object.assign(mat.userData, { matRobot, eyeMat, eyeHot: eyeMat.userData.hot }); ctx.furMat = figureMaterial({ fine: .3 });
    const tower = createTower(ctx, figs, mat), O = tower.offset, root = new THREE.Group(), at = o => ({ x: o.x + O.x, y: o.y + O.y, z: o.z + O.z }); root.add(tower.object3D);
    const actors = createActors({ figs, mat, fx, offset: O, onHit: h => { if (h.f > .12) { sound.play(h.i < 3 ? 'land' : 'step', at(h), h.f); if (h.f > .3) fx.dust(h.x + O.x, h.y + O.y, h.z + O.z, 3, h.f * .5); } } }); root.add(actors.object3D);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 60, 8).translate(0, 30, 0), new THREE.MeshStandardMaterial({ color: 0x1b1a18, roughness: .6, metalness: .6 })); rope.visible = false; tower.object3D.add(rope);
    let sim, bot = null, cine = null, steps = 0, tip = 0, t0 = 0, overT = 0; const cam = { yaw: 0, off: 0, pitch: .12, head: 0, dist: 4.6, y: 0, at: V(), fov: 58 }, look = { x: 0, y: 0 };
    const all = function* () { yield sim.hero; yield sim.robot; yield* sim.tires; };

    function reset(level) { sim = createSim({ level, seed: Math.floor(Math.random() * 1e6), stage: +(par.get('stage') || 0) }); if (par.has('s')) { const h = sim.hero; h.s = +par.get('s'); sim.check = h.s; h.y = W.rampY(h.s); W.at(h.s, 0, F); h.x = F.x; h.z = F.z; h.yaw = F.heading; h.safe = 0; } bot = null; cine = null; overT = 0; S.film(false); actors.rag.on = false; sim.events.length = 0; snap(); }
    function snap() { const h = sim.hero; W.at(h.s, 0, F); cam.head = cam.yaw = F.heading; cam.off = 0; cam.pitch = .12; cam.y = h.y; between(1); S.cut(); }
    function between(u) { for (const a of all()) { if (a.px === undefined || abs(a.x - a.px) + abs(a.z - a.pz) > 1.2 || abs(a.y - a.py) > 1.2) { a.rx = a.x; a.ry = a.y; a.rz = a.z; } else { a.rx = a.px + (a.x - a.px) * u; a.ry = a.py + (a.y - a.py) * u; a.rz = a.pz + (a.z - a.pz) * u; } } }

    // ---- what the rules tell ----
    const TIPS = [[1, 'W A S D to run, mouse to look around'], [6, 'Space jumps. Hold it for a higher jump'], [13, 'Golden nuts are points, a hammer breaks tires'], [22, 'Press E at a ladder to take the short way']];
    function tell(e) {
      const p = at(e), h = sim.hero; switch (e.type) {
        case 'points': hud.pop('+' + e.n, p.x, p.y + .9, p.z); break;
        case 'stage': if (S.state === 'play') { const st = W.STAGES[e.stage]; hud.say(st.name, st.tip); } break;
        case 'throw': sound.play('toss', p, 1, { rate: .92 }); fx.dust(p.x, p.y - .6, p.z, 5, .5); break;
        case 'bump': sound.play('bump', p, e.force); fx.dust(p.x, p.y, p.z, 3, e.force * .4); break;
        case 'over': sound.play('gem', null, .25, { rate: 1.3 }); break; case 'gem': sound.play('gem', p, .9); fx.flash(p.x, p.y + .8, p.z, .3, .5); break;
        case 'jump': if (Math.random() < .5) sound.play('grunt', p, .5); sound.play('step', p, .6); break;
        case 'land': h.landed = .4 + e.force; sound.play('step', p, .7 + e.force * .5); sound.play('land', p, e.force * .8); if (e.force > .5) { fx.dust(p.x, p.y, p.z, 5, e.force * .5); S.punch(.012 * e.force); } break;
        case 'ladder': case 'rung': case 'top': sound.play('rung', p, e.type === 'rung' ? .7 : 1); break;
        case 'hammer': sound.play('clank', p, .8, { rate: 1.5 }); hud.hint('Left click swings the hammer', 4); break; case 'swing': sound.play('swingBig', p, 1); if (Math.random() < .6) sound.play('grunt', p, .8); break;
        case 'smash': sound.play('smash', p, 1); actors.smash(e.x, e.y, e.z, e.vx, e.vz); fx.sparks(p.x, p.y, p.z, 26, e.vx, e.vz); fx.dust(p.x, p.y - .3, p.z, 10, .9); S.punch(.02, 0, .012); S.slow(.07); break;
        case 'die': sound.play(e.how === 'fall' ? 'die' : 'hurt', p, 1); if (e.how === 'tire') { sound.play('bump', p, 1.2); S.punch(.03, 0, .02); S.slow(.5); } if (e.how === 'spark') { sound.play('zap', p, 1); fx.sparks(p.x, p.y + .8, p.z, 40); fx.flash(p.x, p.y + .9, p.z, .7); S.slow(.3); } if (e.how === 'time') hud.hint('The prize ran out', 3); setTimeout(() => S.state === 'play' && sound.play('roar', at(sim.robot), .8), 500); break;
        case 'back': snap(); break;
        case 'check': hud.hint('Safe place reached', 2.5); sound.play('rung', p, .5, { rate: 1.4 }); break; case 'hurry': hud.hint('Hurry, the prize is almost gone', 3); sound.play('clank', null, .5, { rate: 1.3 }); break;
        case 'bolt': sound.play('bolt', p, 1); fx.sparks(p.x, p.y + .2, p.z, 30); hud.hint(e.left ? `${e.left} bolts still hold` : 'The last bolt is out', 3); break; case 'ring': hud.say('', 'Take out the eight red bolts'); sound.play('roar', at(sim.robot), 1); S.shake(.8); break;
        case 'clear': sound.play('win', null, .8); sound.play('roar', at(sim.robot), .7); film('up'); break; case 'victory': sound.play('win', null, 1); setTimeout(() => sound.play('clank', at(sim.robot), 1.4, { rate: .6 }), 700); film('end'); break;
        case 'over!': hud.say('Game over', `${hud.num(sim.score)} points. Press space for a new try from this building site`, 999); sound.play('horn', null, .7, { rate: .7 }); overT = 1; break; }
    }

    // ---- films ----
    const robotAt = () => v4.set(sim.robot.rx ?? sim.robot.x, sim.robot.ry ?? sim.robot.y, sim.robot.rz ?? sim.robot.z), put = (a, l, fov, roll = 0) => { camera.position.copy(a).add(O); camera.up.set(0, 1, 0); camera.lookAt(v3.copy(l).add(O)); if (roll) camera.rotateZ(roll); if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); } };
    const FILMS = {
      open: { dur: 8.2, hold: true, run(t) { const r = robotAt(); if (t < 2.7) { const u = ss(t / 2.7); W.at(sim.robot.s - 6.2 + u * 1.1, 1.1, F); put(v1.set(F.x, F.y + 1.0, F.z), v2.set(r.x, r.y + 1.7 + .2 * u, r.z), 46); return 0; } if (t < 5.2) { const u = (t - 2.7) / 2.5, a = -.3 - u * .5; put(v1.set(sin(a) * 34, 74 - u * 40, cos(a) * 34), v2.set(0, 56 - u * 30, 0), 52); return 1; } const u = ss((t - 5.2) / 3), h = sim.hero, w = h.yaw + PI * (1 - u) * .86, d = 2.1 + 2.5 * u; moveCam(0, 0, true); v2.copy(camera.position).sub(O); v1.set(h.x - sin(w + PI) * d, h.y + 1.35 + sin(u * PI) * .6 + .4 * u, h.z - cos(w + PI) * d); v1.lerp(v2, ss(u * 1.6 - .6)); v4.set(0, 0, -5).applyQuaternion(camera.quaternion).add(v2); put(v1, v3.set(h.x, h.y + 1.35, h.z).clone().lerp(v4, ss(u * 1.6 - .6)), 42 + 16 * u); return 2; } },
      up: { dur: 3.55, run(t) { const r = robotAt(), h = sim.hero; W.at(h.s, 0, F); put(v1.set(h.x - F.fx * 2.6 - F.rx * .9, h.y + 1.1, h.z - F.fz * 2.6 - F.rz * .9), v2.set(r.x * .8 + h.x * .2, min(r.y + 1.3, h.y + 9), r.z * .8 + h.z * .2), 56); S.fade.value = ss((t - 3.15) / .35); return 0; }, end() { S.fade.value = 0; snap(); } },
      end: { dur: 13, run(t) { const h = sim.hero; if (t < 4) { const a = Math.atan2(h.x, h.z) + .5, u = t / 4; put(v1.set(sin(a) * 13.2, W.TOP + 3.1 + u, cos(a) * 13.2), v2.set(0, W.TOP + .4 - ss(u * 1.4) * 7, 0), 56); return 0; } const u = ss((t - 4) / 8), c = tower.cage.position; put(v1.set(h.x * (1.1 + .55 * u) + 1.2, W.TOP + 1.5 + 3 * u, h.z * (1.1 + .55 * u) + 1.2), v2.set((h.x + c.x) / 2, W.TOP + 1.0, (h.z + c.z) / 2), 46); return 1; }, end() { S.over(sim.score); } } };
    function film(n) { if (par.has('still') && n === 'open') return; cine = { ...FILMS[n], n, t: 0, part: -1 }; S.film(true); if (n === 'end') setTimeout(() => S.state === 'play' && hud.say('The kitten is safe', `${hud.num(sim.score)} points`, 7), 4600); }
    function runFilm(real) { cine.t += real; const q = cine; if (q.t >= q.dur) { cine = null; S.film(false); if (q.end) q.end(); else S.cut(); return; } const p = q.run(q.t); if (p !== q.part) { q.part = p; S.cut(); } }

    // ---- camera: behind the builder, turning with the way; the mouse may look elsewhere ----
    function moveCam(dt, real, still) {
      const h = sim.hero; if (!still) { S.input.look(look, real); cam.off = lim(cam.off - look.x, -2.6, 2.6); cam.pitch = lim(cam.pitch + look.y, -.5, .9); const calm = S.input.quiet > 1.6 && abs(h.vs) > 1.5; if (calm) { cam.off *= Math.exp(-real * 1.8); cam.pitch += ((h.climb ? -.18 : .12) - cam.pitch) * ease(real, 1.5); } }
      const down = h.state === "down"; let want; if (sim.ring) { W.at(h.s, 0, F); want = F.heading + .3; } else { const a = W.at(h.s + 1.6, 0, F).heading, b = W.at(max(0, h.s - 1.4), 0, F).heading; want = a + wrap(b - a) * .5; } if (!down) cam.head += wrap(want - cam.head) * ease(real, 5); cam.yaw = cam.head + cam.off;
      const gy = h.climb || !h.ground && h.y < W.rampY(h.s) - .1 ? h.ry : h.ground ? h.ry : max(W.rampY(h.s), h.ry - .55); if (down && actors.rag.on) { const p = actors.rag.p[0]; cam.at.lerp(v1.set(p.x, max(p.y, h.how === 'fall' ? W.rampY(h.s) - 3 : -1e9) + .7, p.z), ease(real, 4)); cam.y = cam.at.y - 1.45; } else { cam.y += (gy - cam.y) * ease(dt || real, 9); cam.at.set(h.rx, cam.y + 1.5, h.rz); }
      const cp = cos(cam.pitch), bx = sin(cam.yaw) * cp, by = sin(cam.pitch), bz = cos(cam.yaw) * cp, wantD = h.climb ? 4.0 : 4.7; let d = .6; const free = k => { const x = cam.at.x + bx * k, y = cam.at.y + .25 + by * k, z = cam.at.z + bz * k, m = max(abs(x), abs(z)); if (m < 8.5) return !(m > 6) || y < 1e9 && m > 8.0; if (m < W.HALF + 1.9 && y < v2.y) return false; return true; }; W.at(max(0, h.s - 2), 0, F); v2.y = min(W.rampY(max(0, h.s - 4)), h.ry) + .35; if (h.climb || down) v2.y = -1e9; while (d < wantD && free(d + .3)) d += .12; cam.dist += (d - cam.dist) * ease(real, d < cam.dist ? 18 : 3);
      camera.position.set(cam.at.x + bx * cam.dist + O.x, cam.at.y + .25 + by * cam.dist + O.y, cam.at.z + bz * cam.dist + O.z); camera.rotation.set(-cam.pitch * .82 + .01, cam.yaw, 0, 'YXZ'); cam.fall = down && actors.rag.on ? min(1, (cam.fall || 0) + real * 2.2) : 0; if (cam.fall) { const p = actors.rag.p[1], k = ss(cam.fall); camera.position.y += 1.5 * k; v1.set(p.x + O.x, p.y + O.y, p.z + O.z).sub(camera.position); camera.rotation.set(camera.rotation.x * (1 - k) + k * Math.atan2(v1.y + .5, Math.hypot(v1.x, v1.z)), cam.yaw + k * wrap(Math.atan2(-v1.x, -v1.z) - cam.yaw), 0, 'YXZ'); } const f = 58 + lim(h.vs - 3, 0, 3) * 1.2; cam.fov += (f - cam.fov) * ease(real, 4); if (abs(camera.fov - cam.fov) > .02) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }
    }
    function cage(time) { // the kitten hangs near the robot, always out of reach
      const c = tower.cage, r = sim.robot, w = sin(time * .7) * .03; if (sim.state === 'won') { const h = sim.hero, u = ss((sim.stateT - 3.2) / 2.6); W.at(h.s + 1.7, 0, F); c.position.set(F.x, W.TOP + .05 + 7 * (1 - u), F.z); c.rotation.set(0, Math.atan2(h.x - F.x, h.z - F.z) + PI, 0); } else if (r.ring) { c.position.set(0, W.TOP + 5.4, 0); c.rotation.set(w, time * .15, w); } else { W.at(r.s + .3, 4.9 + 3.4 * (r.out || 0), F); c.position.set(F.x, r.ry ?? r.y, F.z); c.position.y += 1.1 + sin(time * .9) * .06; c.rotation.set(w, r.yaw + .5, w * 1.4); }
      tower.kitten.rotation.y = .5 * sin(time * .5); tower.kitten.rotation.z = .03 * sin(time * 2.1); rope.visible = r.state === 'hoist'; if (rope.visible) rope.position.set(r.rx ?? r.x, (r.ry ?? r.y) + 2.75, r.rz ?? r.z);
    }
    let music; const api = { object3D: root, DT, get actors() { return actors; }, get sim() { return sim; }, cam, actors, tower, film,
      sound: { bank: new URL('./sounds.js', import.meta.url).href, music: music = createMusic(MUSIC), loops: { wind: { lp: 900 }, ear: { lp: 900 }, roll: { lp: 2200, world: 1 }, belt: { lp: 4000, world: 1 }, buzz: { lp: 9000, world: 1 }, motor: { lp: 2500, world: 1 } },
        mix: { rmOpen: [1], tick: [.2, 0], step: [.30, .2, 5], rung: [.36, .25, 5], gem: [.4, .35, 6], bump: [.55, .25, 8], toss: [.6, .4, 11], smash: [.95, .35, 6], clank: [.7, .5, 9], swingBig: [.5, .1, 5], land: [.5, .25, 5], grunt: [.26, .15, 5], hurt: [.4, .25, 5], die: [.4, .4, 5], zap: [.7, .3, 6], bolt: [.7, .4, 6], roar: [.8, .7, 13], win: [.55, .5], meow: [.35, .4, 7], barrel: [.75], pipe: [.6], chain: [.5], bass: [.75], bars: [.5], horn: [.5, .4] } },
      async ready() { actors.warm(true); await new Promise(r => setTimeout(r, 60)); actors.warm(false); },
      reset, begin() { hud.say('', ''); tip = 0; t0 = 0; if (S.BOT) import('./bot.js').then(m => { bot = m.createBot(sim); }); else if (!par.has('s') && !par.has('stage')) film('open'); if (!cine) { const st = W.STAGES[sim.stage]; hud.say(st.name, st.tip); } },
      hold: () => !!cine?.hold, before() { for (const a of all()) { a.px = a.x; a.py = a.y; a.pz = a.z; } }, between,
      step(input) { const I = bot ? bot() : cine ? (input.read(0), NONE) : input.read(cam.yaw); if (overT) { if (I.jump && sim.stateT > .8 || bot) { overT = 0; S.best() < sim.score && (S.opts.best['girder' + S.opts.level] = sim.score); hud.say('', ''); sim.again(); snap(); } sim.stateT += DT; return; } sim.step(I); for (const e of sim.events) tell(e); sim.events.length = 0;
        const h = sim.hero; if (h.ground && !h.climb && h.state !== 'down') { steps += (Math.hypot(h.vs, h.vt) * DT) / 1.17 * (abs(h.vs) + abs(h.vt) > 3 ? 1 : 2); if (steps > 1) { steps -= 1; if (Math.hypot(h.vs, h.vt) > .6) sound.play('step', at(h), .35 + Math.hypot(h.vs, h.vt) * .09); } } },
      key(c) { if (cine && cine.t > .5 && cine.n === 'open') { cine = null; S.film(false); const st = W.STAGES[sim.stage]; hud.say(st.name, st.tip); S.cut(); } },
      draw(dt, real, time) {
        const h = sim.hero; if (S.state !== 'play') between(1); if (S.state === 'menu') { h.safe = 0; } actors.update(dt, sim, time); tower.update(dt, { sim, time }); cage(time); if (S.state !== 'menu') { if (cine) runFilm(real); else moveCam(dt, real); }
        for (const a of sim.sparks) { const x = a.x + O.x, y = a.y + O.y, z = a.z + O.z; fx.flash(x, y, z, .26 + Math.random() * .16, .5); if (dt) { if (Math.random() < .7) fx.sparks(x, y, z, 2); } }
        ctx.player.set(h.rx + O.x, h.ry + O.y, h.rz + O.z); if (cine) ctx.player.copy(camera.position); if (S.state !== 'play') return; const d = h.state === 'down', k = S.damage; k.value += ((d && h.how !== 'fall' ? .7 : 0) - k.value) * ease(real, 7); if (!cine) { const f = d && h.st > 1.75 && sim.lives > 0 ? ss((h.st - 1.75) / .4) : 0; S.fade.value += (f - S.fade.value) * ease(real, f ? 25 : 6); }
        t0 += real; if (!S.BOT && !cine && sim.stage === 0 && tip < TIPS.length && sim.time > TIPS[tip][0]) hud.hint(TIPS[tip++][1], 5); if (h.near && !S.BOT && Math.random() < .2) hud.hint('E: climb', .6);
        hud.score(sim.score); hud.lives(sim.lives, sim.Lv.lives); hud.right(hud.num(sim.prize), 'Prize', sim.prize < 1500); if (h.hammer > 0) hud.power('Hammer', h.hammer / 13); else hud.power(null); if (sim.state === 'won' && Math.random() < .004) sound.play('meow', at(tower.cage.position), 1);
      },
      mood: () => cine?.n === 'open' ? .2 : sim.state === 'over' ? -1 : .38 + sim.stage * .1 + (sim.hero.hammer > 0 ? .35 : 0) + (sim.ring ? .2 : 0),
      hear(on, time) { // what flows
        const h = sim.hero, k = on ? 1 : 0; let g = 0, p = 0, b = 0, z = 0; for (const a of sim.tires) { const d = Math.hypot(a.x - h.x, (a.y - h.y) * 1.6, a.z - h.z), w = 1 / (1 + (d / 4) ** 2); g += w; p += w * ((a.x - h.x) * cos(cam.yaw) - (a.z - h.z) * sin(cam.yaw)) / max(3, d); } const q = W.sideAt(h.s); if (q.belt) b = lim(1 - max(0, max(q.belt.s0 - h.s, h.s - q.belt.s1)) / 6, 0, 1); for (const a of sim.sparks) z = max(z, 1 / (1 + ((a.s - h.s) / 3) ** 2));
        const r = sim.robot, rd = Math.hypot(r.x - h.x, r.y - h.y, r.z - h.z); sound.loop('wind', on ? .10 + .0035 * h.y : .08, 500 + 12 * h.y); sound.loop('ear', k * lim((Math.hypot(h.vs, h.vt) - 2) * .03 + (h.ground ? 0 : .06), 0, .25), 900); sound.loop('roll', k * min(.9, g * .8), 700 + 1500 * min(1, g), .95, lim(p, -.8, .8)); sound.loop('belt', k * b * .35); sound.loop('buzz', k * z * .28); sound.loop('motor', k * .5 / (1 + (rd / 7) ** 2), 1200 + 1400 * r.arm, .9 + .4 * r.arm); },
      menu(t) { const a = t * .03; W.at(1.5, 0, F); ctx.player.set(W.HALF + O.x, 3 + O.y, O.z); camera.position.set(O.x + 31 + sin(a) * 2, O.y + 7.5 + sin(t * .2) * .2, O.z + 24); camera.lookAt(O.x - 9, O.y + 13.5, O.z - 2); if (camera.fov !== 52) { camera.fov = 52; camera.updateProjectionMatrix(); } },
      setDetail() {}, dispose() { root.removeFromParent(); root.traverse(o => { o.geometry?.dispose?.(); }); },
      stats: () => ({ s: +sim.hero.s.toFixed(1), y: +sim.hero.y.toFixed(1), stage: sim.stage, lives: sim.lives, score: sim.score, sim: sim.state, lost: sim.lost, time: +sim.time.toFixed(1) }) }; reset(1); return api;
  },
};
