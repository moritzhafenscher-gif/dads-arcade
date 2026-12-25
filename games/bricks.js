/* BRICK BREAKER — bounce the ball off your paddle and knock out the wall of bricks. */
Arcade.register({
  id: 'bricks', title: 'Brick Breaker', w: 224, h: 256,
  controls: { pad: 'slider', hint: 'Slide on the bar to move the paddle' },
  help: 'Slide your finger along the bar to move the paddle. Hitting the ball with the edge of the paddle sends it off at an angle. Higher bricks are worth more — but the ball speeds up! Catch the falling capsules: W wide paddle, M multiball, F fireball, L laser, + extra life.',
  previewFrames: 200,
  create(api) {
    const W = 224, H = 256, COLS = 14, WALL = 4, BW = (W - 2 * WALL) / COLS, BH = 7, TOP = 34, PY = 236;
    const ROWC = [['#c78aff', '#ecd8ff', '#6a32a8'], ['#ff6ba8', '#ffc0da', '#a8285a'], ['#ffb03a', '#ffe0a0', '#a86010'], ['#35d8c0', '#b0fff0', '#127a6c'], ['#5a9aff', '#c0d8ff', '#2450a8']];
    const ROWP = [9, 7, 5, 3, 1];
    // one picture per level ('#' = brick); every wall is our own design
    const WALLS = [
      ['......##......', '....######....', '..##########..', '##############', '..##########..', '....######....', '......##......'],
      ['##..##..##..##', '##############', '##############', '###..####..###', '###..####..###', '##############'],
      ['##..........##', '####......####', '######..######', '##############', '.####....####.', '..##......##..'],
      ['.###......###.', '#####....#####', '##############', '.############.', '...########...', '.....####.....', '......##......'],
      ['##############', '..............', '##.##.##.##.##', '##.##.##.##.##', '..............', '22222222222222'],
      ['......22......', '.....####.....', '....##..##....', '...##.22.##...', '....##..##....', '.....####.....', '......22......'],
      ['#.#.#.#.#.#.#.', '.#.#.#.#.#.#.#', '#.#.#.#.#.#.#.', '.#.#.#.#.#.#.#', '#.#.#.#.#.#.#.', '.#.#.#.#.#.#.#'],
      ['22..........22', '####......####', '..####..####..', '....######....', '..####..####..', '####......####', '22..........22'],
      ['.....2222.....', '...##....##...', '..#..#..#..#..', '.#...........#', '.#..#....#..#.', '..#..####..#..', '...##....##...'],
      ['22222222222222', '#............#', '#.##########.#', '#.#........#.#', '#.#.222222.#.#', '#.#........#.#', '#.##########.#'],
    ];
    // twenty more, each drawn by a little rule on the left half and mirrored (c 0..6, r 0..7)
    const RULES = [
      (c, r) => r < c + 1, (c, r) => r >= 6 - c, (c, r) => (c + r) % 3 !== 0, (c, r) => c % 2 === 0, (c, r) => r % 2 === 0 && (c > 0 || r === 0),
      (c, r) => Math.abs(c - 3) + Math.abs(r - 3) <= 3, (c, r) => c === 0 || c === 6 || r === 0 || r === 7, (c, r) => (c === r || c + r === 7 || r === 0),
      (c, r) => Math.hypot(c - 6.5, r - 3.5) < 4.6 && Math.hypot(c - 6.5, r - 3.5) > 2.1, (c, r) => ((c >> 1) + (r >> 1)) % 2 === 0,
      (c, r) => r === 1 || r === 6 || c === 3 || c === 6, (c, r) => c >= r - 1 && c <= r + 2, (c, r) => (c * c + r * 3) % 5 < 3,
      (c, r) => r < 2 || (c > 3 && r < 7), (c, r) => Math.abs((c % 4) - 1.5) + Math.abs((r % 4) - 1.5) <= 2,
      (c, r) => r === 3 || r === 4 || c === 2, (c, r) => (r + Math.round(Math.sin(c) * 2) + 8) % 3 !== 0, (c, r) => c + r > 3 && c + r < 11,
      (c, r) => (c ^ r) % 3 !== 1, (c, r) => Math.max(Math.abs(c - 6), Math.abs(r - 3)) % 2 === 0,
    ];
    RULES.forEach((rule, k) => WALLS.push(Array.from({ length: 8 }, (_, r) => {
      const half = Array.from({ length: 7 }, (_, c) => rule(c, r) ? ((c + r * 2 + k) % 11 === 0 ? '2' : '#') : '.').join('');
      return half + [...half].reverse().join('');
    })));
    // ten stages of a different kind: the bricks move, or the ball meets new things
    const CX = W / 2, brick = (x, y, r, o) => Object.assign({ x, y, r: Math.min(4, Math.max(0, r)), alive: true, hp: 1 }, o);
    const silver = { hp: 2, silver: true }, steel = () => ({ hp: 1e9, steel: true });
    // a brick that moves: at(t) gives its middle
    const mover = (at, r, o) => brick(at(0)[0] - BW / 2, at(0)[1] - BH / 2, r, Object.assign({ mv: (t) => { const [x, y] = at(t); return [x - BW / 2, y - BH / 2]; } }, o));
    const SPECIALS = [
      { name: 'SLIDING ROWS', note: 'DIE REIHEN SCHIEBEN SICH!', make(s) {
        for (let r = 0; r < 6; r++) for (let c = 0; c < 9; c++) s.add(mover(t => [CX + (c - 4) * BW + Math.sin(t * 1.1 + (r % 2 ? Math.PI : 0)) * 32, 52 + r * 12], r % 5, r === 0 ? silver : null));
      } },
      { name: 'CAROUSEL', note: 'ALLES DREHT SICH!', make(s) {
        for (const [n, R, v, row] of [[18, 66, 0.45, 0], [11, 40, -0.75, 2], [4, 14, 1.1, 4]])
          for (let i = 0; i < n; i++) s.add(mover(t => { const a = i / n * Math.PI * 2 + t * v; return [CX + Math.cos(a) * R, 112 + Math.sin(a) * R * 0.95]; }, row, n === 4 ? silver : null));
      } },
      { name: 'STONE MONSTER', note: 'DAS STEINMONSTER!', make(s) {
        ['..#......#..', '...#....#...', '..########..', '.##22##22##.', '.##22##22##.', '############', '#.########.#', '#.#......#.#', '...##..##...'].forEach((line, r) => [...line].forEach((ch, c) => {
          if (ch !== '.') s.add(mover(t => [CX + (c - 5.5) * BW + Math.sin(t * 0.8) * 16, 56 + r * 9 + Math.sin(t * 0.55) * 14], ch === '2' ? 0 : 3, ch === '2' ? silver : null));
        }));
      } },
      { name: 'AVALANCHE', note: 'DIE WAND KOMMT RUNTER!', fall: 2.2, make(s) {
        for (let r = 0; r < 16; r++) for (let c = 0; c < 14; c++) if ((c + Math.floor(r / 2)) % 7 !== 3) s.add(brick(WALL + c * BW, TOP + 1 + (r - 8) * BH, Math.floor(r / 2) % 5, r % 5 === 2 && c % 4 === 1 ? silver : null));
      } },
      { name: 'PINBALL', note: 'RUNDE PUFFER!', make(s) {
        s.bumpers = [{ x: 60, y: 108, r: 11 }, { x: 164, y: 108, r: 11 }, { x: CX, y: 138, r: 13 }, { x: 40, y: 164, r: 8 }, { x: 184, y: 164, r: 8 }, { x: CX, y: 86, r: 9 }];
        for (let r = 0; r < 4; r++) for (let c = 0; c < 14; c++) s.add(brick(WALL + c * BW, 48 + r * BH, r, r === 0 && c % 3 === 1 ? silver : null));
        for (let r = 0; r < 6; r++) for (const c of [0, 1, 12, 13]) s.add(brick(WALL + c * BW, 90 + r * BH, 4));
      } },
      { name: 'THE FORTRESS', note: 'GRAUE BALKEN HALTEN ALLES AUS', make(s) {
        for (let r = 0; r < 5; r++) for (let c = 1; c < 13; c++) s.add(brick(WALL + c * BW, 52 + r * BH, r, r === 2 && c % 2 ? silver : null));
        for (const c of [0, 1, 2, 5, 6, 7, 8, 11, 12, 13]) s.add(brick(WALL + c * BW, 126, 0, steel()));
        for (const c of [3, 4, 9, 10]) s.add(brick(WALL + c * BW, 102, 0, steel()));
      } },
      { name: 'MAGIC GATES', note: 'DIE TORE TRAGEN DEN BALL', make(s) {
        for (let r = 0; r < 6; r++) for (let c = 0; c < 14; c++) if (c !== 6 && c !== 7) s.add(brick(WALL + c * BW, 48 + r * BH, r, r === 0 ? silver : null));
        for (let c = 0; c < 14; c++) if (c < 6 || c > 7) s.add(brick(WALL + c * BW, 124, 0, steel()));
        s.portals = [[{ x: 34, y: 170 }, { x: 182, y: 108 }, '#2a7aff'], [{ x: 190, y: 170 }, { x: 42, y: 108 }, '#a84aff']];
      } },
      { name: 'PENDULUMS', note: 'SIE SCHWINGEN HIN UND HER', make(s) {
        s.ropes = [];
        [[44, 70, 0, 1], [CX, 112, 1.6, 3], [180, 70, 3.1, 0], [CX, 52, 4.4, 2]].forEach(([px, len, ph, row], k) => {
          const at = (t) => { const a = Math.sin(t * 1.3 + ph) * (k === 3 ? 0.9 : 0.55); return [px + Math.sin(a) * len, TOP + Math.cos(a) * len]; };
          s.ropes.push([px, at]);
          for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) s.add(mover(t => { const [x, y] = at(t); return [x + (c - 1) * BW, y + (r - 1) * BH]; }, row, r === 1 && c === 1 ? silver : null));
        });
      } },
      { name: 'THE SPIRAL', note: 'DIE SPIRALE', make(s) {
        for (let i = 0; i < 44; i++) { const th = 1.2 + Math.sqrt(i) * 1.75, R = 6 + th * 4.6; s.add(mover(t => { const a = th + t * 0.35; return [CX + Math.cos(a) * R, 112 + Math.sin(a) * R]; }, i % 5, i % 11 === 5 ? silver : null)); }
      } },
      { name: 'BEE SWARM', note: 'JEDER STEIN FLIEGT ALLEIN!', make(s) {
        for (let i = 0; i < 34; i++) { const a = 0.35 + (i % 7) * 0.09, b = 0.5 + (i % 5) * 0.11; s.add(mover(t => [CX + Math.sin(t * a + i * 2.4) * (40 + (i * 13) % 55), 102 + Math.cos(t * b + i * 1.7) * (14 + (i * 7) % 42)], i % 5)); }
      } },
    ];
    // walls and special stages take turns at the start; "tune" keeps every wall's own music
    const LIST = [];
    WALLS.forEach((rows, i) => { LIST.push({ rows, tune: i }); if (SPECIALS[i]) LIST.push(Object.assign(SPECIALS[i], { tune: WALLS.length + i })); });
    let stage = LIST[0], stageT = 0, fallen = 0;
    let off = 0;
    const D = api.diff, pace = D ? D.pace : 1;
    const padW = D ? [40, 30, 24 - Math.floor(D.step / 4)][D.tier] : 30, lifeCount = D ? D.lives + (D.tier === 2 ? 1 : 0) : 3, topSpeed = D ? [170, 220, 265][D.tier] : 260;
    let score = 0, balls = lifeCount, level = 0, best = api.best, clock = 0;
    let bricks, pad, ball, balls_, hits, wait, flash, drops = [], lasers = [], wideT = 0, fireT = 0, laserT = 0, laserCool = 0;
    // capsules that fall out of broken bricks
    const POWERS = { W: ['#3bc8ff', 'BREIT!'], M: ['#ff6ba8', 'MULTIBALL!'], F: ['#ff8a1f', 'FEUERBALL!'], L: ['#6bff9a', 'LASER!'], '+': ['#ffd23b', 'EXTRALEBEN!'] };

    function newLevel() {
      level++; bricks = []; stageT = 0; fallen = 0;
      const def = LIST[(level - 1 + off) % LIST.length];
      stage = { name: def.name, note: def.note, fall: def.fall, tune: def.tune, bumpers: [], portals: [], ropes: null, add: (b) => bricks.push(b) };
      if (def.make) def.make(stage);
      else def.rows.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') bricks.push({ x: WALL + c * BW, y: TOP + 14 + r * BH, r: Math.min(4, Math.floor(r * 5 / 7)), alive: true, hp: ch === '2' ? 2 : 1, silver: ch === '2' }); }));
      if (level > 1) balls++;
      serve();
    }
    function serve() {
      pad = pad || { x: W / 2, w: padW }; pad.w = padW; hits = 0; drops = []; lasers = []; wideT = fireT = laserT = 0;
      ball = { x: pad.x, y: PY - 4, vx: 0, vy: 0, sp: Math.min(topSpeed, Math.min(190, 122 + level * 9) * pace), stuck: true }; balls_ = [ball]; wait = 1.4;
    }
    newLevel();
    function bump(extra) { for (const q of balls_) { const s = Math.min(topSpeed, q.sp + extra), k = s / q.sp; q.sp = s; q.vx *= k; q.vy *= k; } }
    function breakBrick(b, dmg) {
      if (b.steel) { api.sfx.clang(); return; }
      b.hp -= dmg;
      if (b.hp > 0) { api.sfx.clang(); api.fx.burst(b.x + BW / 2, b.y + 3, '#d8e0f0', 5, 50); return; }
      b.alive = false; score += (b.silver ? 15 : ROWP[b.r]) * (level > 2 ? 2 : 1); hits++;
      api.fx.hit(b.x + BW / 2, b.y + 3, b.silver ? ['#f0f4ff', '#a8b0c0'] : [ROWC[b.r][0], ROWC[b.r][1]], { noPop: true, n: 9 });
      api.sfx.ding(440 + (4 - b.r) * 110);
      if (hits % 8 === 0) { bump(14); api.sfx.swoosh(); }
      const hard = D && D.tier === 2;
      if (drops.length < 2 && ((hits === 3 && !hard) || Math.random() < (D ? [0.2, 0.11, 0.045][D.tier] : 0.11))) { const r = Math.random(), k = r < 0.27 ? 'M' : r < 0.5 ? 'W' : r < 0.72 ? 'F' : r < 0.95 || hard ? 'L' : '+'; drops.push({ x: b.x + BW / 2, y: b.y, k }); }
    }
    function grab(k) {
      api.sfx.power(); api.fx.shout(POWERS[k][1], POWERS[k][0]); score += 50;
      if (k === 'W') wideT = 14;
      else if (k === 'F') fireT = 7;
      else if (k === 'L') laserT = 9;
      else if (k === '+') balls++;
      else { const src = balls_.find(q => !q.stuck) || balls_[0]; if (src.stuck) return; for (const turn of [-0.5, 0.5]) { if (balls_.length >= 7) break; const a = Math.atan2(src.vx, -src.vy) + turn; balls_.push({ x: src.x, y: src.y, sp: src.sp, vx: Math.sin(a) * src.sp, vy: -Math.abs(Math.cos(a) * src.sp), stuck: false }); } }
    }

    return {
      get score() { return score; },
      get theme() { return stage.tune; },
      start(n) { off = n - 1; level--; balls--; newLevel(); if (level === 1) balls = lifeCount; },
      get dbg() { return { ball, pad, bricks, balls: balls_, drops, walls: LIST, stage, grab, goto(n) { level = n - 1; newLevel(); } }; },
      update(dt) {
        clock += dt; if (flash > 0) flash -= dt;
        const I = api.input;
        if (wideT > 0) wideT -= dt; if (fireT > 0) fireT -= dt; if (laserT > 0) laserT -= dt;
        pad.w += ((wideT > 0 ? padW + 20 : padW) - pad.w) * Math.min(1, dt * 12);
        const min = WALL + pad.w / 2, max = W - WALL - pad.w / 2;
        if (I.slider !== null) pad.x += (api.clamp(WALL + I.slider * (W - 2 * WALL), min, max) - pad.x) * Math.min(1, dt * 25);
        pad.x += ((I.held.right ? 1 : 0) - (I.held.left ? 1 : 0)) * 170 * dt;
        pad.x = api.clamp(pad.x, min, max);
        if (ball.stuck) {
          ball.x = pad.x; ball.y = PY - 4; wait -= dt;
          if (wait <= 0 || I.pressed.a || I.pressed.up || I.taps.length) { ball.stuck = false; const a = api.rnd(-0.5, 0.5); ball.vx = Math.sin(a) * ball.sp; ball.vy = -Math.cos(a) * ball.sp; api.sfx.swoosh(); api.sfx.blip(); }
          return;
        }
        stageT += dt;
        for (const b of bricks) if (b.mv) [b.x, b.y] = b.mv(stageT);
        if (stage.fall) { // the wall comes down; if it gets too low it costs a ball and is pushed back up
          let low = 0;
          for (const b of bricks) { b.y += stage.fall * dt; if (b.alive) low = Math.max(low, b.y); }
          if (low > 196) { for (const b of bricks) b.y -= 56; balls--; api.vibrate(200); api.sfx.die(); api.fx.shake(6); api.fx.shout('ZU TIEF!', '#ff3b3b'); if (balls <= 0) { api.over(score); return; } }
        }
        for (const q of balls_) {
          if (q.port > 0) q.port -= dt;
          const n = Math.ceil(q.sp * dt / 2);
          for (let i = 0; i < n; i++) {
            q.x += q.vx * dt / n; q.y += q.vy * dt / n;
            if (q.x < WALL + 2) { q.x = WALL + 2; q.vx = Math.abs(q.vx); api.sfx.bounce(220); }
            if (q.x > W - WALL - 2) { q.x = W - WALL - 2; q.vx = -Math.abs(q.vx); api.sfx.bounce(220); }
            if (q.y < TOP + 2) { q.y = TOP + 2; q.vy = Math.abs(q.vy); api.sfx.bounce(220); }
            // paddle
            if (q.vy > 0 && q.y > PY - 3 && q.y < PY + 3 && Math.abs(q.x - pad.x) < pad.w / 2 + 2) {
              let off = api.clamp((q.x - pad.x) / (pad.w / 2), -1, 1);
              if (Math.abs(off) < 0.08) off = off < 0 ? -0.08 : 0.08; // never straight up and down
              const a = off * 1.05;
              q.vx = Math.sin(a) * q.sp; q.vy = -Math.cos(a) * q.sp; q.y = PY - 3;
              api.sfx.bounce(330 + Math.abs(off) * 220);
            }
            for (const m of stage.bumpers) {
              const dx = q.x - m.x, dy = q.y - m.y, d = Math.hypot(dx, dy) || 1;
              if (d < m.r + 2) { let nx = dx / d, ny = dy / d; if (Math.abs(ny) < 0.3) { ny = ny < 0 ? -0.3 : 0.3; const k = Math.hypot(nx, ny); nx /= k; ny /= k; } q.vx = nx * q.sp; q.vy = ny * q.sp; q.x = m.x + nx * (m.r + 3); q.y = m.y + ny * (m.r + 3); m.hit = stageT; score += 5; api.sfx.bounce(660); api.fx.burst(q.x, q.y, '#ffd23b', 4, 60); }
            }
            for (const [a, b] of stage.portals) for (const [from, to] of [[a, b], [b, a]]) if (!(q.port > 0) && Math.hypot(q.x - from.x, q.y - from.y) < 9) { q.x = to.x; q.y = to.y; q.port = 0.6; api.sfx.warp(); }
            // bricks
            for (const b of bricks) {
              if (!b.alive || b.y < TOP - 2) continue; // still hidden above the frame
              if (q.x + 2 > b.x && q.x - 2 < b.x + BW && q.y + 2 > b.y && q.y - 2 < b.y + BH) {
                if (fireT > 0 && !b.steel) { breakBrick(b, 2); continue; } // the fireball ploughs straight through
                breakBrick(b, 1);
                const ox = Math.min(q.x + 2 - b.x, b.x + BW - (q.x - 2)), oy = Math.min(q.y + 2 - b.y, b.y + BH - (q.y - 2));
                if (ox < oy) { q.vx = -q.vx; q.x += Math.sign(q.vx) * ox; } else { q.vy = -q.vy; q.y += Math.sign(q.vy) * oy; } // push out, so one touch is one hit
                break;
              }
            }
          }
          if (fireT > 0) api.fx.burst(q.x, q.y, ['#ff8a1f', '#ffe24a'], 2, 25, 40);
        }
        // laser cannons on the paddle
        if (laserT > 0 && (laserCool -= dt) <= 0) { laserCool = 0.32; lasers.push({ x: pad.x - pad.w / 2 + 3, y: PY - 2 }, { x: pad.x + pad.w / 2 - 3, y: PY - 2 }); api.sfx.pew(); }
        for (const l of lasers) { l.y -= 260 * dt; const b = bricks.find(b => b.alive && b.y >= TOP - 2 && l.x >= b.x && l.x < b.x + BW && l.y >= b.y && l.y < b.y + BH); if (b) { l.gone = true; breakBrick(b, 1); } }
        lasers = lasers.filter(l => !l.gone && l.y > TOP);
        for (const d of drops) { d.y += 52 * dt; if (d.y > PY - 6 && d.y < PY + 8 && Math.abs(d.x - pad.x) < pad.w / 2 + 7) { d.gone = true; grab(d.k); } }
        drops = drops.filter(d => !d.gone && d.y < H + 8);
        balls_ = balls_.filter(q => q.y <= H + 6);
        if (balls_.length) ball = balls_[0];
        else {
          balls--; api.vibrate(150);
          if (balls <= 0) { balls_ = [ball]; api.over(score); return; }
          api.sfx.die(); serve();
        }
        if (!bricks.some(b => b.alive && !b.steel)) { api.sfx.win(); flash = 1; if (D) { api.clear(); return; } newLevel(); }
      },
      draw(ctx) {
        ctx.fillStyle = '#0a0820'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#141038'; for (let y = TOP; y < H; y += 12) for (let x = (y / 12) % 2 ? 6 : 0; x < W; x += 12) ctx.fillRect(x, y, 2, 2);
        api.box(ctx, 0, TOP - 3, W, 3, '#8a8aa8', '#d0d0e8', '#4a4a66', null);
        for (const x of [0, W - WALL]) { api.box(ctx, x, TOP, WALL, H - TOP, '#8a8aa8', '#d0d0e8', '#4a4a66', null); ctx.fillStyle = '#4a4a66'; for (let y = TOP + 8; y < H; y += 12) ctx.fillRect(x, y, WALL, 1); }
        if (stage.ropes) for (const [px, at] of stage.ropes) { const [x, y] = at(stageT); api.line(ctx, px, TOP, Math.round(x), Math.round(y - BH), '#8a8aa8'); }
        for (const b of bricks) if (b.alive && b.y >= TOP - 2) {
          const [face, lit, dark] = b.steel ? ['#5a5e70', '#8a8ea0', '#30323e'] : b.silver ? ['#a8b0c0', '#f0f4ff', '#5a6478'] : ROWC[b.r], x = Math.round(b.x), y = Math.round(b.y), bw = Math.round(b.x + BW) - x;
          api.box(ctx, x, y, bw - 1, BH - 1, face, lit, dark, null); ctx.fillStyle = b.steel ? '#20222c' : '#ffffff'; ctx.fillRect(x + 2, y + 2, 2, 1); if (b.steel) ctx.fillRect(x + bw - 5, y + 2, 2, 1);
          if (b.silver && b.hp < 2) { ctx.fillStyle = '#20242e'; ctx.fillRect(x + 5, y + 1, 1, 3); ctx.fillRect(x + 6, y + 3, 1, 3); ctx.fillRect(x + 8, y + 2, 1, 2); }
        }
        for (const m of stage.bumpers) { const lit = stageT - (m.hit || -9) < 0.12; api.disc(ctx, m.x, m.y, m.r, lit ? '#ffffff' : '#ff6bd8'); api.disc(ctx, m.x, m.y, m.r - 3, '#3a1a5a'); api.disc(ctx, m.x, m.y, Math.max(2, m.r - 7), lit ? '#ffd23b' : '#ff8a1f'); }
        for (const [a, b, col] of stage.portals) for (const p of [a, b]) { const f = Math.floor(clock * 8) % 3; api.disc(ctx, p.x, p.y, 9, col); api.disc(ctx, p.x, p.y, 6 - f, '#0a0820'); api.disc(ctx, p.x, p.y, 3 - f, '#ffffff'); }
        const pw = Math.round(pad.w), px = Math.round(pad.x - pw / 2);
        api.box(ctx, px, PY, pw, 5, '#c8ccd8', '#ffffff', '#5a5e70', '#101018');
        api.box(ctx, px, PY, 5, 5, '#ff8a1f', '#ffd0a0', '#a84a00', null); api.box(ctx, px + pw - 5, PY, 5, 5, '#ff8a1f', '#ffd0a0', '#a84a00', null);
        for (const q of balls_) { api.disc(ctx, q.x, q.y, fireT > 0 ? 4 : 3, fireT > 0 ? '#ff5a1f' : '#ffe04a'); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(q.x) - 1, Math.round(q.y) - 1, 2, 2); }
        for (const l of lasers) { ctx.fillStyle = '#6bff9a'; ctx.fillRect(Math.round(l.x) - 1, Math.round(l.y) - 5, 2, 6); }
        if (laserT > 0) for (const x of [px + 1, px + pw - 3]) { ctx.fillStyle = '#6bff9a'; ctx.fillRect(x, PY - 3, 2, 3); }
        for (const d of drops) { const x = Math.round(d.x), y = Math.round(d.y); api.box(ctx, x - 7, y - 4, 14, 9, POWERS[d.k][0], '#ffffff', '#202030', '#000000'); api.text(ctx, d.k, x, y - 3, '#000000', 7, 'center'); }
        api.text(ctx, api.pad(score, 4), 6, 4, '#fff', 14); api.text(ctx, 'HI ' + api.pad(Math.max(best, score), 4), W - 6, 4, '#ffd23b', 8, 'right');
        api.text(ctx, 'BALLS ' + balls, W - 6, 16, '#3bc8ff', 8, 'right');
        api.text(ctx, 'LEVEL ' + level, W / 2, 10, '#ff6bd8', 8, 'center');
        if (ball.stuck) { api.text(ctx, 'GET READY', W / 2, 196, '#fff', 10, 'center'); if (stage.note) { ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(10, 208, W - 20, 12); api.text(ctx, stage.note, W / 2, 210, '#8ad8ff', 8, 'center'); } }
        if (flash > 0) api.text(ctx, 'WALL CLEARED!', W / 2, 140, '#ffd23b', 12, 'center');
      },
    };
  },
});
