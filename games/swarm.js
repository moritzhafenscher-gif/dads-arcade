/* STAR SWARM — alien squadrons fly in, line up, and dive-bomb your fighter. */
Arcade.register({
  id: 'swarm', title: 'Star Swarm', w: 224, h: 288,
  controls: { pad: 'horiz', a: 'FIRE', hint: 'Move left/right, hold FIRE' },
  help: 'Shoot the aliens as they fly in and line up. Divers are worth double or more. The big violet commanders take two hits. Catch the capsules: T triple shot, R rapid fire, S shield, L laser, D side drones, Z slow motion, B bomb, + extra life.',
  previewFrames: 400,
  create(api) {
    const W = 224, H = 288, PY = 262;
    const S = (rows, pal) => api.sprite(rows, pal);
    // ---------------- pixel art (all original) ----------------
    const shipS = S([
      '......o......',
      '.....oco.....',
      '.....oco.....',
      '....ottto....',
      'o...ttwtt...o',
      'o..tttttto..o',
      'ttttdtttdtttt',
      '.ttd.ddd.dtt.',
      '..o..o.o..o..',
      '.....y.y.....'], { o: '#ff8a1f', c: '#eaffff', t: '#1fc8b8', d: '#0e6a68', w: '#ffffff', y: '#ffe24a' });
    const JP = { j: '#35e0d0', l: '#c8fff8', k: '#08303a', t: '#178a9a' };
    const CP = { r: '#ff7a1f', l: '#ffc27a', k: '#2a0a00', d: '#b03a08', w: '#ffffff' };
    const MP = { v: '#9a5cff', l: '#d2b8ff', y: '#ffe24a', d: '#4a1f9a', k: '#14062e' };
    const HP = { v: '#ff5aa8', l: '#ffd0e6', y: '#ffffff', d: '#a01a60', k: '#2a0616' };
    const mantaA = ['......l......', '.....lvl.....', '....vvvvv....', '..vvykvkyvv..', 'vvvvvvvvvvvvv', 'vddvvdddvvddv', 'd...vd.dv...d', '.....d.d.....', '......d......'];
    const mantaB = ['......l......', '.....lvl.....', 'v...vvvvv...v', 'vv.vykvkyv.vv', 'dvvvvvvvvvvvd', '..dvvdddvvd..', '....vd.dv....', '....d...d....', '.....d.d.....'];
    const kinds = {
      drone: { pts: 50, hp: 1, f: [
        S(['...jjjjj...', '..jlljjjj..', '.jljkjkjjj.', '.jjjjjjjjj.', '..ttttttt..', '..j.j.j.j..', '..t.t.t.t..', '.j..j.j..j.'], JP),
        S(['...........', '...jjjjj...', '.jjlljjjjj.', 'jjljkjkjjjj', 'ttttttttttt', '.j.j.j.j.j.', 'j..t.t.t..j', '...j...j...'], JP)] },
      wasp: { pts: 80, hp: 1, f: [
        S(['rr.......rr', 'r..w...w..r', 'rr.k...k.rr', '.rrrrrrrrr.', '..rllrrrr..', '.drrrrrrrd.', 'd.d.ddd.d.d', 'd.........d'], CP),
        S(['.rr.....rr.', '.r.w...w.r.', '.rrk...krr.', '..rrrrrrr..', '.rrllrrrrr.', 'd.rrrrrrr.d', '.dd.ddd.dd.', '..d.....d..'], CP)] },
      boss: { pts: 150, hp: 2, f: [S(mantaA, MP), S(mantaB, MP)] },
    };
    const hurtBoss = [S(mantaA, HP)];
    const stars = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, v: 20 + Math.random() * 60, c: api.pick(['#fff', '#ffd23b', '#3bc8ff', '#ff6bd8', '#6bff9a']) }));

    const D = api.diff, tough = D ? [0, 2, 6][D.tier] : 0; // tough: enemies behave like this many waves later
    let score = 0, lives = D ? D.lives : 3, stage = 0, best = api.best, clock = 0, extra = [15000, 50000];
    let ship, shots, ebul, foes, booms, divT, spawnQ, stageT, deadT, sway = 0, msg = '', msgT = 0, form = 0, challenge = false, hits = 0, note = '', noteT = 0, caps = [], tripleT = 0, rapidT = 0, shield = false;
    // eight capsules: colour, shout, and how often each one turns up
    const CAPS = { T: ['#ff6ba8', 'DREIFACH!', 18], R: ['#ffd23b', 'TURBO!', 18], S: ['#3bc8ff', 'SCHUTZSCHILD!', 16], L: ['#6bff9a', 'LASER!', 14], D: ['#b47bff', 'DROHNEN!', 14], Z: ['#e8f4ff', 'ZEITLUPE!', 9], B: ['#ff5a2a', 'BOMBE!', 8], '+': ['#ff3b3b', 'EXTRALEBEN!', 3] };
    let laserT = 0, droneT = 0, slowT = 0, kills = 0;
    function randomCap() {
      const list = Object.entries(CAPS).filter(([k]) => !(D && D.tier === 2 && (k === '+' || k === 'B'))); // hard: no bombs, no extra lives
      let r = Math.random() * list.reduce((n, [, c]) => n + c[2], 0); return (list.find(([, c]) => (r -= c[2]) < 0) || list[0])[0];
    }
    function drop(e) { if (caps.length < 3) caps.push({ x: api.clamp(e.x, 10, W - 10), y: e.y, k: randomCap() }); }
    function take(k) {
      api.sfx.power(); api.fx.shout(CAPS[k][1], CAPS[k][0]);
      if (k === 'T') tripleT = 10; else if (k === 'R') rapidT = 10; else if (k === 'S') shield = true;
      else if (k === 'L') laserT = 9; else if (k === 'D') droneT = 12; else if (k === 'Z') slowT = 6;
      else if (k === '+') { lives = Math.min(6, lives + 1); api.sfx.life(); }
      else { // the bomb: every shot in the air vanishes, every creature takes a hit
        ebul = []; api.sfx.boom(); api.fx.flash('#ffffff', 0.35); api.fx.shake(8);
        for (const e of [...foes]) if (!e.dead && e.y > -8 && e.x > -8 && e.x < W + 8) hurtFoe(e, e.big ? 6 : 1);
      }
    }
    function hurtFoe(e, dmg) {
      e.hp -= dmg;
      if (e.hp > 0) { api.sfx.clang(); if (e.big && e.hp % 10 === 0) drop(e); return; }
      if (challenge) hits++;
      e.dead = true; const k = kinds[e.kind]; addScore(e.pts || (e.st === 'dive' ? (e.kind === 'boss' ? 400 : k.pts * 2) : k.pts));
      boom(e.x, e.y, e.kind === 'boss'); api.sfx[e.kind === 'boss' ? 'boom' : 'small']();
      if (mission.onDie) mission.onDie(e);
      api.fx.hit(e.x, e.y, e.kind === 'boss' ? ['#9a5cff', '#d2b8ff'] : e.kind === 'wasp' ? ['#ff7a1f', '#ffc27a'] : ['#35e0d0', '#c8fff8'], { big: e.kind === 'boss' });
      // the third kill of a wave always brings a capsule, commanders too, the rest now and then
      kills++; const often = D ? [1.4, 1, 0.3][D.tier] : 1, sure = !(D && D.tier === 2); if ((sure && (kills === 3 || (e.kind === 'boss' && !e.rock))) || Math.random() < (e.rock ? 0.06 : 0.12) * often) drop(e);
    }

    // six missions of a different kind. foes with st 'free' move as the mission says.
    const rock = (x, y, r, o) => Object.assign({ kind: 'drone', st: 'free', x, y, hp: r > 7 ? 3 : 1, rock: r, rx: r, ry: r, a: 0, pts: r > 7 ? 120 : 60 }, o);
    const tunnelAt = (y) => { const t = st.t - y / 90; return W / 2 + Math.min(1, Math.max(0, t / 3)) * (Math.sin(t * 0.7) * 56 + Math.sin(t * 1.9) * 12); }; // starts straight
    const SPECIALS = [
      { name: 'MOTHERSHIP', note: 'DAS MUTTERSCHIFF!',
        init() { st.boss = { kind: 'boss', st: 'free', big: true, x: W / 2, y: -30, hp: 45, max: 45, rx: 30, ry: 18, sw: 65, sh: 45, a: 0, pts: 2000 }; foes.push(st.boss); st.fire = 2.5; st.launch = 4; },
        step(dt) {
          const b = st.boss; if (b.dead) { for (const e of foes) if (e.st !== 'dive') e.dead = true; return; }
          b.x = W / 2 + Math.sin(st.t * 0.6) * 72; b.y = Math.min(66, -30 + st.t * 55) + Math.sin(st.t * 1.7) * 6;
          if ((st.fire -= dt) <= 0 && ship.alive) { st.fire = b.hp > 18 ? 1.5 : 1.0; for (const side of [-22, 22]) for (const vx of [-30, 30]) ebul.push({ x: b.x + side, y: b.y + 14, vx, vy: 120 }); api.sfx.tone(200, 0.1, 'square', 0.1); }
          if ((st.launch -= dt) <= 0) { st.launch = 4.5; for (const side of [-1, 1]) { const e = { kind: 'wasp', hp: 1, x: b.x + side * 26, y: b.y, col: 0, row: 0, once: true }; foes.push(e); startDive(e); } }
        } },
      { name: 'METEOR STORM', note: 'BRICH DIE BROCKEN!',
        init() { st.spawn = 0.8; st.len = 24; },
        busy: () => st.t < st.len,
        step(dt) {
          if ((st.spawn -= dt) <= 0 && st.t < st.len) { st.spawn = Math.max(0.3, 0.75 - st.t * 0.015); const r = Math.random() < 0.3 ? 11 : 6; foes.push(rock(api.rnd(14, W - 14), -12, r, { vx: api.rnd(-22, 22), vy: api.rnd(55, 95) })); }
          for (const e of foes) { e.x += e.vx * dt; e.y += e.vy * dt; e.a += dt * 2; if (e.x < e.rx || e.x > W - e.rx) e.vx = -e.vx; if (e.y > H + 14) e.dead = true; }
        },
        onDie(e) { if (e.rock > 7) for (const d of [-1, 1]) foes.push(rock(e.x + d * 7, e.y, 6, { vx: d * 45, vy: e.vy * 0.8 })); } },
      { name: 'CROSSFIRE', note: 'ANGRIFF VON DEN SEITEN!',
        init() { for (let g = 0; g < 8; g++) for (let i = 0; i < 6; i++) { const d = g % 2 ? 1 : -1; spawnQ.push({ t: 1 + g * 2.1 + i * 0.28, e: { kind: g % 4 === 3 ? 'boss' : g % 2 ? 'wasp' : 'drone', hp: g % 4 === 3 ? 2 : 1, st: 'free', x: d > 0 ? -12 : W + 12, y: 40 + (g % 4) * 34, y0: 40 + (g % 4) * 34, d, a: d > 0 ? 0 : Math.PI } }); } },
        step(dt) {
          for (const e of foes) {
            e.x += e.d * (52 + stage * 3) * dt; e.y = e.y0 + Math.sin(e.x / 22) * 10;
            if (ship.alive && Math.random() < dt * 0.22 && e.x > 10 && e.x < W - 10) ebul.push({ x: e.x, y: e.y + 4, vx: api.clamp((ship.x - e.x) * 0.4, -45, 45), vy: 120 });
            if ((e.d > 0 && e.x > W + 14) || (e.d < 0 && e.x < -14)) e.dead = true;
          }
        } },
      { name: 'SPACE WORM', note: 'TRIFF DEN WELTRAUMWURM!',
        init() { for (let i = 0; i < 22; i++) foes.push({ kind: i === 0 ? 'boss' : i % 2 ? 'wasp' : 'drone', st: 'free', i, hp: i === 0 ? 8 : 1, x: -20, y: -20, a: 0, pts: i === 0 ? 1000 : 100 }); st.s = 0; },
        step(dt) {
          st.s += dt * (1 + (22 - foes.length) * 0.035);
          for (const e of foes) {
            const u = st.s - e.i * 0.11, was = [e.x, e.y];
            e.x = W / 2 + Math.sin(u * 0.9) * 96; e.y = u < 1.2 ? -16 + u * 70 : 68 + (1 - Math.cos((u - 1.2) * 0.62)) * 100 + Math.sin(u * 2.3) * 14;
            if (u < 0) { e.x = -30; e.y = -30; }
            e.a = Math.atan2(e.y - was[1], e.x - was[0]);
            if (ship.alive && e.y > 20 && e.y < 170 && Math.random() < dt * 0.06) ebul.push({ x: e.x, y: e.y + 4, vx: 0, vy: 115 });
          }
        } },
      { name: 'MINEFIELD', note: 'MINEN PLATZEN IN SPLITTER!',
        init() { for (let r = 0; r < 6; r++) for (let c = 0; c < 6; c++) if ((c + r) % 5 !== 2) foes.push(rock(24 + c * 35 + (r % 2) * 9, -20 - r * 46, 6, { mine: true, pts: 80, c })); },
        step(dt) { for (const e of foes) { e.y += (24 + stage) * dt; e.x += Math.sin(clock * 1.5 + e.c) * 9 * dt; if (e.y > H + 10) e.dead = true; } },
        onDie(e) { for (let i = 0; i < 5; i++) { const a = Math.PI * (0.1 + i * 0.2); ebul.push({ x: e.x, y: e.y, vx: Math.cos(a) * 70, vy: Math.sin(a) * 70 }); } } },
      { name: 'ROCK TUNNEL', note: 'NICHT AN DIE FELSEN!',
        init() { st.len = 26; st.spawn = 3; },
        busy: () => st.t < st.len,
        step(dt) {
          if ((st.spawn -= dt) <= 0 && st.t < st.len - 3) { st.spawn = 0.9; foes.push({ kind: 'drone', st: 'free', hp: 1, x: tunnelAt(-10), y: -10, o: api.rnd(-24, 24), a: Math.PI / 2 }); }
          for (const e of foes) { e.y += 62 * dt; e.x = tunnelAt(e.y) + e.o; if (e.y > H + 10) e.dead = true; }
          st.pts = (st.pts || 0) + dt; if (st.pts > 1) { st.pts -= 1; addScore(50); }
          if (ship.alive && st.t > 2.5 && Math.abs(ship.x - tunnelAt(PY)) > st.width() - 5) killShip();
        },
      },
    ];
    // formations and missions take turns; "tune" keeps every formation's own music
    const LIST = [];
    for (let i = 0; i < 8; i++) { LIST.push({ form: i, tune: i }); if (SPECIALS[i]) LIST.push(Object.assign(SPECIALS[i], { form: -1, tune: 8 + i })); }
    let mission = LIST[0], st = {};
    let off = 0;
    function slotPos(e) {
      const breathe = 1 + 0.07 * Math.sin(clock * 1.6);
      const c = e.col - 4.5, x = W / 2 + c * 17 * breathe + Math.sin(sway) * 14, y = 40 + e.row * 16 * (0.95 + 0.05 * breathe);
      if (form === 1) return { x, y: 40 + e.row * 12 + (4.5 - Math.abs(c)) * 7 }; // arrowhead
      if (form === 2) return { x: W / 2 + (c * 15 + Math.sign(c) * 13) + Math.sin(sway * 1.6) * 13, y: y + (e.col % 2) * 8 }; // two zig-zag wings
      if (form === 3) return { x, y: y + 6 + Math.sin(e.col * 0.8 + clock * 2.4) * 8 }; // rolling wave
      if (form === 4) return { x: W / 2 + c * (9.5 + e.row * 2.2) * breathe + Math.sin(sway) * 10, y }; // funnel
      if (form === 5) { const a = (e.col / 10) * Math.PI * 2 + clock * 0.5 * (e.row % 2 ? 1 : -1), rr = 24 + e.row * 17; return { x: W / 2 + Math.cos(a) * rr, y: 100 + Math.sin(a) * rr * 0.66 }; } // turning rings
      if (form === 6) return { x: x + Math.sin(clock * 1.8 + e.row) * 14, y: y + 4 }; // swaying rows
      if (form === 7) return { x, y: y + (Math.abs(c) < 2.5 ? 20 : 0) + Math.sin(clock * 3 + Math.abs(c)) * 3 }; // crown
      return { x, y: y + Math.abs(c) * 3.5 }; // arc
    }
    function newStage() {
      stage++; foes = []; spawnQ = []; shots = []; ebul = []; divT = 1.5;
      msg = 'WAVE ' + stage; msgT = 2.2;
      challenge = stage % 4 === 3; hits = 0; kills = 0; st = { t: 0 };
      mission = LIST[(stage - 1 - Math.floor((stage + 1) / 4) + off) % LIST.length];
      if (challenge) { // bonus wave: they only fly past, hit as many as you can
        mission = { tune: mission.tune };
        msg = 'BONUS WAVE!';
        for (let g = 0; g < 4; g++) {
          const side = g % 2 ? 1 : -1, high = g < 2, kind = ['drone', 'wasp', 'wasp', 'boss'][g];
          const a = { x: W / 2 + side * 130, y: high ? 60 : 190 }, b = { x: W / 2 - side * 40, y: high ? 250 : 20 }, c = { x: W / 2 - side * 70, y: high ? 20 : 220 }, d = { x: W / 2 - side * 140, y: high ? 110 : 60 };
          for (let i = 0; i < 8; i++) spawnQ.push({ t: 1.8 + g * 3 + i * 0.22, e: { kind, row: 0, col: i, hp: 1, st: 'fly', p: 0, path: [a, b, c], end: d, x: a.x, y: a.y, a: 0 } });
        }
        stageT = 0; return;
      }
      if (mission.step) { // the width shrinks a little on later rounds
        form = -1; msg = mission.name; st.width = () => Math.max(34, 46 - stage); note = mission.note; noteT = 2.6; mission.init(); stageT = 0; return;
      }
      form = mission.form;
      const slots = [];
      for (const c of [1, 3, 6, 8]) slots.push({ kind: 'boss', row: 0, col: c });
      for (let r = 1; r <= 2; r++) for (let c = 1; c <= 8; c++) slots.push({ kind: 'wasp', row: r, col: c });
      for (let r = 3; r <= 4; r++) for (let c = 0; c <= 9; c++) slots.push({ kind: 'drone', row: r, col: c });
      // 5 groups of 8 fly in along curved paths
      const order = [...slots].sort(() => Math.random() - 0.5);
      for (let g = 0; g < 5; g++) {
        const side = g % 2 ? 1 : -1, fromSide = g >= 3;
        for (let i = 0; i < 8; i++) {
          const s = order[g * 8 + i];
          if (!s) continue;
          const p0 = fromSide ? { x: side < 0 ? -12 : W + 12, y: 210 } : { x: W / 2 + side * 30, y: -14 };
          const p1 = fromSide ? { x: W / 2 + side * -10, y: 180 } : { x: W / 2 + side * 110, y: 150 };
          const p2 = fromSide ? { x: W / 2 + side * 90, y: 90 } : { x: W / 2 - side * 70, y: 190 };
          spawnQ.push({ t: 1.0 + g * 1.5 + i * 0.12, e: { ...s, hp: kinds[s.kind].hp, st: 'enter', p: 0, path: [p0, p1, p2], x: p0.x, y: p0.y, a: 0 } });
        }
      }
      stageT = 0;
    }
    function bez(path, t, end) {
      const [a, b, c] = path, d = end, u = 1 - t;
      return { x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y };
    }
    function resetShip() { ship = { x: W / 2, alive: true, cool: 0, safe: 0 }; deadT = 0; }
    resetShip(); newStage();
    const addScore = (n) => { score += n; if (extra.length && score >= extra[0]) { extra.shift(); lives++; api.sfx.life(); } };
    function boom(x, y, big) { booms.push({ x, y, t: 0, big }); }
    booms = [];

    function startDive(e, lead) {
      e.dead = false;
      api.sfx.whistle();
      e.st = 'dive'; e.a = -Math.PI / 2; e.turn = (e.x < W / 2 ? -1 : 1) * 4.2; e.dt = 0; e.shotsLeft = api.irnd(tough > 4 ? 2 : 0, 1 + Math.min(3, (stage + tough) >> 1)); e.lead = lead;
    }

    return {
      get score() { return score; },
      get theme() { return mission.tune; },
      start(n) { off = n - 1; stage--; newStage(); },
      get dbg() { return { win() { spawnQ.forEach(q => { q.done = true; }); foes = []; mission = { tune: mission.tune }; }, lives, laserT, droneT, slowT, ship, foes, form, mission, st, ebul, challenge, shots, caps, take, goto(n) { stage = n - 1; newStage(); } }; },
      update(dt) {
        const real = dt, pace = (slowT > 0 ? 0.45 : 1) * (D ? D.pace : 1);
        clock += dt; stageT += dt * pace; sway += dt * 0.9 * pace; if (msgT > 0) msgT -= dt;
        if (laserT > 0) laserT -= dt; if (droneT > 0) droneT -= dt; if (slowT > 0) slowT -= dt;
        for (const s of stars) { s.y += s.v * dt; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } }
        for (const q of spawnQ) if (!q.done && stageT >= q.t) { q.done = true; foes.push(q.e); }
        const I = api.input;
        // ship
        if (ship.alive) {
          const mv = (I.held.right ? 1 : 0) - (I.held.left ? 1 : 0);
          ship.x = api.clamp(ship.x + mv * 100 * dt, 8, W - 8);
          ship.cool -= dt; if (ship.safe > 0) ship.safe -= dt;
          if (tripleT > 0) tripleT -= dt; if (rapidT > 0) rapidT -= dt;
          const limit = (rapidT > 0 ? 5 : 2) * (tripleT > 0 ? 3 : 1);
          if (I.held.a && ship.cool <= 0 && shots.filter(s => !s.drone).length < limit) {
            const fire = (x, y, vx, drone) => shots.push({ x, y, vx, drone, seen: laserT > 0 ? new Set() : null });
            for (const vx of tripleT > 0 ? [-55, 0, 55] : [0]) fire(ship.x, PY - 6, vx);
            if (droneT > 0) for (const side of [-17, 17]) fire(api.clamp(ship.x + side, 4, W - 4), PY, 0, true);
            ship.cool = rapidT > 0 ? 0.09 : 0.18; api.sfx.shoot();
          }
        } else {
          deadT -= dt;
          if (deadT <= 0) {
            if (lives <= 0) { api.over(score); return; }
            if (!foes.some(e => e.st === 'dive' && !e.once)) { resetShip(); ship.safe = 1.8; if (mission.name === 'ROCK TUNNEL') ship.x = tunnelAt(PY); ebul = []; }
          }
        }
        for (const s of shots) { s.y -= 320 * dt; s.x += (s.vx || 0) * dt; }
        for (const c of caps) { c.y += 55 * dt; if (ship.alive && Math.abs(c.x - ship.x) < 11 && Math.abs(c.y - PY) < 9) { c.gone = true; take(c.k); } }
        caps = caps.filter(c => !c.gone && c.y < H + 8);
        shots = shots.filter(s => s.y > -8);
        dt *= pace;
        // the mission moves its own foes
        if (mission.step && !challenge) { st.t += dt; mission.step(dt); }
        // foes
        const allIn = spawnQ.every(q => q.done) && foes.every(e => e.st === 'form' || e.st === 'dive' || e.st === 'toSlot');
        if (allIn && ship.alive) {
          divT -= dt;
          if (divT <= 0) {
            divT = Math.max(0.45, 2.6 - (stage + tough) * 0.25) * api.rnd(0.6, 1.3);
            const cand = foes.filter(e => e.st === 'form');
            if (cand.length) {
              const e = api.pick(cand); startDive(e, true);
              if (e.kind === 'boss') foes.filter(f => f.st === 'form' && f.row === 1 && Math.abs(f.col - e.col) <= 1).slice(0, 2).forEach(f => startDive(f, false));
            }
          }
        }
        for (const e of foes) {
          const sp = slotPos(e);
          if (e.st === 'fly') {
            e.p += dt / 3.4;
            const pt = bez(e.path, Math.min(1, e.p), e.end);
            e.a = Math.atan2(pt.y - e.y, pt.x - e.x); e.x = pt.x; e.y = pt.y;
            if (e.p >= 1) e.dead = true;
          } else if (e.st === 'enter') {
            e.p += dt / 1.9;
            const end = { x: sp.x, y: sp.y };
            const pt = bez(e.path, Math.min(1, e.p), end);
            e.a = Math.atan2(pt.y - e.y, pt.x - e.x); e.x = pt.x; e.y = pt.y;
            if (e.p >= 1) e.st = 'toSlot';
          } else if (e.st === 'toSlot') {
            const dx = sp.x - e.x, dy = sp.y - e.y, d = Math.hypot(dx, dy);
            if (d < 3) { e.st = 'form'; } else { const v = Math.min(d, 130 * dt); e.x += dx / d * v; e.y += dy / d * v; e.a = Math.atan2(dy, dx); }
          } else if (e.st === 'form') { e.x = sp.x; e.y = sp.y; e.a = -Math.PI / 2; }
          else if (e.st === 'dive') {
            e.dt += dt;
            if (e.dt < 0.75) e.a += e.turn * dt;
            else if (e.y < 200) { // steer toward ship
              const want = Math.atan2(PY - e.y, ship.x - e.x); let diff = want - e.a;
              while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2;
              e.a += api.clamp(diff, -2.2 * dt, 2.2 * dt);
            }
            const v = 105 + stage * 6;
            e.x += Math.cos(e.a) * v * dt; e.y += Math.sin(e.a) * v * dt;
            if (e.shotsLeft > 0 && e.y > 90 && e.y < 190 && Math.random() < dt * 2.2) {
              e.shotsLeft--; ebul.push({ x: e.x, y: e.y + 4, vx: api.clamp((ship.x - e.x) * 0.6, -60, 60), vy: 150 });
            }
            if (e.y > H + 12 || e.x < -20 || e.x > W + 20) { if (e.once) e.dead = true; else { e.x = sp.x; e.y = -16; e.st = 'toSlot'; } }
          }
          // hits (a laser shot flies on through, but hurts each creature only once)
          for (const sh of shots) {
            if (!sh.hit && !e.dead && e.y > -8 && Math.abs(sh.x - e.x) < (e.rx || 7) && Math.abs(sh.y - e.y) < (e.ry || 6) && !(sh.seen && sh.seen.has(e))) {
              if (sh.seen) sh.seen.add(e); else sh.hit = true;
              hurtFoe(e, 1);
            }
          }
          if (ship.alive && !e.dead && !(ship.safe > 0) && e.st !== 'fly' && Math.abs(e.x - ship.x) < (e.rx ? e.rx + 4 : 9) && Math.abs(e.y - PY) < (e.ry ? e.ry + 3 : 8)) { if (!e.big) { e.dead = true; boom(e.x, e.y); } killShip(); }
        }
        shots = shots.filter(s => !s.hit);
        foes = foes.filter(e => !e.dead);
        for (const b of ebul) { b.x += b.vx * dt; b.y += b.vy * dt; if (ship.alive && Math.abs(b.x - ship.x) < 5 && Math.abs(b.y - PY) < 6) { b.y = H + 99; killShip(); } }
        ebul = ebul.filter(b => b.y < H + 5);
        dt = real;
        for (const b of booms) b.t += dt;
        booms = booms.filter(b => b.t < 0.5);
        if (!foes.length && spawnQ.every(q => q.done) && ship.alive && !(mission.busy && !challenge && mission.busy())) {
          // a level: waiting is not enough, the missions that simply run out need hits
          const quota = D && ['METEOR STORM', 'CROSSFIRE', 'MINEFIELD'].includes(mission.name) ? [4, 9, 15][D.tier] : 0;
          if (kills < quota) { stage--; newStage(); note = 'NUR ' + quota + ' TREFFER ZAEHLEN!'; noteT = 3; return; }
          if (challenge) { const bonus = hits * 100 + (hits === 32 ? 3000 : 0); addScore(bonus); note = (hits === 32 ? 'PERFECT! ' : hits + ' HITS ') + bonus; noteT = 2.5; }
          api.sfx.win(); api.sfx.warp(); if (D) { api.clear(); return; } newStage();
        }
        if (noteT > 0) noteT -= dt;
      },
      draw(ctx) {
        for (const s of stars) if ((Math.floor(clock * 3 + s.x) % 5)) { ctx.fillStyle = s.c; ctx.fillRect(s.x, s.y, 1, 1); }
        const fr = Math.floor(clock * 3) % 2;
        if (mission.name === 'ROCK TUNNEL' && !challenge) {
          const w = st.width(), open = Math.min(1, st.t / 2), close = st.t > st.len - 1 ? Math.max(0, st.len - st.t) : 1;
          for (let y = 22; y < H; y += 4) {
            const c = tunnelAt(y), half = w + (1 - open * close) * 130, l = Math.round(c - half), r = Math.round(c + half), bump = (Math.floor((y - st.t * 90) / 8) % 2 + 2) % 2 * 3;
            ctx.fillStyle = '#4a2f66'; if (l > 0) ctx.fillRect(0, y, l - bump, 4); if (r < W) ctx.fillRect(r + bump, y, W - r - bump, 4);
            ctx.fillStyle = '#b47bff'; if (l > 0) ctx.fillRect(l - bump - 2, y, 2, 4); if (r < W) ctx.fillRect(r + bump, y, 2, 4);
          }
        }
        for (const e of foes) {
          if (e.big) { // the mothership
            const img = kinds.boss.f[fr]; ctx.imageSmoothingEnabled = false; ctx.drawImage(img, Math.round(e.x - e.sw / 2), Math.round(e.y - e.sh / 2), e.sw, e.sh);
            ctx.fillStyle = '#300a40'; ctx.fillRect(62, 23, 100, 3); ctx.fillStyle = '#ff5aa8'; ctx.fillRect(62, 23, Math.round(100 * e.hp / e.max), 3); continue;
          }
          if (e.rock) {
            const x = Math.round(e.x), y = Math.round(e.y), r = e.rock;
            if (e.mine) { ctx.fillStyle = '#ff3b3b'; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + clock; ctx.fillRect(Math.round(x + Math.cos(a) * (r + 2)), Math.round(y + Math.sin(a) * (r + 2)), 2, 2); } api.disc(ctx, x, y, r, '#5a5e70'); api.disc(ctx, x, y, 2, Math.floor(clock * 6) % 2 ? '#ffe24a' : '#ff3b3b'); }
            else { api.disc(ctx, x, y, r, '#8a6a4a'); api.disc(ctx, Math.round(x + Math.cos(e.a) * r * 0.45), Math.round(y + Math.sin(e.a) * r * 0.45), Math.max(1, r / 3), '#5a4030'); api.disc(ctx, x - r / 3, y - r / 3, Math.max(1, r / 4), '#c8a888'); }
            continue;
          }
          const spr = e.kind === 'boss' && e.hp === 1 && !challenge ? hurtBoss[0] : kinds[e.kind].f[e.st === 'form' ? fr : 0];
          ctx.save(); ctx.translate(Math.round(e.x), Math.round(e.y));
          if (e.st !== 'form') ctx.rotate(e.a + Math.PI / 2);
          api.spr(ctx, spr, -Math.floor(spr.width / 2), -Math.floor(spr.height / 2)); ctx.restore();
        }
        for (const s of shots) { const x = Math.round(s.x), y = Math.round(s.y); if (s.seen) { ctx.fillStyle = '#6bff9a'; ctx.fillRect(x - 1, y - 9, 3, 12); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y - 9, 1, 12); continue; } ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y - 4, 1, 4); ctx.fillStyle = '#35e0d0'; ctx.fillRect(x - 1, y, 3, 3); }
        for (const b of ebul) { const x = Math.round(b.x), y = Math.round(b.y); api.disc(ctx, x, y, 2, '#ff3b7b'); ctx.fillStyle = Math.floor(clock * 12) % 2 ? '#ffffff' : '#ffe24a'; ctx.fillRect(x, y, 1, 1); }
        for (const b of booms) {
          const k = Math.min(1, b.t / 0.5), r = Math.round((b.big ? 14 : 9) * Math.sin(k * Math.PI / 2 + 0.2)), bx = Math.round(b.x), by = Math.round(b.y);
          if (k < 0.3) { api.disc(ctx, bx, by, Math.max(1, r), '#ffe24a'); api.disc(ctx, bx, by, Math.max(0, r - 3), '#ffffff'); }
          for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + (i % 2) * 0.2, d = r * (i % 2 ? 1 : 0.6); ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ffb020' : '#ff3b3b'; const sz = k < 0.6 && i % 2 ? 2 : 1; ctx.fillRect(Math.round(bx + Math.cos(a) * d), Math.round(by + Math.sin(a) * d), sz, sz); }
        }
        for (const c of caps) { const x = Math.round(c.x), y = Math.round(c.y); api.disc(ctx, x, y, 6, Math.floor(clock * 8) % 2 ? '#ffffff' : CAPS[c.k][0]); api.disc(ctx, x, y, 4, CAPS[c.k][0]); api.text(ctx, c.k, x, y - 3, '#000000', 7, 'center'); }
        if (ship.alive && !(ship.safe > 0 && Math.floor(clock * 12) % 2)) api.spr(ctx, shipS, ship.x - 6, PY - 5);
        if (ship.alive && droneT > 0 && (droneT > 2 || Math.floor(clock * 8) % 2)) for (const side of [-17, 17]) { const x = Math.round(api.clamp(ship.x + side, 4, W - 4)); api.disc(ctx, x, PY + 2, 4, '#b47bff'); api.disc(ctx, x, PY + 2, 2, '#ffffff'); ctx.fillStyle = '#b47bff'; ctx.fillRect(x, PY - 5, 1, 4); }
        if (slowT > 0) { ctx.fillStyle = 'rgba(150,190,255,0.10)'; ctx.fillRect(0, 0, W, H); }
        if (ship.alive && shield) { ctx.fillStyle = '#3bc8ff'; for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + clock * 2; ctx.fillRect(Math.round(ship.x + Math.cos(a) * 11), Math.round(PY + Math.sin(a) * 9), 1, 1); } }
        // HUD
        api.text(ctx, 'SCORE', 4, 1, '#35e0d0'); api.text(ctx, api.pad(score), 4, 10, '#fff');
        api.text(ctx, 'BEST', W - 4, 1, '#ff8a1f', 8, 'right'); api.text(ctx, api.pad(Math.max(best, score)), W - 4, 10, '#fff', 8, 'right');
        for (let i = 0; i < lives - (ship.alive ? 1 : 0); i++) { ctx.fillStyle = '#1fc8b8'; ctx.fillRect(5 + i * 10, H - 8, 7, 4); ctx.fillStyle = '#ff8a1f'; ctx.fillRect(8 + i * 10, H - 11, 1, 3); }
        api.text(ctx, 'WAVE ' + stage, W - 4, H - 10, '#ffd23b', 7, 'right');
        // what is running, and for how long
        [['T', tripleT, 10], ['R', rapidT, 10], ['L', laserT, 9], ['D', droneT, 12], ['Z', slowT, 6]].filter(p => p[1] > 0).forEach(([k, t, max], i) => {
          const x = 62 + i * 23; api.text(ctx, k, x, H - 10, CAPS[k][0], 7); ctx.fillStyle = '#303048'; ctx.fillRect(x + 7, H - 8, 13, 3); ctx.fillStyle = CAPS[k][0]; ctx.fillRect(x + 7, H - 8, Math.ceil(13 * t / max), 3);
        });
        if (msgT > 0) api.text(ctx, msg, W / 2, 150, '#3bc8ff', 12, 'center');
        if (noteT > 0) api.text(ctx, note, W / 2, 168, '#ffd23b', 10, 'center');
        if (!ship.alive && lives > 0 && deadT <= 0) api.text(ctx, 'READY', W / 2, 160, '#ff3b3b', 11, 'center');
      },
    };
    function killShip() {
      if (!ship.alive || ship.safe > 0) return;
      if (shield) { shield = false; api.sfx.clang(); api.fx.ring(ship.x, PY, '#3bc8ff', 30); api.fx.shake(4); return; }
      tripleT = rapidT = laserT = droneT = slowT = 0;
      ship.alive = false; lives--; deadT = 2.2; boom(ship.x, PY, true); api.sfx.boom(); api.sfx.die(); api.vibrate(200); ebul = [];
    }
  },
});
