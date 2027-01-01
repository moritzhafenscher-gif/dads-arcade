// Rules of Maze Mouse, without any picture: a mouse, two to four cats and a few hundred crumbs of cheese on a grid of cells. x to the right, y towards the viewer, both in cells.
import { MAZES } from './level.js';
import { rng } from '../shared/route.js';
export { MAZES }; export const DT = 1 / 120, NONE = { mx: 0, mz: 0, jump: false };
export const LEVELS = [
  { name: 'Kitten', lives: 5, cats: 3, pace: .72, scared: 9, wait: 1.6, aim: .45 }, { name: 'Tomcat', lives: 4, cats: 4, pace: .86, scared: 7, wait: 1.1, aim: .7 }, { name: 'Tiger', lives: 3, cats: 4, pace: .97, scared: 5, wait: .6, aim: .9 }];
export const COLS = 28, ROWS = 24, TUN = 11, DIRS = [[0, -1], [0, 1], [-1, 0], [1, 0]], HOME = { x: 13.5, y: 11 }, DOOR = { x: 13, y: 8 }, CAKE = { x: 13.5, y: 14 }, MODES = [7, 20, 7, 20, 5, 1e9];
export function createSim({ level = 1, seed = 1, stage = 0 } = {}) {
  const Lv = LEVELS[level], r = rng(seed), ev = (type, o = {}) => S.events.push({ type, ...o }); let map, steps;
  const S = { Lv, stage, lives: Lv.lives, score: 0, events: [], time: 0, lost: 0, state: 'ready', t: 0, chain: 0, left: 0, eaten: 0, dots: null, cake: null, scared: 0, mouse: null, cats: [], wall, goto, step, again, extra: false, info: null };
  function wall(x, y) { if (y < 0 || y >= ROWS) return true; if (x < 0 || x >= COLS) return y !== TUN; const c = map[y][x]; return c === '#' || c === '-' || c === 'X'; }
  const open = (x, y, d) => !wall(Math.round(x) + d[0], Math.round(y) + d[1]), mid = v => Math.abs(v - Math.round(v)) < 1e-6;
  function goto(n) { S.stage = n; S.info = MAZES[n]; map = S.info.rows; S.dots = map.map(q => [...q].map(c => c === '.' ? 1 : c === 'o' ? 2 : 0)); S.left = S.total = S.dots.flat().filter(Boolean).length; S.eaten = 0; steps = null; place(); ev('stage', { stage: n }); }
  function place() {
    S.mouse = { x: 13.5, y: 18, dir: [-1, 0], want: [-1, 0], face: [-1, 0], speed: 4.75 + S.stage * .05, go: 0, jumped: false };
    S.cats = [[COLS - 3, -3], [2, -3], [COLS - 1, ROWS + 3], [0, ROWS + 3]].slice(0, Lv.cats - (S.stage < 2 && level < 2 ? 1 : 0)).map((corner, i) => ({ i, corner, x: i ? 12 + i * .75 + .25 : 13.5, y: i ? 11 : 8, dir: [-1, 0], face: [-1, 0], st: i ? 'house' : 'out', wait: [0, 2.5, 6, 10][i] / (1 + S.stage * .2) * Lv.wait, fear: false, v: 0, turn: 0 }));
    S.mode = 0; S.modeT = MODES[0]; S.scared = 0; S.cake = null; S.state = 'ready'; S.t = S.stage || S.lost ? 1.6 : 2.2; }
  const add = (n, x, y, show) => { S.score += n; if (show) ev('points', { n, x, y }); if (!S.extra && S.score >= 10000) { S.extra = true; S.lives++; ev('life', { x, y }); } };
  function move(e, step, choose) { for (let g = 0; g < 4 && step > 1e-9; g++) {
    if (mid(e.x) && mid(e.y)) { e.x = Math.round(e.x); e.y = Math.round(e.y); choose(e); if (!e.dir[0] && !e.dir[1]) return; if (!open(e.x, e.y, e.dir)) { e.dir = [0, 0]; return; } }
    const k = e.dir[0] ? 'x' : 'y', d = e.dir[0] || e.dir[1], a = e[k], n = d > 0 ? Math.floor(a + 1e-9) + 1 : Math.ceil(a - 1e-9) - 1, l = Math.abs(n - a); if (step < l) { e[k] += d * step; step = 0; } else { e[k] = n; step -= l; }
    if (e.x < -1) { e.x = COLS; e.jump = true; } if (e.x > COLS) { e.x = -1; e.jump = true; } } }
  const steer = e => { if (open(e.x, e.y, e.want)) e.dir = e.want.slice(); else if (!open(e.x, e.y, e.dir)) { if (e.dir[0] || e.dir[1]) ev('bonk', { x: e.x, y: e.y }); e.dir = [0, 0]; } };
  function target(c) { const m = S.mouse, a = [Math.round(m.x), Math.round(m.y)], f = m.face; if (S.mode % 2 === 0 || r() > Lv.aim + .1) return c.corner; if (c.i === 0) return a; if (c.i === 1) return [a[0] + f[0] * 4, a[1] + f[1] * 4]; if (c.i === 2) return [2 * (a[0] + f[0] * 2) - Math.round(S.cats[0].x), 2 * (a[1] + f[1] * 2) - Math.round(S.cats[0].y)]; return Math.hypot(a[0] - c.x, a[1] - c.y) > 7 ? a : c.corner; }
  /** Steps along the ways from every cell to x y. */
  S.field = (x, y, blocked) => { const D = new Int16Array(COLS * ROWS).fill(999), q = [x + y * COLS]; D[q[0]] = 0; for (let i = 0; i < q.length; i++) { const px = q[i] % COLS, py = q[i] / COLS | 0; for (const d of DIRS) { if (wall(px + d[0], py + d[1])) continue; const n = (px + d[0] + COLS) % COLS + (py + d[1]) * COLS; if (D[n] < 999 || blocked?.[n]) continue; D[n] = D[q[i]] + 1; q.push(n); } } return D; };
  const home = (x, y) => (steps ||= S.field(DOOR.x, DOOR.y))[(x + COLS) % COLS + y * COLS];
  function decide(c) {
    if (c.st === 'caught') { let b = 1e9; if (c.x === DOOR.x && c.y === DOOR.y) { c.dir = [0, 0]; return; } for (const d of DIRS) if (open(c.x, c.y, d)) { const s = home(c.x + d[0], c.y + d[1]); if (s < b) { b = s; c.dir = d; } } return; }
    const o = DIRS.filter(d => !(d[0] === -c.dir[0] && d[1] === -c.dir[1]) && open(c.x, c.y, d)); if (!o.length) { c.dir = [-c.dir[0], -c.dir[1]]; return; } if (c.fear) { c.dir = o[r() * o.length | 0]; return; }
    const t = target(c); let b = 1e9; for (const d of o) { const q = (c.x + d[0] - t[0]) ** 2 + (c.y + d[1] - t[1]) ** 2; if (q < b) { b = q; c.dir = d; } } }
  const walk = (c, x, y, s) => { const dx = x - c.x, dy = y - c.y, d = Math.hypot(dx, dy); c.v = s; s *= DT; if (d > 1e-6) c.face = [dx / d, dy / d]; if (d <= s) { c.x = x; c.y = y; return true; } c.x += dx / d * s; c.y += dy / d * s; return false; };
  function cat(c) {
    const m = S.mouse; c.v = 0;
    if (c.st === 'house') { c.wait -= DT; if (c.wait <= 0) { c.st = 'in'; ev('meow', { i: c.i, x: c.x, y: c.y }); } } else if (c.st === 'in') { if (walk(c, HOME.x, HOME.y, 2.6)) c.st = 'up'; } else if (c.st === 'up') { if (walk(c, HOME.x, DOOR.y, 2.6)) c.st = 'out'; } else if (c.st === 'out') { if (walk(c, DOOR.x, DOOR.y, 2.6)) { c.st = 'free'; c.dir = [-1, 0]; } }
    else if (c.st === 'enter') { if (walk(c, HOME.x, HOME.y, 6)) { c.st = 'up'; c.fear = false; } }
    else { let v = c.st === 'caught' ? 10 : c.fear ? 2.9 : (4.55 + S.stage * .07 + (c.i === 0 && S.left < 40 ? .35 : 0)) * Lv.pace; if (c.y === TUN && (c.x < 4 || c.x > COLS - 5) && c.st !== 'caught') v = 2.6; c.v = v; move(c, v * DT, decide); if (c.dir[0] || c.dir[1]) c.face = c.dir; if (c.st === 'caught' && c.x === DOOR.x && c.y === DOOR.y) c.st = 'enter'; }
    if ((c.st === 'free' || c.st === 'out') && Math.abs(c.x - m.x) < .62 && Math.abs(c.y - m.y) < .62) {
      if (c.fear) { c.st = 'caught'; c.fear = false; c.x = Math.round(c.x); c.y = Math.round(c.y); const n = 200 * 2 ** S.chain++; add(n, c.x, c.y, true); ev('catch', { x: c.x, y: c.y, i: c.i, n }); S.pause = .32; }
      else { S.state = 'down'; S.t = 2.3; S.lost++; ev('die', { x: m.x, y: m.y, i: c.i, dx: c.face[0], dy: c.face[1] }); } } }
  function again() { S.lives = Lv.lives; S.score = 0; S.extra = false; goto(S.stage); }
  function step(I) {
    S.time += DT; const m = S.mouse; if (I.mx || I.mz) { const a = Math.abs(I.mx) > Math.abs(I.mz) ? [Math.sign(I.mx), 0] : [0, Math.sign(I.mz)]; m.want = a; }
    if (S.state === 'ready') { S.t -= DT; if (S.t <= 0) { S.state = 'play'; ev('go'); } return; }
    if (S.state === 'down') { S.t -= DT; if (S.t <= 0) { S.lives--; if (S.lives <= 0) { S.state = 'over'; S.t = 0; ev('over'); } else { place(); ev('back'); } } return; }
    if (S.state === 'clear') { S.t -= DT; if (S.t <= 0) { if (S.stage === MAZES.length - 1) { S.state = 'won'; S.t = 0; ev('won'); } else goto(S.stage + 1); } return; }
    if (S.state !== 'play') { S.t += DT; return; } if (S.pause > 0) { S.pause -= DT; return; }
    const w = m.want, x0 = m.x, y0 = m.y; if ((m.dir[0] || m.dir[1]) && w[0] === -m.dir[0] && w[1] === -m.dir[1]) m.dir = w.slice(); if (!m.dir[0] && !m.dir[1]) { if (mid(m.x) && mid(m.y)) steer(m); else m.dir = [Math.sign(w[0]) || -1, 0]; } move(m, m.speed * DT, steer); if (m.dir[0] || m.dir[1]) m.face = m.dir; m.go = m.dir[0] || m.dir[1] ? m.speed : 0;
    if (S.info.portals) { let near = false; for (const [ax, ay, bx, by] of S.info.portals) for (const [x, y, u, v] of [[ax, ay, bx, by], [bx, by, ax, ay]]) { const d = Math.abs(m.x - x) + Math.abs(m.y - y); if (d < .8) near = true; if (d < .3 && !m.jumped) { m.jumped = true; near = true; m.x = u; m.y = v; m.jump = true; ev('warp', { x, y, u, v }); if (!open(u, v, m.dir)) m.dir = [0, 0]; break; } } if (!near) m.jumped = false; }
    const tx = Math.round(m.x), ty = Math.round(m.y), d = S.dots[ty]?.[tx]; if (d && Math.abs(m.x - tx) < .35 && Math.abs(m.y - ty) < .35) { S.dots[ty][tx] = 0; S.left--; S.eaten++; ev('eat', { x: tx, y: ty, big: d === 2 }); if (d === 2) { add(50, tx, ty); S.scared = Math.max(2.2, Lv.scared - S.stage * .25); S.scared0 = S.scared; S.chain = 0; for (const c of S.cats) if (c.st !== 'caught' && c.st !== 'enter') { c.fear = true; if (c.st === 'free') c.dir = [-c.dir[0], -c.dir[1]]; } } else add(10, tx, ty);
      if (S.eaten === 70 || S.eaten === 170) { S.cake = { t: 10, n: 200 + 100 * S.stage }; ev('cake'); } if (S.left <= 0) { S.state = 'clear'; S.t = 2.6; add(500, m.x, m.y, true); ev('clear'); return; } }
    if (S.cake) { S.cake.t -= DT; if (S.cake.t <= 0) S.cake = null; else if (Math.abs(m.x - CAKE.x) < .8 && Math.abs(m.y - CAKE.y) < .5) { add(S.cake.n, CAKE.x, CAKE.y, true); ev('cakeEaten', { ...CAKE }); S.cake = null; } }
    if (S.scared > 0) { S.scared -= DT; if (S.scared <= 0) { S.scared = 0; for (const c of S.cats) c.fear = false; ev('brave'); } } else { S.modeT -= DT; if (S.modeT <= 0) { S.mode = Math.min(S.mode + 1, MODES.length - 1); S.modeT = MODES[S.mode]; for (const c of S.cats) if (c.st === 'free') c.dir = [-c.dir[0], -c.dir[1]]; } }
    for (const c of S.cats) { cat(c); if (S.state !== 'play') return; }
  }
  goto(stage); return S;
}
