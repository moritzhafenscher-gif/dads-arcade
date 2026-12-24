/* ROCK BLASTER — spin, thrust and blast drifting space rocks into smaller and smaller pieces. */
Arcade.register({
  id: 'rocks', title: 'Rock Blaster', w: 224, h: 256,
  controls: { pad: 'three', a: 'FIRE', b: 'WARP', hint: '◀▶ turn   ▲ thrust   WARP = escape' },
  help: 'Turn with ◀ ▶ and push ▲ to fly. Big rocks split into smaller, faster rocks. The edges are walls: you bounce off them. Watch for flying saucers! WARP jumps you to a random spot (risky).',
  previewFrames: 30,
  create(api) {
    const W = 224, H = 256, TAU = Math.PI * 2;
    let score = 0, lives = 3, wave = 0, best = api.best, clock = 0, nextLife = 10000;
    let ship, shots, rocks, ufo, ufoT, ushots, bits, waveT, beatT = 0, beatHi = false;
    const TOP = 16; // the score bar is the upper wall
    let zaps = [0, 0, 0, 0]; // left, right, top, bottom: how brightly each wall flashes
    // keep a thing inside the field: it bounces off the walls (keep = how much speed survives)
    const wall = (o, m, keep = 1) => {
      const hit = (i) => { if (keep < 1 && Math.hypot(o.vx, o.vy) > 12) { zaps[i] = 0.35; api.sfx.bounce(160); } }; // keep < 1: that is your ship
      if (o.x < m) { o.x = m; hit(0); o.vx = Math.abs(o.vx) * keep; } if (o.x > W - m) { o.x = W - m; hit(1); o.vx = -Math.abs(o.vx) * keep; }
      if (o.y < TOP + m) { o.y = TOP + m; hit(2); o.vy = Math.abs(o.vy) * keep; } if (o.y > H - m) { o.y = H - m; hit(3); o.vy = -Math.abs(o.vy) * keep; }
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
    let arena = ARENAS[0], off = 0;
    const solid = (x, y, m) => arena.blocks.some(([bx, by, bw, bh]) => x > bx - m && x < bx + bw + m && y > by - m && y < by + bh + m);
    const bump = (o, m, keep = 1) => { // push out of a block on the nearest side
      for (const [bx, by, bw, bh] of arena.blocks) {
        const l = o.x - (bx - m), r = bx + bw + m - o.x, u = o.y - (by - m), d = by + bh + m - o.y;
        if (l <= 0 || r <= 0 || u <= 0 || d <= 0) continue;
        const k = Math.min(l, r, u, d);
        if (k === l) { o.x = bx - m; o.vx = -Math.abs(o.vx) * keep; } else if (k === r) { o.x = bx + bw + m; o.vx = Math.abs(o.vx) * keep; }
        else if (k === u) { o.y = by - m; o.vy = -Math.abs(o.vy) * keep; } else { o.y = by + bh + m; o.vy = Math.abs(o.vy) * keep; }
      }
    };
    const inside = (o) => o.x > 0 && o.x < W && o.y > TOP && o.y < H;
    const SIZES = { 3: { r: 15, pts: 20, v: 22 }, 2: { r: 8, pts: 50, v: 38 }, 1: { r: 4, pts: 100, v: 58 } };

    function makeRock(size, x, y) {
      const n = 10, pts = [];
      for (let i = 0; i < n; i++) pts.push(0.7 + Math.random() * 0.35);
      const a = Math.random() * TAU, v = SIZES[size].v * api.rnd(0.7, 1.3) * (1 + wave * 0.05);
      return { size, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: 0, vr: api.rnd(-1, 1), pts };
    }
    function newWave() {
      wave++; rocks = []; arena = ARENAS[(wave - 1 + off) % ARENAS.length];
      if (ship.alive) { ship.x = W / 2; ship.y = H / 2; ship.vx = ship.vy = 0; }
      const n = Math.min(11, 3 + wave);
      for (let i = 0; i < n; i++) {
        let x, y; let tries = 0; do { x = api.rnd(15, W - 15); y = api.rnd(TOP + 15, H - 15); } while (++tries < 200 && (Math.hypot(x - W / 2, y - H / 2) < 70 || Math.hypot(x - ship.x, y - ship.y) < 70 || solid(x, y, 16)));
        rocks.push(makeRock(3, x, y));
      }
      waveT = 0; ship.inv = Math.max(ship.inv, 1.5);
    }
    function resetShip() { ship = { x: W / 2, y: H / 2, vx: 0, vy: 0, a: -Math.PI / 2, alive: true, inv: 2.5, cool: 0, thr: false, respawn: 0 }; }
    shots = []; bits = []; ushots = []; ufo = null; ufoT = 12;
    resetShip(); newWave();
    function addScore(n) { score += n; if (score >= nextLife) { nextLife += 10000; lives++; api.sfx.life(); } }
    function burst(x, y, n, c) { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = api.rnd(20, 80); bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: api.rnd(0.4, 0.9), c }); } }
    let caps = [], tripleT = 0, shield = false;
    function take(k) { api.sfx.power(); if (k === 'T') { tripleT = 12; api.fx.shout('DREIFACH!', '#ff6ba8'); } else { shield = true; api.fx.shout('SCHUTZSCHILD!', '#3bc8ff'); } }
    function split(r, i) {
      api.fx.hit(r.x, r.y, ['#c8b8e8', '#ffffff'], { big: r.size > 2 });
      if (caps.length < 1 && Math.random() < 0.09) caps.push({ x: r.x, y: r.y, t: 9, k: Math.random() < 0.6 ? 'T' : 'S' });
      rocks.splice(i, 1); addScore(SIZES[r.size].pts); burst(r.x, r.y, 6 + r.size * 2, '#ccc');
      api.sfx.rock(r.size);
      if (r.size > 1) { rocks.push(makeRock(r.size - 1, r.x, r.y)); rocks.push(makeRock(r.size - 1, r.x, r.y)); }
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
      get theme() { return (wave - 1 + off) % ARENAS.length; },
      start(n) { off = n - 1; wave--; newWave(); },
      get dbg() { return { ship, rocks }; },
      update(dt) {
        clock += dt; waveT += dt;
        const I = api.input;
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
          if (I.pressed.b) { do { ship.x = api.rnd(14, W - 14); ship.y = api.rnd(TOP + 14, H - 14); } while (solid(ship.x, ship.y, 9)); ship.vx = ship.vy = 0; api.sfx.warp(); burst(ship.x, ship.y, 8, '#3bc8ff'); }
        } else {
          ship.respawn -= dt;
          if (ship.respawn <= 0) {
            if (lives <= 0) { api.over(score); return; }
            if (!rocks.some(r => near(r, { x: W / 2, y: H / 2 }, 40))) resetShip();
          }
        }
        if (tripleT > 0) tripleT -= dt;
        zaps = zaps.map(z => Math.max(0, z - dt));
        for (const c of caps) { c.t -= dt; if (ship.alive && near(ship, c, 12)) { c.t = 0; take(c.k); } }
        caps = caps.filter(c => c.t > 0);
        for (const s of shots) { s.x += s.vx * dt; s.y += s.vy * dt; s.t -= dt; if (!inside(s) || solid(s.x, s.y, 1)) s.t = 0; }
        shots = shots.filter(s => s.t > 0);
        for (const r of rocks) { r.x += r.vx * dt; r.y += r.vy * dt; r.rot += r.vr * dt; wall(r, SIZES[r.size].r); bump(r, SIZES[r.size].r * 0.8); }
        for (let i = rocks.length - 1; i >= 0; i--) {
          const r = rocks[i], rad = SIZES[r.size].r;
          const s = shots.find(s => s.t > 0 && near(s, r, rad + 1));
          if (s) { s.t = 0; split(r, i); continue; }
          if (ship.alive && near(ship, r, rad + 4)) { if (ship.inv <= 0) { killShip(); split(r, i); } }
        }
        // saucer
        ufoT -= dt;
        if (!ufo && ufoT <= 0) {
          const small = score > 8000 ? Math.random() < 0.6 : Math.random() < 0.2, dir = Math.random() < 0.5 ? 1 : -1;
          ufo = { x: dir > 0 ? 14 : W - 14, y: api.rnd(40, H - 30), vx: dir * (small ? 55 : 40), vy: 0, small, fire: 1, turn: 1, life: 9 };
          api.fx.ring(ufo.x, ufo.y, '#3bdc6b', 26);
          ufoT = api.rnd(10, 18);
        }
        if (ufo) {
          ufo.x += ufo.vx * dt; ufo.turn -= dt;
          if (ufo.turn <= 0) { ufo.turn = api.rnd(0.8, 1.6); ufo.vy = api.pick([-30, 0, 30]); }
          ufo.y += ufo.vy * dt; wall(ufo, 14); bump(ufo, 8); ufo.life -= dt;
          if (Math.floor(clock * 8) % 2) api.sfx.tone(ufo.small ? 1400 : 900, 0.04, 'triangle', 0.025);
          ufo.fire -= dt;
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
        if (!rocks.length && !ufo) { if (waveT > 0.1) { newWave(); api.sfx.win(); } }
      },
      draw(ctx) {
        ctx.fillStyle = '#05041a'; ctx.fillRect(0, 0, W, H);
        for (let i = 0; i < 60; i++) { ctx.fillStyle = i % 7 ? (i % 3 ? '#2a2a5a' : '#4a4a8a') : '#ffffff'; ctx.fillRect((i * 97) % W, (i * 61) % H, 1, 1); }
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
        for (const [x, y, w, h] of arena.blocks) api.box(ctx, x, y, w, h, arena.col, '#ffffff', '#101030', '#000000');
        [[0, TOP, 3, H - TOP], [W - 3, TOP, 3, H - TOP], [0, TOP, W, 3], [0, H - 3, W, 3]].forEach(([x, y, w, h], i) => {
          ctx.fillStyle = zaps[i] > 0 ? '#ffffff' : arena.col; ctx.fillRect(x, y, w, h);
          ctx.fillStyle = zaps[i] > 0 ? '#3bc8ff' : '#9ab8ff'; const along = w > h ? w : h;
          for (let d = Math.floor(clock * 20) % 12; d < along; d += 12) ctx.fillRect(w > h ? x + d : x + 1, w > h ? y + 1 : y + d, w > h ? 4 : 1, w > h ? 1 : 4);
        });
        ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(0, 0, W, 15);
        api.text(ctx, api.pad(score, 5), 6, 4, '#fff', 10);
        api.text(ctx, api.pad(Math.max(best, score), 5), W / 2, 4, '#ffd23b', 8, 'center');
        for (let i = 0; i < lives - (ship.alive ? 1 : 0); i++) { ctx.save(); ctx.translate(12 + i * 14, 24); ctx.rotate(-Math.PI / 2); ctx.drawImage(shipImg, -7, -6); ctx.restore(); }
        api.text(ctx, 'WAVE ' + wave, W - 6, 4, '#3bc8ff', 8, 'right');
        if (waveT < 1.8) api.text(ctx, 'WAVE ' + wave, W / 2, H / 2 - 30, '#3bc8ff', 12, 'center');
      },
    };
  },
});
