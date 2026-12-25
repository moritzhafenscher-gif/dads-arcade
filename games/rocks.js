/* ROCK BLASTER — spin, thrust and blast drifting space rocks into smaller and smaller pieces. */
Arcade.register({
  id: 'rocks', title: 'Rock Blaster', w: 224, h: 256,
  controls: { pad: 'three', a: 'FIRE', b: 'WARP', hint: '◀▶ turn   ▲ thrust   WARP = escape' },
  help: 'Turn with ◀ ▶ and push ▲ to fly. Big rocks split into smaller, faster rocks. The edges are walls: you bounce off them. Watch for flying saucers! WARP jumps you to a random spot (risky).',
  previewFrames: 30,
  create(api) {
    const W = 224, H = 256, TAU = Math.PI * 2;
    const D = api.diff, pace = D ? D.pace : 1;
    let score = 0, lives = D ? D.lives : 3, wave = 0, best = api.best, clock = 0, nextLife = 10000;
    let ship, shots, rocks, ufo, ufoT, ushots, bits, waveT, beatT = 0, beatHi = false;
    const TOP = 16; // the score bar is the upper wall
    let zaps = [0, 0, 0, 0]; // left, right, top, bottom: how brightly each wall flashes
    const B = { l: 0, r: W, t: TOP, b: H }; // the four walls; one arena pushes them inwards
    // keep a thing inside the field: it bounces off the walls (keep = how much speed survives)
    const wall = (o, m, keep = 1) => {
      const hit = (i) => { if (keep < 1 && Math.hypot(o.vx, o.vy) > 12) { zaps[i] = 0.35; api.sfx.bounce(160); } }; // keep < 1: that is your ship
      if (o.x < B.l + m) { o.x = B.l + m; hit(0); o.vx = Math.abs(o.vx) * keep; } if (o.x > B.r - m) { o.x = B.r - m; hit(1); o.vx = -Math.abs(o.vx) * keep; }
      if (o.y < B.t + m) { o.y = B.t + m; hit(2); o.vy = Math.abs(o.vy) * keep; } if (o.y > B.b - m && !o.fall) { o.y = B.b - m; hit(3); o.vy = -Math.abs(o.vy) * keep; }
    };
    // eight arenas: solid blocks [x, y, width, height] and a wall colour
    const ARENAS = [
      { col: '#3b6bff', blocks: [] },
      { col: '#d83a9a', blocks: [[52, 64, 18, 18], [154, 64, 18, 18], [52, 190, 18, 18], [154, 190, 18, 18]] },
      { col: '#20b870', blocks: [[40, 80, 8, 112], [176, 80, 8, 112]] },
      { col: '#e0902a', blocks: [[62, 62, 100, 8], [62, 200, 100, 8]] },
      { col: '#8a5ae8', blocks: [[30, 130, 44, 8], [150, 130, 44, 8], [108, 40, 8, 44], [108, 188, 8, 44]] },
      { col: '#e8485a', blocks: [[34, 50, 40, 8], [34, 50, 8, 40], [150, 214, 40, 8], [182, 182, 8, 40], [150, 50, 40, 8], [182, 50, 8, 40], [34, 214, 40, 8], [34, 182, 8, 40]] },
      { col: '#30b8d8', blocks: [[0, 92, 56, 8], [168, 172, 56, 8], [84, 56, 56, 8], [84, 208, 56, 8]] },
      { col: '#c8b830', blocks: [[46, 66, 14, 14], [164, 108, 14, 14], [58, 196, 14, 14], [146, 204, 14, 14], [120, 52, 14, 14], [28, 138, 14, 14]] },
    ];
    // eight arenas of a different kind; step() moves what moves, done() says when the wave is over
    const onBar = (x, y, m) => { // nearest point of a turning bar closer than m
      for (const b of arena.bars || []) {
        const dx = Math.cos(b.a) * b.len, dy = Math.sin(b.a) * b.len, k = api.clamp(((x - b.x) * dx + (y - b.y) * dy) / (b.len * b.len), -1, 1);
        const px = b.x + dx * k, py = b.y + dy * k, d = Math.hypot(x - px, y - py);
        if (d < m + 3) return { px, py, d };
      }
      return null;
    };
    const SPECIALS = [
      { name: 'BLACK HOLE', note: 'DAS LOCH ZIEHT DICH AN!', col: '#7a3ae8', home: [112, 228], hole: [112, 128],
        step(dt) {
          for (const o of [ship, ...rocks, ...shots, ...ushots]) { const dx = 112 - o.x, dy = 128 - o.y, d = Math.max(20, Math.hypot(dx, dy)), g = 1200 / d * dt * (o === ship ? 1 : 0.9); o.vx += dx / d * g; o.vy += dy / d * g; }
          if (ship.alive && Math.hypot(ship.x - 112, ship.y - 128) < 11) { ship.inv = 0; shield = false; killShip(); }
          for (const r of rocks) { const v = Math.hypot(r.vx, r.vy); if (v > 75) { r.vx *= 75 / v; r.vy *= 75 / v; } }
          shots.forEach(s => { if (Math.hypot(s.x - 112, s.y - 128) < 9) s.t = 0; });
        } },
      { name: 'TURNING BARS', note: 'ACHTUNG, SIE DREHEN SICH!', col: '#e8485a', home: [34, 136],
        make() { this.bars = [{ x: 112, y: 80, len: 38, a: 0, v: 0.8 }, { x: 112, y: 192, len: 38, a: 1.6, v: -0.8 }]; },
        step(dt) { for (const b of this.bars) b.a += b.v * dt; } },
      { name: 'MOVING WALLS', note: 'DIE BLOECKE WANDERN', col: '#20b870', home: [112, 128],
        make() { this.blocks = [[20, 70, 50, 9], [150, 186, 50, 9], [34, 160, 9, 50], [182, 60, 9, 50]]; },
        step() { const s = Math.sin(this.t * 0.7); this.blocks[0][0] = 20 + (s + 1) * 66; this.blocks[1][0] = 154 - (s + 1) * 66; this.blocks[2][1] = 110 + s * 62; this.blocks[3][1] = 150 - s * 62; } },
      { name: 'THE GIANT ROCK', note: 'DER RIESENBROCKEN!', col: '#e0902a', home: [112, 228], count: 0,
        make() { const g = makeRock(4, 112, 70); g.hp = 8; rocks.push(g); } },
      { name: 'CRYSTAL HUNT', note: 'SAMMLE ALLE KRISTALLE!', col: '#30b8d8', home: [112, 128], count: 5,
        make() { this.gems = [[24, 40], [200, 40], [24, 232], [200, 232], [112, 56], [112, 216], [30, 136], [194, 136]].map(([x, y]) => ({ x, y })); },
        step() { for (const g of this.gems) if (!g.got && ship.alive && Math.hypot(ship.x - g.x, ship.y - g.y) < 11) { g.got = true; addScore(300); api.sfx.coin(); api.fx.burst(g.x, g.y, ['#8affff', '#ffffff'], 14, 80); } },
        done() { return this.gems.every(g => g.got); } },
      { name: 'METEOR SHOWER', note: 'UEBERLEBE DEN SCHAUER!', col: '#c8b830', home: [112, 228], count: 0,
        make() { this.len = 28; this.spawn = 0.5; },
        step(dt) {
          if (this.t < this.len && (this.spawn -= dt) <= 0) { this.spawn = Math.max(0.45, 1.1 - this.t * 0.025); const r = makeRock(Math.random() < 0.35 ? 2 : 1, api.rnd(16, 208), 24); r.vx = api.rnd(-18, 18); r.vy = api.rnd(45, 80); r.fall = true; rocks.push(r); }
          rocks = rocks.filter(r => !r.fall || r.y < H + 20);
        },
        done() { return this.t >= this.len && !rocks.length; } },
      { name: 'FOUR ROOMS', note: 'VIER KAMMERN, VIER TUEREN', col: '#d83a9a', home: [56, 80],
        make() { this.blocks = [[108, 16, 8, 44], [108, 100, 8, 72], [108, 212, 8, 44], [0, 132, 34, 8], [74, 132, 76, 8], [190, 132, 34, 8]]; } },
      { name: 'CLOSING IN', note: 'DIE WAENDE KOMMEN NAEHER!', col: '#ff5a2a', home: [112, 136],
        step() { const k = Math.min(1, this.t / 45); B.l = 44 * k; B.r = W - 44 * k; B.t = TOP + 46 * k; B.b = H - 46 * k; } },
    ];
    // open arenas and new ones take turns; "tune" keeps every arena's own music
    const LIST = [];
    ARENAS.forEach((a, i) => { LIST.push(Object.assign(a, { tune: i })); if (SPECIALS[i]) LIST.push(Object.assign(SPECIALS[i], { tune: ARENAS.length + i, blocks: [] })); });
    let arena = LIST[0], off = 0;
    const solid = (x, y, m) => arena.blocks.some(([bx, by, bw, bh]) => x > bx - m && x < bx + bw + m && y > by - m && y < by + bh + m) || !!onBar(x, y, m);
    const home = () => arena.home || [W / 2, H / 2];
    const bump = (o, m, keep = 1) => { // push out of a block on the nearest side
      for (const [bx, by, bw, bh] of arena.blocks) {
        const l = o.x - (bx - m), r = bx + bw + m - o.x, u = o.y - (by - m), d = by + bh + m - o.y;
        if (l <= 0 || r <= 0 || u <= 0 || d <= 0) continue;
        const k = Math.min(l, r, u, d);
        if (k === l) { o.x = bx - m; o.vx = -Math.abs(o.vx) * keep; } else if (k === r) { o.x = bx + bw + m; o.vx = Math.abs(o.vx) * keep; }
        else if (k === u) { o.y = by - m; o.vy = -Math.abs(o.vy) * keep; } else { o.y = by + bh + m; o.vy = Math.abs(o.vy) * keep; }
      }
      const bar = onBar(o.x, o.y, m);
      if (bar) { const nx = (o.x - bar.px) / (bar.d || 1), ny = (o.y - bar.py) / (bar.d || 1), v = o.vx * nx + o.vy * ny; o.x = bar.px + nx * (m + 3); o.y = bar.py + ny * (m + 3); if (v < 0) { o.vx -= (1 + keep) * v * nx; o.vy -= (1 + keep) * v * ny; } }
    };
    const inside = (o) => o.x > B.l && o.x < B.r && o.y > B.t && o.y < B.b;
    const SIZES = { 4: { r: 28, pts: 500, v: 15 }, 3: { r: 15, pts: 20, v: 22 }, 2: { r: 8, pts: 50, v: 38 }, 1: { r: 4, pts: 100, v: 58 } };

    function makeRock(size, x, y) {
      const n = 10, pts = [];
      for (let i = 0; i < n; i++) pts.push(0.7 + Math.random() * 0.35);
      const a = Math.random() * TAU, v = SIZES[size].v * api.rnd(0.7, 1.3) * (1 + wave * 0.05);
      return { size, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: 0, vr: api.rnd(-1, 1), pts };
    }
    function newWave() {
      wave++; rocks = []; arena = LIST[(wave - 1 + off) % LIST.length];
      Object.assign(B, { l: 0, r: W, t: TOP, b: H }); arena.t = 0; if (arena.make) arena.make(); shots.length = 0; ushots.length = 0;
      if (ship.alive) { [ship.x, ship.y] = home(); ship.vx = ship.vy = 0; }
      const n = arena.count !== undefined ? arena.count : D ? [2 + Math.floor(D.step / 4), 4 + Math.floor(D.step / 3), 7 + Math.floor(D.step / 3)][D.tier] : Math.min(11, 3 + wave);
      for (let i = 0; i < n; i++) {
        let x, y; let tries = 0; do { x = api.rnd(15, W - 15); y = api.rnd(TOP + 15, H - 15); } while (++tries < 200 && ( Math.hypot(x - ship.x, y - ship.y) < 70 || solid(x, y, 16)));
        rocks.push(makeRock(3, x, y));
      }
      waveT = 0; ship.inv = Math.max(ship.inv, 1.5);
    }
    function resetShip() { const [hx, hy] = home(); ship = { x: hx, y: hy, vx: 0, vy: 0, a: -Math.PI / 2, alive: true, inv: 2.5, cool: 0, thr: false, respawn: 0 }; }
    shots = []; bits = []; ushots = []; ufo = null; ufoT = 12;
    resetShip(); newWave();
    if (D) { ufoT = [30, 12, 5][D.tier]; }
    function addScore(n) { score += n; if (score >= nextLife) { nextLife += 10000; lives++; api.sfx.life(); } }
    function burst(x, y, n, c) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = api.rnd(20, 80); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: api.rnd(0.4, 0.9), c }); } }
    let caps = [], tripleT = 0, shield = false, smashed = 0;
    function take(k) { api.sfx.power(); if (k === 'T') { tripleT = 12; api.fx.shout('DREIFACH!', '#ff6ba8'); } else { shield = true; api.fx.shout('SCHUTZSCHILD!', '#3bc8ff'); } }
    function split(r, i) {
      if (r.hp > 1) { r.hp--; api.sfx.rock(3); api.fx.burst(r.x, r.y, '#e8c8a0', 8, 70); if (r.hp % 2 === 0) rocks.push(makeRock(1, r.x, r.y)); return; }
      api.fx.hit(r.x, r.y, ['#c8b8e8', '#ffffff'], { big: r.size > 2 });
      smashed++;
      if (caps.length < 1 && Math.random() < (D ? [0.2, 0.1, 0.035][D.tier] : 0.09)) caps.push({ x: r.x, y: r.y, t: 9, k: Math.random() < 0.6 ? 'T' : 'S' });
      rocks.splice(i, 1); addScore(SIZES[r.size].pts); burst(r.x, r.y, 6 + r.size * 2, '#ccc');
      api.sfx.rock(r.size);
      if (r.size > 1) for (let k = r.size > 3 ? 3 : 2; k > 0; k--) rocks.push(makeRock(r.size - 1, r.x, r.y));
    }
    function killShip() {
      if (!ship.alive || ship.inv > 0) return;
      if (shield) { shield = false; ship.inv = 1.5; api.sfx.clang(); api.fx.ring(ship.x, ship.y, '#3bc8ff', 30); api.fx.shake(4); return; }
      tripleT = 0; api.fx.hit(ship.x, ship.y, ['#35e0d0', '#ffffff'], { big: true, noPop: true });
      ship.alive = false; ship.respawn = 2.5; lives--; burst(ship.x, ship.y, 24, '#fff'); api.sfx.boom(); api.sfx.die(); api.vibrate(220);
    }
    const near = (a, b, r) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r * r;

    // ---------------- pixel art (all original) ----------------
    const shipImg = api.sprite(['..oooo......', '..ottto.....', '....ottoo...', '.ooottttcco.', '.ottttttccco', '.ooottttcco.', '....ottoo...', '..ottto.....', '..oooo......'].map(r => '..' + r), { o: '#0e5a66', t: '#35e0d0', c: '#ffffff' });
    const probe = [['....mmmm....', '..mmllllmm..', '.mlwwllllmm.', 'mmmmmmmmmmmm', '.ryryryryry.', '..m..m..m...', '.m...m...m..'], ['....mmmm....', '..mmllllmm..', '.mlwwllllmm.', 'mmmmmmmmmmmm', '.yryryryryr.', '...m..m..m..', '...m..m..m..']]
      .map(r => api.sprite(r, { m: '#d83a9a', l: '#ff8ad0', w: '#ffffff', r: '#ff3b3b', y: '#ffe04a' }));
    const ROCKC = [['#d0c0e8', '#8a74b0', '#4a3a70'], ['#e8c8a0', '#a8784a', '#603c20'], ['#b0d8d0', '#5a9090', '#2a5058']];
    const imgs = new WeakMap(); let made = 0;
    function rockImg(r) {
      let c = imgs.get(r); if (c) return c;
      const rad = SIZES[r.size].r, [lit, mid, dark] = ROCKC[made++ % ROCKC.length], n = r.pts.length, size = Math.ceil(rad * 2.8) | 1, m = size >> 1;
      c = api.canvas(size, size, g => {
        const edge = (dx, dy) => { let t = Math.atan2(dy, dx) / (Math.PI * 2) * n; if (t < 0) t += n; const i = Math.floor(t) % n, f = t - Math.floor(t); return rad * (r.pts[i] * (1 - f) + r.pts[(i + 1) % n] * f); };
        for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
          const dx = x - m, dy = y - m, d = Math.hypot(dx, dy), e = edge(dx, dy); if (d > e) continue;
          const light = (-dx - dy) / (rad * 1.4);
          g.fillStyle = d > e - 1.2 ? '#140e22' : light > 0.3 ? lit : light < -0.35 ? dark : mid; g.fillRect(x, y, 1, 1);
        }
        for (let k = 0; k < r.size * 2 + 1; k++) { const a = k * 2.4 + made, d = rad * (0.2 + (k % 3) * 0.18), x = Math.round(m + Math.cos(a) * d), y = Math.round(m + Math.sin(a) * d), s = rad > 12 ? 3 : 2; g.fillStyle = dark; g.fillRect(x, y, s, s); g.fillStyle = lit; g.fillRect(x + 1, y + s, s - 1, 1); }
      });
      imgs.set(r, c); return c;
    }

    return {
      get score() { return score; },
      get theme() { return arena.tune; },
      start(n) { off = n - 1; wave--; newWave(); },
      get dbg() { return { ship, rocks, arena, B, wave, win() { smashed = 99; } }; },
      update(dt) {
        clock += dt; waveT += dt;
        const I = api.input;
        arena.t += dt * pace; if (arena.step) arena.step(dt * pace);
        // heartbeat gets faster as fewer rocks remain
        beatT -= dt; if (beatT <= 0 && rocks.length) { beatT = Math.max(0.25, 1.0 - waveT * 0.01 - (12 - rocks.length) * 0.03); beatHi = !beatHi; api.sfx.tone(beatHi ? 70 : 60, 0.1, 'square', 0.09); }
        if (ship.alive) {
          if (ship.inv > 0) ship.inv -= dt;
          if (I.held.left) ship.a -= 4.2 * dt;
          if (I.held.right) ship.a += 4.2 * dt;
          ship.thr = I.held.up;
          if (ship.thr) { ship.vx += Math.cos(ship.a) * 150 * dt; ship.vy += Math.sin(ship.a) * 150 * dt; if (Math.random() < 0.3) api.sfx.thrust(); }
          const sp = Math.hypot(ship.vx, ship.vy); if (sp > 160) { ship.vx *= 160 / sp; ship.vy *= 160 / sp; }
          ship.vx *= Math.pow(0.55, dt); ship.vy *= Math.pow(0.55, dt);
          ship.x += ship.vx * dt; ship.y += ship.vy * dt; wall(ship, 11, 0.6); bump(ship, 7, 0.6);
          ship.cool -= dt;
          if (I.pressed.a || (I.held.a && ship.cool <= -0.15)) {
            if (shots.length < (tripleT > 0 ? 15 : 5) && ship.cool <= 0) { for (const da of tripleT > 0 ? [-0.22, 0, 0.22] : [0]) shots.push({ x: ship.x + Math.cos(ship.a) * 7, y: ship.y + Math.sin(ship.a) * 7, vx: ship.vx + Math.cos(ship.a + da) * 230, vy: ship.vy + Math.sin(ship.a + da) * 230, t: 0.85 }); ship.cool = 0.12; api.sfx.zap(); }
          }
          if (I.pressed.b) { do { ship.x = api.rnd(B.l + 14, B.r - 14); ship.y = api.rnd(B.t + 14, B.b - 14); } while (solid(ship.x, ship.y, 9) || (arena.hole && Math.hypot(ship.x - 112, ship.y - 128) < 50)); ship.vx = ship.vy = 0; api.sfx.warp(); burst(ship.x, ship.y, 8, '#3bc8ff'); }
        } else {
          ship.respawn -= dt;
          if (ship.respawn <= 0) {
            if (lives <= 0) { api.over(score); return; }
            const [hx, hy] = home(); if (!rocks.some(r => near(r, { x: hx, y: hy }, 40))) { resetShip(); Object.assign(ship, { x: hx, y: hy }); }
          }
        }
        if (tripleT > 0) tripleT -= dt;
        zaps = zaps.map(z => Math.max(0, z - dt));
        for (const c of caps) { c.t -= dt; if (ship.alive && near(ship, c, 12)) { c.t = 0; take(c.k); } }
        caps = caps.filter(c => c.t > 0);
        for (const s of shots) { s.x += s.vx * dt; s.y += s.vy * dt; s.t -= dt; if (!inside(s) || solid(s.x, s.y, 1)) s.t = 0; }
        shots = shots.filter(s => s.t > 0);
        for (const r of rocks) { r.x += r.vx * dt * pace; r.y += r.vy * dt * pace; r.rot += r.vr * dt; wall(r, SIZES[r.size].r); bump(r, SIZES[r.size].r * 0.8); }
        for (let i = rocks.length - 1; i >= 0; i--) {
          const r = rocks[i], rad = SIZES[r.size].r;
          const s = shots.find(s => s.t > 0 && near(s, r, rad + 1));
          if (s) { s.t = 0; split(r, i); continue; }
          if (ship.alive && near(ship, r, rad + 4)) { if (ship.inv <= 0) { killShip(); if (!r.hp) split(r, i); } }
        }
        // saucer
        ufoT -= dt * pace;
        if (!ufo && ufoT <= 0 && !arena.done) {
          const small = score > 8000 ? Math.random() < 0.6 : Math.random() < 0.2, dir = Math.random() < 0.5 ? 1 : -1;
          ufo = { x: dir > 0 ? 14 : W - 14, y: api.rnd(40, H - 30), vx: dir * (small ? 55 : 40), vy: 0, small, fire: 1, turn: 1, life: 9 };
          api.fx.ring(ufo.x, ufo.y, '#3bdc6b', 26);
          ufoT = api.rnd(10, 18);
        }
        if (ufo) {
          ufo.x += ufo.vx * dt * pace; ufo.turn -= dt;
          if (ufo.turn <= 0) { ufo.turn = api.rnd(0.8, 1.6); ufo.vy = api.pick([-30, 0, 30]); }
          ufo.y += ufo.vy * dt * pace; wall(ufo, 14); bump(ufo, 8); ufo.life -= dt;
          if (Math.floor(clock * 8) % 2) api.sfx.tone(ufo.small ? 1400 : 900, 0.04, 'triangle', 0.025);
          ufo.fire -= dt * pace;
          if (ufo.fire <= 0) {
            ufo.fire = ufo.small ? 0.9 : 1.4;
            let a = Math.random() * TAU;
            if (ufo.small && ship.alive) a = Math.atan2(ship.y - ufo.y, ship.x - ufo.x) + api.rnd(-0.25, 0.25);
            ushots.push({ x: ufo.x, y: ufo.y, vx: Math.cos(a) * 130, vy: Math.sin(a) * 130, t: 1.3 });
          }
          const ur = ufo.small ? 5 : 9;
          const s = shots.find(s => s.t > 0 && near(s, ufo, ur + 1));
          if (s) { s.t = 0; addScore(ufo.small ? 1000 : 200); burst(ufo.x, ufo.y, 16, '#3bdc6b'); api.fx.hit(ufo.x, ufo.y, ['#3bdc6b', '#ffffff'], { big: true }); api.sfx.boom(); api.sfx.coin(); ufo = null; }
          else if (ship.alive && near(ship, ufo, ur + 4)) { killShip(); ufo = null; }
          else if (ufo.life <= 0) { api.fx.ring(ufo.x, ufo.y, '#3bdc6b', 26); ufo = null; }
        }
        for (const s of ushots) { s.x += s.vx * dt; s.y += s.vy * dt; s.t -= dt; if (!inside(s) || solid(s.x, s.y, 1)) s.t = 0; else if (ship.alive && near(s, ship, 5)) { s.t = 0; killShip(); } }
        ushots = ushots.filter(s => s.t > 0);
        for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.t -= dt; }
        bits = bits.filter(b => b.t > 0);
        if (arena.done ? arena.done() : !rocks.length && !ufo) { if (waveT > 0.5) {
          const quota = D && arena.name === 'METEOR SHOWER' ? [4, 8, 14][D.tier] : 0;
          if (smashed < quota) { arena.t = 0; arena.make(); smashed = 0; api.fx.shout('TRIFF ' + quota + ' BROCKEN!', '#ff8a1f'); return; }
          if (arena.done) { addScore(1000); ufo = null; } if (D) { api.clear(); return; } newWave(); api.sfx.win(); } }
      },
      draw(ctx) {
        ctx.fillStyle = '#05041a'; ctx.fillRect(0, 0, W, H);
        for (let i = 0; i < 60; i++) { ctx.fillStyle = i % 7 ? (i % 3 ? '#2a2a5a' : '#4a4a8a') : '#ffffff'; ctx.fillRect((i * 97) % W, (i * 61) % H, 1, 1); }
        if (arena.hole) { const [x, y] = arena.hole; for (let i = 5; i > 0; i--) api.disc(ctx, x, y, i * 5 + (Math.floor(clock * 6) + i) % 2, i % 2 ? '#2a1060' : '#4a2090'); api.disc(ctx, x, y, 8, '#000000'); for (let i = 0; i < 12; i++) { const a = i * 0.52 + clock * 3, d = 30 - ((clock * 22 + i * 7) % 22); ctx.fillStyle = '#c8a0ff'; ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d), 1, 1); } }
        for (const g of arena.gems || []) if (!g.got) { const k = Math.floor(clock * 6) % 3; ctx.fillStyle = '#1aa8c8'; ctx.fillRect(g.x - 4, g.y - 1, 9, 3); ctx.fillRect(g.x - 2, g.y - 3, 5, 7); ctx.fillStyle = '#8affff'; ctx.fillRect(g.x - 1, g.y - 4, 3, 9); ctx.fillStyle = '#ffffff'; ctx.fillRect(g.x - 1 + k, g.y - 2, 1, 2); }
        for (const b of arena.bars || []) { const dx = Math.cos(b.a) * b.len, dy = Math.sin(b.a) * b.len; for (let o = -2; o <= 2; o++) { const nx = -Math.sin(b.a) * o, ny = Math.cos(b.a) * o; api.line(ctx, Math.round(b.x - dx + nx), Math.round(b.y - dy + ny), Math.round(b.x + dx + nx), Math.round(b.y + dy + ny), Math.abs(o) === 2 ? '#101030' : o ? arena.col : '#ffffff'); } api.disc(ctx, b.x, b.y, 4, '#ffd23b'); }
        for (const r of rocks) {
          const img = rockImg(r);
          ctx.save(); ctx.translate(Math.round(r.x), Math.round(r.y)); ctx.rotate(r.rot); ctx.drawImage(img, -(img.width >> 1), -(img.height >> 1)); ctx.restore();
        }
        for (const c of caps) if (c.t > 2.5 || Math.floor(clock * 8) % 2) { const col = c.k === 'T' ? '#ff6ba8' : '#3bc8ff'; api.disc(ctx, c.x, c.y, 7, '#ffffff'); api.disc(ctx, c.x, c.y, 5, col); api.text(ctx, c.k, c.x, c.y - 3, '#000000', 7, 'center'); }
        if (ship.alive && shield) { ctx.fillStyle = '#3bc8ff'; for (let i = 0; i < 30; i++) { const a = i / 30 * Math.PI * 2 + clock * 2; ctx.fillRect(Math.round(ship.x + Math.cos(a) * 11), Math.round(ship.y + Math.sin(a) * 11), 1, 1); } }
        if (ship.alive && !(ship.inv > 0 && Math.floor(clock * 10) % 2)) {
          ctx.save(); ctx.translate(Math.round(ship.x), Math.round(ship.y)); ctx.rotate(ship.a);
          ctx.drawImage(shipImg, -7, -6);
          if (ship.thr && Math.floor(clock * 20) % 2) { ctx.fillStyle = '#ff8a1f'; ctx.fillRect(-11, -3, 4, 2); ctx.fillRect(-11, 1, 4, 2); ctx.fillStyle = '#ffe04a'; ctx.fillRect(-8, -3, 2, 2); ctx.fillRect(-8, 1, 2, 2); }
          ctx.restore();
        }
        if (ufo) {
          const img = probe[Math.floor(clock * 8) % 2], k = ufo.small ? 0.7 : 1.2;
          ctx.drawImage(img, Math.round(ufo.x - img.width * k / 2), Math.round(ufo.y - img.height * k / 2), Math.round(img.width * k), Math.round(img.height * k));
        }
        ctx.fillStyle = '#fff'; for (const s of shots) ctx.fillRect(s.x - 1, s.y - 1, 2, 2);
        ctx.fillStyle = '#ff6b3b'; for (const s of ushots) ctx.fillRect(s.x - 1, s.y - 1, 2, 2);
        for (const b of bits) { ctx.fillStyle = b.c; ctx.fillRect(b.x, b.y, 1, 1); }
        // solid energy walls
        for (const [x, y, w, h] of arena.blocks) api.box(ctx, Math.round(x), Math.round(y), w, h, arena.col, '#ffffff', '#101030', '#000000');
        const l = Math.round(B.l), t = Math.round(B.t), rw = Math.round(B.r), bh = Math.round(B.b);
        [[l, t, 3, bh - t], [rw - 3, t, 3, bh - t], [l, t, rw - l, 3], [l, bh - 3, rw - l, 3]].forEach(([x, y, w, h], i) => {
          ctx.fillStyle = zaps[i] > 0 ? '#ffffff' : arena.col; ctx.fillRect(x, y, w, h);
          ctx.fillStyle = zaps[i] > 0 ? '#3bc8ff' : '#9ab8ff'; const along = w > h ? w : h;
          for (let d = Math.floor(clock * 20) % 12; d < along; d += 12) ctx.fillRect(w > h ? x + d : x + 1, w > h ? y + 1 : y + d, w > h ? 4 : 1, w > h ? 1 : 4);
        });
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, 15);
        api.text(ctx, api.pad(score, 5), 6, 4, '#fff', 10);
        api.text(ctx, api.pad(Math.max(best, score), 5), W / 2, 4, '#ffd23b', 8, 'center');
        for (let i = 0; i < lives - (ship.alive ? 1 : 0); i++) { ctx.save(); ctx.translate(12 + i * 14, 24); ctx.rotate(-Math.PI / 2); ctx.drawImage(shipImg, -7, -6); ctx.restore(); }
        api.text(ctx, 'WAVE ' + wave, W - 6, 4, '#3bc8ff', 8, 'right');
        if (waveT < 2.4) { api.text(ctx, 'WAVE ' + wave, W / 2, H / 2 - 40, '#3bc8ff', 12, 'center'); if (arena.note) { ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(14, H / 2 - 24, W - 28, 12); api.text(ctx, arena.note, W / 2, H / 2 - 22, '#ffd23b', 8, 'center'); } }
        if (arena.len && arena.t < arena.len) api.text(ctx, 'NOCH ' + Math.ceil(arena.len - arena.t), W / 2, 24, '#ffd23b', 8, 'center');
        if (arena.gems) api.text(ctx, 'KRISTALLE ' + arena.gems.filter(g => g.got).length + '/' + arena.gems.length, W / 2, 24, '#8affff', 8, 'center');
      },
    };
  },
});
