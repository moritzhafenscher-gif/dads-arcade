/* NIGHT SIEGE — bats, ghosts and pumpkins creep down on the farm. Hide behind the hay bales and drive them off. */
Arcade.register({
  id: 'siege', title: 'Night Siege', w: 224, h: 248,
  controls: { pad: 'horiz', a: 'FIRE', hint: 'Move left/right and FIRE' },
  help: 'Shoot every creature before it gets down to you, or the game is over. They march faster as their numbers drop. Hay bales protect you but wear away. Hit the flying witch for a big bonus!',
  previewFrames: 120,
  create(api) {
    const W = 224, H = 248, PY = 222, GROUND = 234;
    // ---------------- pixel art (all original) ----------------
    const S2 = (a, b, pal) => [api.sprite(a, pal), api.sprite(b, pal)];
    const KIND = [
      { pts: 30, f: S2(['O.........O', 'vO..O.O..Ov', 'vvOvvvvvOvv', 'vvvvyvyvvvv', 'vOvvvvvvvOv', 'O..vwvwv..O', '....v.v....'], ['...........', '....O.O....', '.OOvvvvvOO.', 'OvvvyvyvvvO', 'vvvvvvvvvvv', 'vv.vwvwv.vv', 'v...v.v...v'], { O: '#c8a0ff', v: '#7a3ad8', y: '#ffe04a', w: '#ffffff' }) },
      { pts: 20, f: S2(['...wwwww...', '..wwwwwww..', '.wwkkwkkww.', '.wwkkwkkww.', '.wwwwkwwww.', '.wwwwwwwww.', '.w.ww.ww.w.'], ['...wwwww...', '..wwwwwww..', '.wwkkwkkww.', '.wwwwwwwww.', 'wwwwkkkwwww', '.wwwwwwwww.', 'ww..w.w..ww'], { w: '#e8f4ff', k: '#1a2a5a' }) },
      { pts: 10, f: S2(['.....gg....', '..ooogooo..', '.oyyoooyyo.', 'oooyoooyooo', 'oyooooooyoo', '.ooyyyyyoo.', '..ooooooo..'], ['....gg.....', '..ooogooo..', '.ooooooooo.', 'ooyyoooyyoo', 'ooooooooooo', '.oyoyoyoyo.', '..ooooooo..'], { o: '#ff8a1f', y: '#ffe04a', g: '#3ab84a' }) },
    ];
    const cannon = api.sprite(['......s......', '.....sss.....', '.ll...w...ll.', '..llllwllll..', '....bbbbb....', '.kkbbbbbbbkk.', '.kk.......kk.'], { s: '#e8f4ff', w: '#c88a40', l: '#ffb03a', b: '#8a5222', k: '#c0c0d0' });
    const witch = [['......kk.........', '.....kkkk........', '...kkkkkkkk......', '......gggg.......', '.....pppppp......', 'yy..ppppppppg....', 'yyybbbbbbbbbbbbbb', 'yy.....pp.pp.....'], ['......kk.........', '.....kkkk........', '...kkkkkkkk......', '......gggg.......', 'pp...pppppp......', '.yy.ppppppppg....', 'yyybbbbbbbbbbbbbb', '.yy....pp.pp.....']]
      .map(r => api.sprite(r, { k: '#8a4ad8', g: '#7ae06a', p: '#c83a8a', b: '#c88a40', y: '#ffd23b' }));
    const bg = api.canvas(W, H, g => {
      g.fillStyle = '#070a1c'; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) { g.fillStyle = i % 5 ? '#3a4278' : '#c8d0ff'; g.fillRect((i * 89) % W, 24 + (i * 53) % 160, 1, 1); }
      for (let x = 0; x < W; x++) { const y = 212 - Math.round(Math.sin(x / 31) * 7 + Math.sin(x / 11) * 2); g.fillStyle = '#0e1a20'; g.fillRect(x, y, 1, GROUND - y); }
      g.fillStyle = '#3a2410'; g.fillRect(0, GROUND, W, H - GROUND); g.fillStyle = '#5ab83a'; g.fillRect(0, GROUND, W, 1);
    });
    const D = api.diff, pace = D ? D.pace : 1, angry = D ? [0, 2, 6][D.tier] : 0; // angry: extra bomb pressure
    let score = 0, lives = D ? D.lives : 3, wave = 0, best = api.best, clock = 0, extraGiven = false, pierceT = 0;
    let aliens, dir, stepT, frame, beat, shot, bombs, ship, shipT, bunkers, pl, booms, state, stT;

    function makeBunkers() {
      bunkers = [0, 1, 2].map(i => { // round hay bales
        const bw = 26, bh = 14, px = new Uint8Array(bw * bh);
        for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) px[y * bw + x] = Math.hypot((x - 12.5) / 13, (y - 13) / 14) <= 1 ? 1 : 0;
        return { x: 30 + i * 69, y: 192, w: bw, h: bh, px };
      });
    }
    // five ways the night army lines up
    const FORMS = [
      ['###', '######', '#########', '##########', '#########'],
      ['#########', '#########', '#########', '#########'],
      ['####..####', '####..####', '####..####', '####..####', '####..####'],
      ['##', '#####', '########', '##########', '########', '#####'],
      ['#.#.#.#.#.', '.#.#.#.#.#', '#.#.#.#.#.', '.#.#.#.#.#', '##########', '##########'],
      ['##########', '.########.', '..######..', '...####...', '....##....', '..######..'],
      ['##.##.##.#', '##.##.##.#', '##.##.##.#', '##.##.##.#', '##.##.##.#'],
      ['....##....', '..######..', '##########', '..######..', '....##....', '##########'],
      ['###....###', '####..####', '.########.', '..######..', '.########.', '####..####'],
      ['##########', '#........#', '#.######.#', '#.######.#', '#........#', '##########'],
    ];
    // eight waves of a different kind. init() places the creatures, move() leads them.
    const make = (x, y, kind, o) => { const a = Object.assign({ x, y, kind, alive: true }, o); aliens.push(a); return a; };
    const tooLow = () => { if (aliens.some(a => a.alive && a.y + 7 >= PY - 2)) { lives = 1; pl.safe = 0; hitPlayer(); } };
    const touch = (a, w, h) => { if (pl.alive && a.x + w > pl.x - 5 && a.x < pl.x + 5 && a.y + h > PY + 1 && a.y < PY + 7) hitPlayer(); };
    const SPECIALS = [
      { name: 'THE PINCER', note: 'VON BEIDEN SEITEN!',
        init() { for (let r = 0; r < 5; r++) for (let c = 0; c < 4; c++) { make(6 + c * 15, 46 + r * 13, r < 1 ? 0 : r < 3 ? 1 : 2, { side: 1 }); make(W - 17 - c * 15, 46 + r * 13, r < 1 ? 0 : r < 3 ? 1 : 2, { side: -1 }); } st.t = 0; st.out = 1; },
        move(dt, live) {
          if ((st.t -= dt) > 0) return; st.t = Math.max(0.07, 0.42 * live.length / 40); frame ^= 1; api.sfx.tone([147, 196, 165, 220][beat = (beat + 1) % 4], 0.06, 'triangle', 0.09);
          const l = live.filter(a => a.side > 0), r = live.filter(a => a.side < 0);
          const meet = l.length && r.length && Math.min(...r.map(a => a.x)) - Math.max(...l.map(a => a.x + 11)) < 6;
          const edge = live.some(a => (a.side * st.out < 0) && (a.x < 6 || a.x > W - 17));
          if ((st.out > 0 && (meet || live.some(a => (a.side > 0 && a.x > W - 17) || (a.side < 0 && a.x < 6)))) || (st.out < 0 && edge)) { st.out = -st.out; for (const a of live) a.y += 9; }
          else for (const a of live) a.x += a.side * st.out * 3;
          for (const a of live) bunkerHit(a.x + 5, a.y + 6, 4);
          tooLow();
        } },
      { name: 'GHOST CAROUSEL', note: 'ALLES KREIST!',
        init() { for (const [n, R, v, k] of [[20, 76, 0.5, 1], [13, 48, -0.8, 0], [6, 20, 1.3, 2]]) for (let i = 0; i < n; i++) make(0, 0, k, { R, v, ph: i / n * Math.PI * 2 }); st.cy = 100; st.t = 0; this.move(0, aliens); },
        move(dt, live) { st.t += dt; st.cy += dt * 1.1; for (const a of live) { const g = a.ph + st.t * a.v; a.x = W / 2 - 5 + Math.cos(g) * a.R; a.y = st.cy + Math.sin(g) * a.R * 0.66; } frame = Math.floor(clock * 3) % 2; tooLow(); } },
      { name: 'THE NIGHT WORM', note: 'EINE LANGE SCHLANGE!',
        init() { for (let i = 0; i < 34; i++) make(-30, 44, i === 0 ? 0 : i % 4 === 0 ? 2 : 1, { i }); st.s = 60; },
        move(dt, live) {
          st.s += dt * (17 + (34 - live.length) * 0.9); frame = Math.floor(clock * 4) % 2;
          for (const a of live) { const s = st.s - a.i * 12, row = Math.max(0, Math.floor(s / 196)), x = s < 0 ? s : s % 196; a.x = row % 2 ? 204 - x : 8 + x; const turn = s > 0 ? Math.max(0, 14 - (s % 196)) / 14 : 0; a.y = 44 + row * 13 - (row ? turn * 13 : 0); }
          tooLow();
        } },
      { name: 'DIVE BOMBERS', note: 'SIE STUERZEN HERAB!',
        init() { for (let r = 0; r < 3; r++) for (let c = 0; c < 9; c++) make(0, 0, r, { hx: 40 + c * 16, hy: 46 + r * 14, dive: 0 }); st.t = 0; st.next = 3.2; this.move(0, aliens); },
        move(dt, live) {
          st.t += dt; st.next -= dt; frame = Math.floor(clock * 5) % 2;
          if (st.next <= 0) { const calm = live.filter(a => !a.dive); if (calm.length) { const a = api.pick(calm); a.dive = 1; a.tx = pl.x - 5; api.sfx.whistle(); } st.next = Math.max(0.5, 0.5 + live.length * 0.055); }
          for (const a of live) {
            const hx = a.hx + Math.sin(st.t * 1.2) * 28;
            if (!a.dive) { a.x = hx; a.y = a.hy; continue; }
            a.y += (70 + wave * 4) * dt; a.x = api.clamp(a.x + api.clamp((a.tx - a.x) * 1.5, -60, 60) * dt + Math.sin(a.y / 14) * 40 * dt, 2, W - 13);
            touch(a, 11, 7);
            if (a.y > GROUND) { a.y = 24; a.dive = 0; }
          }
        } },
      { name: 'THE PUMPKIN KING', note: 'DER KUERBISKOENIG!', nobombs: true,
        init() { st.king = make(90, 40, 2, { w: 44, h: 28, hp: 30, max: 30, pts: 800, big: 4 }); st.t = 0; st.drop = 2; st.bat = 4; },
        move(dt, live) {
          const k = st.king; st.t += dt; frame = Math.floor(clock * 3) % 2;
          if (!k.alive) { for (const a of live) a.alive = false; return; }
          k.x = W / 2 - 22 + Math.sin(st.t * 0.7) * 84; k.y = 48 + Math.min(34, st.t * 2) + Math.sin(st.t * 2.1) * 8;
          if ((st.drop -= dt) <= 0) { st.drop = k.hp > 12 ? 1.6 : 1.1; for (const vx of [-38, 0, 38]) bombs.push({ x: k.x + 22, y: k.y + 26, v: 85, vx, zig: true }); api.sfx.thud(); }
          if ((st.bat -= dt) <= 0 && live.length < 6) { st.bat = 3.2; make(k.x + 17, k.y + 20, 0, { vx: api.rnd(-30, 30) }); api.sfx.whistle(); }
          for (const a of live) if (a !== k) { a.y += 32 * dt; a.x = api.clamp(a.x + Math.sign(pl.x - 5 - a.x) * 26 * dt, 2, W - 13); touch(a, 11, 7); if (a.y > GROUND) a.alive = false; }
        } },
      { name: 'GHOST HOUR', note: 'UNSICHTBAR = UNVERWUNDBAR!',
        init() { for (let r = 0; r < 4; r++) for (let c = 0; c < 9; c++) make(36 + c * 17, 48 + r * 14, 1, { ph: (c + r * 2) * 0.7 }); st.t = 0; st.step = 0; dir = 1; },
        move(dt, live) {
          st.t += dt; for (const a of live) a.ghost = Math.sin(st.t * 1.3 + a.ph) > 0.35;
          if ((st.step -= dt) > 0) return; st.step = Math.max(0.09, 0.7 * live.length / 36); frame ^= 1; api.sfx.tone([110, 131, 117, 147][beat = (beat + 1) % 4], 0.1, 'sine', 0.08);
          if ((dir > 0 && Math.max(...live.map(a => a.x)) + 14 > W - 4) || (dir < 0 && Math.min(...live.map(a => a.x)) - 3 < 4)) { dir = -dir; for (const a of live) a.y += 7; } else for (const a of live) a.x += dir * 3;
          for (const a of live) bunkerHit(a.x + 5, a.y + 6, 4);
          tooLow();
        } },
      { name: 'BOUNCING PUMPKINS', note: 'GROSSE TEILEN SICH!', nobombs: true, nobales: true,
        init() { for (const [x, d] of [[20, 1], [100, -1], [180, 1]]) this.pumpkin(x, 70 + Math.random() * 20, 3, d); },
        pumpkin(x, y, size, d) { make(x, y, 2, { size, w: 11 * size - (size > 1 ? 4 : 0), h: 7 * size - (size > 1 ? 2 : 0), big: size === 1 ? 0 : size, vx: d * (22 + (3 - size) * 10), vy: -20, pts: 40 - size * 10 }); },
        move(dt, live) {
          frame = Math.floor(clock * 4) % 2;
          for (const a of live) {
            a.vy += 90 * dt; a.x += a.vx * dt; a.y += a.vy * dt;
            if (a.x < 2) { a.x = 2; a.vx = Math.abs(a.vx); } if (a.x + a.w > W - 2) { a.x = W - 2 - a.w; a.vx = -Math.abs(a.vx); }
            if (a.y + a.h >= GROUND && a.vy > 0) { a.y = GROUND - a.h; a.vy = -[0, 112, 140, 164][a.size]; api.sfx.bounce(140 + 60 * (4 - a.size)); }
            touch(a, a.w, a.h);
          }
        },
        onKill(a) { if (a.size > 1) for (const d of [-1, 1]) this.pumpkin(api.clamp(a.x + a.w / 2 + d * 8 - 6, 2, W - 24), a.y, a.size - 1, d); } },
      { name: 'NIGHT RAIN', note: 'LASS KEINEN DURCH!', nobombs: true, nobales: true,
        init() { st.left = 30; st.t = 0.5; },
        pending: () => st.left > 0,
        move(dt, live) {
          frame = Math.floor(clock * 5) % 2;
          if ((st.t -= dt) <= 0 && st.left > 0) { st.left--; st.t = Math.max(0.55, 0.9 - (30 - st.left) * 0.012); make(api.rnd(6, W - 18), 24, api.irnd(0, 2), { v: api.rnd(26, 40) + (30 - st.left) * 0.6, ph: Math.random() * 6 }); }
          for (const a of live) { a.y += a.v * dt; a.x = api.clamp(a.x + Math.sin(a.y / 18 + a.ph) * 22 * dt, 2, W - 13); touch(a, 11, 7); if (a.y + 7 >= GROUND && a.alive) { a.alive = false; booms.push({ x: a.x + 5, y: GROUND - 3, t: 0 }); pl.safe = 0; hitPlayer(); if (state === 'dead') break; } }
        } },
    ];
    // classic and new waves take turns; "tune" keeps every formation's own music
    const LIST = [];
    FORMS.forEach((rows, i) => { LIST.push({ rows, tune: i }); if (SPECIALS[i]) LIST.push(Object.assign(SPECIALS[i], { tune: FORMS.length + i })); });
    let stage = LIST[0], st = {};
    let off = 0;
    function newWave() {
      wave++; aliens = [];
      const top = 46 + Math.min(5, wave - 1) * 8;
      stage = LIST[(wave - 1 + off) % LIST.length]; st = {};
      dir = 1; stepT = 0; frame = 0; beat = 0; shot = null; bombs = []; ship = null; shipT = 18;
      if (stage.init) stage.init();
      else stage.rows.forEach((line, r) => [...line].forEach((ch, c) => {
        if (ch === '#') aliens.push({ x: Math.round(W / 2 - line.length * 8.5 + c * 17 + 3), y: top + r * (stage.rows.length > 5 ? 12 : 14), kind: r < 1 ? 0 : r < 3 ? 1 : 2, alive: true });
      }));
      if (stage.nobales) bunkers = [];
      else if (!bunkers || !bunkers.length || stage.init || wave === 1 || wave % 3 === 1) makeBunkers();
    }
    pl = { x: W / 2, alive: true, safe: 0 }; booms = []; state = 'play'; bombs = [];
    newWave();
    const alive = () => aliens.filter(a => a.alive);
    function addScore(n) { score += n; if (!extraGiven && score >= 1500) { extraGiven = true; lives++; api.sfx.life(); } }
    function bunkerHit(x, y, r) {
      for (const b of bunkers) {
        const lx = Math.floor(x - b.x), ly = Math.floor(y - b.y);
        if (lx < -r || ly < -r || lx >= b.w + r || ly >= b.h + r) continue;
        if (lx >= 0 && ly >= 0 && lx < b.w && ly < b.h && b.px[ly * b.w + lx]) {
          for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
            const xx = lx + dx, yy = ly + dy;
            if (xx >= 0 && yy >= 0 && xx < b.w && yy < b.h && dx * dx + dy * dy <= r * r + 1 && Math.random() < 0.8) b.px[yy * b.w + xx] = 0;
          }
          return true;
        }
      }
      return false;
    }
    function hitPlayer() {
      if (!pl.alive || pl.safe > 0) return; pl.alive = false; lives--; state = 'dead'; stT = 2; bombs = []; booms.push({ x: pl.x, y: PY, t: 0, big: true }); api.sfx.boom(); api.sfx.die(); api.vibrate(250);
    }

    return {
      get score() { return score; },
      get theme() { return stage.tune; },
      start(n) { off = n - 1; wave--; newWave(); },
      get dbg() { return { aliens, pl, state, stage, st, bombs, goto(k) { wave = k - 1; newWave(); state = 'play'; } }; },
      update(dt) {
        clock += dt;
        if (pierceT > 0) pierceT -= dt;
        for (const b of booms) b.t += dt; booms = booms.filter(b => b.t < 0.5);
        if (state === 'dead') { stT -= dt; if (stT <= 0) { if (lives <= 0) { api.over(score); return; } pl = { x: W / 2, alive: true, safe: 1.6 }; state = 'play'; } return; }
        if (state === 'clear') { stT -= dt; if (stT <= 0) { if (D) { api.clear(); return; } newWave(); state = 'play'; } return; }
        const I = api.input, live = alive();
        if (pl.safe > 0) pl.safe -= dt;
        pl.x = api.clamp(pl.x + ((I.held.right ? 1 : 0) - (I.held.left ? 1 : 0)) * 80 * dt, 10, W - 10);
        if (!shot && I.held.a) { shot = { x: pl.x, y: PY - 6 }; api.sfx.shoot(); }
        // march: fewer aliens = faster steps
        if (stage.move) { stage.move(dt * pace, live); if (state !== 'play') return; }
        else stepT -= dt * pace;
        if (!stage.move && stepT <= 0 && live.length) {
          stepT = Math.max(0.055, 0.75 * live.length / 37 - wave * 0.01); // the last one stays slower than the cannon
          const minX = Math.min(...live.map(a => a.x)), maxX = Math.max(...live.map(a => a.x));
          if ((dir > 0 && maxX + 11 + 3 > W - 4) || (dir < 0 && minX - 3 < 4)) { dir = -dir; for (const a of live) a.y += 7; }
          else for (const a of live) a.x += dir * 3;
          frame ^= 1; beat = (beat + 1) % 4; api.sfx.tone([147, 196, 165, 220][beat], 0.06, 'triangle', 0.09);
          for (const a of live) { bunkerHit(a.x + 5, a.y + 6, 4); bunkerHit(a.x + 1, a.y + 6, 4); bunkerHit(a.x + 9, a.y + 6, 4); }
          if (live.some(a => a.y + 7 >= PY - 2)) { lives = 1; pl.alive = true; hitPlayer(); return; }
        }
        // alien bombs
        if (!stage.nobombs && live.length && bombs.length < Math.min(4, 1 + Math.floor(wave / 2) + 1) + (angry > 4 ? 3 : 0) && Math.random() < dt * pace * (1.2 + (wave + angry) * 0.25)) {
          const cols = {}; for (const a of live) if (!cols[a.x] || cols[a.x].y < a.y) cols[a.x] = a;
          const bottoms = Object.values(cols);
          const shooter = Math.random() < 0.4 ? bottoms.reduce((m, a) => (Math.abs(a.x + 5 - pl.x) < Math.abs(m.x + 5 - pl.x) ? a : m)) : api.pick(bottoms);
          bombs.push({ x: shooter.x + 5, y: shooter.y + 8, v: api.rnd(80, 110) + (wave + angry) * 5, zig: Math.random() < 0.5 });
        }
        for (const b of bombs) {
          b.y += b.v * dt * pace; b.x += (b.vx || 0) * dt * pace;
          if (bunkerHit(b.x, b.y + 3, 2)) { b.dead = true; api.sfx.thud(); continue; }
          if (pl.alive && Math.abs(b.x - pl.x) < 6 && b.y + 3 > PY && b.y < PY + 7) { b.dead = true; hitPlayer(); }
          if (b.y > GROUND) { b.dead = true; booms.push({ x: b.x, y: GROUND - 2, t: 0.25 }); }
          if (shot && Math.abs(shot.x - b.x) < 3 && Math.abs(shot.y - b.y) < 5) { b.dead = true; shot = null; booms.push({ x: b.x, y: b.y, t: 0.2 }); }
        }
        bombs = bombs.filter(b => !b.dead);
        // player shot
        if (shot) {
          shot.y -= 270 * dt;
          if (bunkerHit(shot.x, shot.y, 2)) { shot = null; api.sfx.thud(); }
        }
        if (shot) {
          for (const a of live) if (a.alive && !a.ghost && shot.x > a.x - 1 && shot.x < a.x + (a.w || 11) + 1 && shot.y > a.y - 1 && shot.y < a.y + (a.h || 7) + 1) {
            const cx = a.x + (a.w || 11) / 2, cy = a.y + (a.h || 7) / 2;
            if (a.hp > 1) { a.hp--; a.flash = 0.08; api.sfx.clang(); api.fx.burst(shot.x, shot.y, '#ffe04a', 4, 50); shot = null; break; }
            a.alive = false; addScore(a.pts || KIND[a.kind].pts); booms.push({ x: cx, y: cy, t: 0, big: a.hp === 1 }); api.fx.hit(cx, cy, ['#ffb03a', '#ffffff'], { big: a.hp === 1 }); api.sfx.small(); api.sfx.ding(520); if (stage.onKill) stage.onKill(a); if (pierceT <= 0 || stage.onKill) shot = null; break;
          }
        }
        if (shot && ship && Math.abs(shot.x - ship.x) < 9 && Math.abs(shot.y - 36) < 5) {
          const pts = api.pick([50, 100, 150, 300]); addScore(pts); booms.push({ x: ship.x, y: 36, t: 0, pts }); api.fx.hit(ship.x, 36, ['#ff3b6b', '#ffffff'], { big: true, noPop: true }); api.sfx.boom(); api.sfx.coin(); ship = null; shot = null; pierceT = 9; api.sfx.power(); api.fx.shout('DURCHSCHUSS!', '#ffd23b');
        }
        if (shot && shot.y < 24) { booms.push({ x: shot.x, y: 26, t: 0.25 }); shot = null; }
        // mystery saucer
        shipT -= dt;
        if (!ship && shipT <= 0 && live.length > 8) { const d = Math.random() < 0.5 ? 1 : -1; ship = { x: d > 0 ? -12 : W + 12, d }; shipT = api.rnd(18, 26); }
        if (ship) { ship.x += ship.d * 45 * dt; if (Math.floor(clock * 10) % 2) api.sfx.tone(Math.floor(clock * 10) % 4 ? 700 : 600, 0.05, 'sine', 0.04); if (ship.x < -16 || ship.x > W + 16) ship = null; }
        if (!alive().length && !(stage.pending && stage.pending())) { state = 'clear'; stT = 2; bombs = []; api.sfx.win(); }
      },
      draw(ctx) {
        ctx.drawImage(bg, 0, 0);
        for (const a of aliens) if (a.alive) {
          if (a.ghost) ctx.globalAlpha = 0.16;
          if (a.big) { const img = KIND[a.kind].f[a.flash > 0 ? 1 - frame : frame]; a.flash -= 1 / 60; ctx.imageSmoothingEnabled = false; ctx.drawImage(img, Math.round(a.x), Math.round(a.y), a.w, a.h); }
          else api.spr(ctx, KIND[a.kind].f[frame], a.x, a.y);
          ctx.globalAlpha = 1;
        }
        if (st.king && st.king.alive) { ctx.fillStyle = '#40101c'; ctx.fillRect(62, 16, 100, 4); ctx.fillStyle = '#ff3b6b'; ctx.fillRect(62, 16, Math.round(100 * st.king.hp / st.king.max), 4); }
        if (st.left !== undefined) api.text(ctx, 'NOCH ' + (st.left + alive().length), W / 2, 15, '#ffd23b', 8, 'center');
        if (ship) api.spr(ctx, witch[Math.floor(clock * 8) % 2], ship.x - 8, 32, ship.d < 0);
        for (const b of bunkers) for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.px[y * b.w + x]) { ctx.fillStyle = y % 4 === 3 ? '#a86a10' : (x * 3 + y) % 7 === 0 ? '#fff0a0' : '#e8b83a'; ctx.fillRect(b.x + x, b.y + y, 1, 1); }
        if (shot) { ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(shot.x) - 1, shot.y - 3, 2, 6); }
        for (const b of bombs) { ctx.fillStyle = '#ff6b3b'; const z = b.zig && Math.floor(b.y / 3) % 2 ? 1 : 0; ctx.fillRect(b.x - 1 + z, b.y, 2, 2); ctx.fillRect(b.x - z, b.y + 2, 2, 2); ctx.fillRect(b.x - 1 + z, b.y + 4, 2, 2); }
        if (pl.alive && !(pl.safe > 0 && Math.floor(clock * 12) % 2)) api.spr(ctx, cannon, pl.x - 6, PY);
        for (const b of booms) {
          if (b.t < 0) continue; const r = (b.big ? 9 : 5) * Math.min(1, b.t / 0.3 + 0.3);
          ctx.fillStyle = b.big && Math.floor(clock * 15) % 2 ? '#ffd23b' : '#fff';
          for (let i = 0; i < 8; i++) { const ang = i * Math.PI / 4; ctx.fillRect(b.x + Math.cos(ang) * r, b.y + Math.sin(ang) * r, 1.5, 1.5); }
          if (b.pts) api.text(ctx, b.pts, b.x, b.y - 4, '#ff3b3b', 8, 'center');
        }
        for (let i = 0; i < lives - (pl.alive ? 1 : 0); i++) api.spr(ctx, cannon, 22 + i * 16, GROUND + 5);
        api.text(ctx, String(lives), 8, GROUND + 3, '#fff', 8);
        api.text(ctx, 'WAVE ' + wave, W - 6, GROUND + 3, '#3bc8ff', 8, 'right');
        api.text(ctx, 'SCORE ' + api.pad(score, 5), 6, 4, '#fff', 8); api.text(ctx, 'HI ' + api.pad(Math.max(best, score), 5), W - 6, 4, '#ffd23b', 8, 'right');
        if (state === 'clear') api.text(ctx, 'WAVE ' + wave + ' DEFEATED!', W / 2, 140, '#ffd23b', 11, 'center');
        if (state === 'dead' && lives > 0) api.text(ctx, 'GET READY', W / 2, 140, '#ff3b3b', 11, 'center');
        if (stage.note && state === 'play' && stage.shownFor !== wave) { st.shown = (st.shown || 0) + 1; if (st.shown > 150) stage.shownFor = wave; ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(8, 164, W - 16, 26); api.text(ctx, stage.name, W / 2, 167, '#ff8a1f', 8, 'center'); api.text(ctx, stage.note, W / 2, 178, '#ffffff', 8, 'center'); }
      },
    };
  },
});
