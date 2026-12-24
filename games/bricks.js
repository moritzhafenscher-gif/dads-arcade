/* BRICK BREAKER — bounce the ball off your paddle and knock out the wall of bricks. */
Arcade.register({
  id: 'bricks', title: 'Brick Breaker', w: 224, h: 256,
  controls: { pad: 'slider', hint: 'Slide on the bar to move the paddle' },
  help: 'Slide your finger along the bar to move the paddle. Hitting the ball with the edge of the paddle sends it off at an angle. Higher bricks are worth more — but the ball speeds up!',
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
    let score = 0, balls = 3, level = 0, best = api.best, clock = 0;
    let bricks, pad, ball, hits, wait, flash;

    function newLevel() {
      level++; bricks = [];
      WALLS[(level - 1) % WALLS.length].forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') bricks.push({ x: WALL + c * BW, y: TOP + 14 + r * BH, r: Math.min(4, Math.floor(r * 5 / 7)), alive: true, hp: ch === '2' ? 2 : 1, silver: ch === '2' }); }));
      if (level > 1) balls++;
      serve();
    }
    function serve() {
      pad = pad || { x: W / 2, w: 30 }; pad.w = 30; hits = 0;
      ball = { x: pad.x, y: PY - 4, vx: 0, vy: 0, sp: 122 + level * 9, stuck: true }; wait = 1.4;
    }
    newLevel();
    function setSpeed(s) { const k = s / ball.sp; ball.sp = s; ball.vx *= k; ball.vy *= k; }
    function bump(extra) { setSpeed(Math.min(260, ball.sp + extra)); }

    return {
      get score() { return score; },
      get dbg() { return { ball, pad, bricks, walls: WALLS, goto(n) { level = n - 1; newLevel(); } }; },
      update(dt) {
        clock += dt; if (flash > 0) flash -= dt;
        const I = api.input;
        const min = WALL + pad.w / 2, max = W - WALL - pad.w / 2;
        if (I.slider !== null) pad.x += (api.clamp(WALL + I.slider * (W - 2 * WALL), min, max) - pad.x) * Math.min(1, dt * 25);
        pad.x += ((I.held.right ? 1 : 0) - (I.held.left ? 1 : 0)) * 170 * dt;
        pad.x = api.clamp(pad.x, min, max);
        if (ball.stuck) {
          ball.x = pad.x; ball.y = PY - 4; wait -= dt;
          if (wait <= 0 || I.pressed.a || I.pressed.up || I.taps.length) { ball.stuck = false; const a = api.rnd(-0.5, 0.5); ball.vx = Math.sin(a) * ball.sp; ball.vy = -Math.cos(a) * ball.sp; api.sfx.swoosh(); api.sfx.blip(); }
          return;
        }
        const n = Math.ceil(ball.sp * dt / 2);
        for (let i = 0; i < n; i++) {
          ball.x += ball.vx * dt / n; ball.y += ball.vy * dt / n;
          if (ball.x < WALL + 2) { ball.x = WALL + 2; ball.vx = Math.abs(ball.vx); api.sfx.bounce(220); }
          if (ball.x > W - WALL - 2) { ball.x = W - WALL - 2; ball.vx = -Math.abs(ball.vx); api.sfx.bounce(220); }
          if (ball.y < TOP + 2) { ball.y = TOP + 2; ball.vy = Math.abs(ball.vy); api.sfx.bounce(220); }
          // paddle
          if (ball.vy > 0 && ball.y > PY - 3 && ball.y < PY + 3 && Math.abs(ball.x - pad.x) < pad.w / 2 + 2) {
            const off = api.clamp((ball.x - pad.x) / (pad.w / 2), -1, 1), a = off * 1.05;
            ball.vx = Math.sin(a) * ball.sp; ball.vy = -Math.cos(a) * ball.sp; ball.y = PY - 3;
            api.sfx.bounce(330 + Math.abs(off) * 220);
          }
          // bricks
          for (const b of bricks) {
            if (!b.alive) continue;
            if (ball.x + 2 > b.x && ball.x - 2 < b.x + BW && ball.y + 2 > b.y && ball.y - 2 < b.y + BH) {
              b.hp--; if (b.hp <= 0) { b.alive = false; score += (b.silver ? 15 : ROWP[b.r]) * (level > 2 ? 2 : 1); hits++; }
              const ox = Math.min(ball.x + 2 - b.x, b.x + BW - (ball.x - 2)), oy = Math.min(ball.y + 2 - b.y, b.y + BH - (ball.y - 2));
              if (ox < oy) { ball.vx = -ball.vx; ball.x += Math.sign(ball.vx) * ox; } else { ball.vy = -ball.vy; ball.y += Math.sign(ball.vy) * oy; } // push out, so one touch is one hit
              if (b.alive) api.sfx.clang(); else api.sfx.ding(440 + (4 - b.r) * 110);
              if (hits % 8 === 0) { bump(14); api.sfx.swoosh(); }
              break;
            }
          }
        }
        if (ball.y > H + 6) {
          balls--; api.vibrate(150);
          if (balls <= 0) { api.over(score); return; }
          api.sfx.die(); serve();
        }
        if (!bricks.some(b => b.alive)) { api.sfx.win(); flash = 1; newLevel(); }
      },
      draw(ctx) {
        ctx.fillStyle = '#0a0820'; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#141038'; for (let y = TOP; y < H; y += 12) for (let x = (y / 12) % 2 ? 6 : 0; x < W; x += 12) ctx.fillRect(x, y, 2, 2);
        api.box(ctx, 0, TOP - 3, W, 3, '#8a8aa8', '#d0d0e8', '#4a4a66', null);
        for (const x of [0, W - WALL]) { api.box(ctx, x, TOP, WALL, H - TOP, '#8a8aa8', '#d0d0e8', '#4a4a66', null); ctx.fillStyle = '#4a4a66'; for (let y = TOP + 8; y < H; y += 12) ctx.fillRect(x, y, WALL, 1); }
        for (const b of bricks) if (b.alive) {
          const [face, lit, dark] = b.silver ? ['#a8b0c0', '#f0f4ff', '#5a6478'] : ROWC[b.r], x = Math.round(b.x), bw = Math.round(b.x + BW) - x;
          api.box(ctx, x, b.y, bw - 1, BH - 1, face, lit, dark, null); ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 2, b.y + 2, 2, 1);
          if (b.silver && b.hp < 2) { ctx.fillStyle = '#20242e'; ctx.fillRect(x + 5, b.y + 1, 1, 3); ctx.fillRect(x + 6, b.y + 3, 1, 3); ctx.fillRect(x + 8, b.y + 2, 1, 2); }
        }
        const pw = Math.round(pad.w), px = Math.round(pad.x - pw / 2);
        api.box(ctx, px, PY, pw, 5, '#c8ccd8', '#ffffff', '#5a5e70', '#101018');
        api.box(ctx, px, PY, 5, 5, '#ff8a1f', '#ffd0a0', '#a84a00', null); api.box(ctx, px + pw - 5, PY, 5, 5, '#ff8a1f', '#ffd0a0', '#a84a00', null);
        api.disc(ctx, ball.x, ball.y, 3, '#ffe04a'); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(ball.x) - 1, Math.round(ball.y) - 1, 2, 2);
        api.text(ctx, api.pad(score, 4), 6, 4, '#fff', 14); api.text(ctx, 'HI ' + api.pad(Math.max(best, score), 4), W - 6, 4, '#ffd23b', 8, 'right');
        api.text(ctx, 'BALLS ' + balls, W - 6, 16, '#3bc8ff', 8, 'right');
        api.text(ctx, 'LEVEL ' + level, W / 2, 10, '#ff6bd8', 8, 'center');
        if (ball.stuck) api.text(ctx, 'GET READY', W / 2, 160, '#fff', 10, 'center');
        if (flash > 0) api.text(ctx, 'WALL CLEARED!', W / 2, 140, '#ffd23b', 12, 'center');
      },
    };
  },
});
