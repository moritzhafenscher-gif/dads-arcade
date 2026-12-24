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
    let score = 0, lives = 3, wave = 0, best = api.best, clock = 0, extraGiven = false, pierceT = 0;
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
    let off = 0;
    function newWave() {
      wave++; aliens = [];
      const top = 46 + Math.min(5, wave - 1) * 8;
      const rows = FORMS[(wave - 1 + off) % FORMS.length];
      rows.forEach((line, r) => [...line].forEach((ch, c) => {
        if (ch === '#') aliens.push({ x: Math.round(W / 2 - line.length * 8.5 + c * 17 + 3), y: top + r * (rows.length > 5 ? 12 : 14), kind: r < 1 ? 0 : r < 3 ? 1 : 2, alive: true });
      }));
      dir = 1; stepT = 0; frame = 0; beat = 0; shot = null; bombs = []; ship = null; shipT = 18;
      if (!bunkers || wave === 1 || wave % 3 === 1) makeBunkers();
    }
    pl = { x: W / 2, alive: true }; booms = []; state = 'play';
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
      if (!pl.alive) return; pl.alive = false; lives--; state = 'dead'; stT = 2; bombs = []; booms.push({ x: pl.x, y: PY, t: 0, big: true }); api.sfx.boom(); api.sfx.die(); api.vibrate(250);
    }

    return {
      get score() { return score; },
      get theme() { return (wave - 1 + off) % FORMS.length; },
      start(n) { off = n - 1; wave--; newWave(); },
      get dbg() { return { aliens, pl, state, goto(k) { wave = k - 1; newWave(); state = 'play'; } }; },
      update(dt) {
        clock += dt;
        if (pierceT > 0) pierceT -= dt;
        for (const b of booms) b.t += dt; booms = booms.filter(b => b.t < 0.5);
        if (state === 'dead') { stT -= dt; if (stT <= 0) { if (lives <= 0) { api.over(score); return; } pl = { x: W / 2, alive: true }; state = 'play'; } return; }
        if (state === 'clear') { stT -= dt; if (stT <= 0) { newWave(); state = 'play'; } return; }
        const I = api.input, live = alive();
        pl.x = api.clamp(pl.x + ((I.held.right ? 1 : 0) - (I.held.left ? 1 : 0)) * 80 * dt, 10, W - 10);
        if (!shot && I.held.a) { shot = { x: pl.x, y: PY - 6 }; api.sfx.shoot(); }
        // march: fewer aliens = faster steps
        stepT -= dt;
        if (stepT <= 0 && live.length) {
          stepT = Math.max(0.055, 0.75 * live.length / 37 - wave * 0.01); // the last one stays slower than the cannon
          const minX = Math.min(...live.map(a => a.x)), maxX = Math.max(...live.map(a => a.x));
          if ((dir > 0 && maxX + 11 + 3 > W - 4) || (dir < 0 && minX - 3 < 4)) { dir = -dir; for (const a of live) a.y += 7; }
          else for (const a of live) a.x += dir * 3;
          frame ^= 1; beat = (beat + 1) % 4; api.sfx.tone([147, 196, 165, 220][beat], 0.06, 'triangle', 0.09);
          for (const a of live) { bunkerHit(a.x + 5, a.y + 6, 4); bunkerHit(a.x + 1, a.y + 6, 4); bunkerHit(a.x + 9, a.y + 6, 4); }
          if (live.some(a => a.y + 7 >= PY - 2)) { lives = 1; pl.alive = true; hitPlayer(); return; }
        }
        // alien bombs
        if (live.length && bombs.length < Math.min(4, 1 + Math.floor(wave / 2) + 1) && Math.random() < dt * (1.2 + wave * 0.25)) {
          const cols = {}; for (const a of live) if (!cols[a.x] || cols[a.x].y < a.y) cols[a.x] = a;
          const bottoms = Object.values(cols);
          const shooter = Math.random() < 0.4 ? bottoms.reduce((m, a) => (Math.abs(a.x + 5 - pl.x) < Math.abs(m.x + 5 - pl.x) ? a : m)) : api.pick(bottoms);
          bombs.push({ x: shooter.x + 5, y: shooter.y + 8, v: api.rnd(80, 110) + wave * 5, zig: Math.random() < 0.5 });
        }
        for (const b of bombs) {
          b.y += b.v * dt;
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
          for (const a of live) if (shot.x > a.x - 1 && shot.x < a.x + 12 && shot.y > a.y - 1 && shot.y < a.y + 8) {
            a.alive = false; addScore(KIND[a.kind].pts); booms.push({ x: a.x + 5, y: a.y + 4, t: 0 }); api.fx.hit(a.x + 5, a.y + 4, ['#ffb03a', '#ffffff']); api.sfx.small(); api.sfx.ding(520); if (pierceT <= 0) shot = null; break;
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
        if (!alive().length) { state = 'clear'; stT = 2; api.sfx.win(); }
      },
      draw(ctx) {
        ctx.drawImage(bg, 0, 0);
        for (const a of aliens) if (a.alive) api.spr(ctx, KIND[a.kind].f[frame], a.x, a.y);
        if (ship) api.spr(ctx, witch[Math.floor(clock * 8) % 2], ship.x - 8, 32, ship.d < 0);
        for (const b of bunkers) for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) if (b.px[y * b.w + x]) { ctx.fillStyle = y % 4 === 3 ? '#a86a10' : (x * 3 + y) % 7 === 0 ? '#fff0a0' : '#e8b83a'; ctx.fillRect(b.x + x, b.y + y, 1, 1); }
        if (shot) { ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(shot.x) - 1, shot.y - 3, 2, 6); }
        for (const b of bombs) { ctx.fillStyle = '#ff6b3b'; const z = b.zig && Math.floor(b.y / 3) % 2 ? 1 : 0; ctx.fillRect(b.x - 1 + z, b.y, 2, 2); ctx.fillRect(b.x - z, b.y + 2, 2, 2); ctx.fillRect(b.x - 1 + z, b.y + 4, 2, 2); }
        if (pl.alive) api.spr(ctx, cannon, pl.x - 6, PY);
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
      },
    };
  },
});
