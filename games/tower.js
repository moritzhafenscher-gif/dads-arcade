/* DRAGON TOWER — fight your way along each mountain terrace, beat its guardian, climb to the next. */
Arcade.register({
  id: 'tower', title: 'Dragon Tower', w: 208, h: 160,
  controls: { pad: 'four', labels: { up: 'JUMP', down: 'CROUCH' }, a: 'PUNCH', b: 'KICK', hint: 'Grabbed? Tap ◀▶ fast to break free' },
  help: 'Walk to the end of each terrace and beat the guardian to climb higher. Hold CROUCH to duck high stars and hit low. JUMP over low stars — tap ▶ or ◀ first to jump forward. If grabbed, tap ◀ ▶ quickly to shake free. Beat each terrace before the 120-second timer runs out.',
  previewFrames: 150,
  create(api) {
    const W = 208, GY = 146, L = 1500, TOP = 34;
    const BOSS_COL = [
      { gi: '#7a1f1f', pants: '#2a0a0a', skin: '#e0a070', belt: '#ffd23b', hair: '#111', wpn: '#c8a050' },
      { gi: '#1f5a2a', pants: '#0a2a10', skin: '#d89060', belt: '#fff', hair: '#555', wpn: '#ddd' },
      { gi: '#5a2a7a', pants: '#20102a', skin: '#f0b080', belt: '#ff3b6b', hair: '#ddd', wpn: '#ff8a3b' },
      { gi: '#2a2a2a', pants: '#000', skin: '#c07850', belt: '#ff3b3b', hair: '#111', wpn: '#9cf' },
      { gi: '#b8902a', pants: '#3a2a00', skin: '#e8b080', belt: '#111', hair: '#fff', wpn: '#ff3b3b' },
    ];
    // samurai hero against mountain spirits (all original)
    const HERO = { gi: '#1fb8a8', pants: '#2a3a7a', skin: '#f2b48a', belt: '#ffd23b', hair: '#1a1018', band: '#ffd23b', knot: true };
    const GRAB = { gi: '#6a5a8a', pants: '#3a2a4a', skin: '#e8503a', belt: '#ffd23b', hair: '#f4f4ff', horns: '#ffe8a0' };
    const KNIF = { gi: '#2a2a44', pants: '#16162a', skin: '#3a3a5a', belt: '#8a4ad8', hair: '#101020', beak: '#ffb02a' };
    const IMP = { gi: '#ff8a1f', pants: '#c8520a', skin: '#ffd8a0', belt: '#ffffff', hair: '#ff8a1f', ears: '#ff8a1f' };
    // moonlit mountain terrace backdrop, painted once
    const sky = api.canvas(W, GY, g => {
      ['#0a0c2a', '#111440', '#1a1c54', '#262466', '#382c70'].forEach((c, i) => { g.fillStyle = c; g.fillRect(0, TOP + i * 23, W, 23); });
      let sd = 11; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647;
      for (let i = 0; i < 45; i++) { g.fillStyle = r() < 0.3 ? '#ffffff' : '#7a7ab8'; g.fillRect(Math.floor(r() * W), TOP + Math.floor(r() * 70), 1, 1); }
      api.disc(g, 164, TOP + 24, 13, '#fff2c0'); api.disc(g, 160, TOP + 21, 3, '#e8d89a'); api.disc(g, 169, TOP + 29, 2, '#e8d89a');
      for (const [base, amp, col] of [[92, 30, '#1c1a48'], [112, 20, '#121034']]) for (let x = 0; x < W; x++) { const y = base - Math.abs(((x + amp * 3) % (amp * 4)) - amp * 2) * 0.7; g.fillStyle = col; g.fillRect(x, Math.round(y), 1, GY - Math.round(y)); }
    });
    const star = [api.sprite(['..s..', '..s..', 'sswss', '..s..', '..s..'], { s: '#c8d0e8', w: '#5a6078' }), api.sprite(['s...s', '.s.s.', '..w..', '.s.s.', 's...s'], { s: '#c8d0e8', w: '#5a6078' })];

    let score = 0, lives = 3, floor = 1, loop = 0, best = api.best, clock = 0;
    let P, foes, knives, boss, camX, dir, spawnT, timeLeft, state, stT, popups;

    function startFloor() {
      dir = floor % 2 ? -1 : 1;
      const sx = dir < 0 ? L - 60 : 60;
      P = { x: sx, jy: 0, vj: 0, vx: 0, face: dir, crouch: false, att: null, inv: 1, energy: 100, grab: 0, lastShake: 0, walkT: 0, walkDir: 0, walkedAt: -1 };
      foes = []; knives = []; popups = [];
      const bc = BOSS_COL[(floor - 1) % 5];
      boss = { x: dir < 0 ? 46 : L - 46, hp: 4 + floor * 2 + loop * 4, max: 4 + floor * 2 + loop * 4, st: 'idle', t: 0, h: 'high', face: -dir, active: false, col: bc, dead: 0 };
      spawnT = 1.5; timeLeft = 120; state = 'intro'; stT = 2;
      camX = api.clamp(P.x - W / 2, 0, L - W);
    }
    startFloor();

    const pop = (x, y, s) => popups.push({ x, y, s, t: 0 });
    function hurt(dmg) {
      if (P.inv > 0 || state !== 'play') return;
      P.energy -= dmg; P.inv = 0.7; api.sfx.smack(); api.sfx.hurt(); api.vibrate(60);
    }
    function spawn() {
      const front = Math.random() < 0.6, side = front ? dir : -dir;
      const x = side > 0 ? camX + W + 12 : camX - 12;
      if (x < 10 || x > L - 10) return;
      const r = Math.random(), hard = floor + loop * 2;
      let type = 'grab';
      if (r < 0.18 + hard * 0.03) type = 'knife'; else if (hard >= 2 && r < 0.36 + hard * 0.03) type = 'imp';
      foes.push({ type, x, jy: 0, vj: 0, face: -side, hp: type === 'knife' ? 2 : 1, st: 'walk', t: 0, speed: (type === 'grab' ? 44 : type === 'imp' ? 50 : 40) + hard * 3, dying: 0, cd: 1 });
    }
    function attackBox() { // returns {x0,x1,low,high} if active
      const a = P.att; if (!a) return null;
      const active = a.type === 'punch' ? a.t > 0.04 && a.t < 0.16 : a.t > 0.06 && a.t < 0.24;
      if (!active || a.done) return null;
      const reach = a.type === 'punch' ? 22 : 28;
      const air = P.jy > 0;
      return { x0: Math.min(P.x + P.face * 4, P.x + P.face * reach), x1: Math.max(P.x + P.face * 4, P.x + P.face * reach), low: P.crouch || (a.type === 'kick' && !air), high: !P.crouch, type: a.type };
    }

    function updatePlayer(dt) {
      const I = api.input, mv = (I.held.right ? 1 : 0) - (I.held.left ? 1 : 0);
      if (P.inv > 0) P.inv -= dt;
      const grabbers = foes.filter(f => f.st === 'hold');
      if (grabbers.length) {
        P.att = null; P.crouch = false;
        const s = I.pressed.left ? -1 : I.pressed.right ? 1 : 0;
        if (s) { P.grab++; api.sfx.swoosh(); }
        if (I.pressed.a || I.pressed.b) P.grab += 0.5;
        P.energy -= 7 * grabbers.length * dt;
        if (P.grab >= 6) { grabbers.forEach(f => { f.dying = 0.8; f.st = 'fly'; f.face = f.x < P.x ? 1 : -1; score += 100; pop(f.x, GY - 34, 100); }); P.grab = 0; P.inv = 0.6; api.sfx.hiyah(); api.sfx.smack(); }
        return;
      }
      P.grab = 0;
      const ground = P.jy <= 0 && P.vj <= 0;
      if (P.att) { P.att.t += dt; if (P.att.t >= P.att.dur) P.att = null; }
      if (!P.att) {
        if (ground) P.crouch = I.held.down;
        if (mv) P.face = mv;
        if (I.pressed.a || I.pressed.b) {
          P.att = { type: I.pressed.b ? 'kick' : 'punch', t: 0, dur: I.pressed.b ? 0.32 : 0.22 };
          api.sfx.swoosh(); api.sfx[I.pressed.b ? 'hiyah' : 'yah']();
        } else if (ground && I.pressed.up) { P.vj = 175; P.jy = 0.1; P.vx = (mv || (clock - P.walkedAt < 0.25 ? P.walkDir : 0)) * 62; P.crouch = false; api.sfx.jump(); }
        else if (ground && !P.crouch && mv) { P.x += mv * 62 * dt; P.walkT += dt; P.walkDir = mv; P.walkedAt = clock; }
      }
      if (!ground || P.jy > 0) { P.jy += P.vj * dt; P.vj -= 540 * dt; P.x += P.vx * dt; if (P.jy <= 0) { P.jy = 0; P.vj = 0; P.vx = 0; } }
      // stay in floor, can't walk through boss
      let lo = 20, hi = L - 20;
      if (!boss.dead) { if (dir < 0) lo = boss.x + 14; else hi = boss.x - 14; }
      P.x = api.clamp(P.x, lo, hi);
    }

    function updateFoes(dt) {
      const box = attackBox();
      for (const f of foes) {
        if (f.st === 'fly') { f.dying -= dt; f.x += f.face * 70 * dt; f.jy += (f.dying > 0.4 ? 60 : -80) * dt; continue; }
        const dx = P.x - f.x, ad = Math.abs(dx); f.face = Math.sign(dx) || 1;
        if (f.type === 'grab') {
          if (f.st === 'hold') { f.x = P.x - f.face * 8; continue; }
          f.x += f.face * f.speed * dt; f.walkT = (f.walkT || 0) + dt;
          if (ad < 10 && P.jy < 12 && P.inv <= 0 && state === 'play') { f.st = 'hold'; api.sfx.tone(140, 0.2, 'square', 0.1); }
        } else if (f.type === 'knife') {
          f.cd -= dt;
          if (f.st === 'walk') { if (ad > 72) { f.x += f.face * f.speed * dt; f.walkT = (f.walkT || 0) + dt; } else if (ad < 56) f.x -= f.face * f.speed * 0.6 * dt; if (f.cd <= 0 && ad < 110) { f.st = 'wind'; f.t = 0.35; f.h = Math.random() < 0.5 ? 'high' : 'low'; } }
          else if (f.st === 'wind') { f.t -= dt; if (f.t <= 0) { knives.push({ x: f.x + f.face * 8, h: f.h, d: f.face }); f.st = 'walk'; f.cd = api.rnd(1.3, 2.2); api.sfx.swoosh(); api.sfx.zap(); } }
        } else if (f.type === 'imp') {
          if (f.jy <= 0) { f.jy = 0; if (ad < 26 && Math.random() < 0.08) { f.vj = 150; f.vx = f.face * 70; } else { f.x += f.face * f.speed * dt; f.vj = Math.random() < 0.03 ? 80 : 0; f.vx = f.face * f.speed; } }
          f.jy += (f.vj || 0) * dt; f.vj = (f.vj || 0) - 420 * dt; if (f.jy > 0) f.x += (f.vx || 0) * dt;
          if (f.jy < 0) f.jy = 0;
          if (ad < 9 && Math.abs(f.jy + 6 - (P.jy + (P.crouch ? 8 : 16))) < 14 && P.inv <= 0) { hurt(10); f.x -= f.face * 24; f.jy = 0; }
        }
        // get hit
        if (box && f.st !== 'fly' && f.x > box.x0 - 5 && f.x < box.x1 + 5) {
          if (box.high || box.low) { // imps are tall enough for any attack
            f.hp--; P.att.done = true;
            if (f.hp <= 0) {
              const pts = f.type === 'knife' ? 500 : f.type === 'imp' ? 200 : 100;
              score += pts; pop(f.x, GY - 34, pts); f.st = 'fly'; f.dying = 0.8; f.face = f.x < P.x ? -1 : 1; api.sfx.smack(); api.sfx.oof();
            } else { f.x += (f.x < P.x ? -1 : 1) * 10; api.sfx.smack(); }
          }
        }
      }
      foes = foes.filter(f => !(f.st === 'fly' && f.dying <= 0) && f.x > camX - 60 && f.x < camX + W + 60);
      // knives
      for (const k of knives) {
        k.x += k.d * 115 * dt;
        if (box && k.x > box.x0 - 3 && k.x < box.x1 + 3 && ((k.h === 'high' && box.high) || (k.h === 'low' && box.low))) { k.gone = true; api.sfx.clang(); continue; }
        if (Math.abs(k.x - P.x) < 6) {
          const hit = k.h === 'high' ? (!P.crouch && P.jy < 14) : P.jy < 8;
          if (hit) { k.gone = true; hurt(12); }
        }
      }
      knives = knives.filter(k => !k.gone && k.x > camX - 20 && k.x < camX + W + 20);
    }

    function updateBoss(dt) {
      const b = boss; if (b.dead) return;
      const dx = P.x - b.x, ad = Math.abs(dx);
      if (!b.active) { if (ad < 170) { b.active = true; b.st = 'walk'; api.sfx.gong(); api.sfx.roar(); api.sfx.seq([196, 0, 185, 0, 175], 0.12, 'sawtooth', 0.1); } return; }
      b.face = Math.sign(dx) || b.face;
      const sp = 34 + floor * 3 + loop * 6;
      b.t -= dt;
      if (b.st === 'walk') { if (ad > 30) { b.x += b.face * sp * dt; b.walkT = (b.walkT || 0) + dt; } else { b.st = 'wind'; b.t = Math.max(0.28, 0.55 - floor * 0.04 - loop * 0.08); b.h = Math.random() < 0.5 ? 'high' : 'low'; } }
      else if (b.st === 'wind') { if (b.t <= 0) { b.st = 'swing'; b.t = 0.2; api.sfx.swoosh(); } }
      else if (b.st === 'swing') {
        if (!b.hitDone && ad < 38) { const hit = b.h === 'high' ? (!P.crouch && P.jy < 16) : P.jy < 9; if (hit) { b.hitDone = true; hurt(16); } }
        if (b.t <= 0) { b.st = 'back'; b.t = 0.45; b.hitDone = false; }
      } else if (b.st === 'back') { b.x -= b.face * sp * 0.8 * dt; if (b.t <= 0) b.st = 'walk'; }
      else if (b.st === 'stun') { b.x -= b.face * 20 * dt; if (b.t <= 0) b.st = 'walk'; }
      b.x = api.clamp(b.x, 20, L - 20);
      const box = attackBox();
      if (box && b.st !== 'stun' && b.x > box.x0 - 7 && b.x < box.x1 + 7) {
        P.att.done = true; b.hp--; b.st = 'stun'; b.t = 0.3; api.sfx.smack(); api.sfx[P.att.type === 'kick' ? 'kick' : 'punch'](); api.sfx.oof();
        if (b.hp <= 0) {
          b.dead = 1; const pts = 2000 * floor; score += pts; pop(b.x, GY - 40, pts); api.sfx.boom(); api.sfx.roar();
          state = 'clear'; stT = 3.5; const bonus = Math.floor(timeLeft) * 20 + Math.floor(P.energy) * 10; score += bonus; P.bonus = bonus; api.sfx.win();
        }
      }
    }

    return {
      get score() { return score; },
      get dbg() { return { P, foes, boss, state }; },
      update(dt) {
        clock += dt;
        for (const p of popups) p.t += dt; popups = popups.filter(p => p.t < 1);
        if (state === 'intro') { stT -= dt; if (stT <= 0) state = 'play'; }
        else if (state === 'dead') { stT -= dt; if (stT <= 0) { lives--; if (lives <= 0) { api.over(score); return; } startFloor(); } return; }
        else if (state === 'clear') { stT -= dt; if (stT <= 0) { floor++; if (floor > 5) { floor = 1; loop++; score += 10000; } startFloor(); } return; }
        if (state === 'play') {
          const sec = Math.ceil(timeLeft); timeLeft -= dt; if (Math.ceil(timeLeft) !== sec && timeLeft > 0 && timeLeft < 10) api.sfx.tick();
          if (timeLeft <= 0 || P.energy <= 0) { P.energy = Math.max(0, P.energy); state = 'dead'; stT = 2.2; api.sfx.die(); api.vibrate(250); return; }
          spawnT -= dt;
          if (spawnT <= 0 && !boss.active && foes.length < 5 + loop) { spawn(); spawnT = Math.max(0.5, api.rnd(0.9, 2.1) - floor * 0.1 - loop * 0.2); }
        }
        updatePlayer(dt); updateFoes(dt); updateBoss(dt);
        camX += (api.clamp(P.x - W / 2 + dir * 30, 0, L - W) - camX) * Math.min(1, dt * 5);
      },
      draw(ctx) {
        ctx.drawImage(sky, 0, 0);
        const off = -Math.round(camX);
        for (let x = Math.floor(camX / 88) * 88; x < camX + W + 88; x += 88) { // bamboo and paper lanterns
          const sx = x + off;
          for (const [bx, h] of [[4, 66], [11, 50], [17, 76]]) { api.box(ctx, sx + bx, GY - h, 3, h, '#1f6a3a', '#3a9a52', '#0e3a22', null); for (let y = GY - h + 9; y < GY; y += 14) { ctx.fillStyle = '#0e3a22'; ctx.fillRect(sx + bx - 1, y, 5, 1); } ctx.fillStyle = '#2a8a44'; ctx.fillRect(sx + bx + 3, GY - h + 4, 5, 1); ctx.fillRect(sx + bx + 6, GY - h + 5, 3, 1); }
          ctx.fillStyle = '#6a4a2a'; ctx.fillRect(sx + 52, TOP + 4, 1, 14);
          api.disc(ctx, sx + 52, TOP + 24, 6, '#a81a2a'); api.disc(ctx, sx + 52, TOP + 24, 4, '#ff5a3a'); api.disc(ctx, sx + 51, TOP + 23, 1, '#ffd88a');
          ctx.fillStyle = '#ffd23b'; ctx.fillRect(sx + 49, TOP + 17, 7, 1); ctx.fillRect(sx + 49, TOP + 31, 7, 1);
        }
        ctx.fillStyle = '#7a1f1f'; ctx.fillRect(0, GY - 14, W, 2);
        for (let x = -(Math.round(camX) % 20); x < W; x += 20) { ctx.fillStyle = '#7a1f1f'; ctx.fillRect(x, GY - 14, 3, 14); }
        ctx.fillStyle = '#6a6a7a'; ctx.fillRect(0, GY, W, 160 - GY); ctx.fillStyle = '#9a9aac'; ctx.fillRect(0, GY, W, 1);
        ctx.fillStyle = '#44445a'; ctx.fillRect(0, GY + 7, W, 1); for (let x = -(Math.round(camX) % 24); x < W + 24; x += 24) { ctx.fillRect(x, GY + 1, 1, 6); ctx.fillRect(x + 12, GY + 8, 1, 6); }
        // steps up to the next terrace
        const stx = (dir < 0 ? 0 : L - 42) + off;
        for (let i = 0; i < 7; i++) api.box(ctx, dir < 0 ? stx + 36 - i * 6 : stx + i * 6, GY - 6 - i * 6, 7, 6 + i * 6, '#7a7a8c', '#a8a8bc', '#4a4a5e', null);
        // characters
        for (const k of knives) api.spr(ctx, star[Math.floor(clock * 14) % 2], k.x + off - 2, (k.h === 'high' ? GY - 24 : GY - 8));
        if (!boss.dead || Math.floor(clock * 10) % 2) drawBoss(ctx, off);
        for (const f of foes) {
          const c = f.type === 'grab' ? GRAB : f.type === 'knife' ? KNIF : IMP;
          fighter(ctx, f.x + off, GY - f.jy, c, { face: f.face, small: f.type === 'imp', walk: f.walkT || 0, punch: f.st === 'hold' || (f.type === 'knife' && f.st === 'wind'), raise: f.type === 'knife' && f.st === 'wind' && f.h === 'high', fly: f.st === 'fly', crouch: f.type === 'knife' && f.st === 'wind' && f.h === 'low' });
        }
        if (!(P.inv > 0 && state === 'play' && Math.floor(clock * 20) % 2)) {
          const a = P.att, air = P.jy > 0;
          fighter(ctx, P.x + off, GY - P.jy, HERO, { face: P.face, crouch: P.crouch, walk: P.walkT, punch: a && a.type === 'punch' && a.t > 0.03 && a.t < 0.18, kick: a && a.type === 'kick' && a.t > 0.05 && a.t < 0.27, air, dead: state === 'dead', band: true });
        }
        for (const p of popups) api.text(ctx, p.s, p.x + off, p.y - p.t * 16, '#fff', 7, 'center');
        // HUD
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, TOP); ctx.fillStyle = '#c8a050'; ctx.fillRect(0, TOP - 1, W, 1);
        api.text(ctx, 'SCORE ' + api.pad(score), 4, 2, '#fff'); api.text(ctx, 'BEST ' + api.pad(Math.max(score, best)), W - 4, 2, '#ffd23b', 8, 'right');
        api.text(ctx, 'YOU', 4, 12, '#35e0d0'); bar(ctx, 30, 12, P.energy / 100, '#35e0d0');
        api.text(ctx, 'FOE', 4, 22, '#ff6b6b'); bar(ctx, 30, 22, boss.dead ? 0 : boss.hp / boss.max, '#ff6b6b');
        api.text(ctx, 'TERRACE ' + floor + '/5', W - 4, 12, '#ff9a3c', 8, 'right');
        api.text(ctx, 'TIME ' + Math.max(0, Math.ceil(timeLeft)), W - 4, 22, timeLeft < 20 ? '#ff3b3b' : '#9cc8ff', 8, 'right');
        for (let i = 0; i < lives - 1; i++) api.disc(ctx, 103 + i * 8, 15, 2, '#ffd23b');
        if (state === 'intro') { panel(ctx); api.text(ctx, 'TERRACE ' + floor + (loop ? '  ★' + loop : ''), W / 2, 84, '#ffd23b', 14, 'center'); api.text(ctx, dir < 0 ? '◀ GO LEFT' : 'GO RIGHT ▶', W / 2, 102, '#fff', 9, 'center'); }
        if (state === 'clear') { panel(ctx); api.text(ctx, 'TERRACE ' + floor + ' CLEAR!', W / 2, 82, '#ffd23b', 8, 'center'); api.text(ctx, 'BONUS ' + (P.bonus || 0), W / 2, 100, '#fff', 9, 'center'); }
        if (state === 'dead') { panel(ctx); api.text(ctx, timeLeft <= 0 ? 'TIME UP' : 'K.O.', W / 2, 88, '#ff3b3b', 14, 'center'); }
      },
    };

    function panel(ctx) { ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(24, 74, W - 48, 44); }
    function bar(ctx, x, y, v, c) { const n = Math.ceil(Math.max(0, Math.min(1, v)) * 12 - 0.001); for (let i = 0; i < 12; i++) { ctx.fillStyle = i < n ? c : '#2a2a34'; ctx.fillRect(x + i * 5, y, 4, 7); } }
    function drawBoss(ctx, off) {
      const b = boss, c = b.col, sx = b.x + off;
      fighter(ctx, sx, GY, c, { face: b.face, walk: b.walkT || 0, big: true, punch: b.st === 'swing', raise: b.st === 'wind', crouch: (b.st === 'swing' || b.st === 'wind') && b.h === 'low', dead: !!b.dead, stun: b.st === 'stun' });
      ctx.fillStyle = c.wpn;
      if (b.st === 'wind') { const y = b.h === 'high' ? GY - 44 : GY - 30; ctx.fillRect(sx - b.face * 6, y, 2, 26); }
      else if (b.st === 'swing') { const y = b.h === 'high' ? GY - 24 : GY - 5; ctx.fillRect(b.face > 0 ? sx + 4 : sx - 36, y, 32, 2); }
      else if (!b.dead) ctx.fillRect(sx - b.face * 7, GY - 34, 2, 32);
    }
    // outlined pixel fighter, feet at (x, gy)
    function fighter(ctx, x, gy, c, o) {
      const f = o.face >= 0 ? 1 : -1, s = o.small ? 0.7 : o.big ? 1.2 : 1, parts = [];
      const R = (col, rx, ry, w, h) => {
        const x0 = Math.round((f > 0 ? rx : -rx - w) * s), y0 = Math.round(ry * s);
        parts.push([col, x0, y0, Math.max(1, Math.round(w * s)), Math.max(1, Math.round(h * s))]);
      };
      const step = Math.floor(o.walk * 8) % 2;
      // hy = top of head
      const head = (hy) => {
        R(c.skin, -2, hy + 1, 8, 7); R(c.hair, -3, hy, 9, 3); R(c.hair, -3, hy + 3, 2, 3);
        if (c.knot) { R(c.hair, -5, hy - 1, 3, 3); R(c.hair, -2, hy - 2, 3, 2); }
        if (o.band) { R(c.band, -3, hy + 2, 9, 1); R(c.band, -6, hy + 3, 3, 1); R(c.band, -7, hy + 4, 2, 1); }
        if (c.horns) { R(c.horns, -2, hy - 3, 2, 3); R(c.horns, 3, hy - 3, 2, 3); }
        if (c.ears) { R(c.ears, -3, hy - 3, 3, 3); R(c.ears, 3, hy - 3, 3, 3); }
        R('#ffffff', 3, hy + 4, 2, 1); R('#101010', 4, hy + 4, 1, 1);
        if (c.beak) { R(c.beak, 5, hy + 5, 4, 2); }
      };
      const torso = (ty, h) => { R(c.gi, -4, ty, 10, h); R(c.belt, -4, ty + h - 2, 10, 2); R(c.skin, 2, ty, 2, 2); R('rgba(0,0,0,0.3)', -4, ty, 2, h - 2); };
      if (o.crouch) {
        R(c.pants, -6, -8, 13, 5); R(c.pants, -7, -5, 5, 5); R(c.pants, 3, -5, 4, 5); R('#1a1018', -7, -2, 5, 2); R('#1a1018', 4, -2, 5, 2);
        torso(-17, 10); head(-24);
        if (o.kick) { R(c.pants, 4, -5, 15, 4); R('#1a1018', 19, -6, 3, 5); }
        if (o.punch) { R(c.gi, 5, -15, 10, 3); R(c.skin, 15, -16, 4, 4); } else R(c.skin, 5, -13, 3, 3);
      } else if (o.air) {
        torso(-22, 11); head(-30);
        if (o.kick || o.punch) { R(c.pants, 1, -13, 17, 5); R('#1a1018', 18, -14, 3, 6); R(c.pants, -6, -12, 6, 7); }
        else { R(c.pants, -5, -12, 12, 5); R(c.pants, -6, -8, 5, 5); R(c.pants, 3, -8, 4, 3); }
        R(c.gi, 5, -20, 4, 3); R(c.skin, 8, -22, 3, 3);
      } else {
        if (o.kick) { R(c.pants, -4, -12, 5, 12); R('#1a1018', -4, -2, 6, 2); R(c.pants, 1, -17, 17, 5); R('#1a1018', 18, -18, 3, 6); }
        else {
          const k = step ? 2 : 0;
          R(c.pants, -5 - k, -12, 5, 11); R(c.pants, 1 + k, -12, 5, 11); R(c.pants, -4, -13, 10, 3);
          R('#1a1018', -5 - k, -2, 6, 2); R('#1a1018', 1 + k, -2, 6, 2);
        }
        torso(-23, 11); head(-31);
        if (o.punch) { R(c.gi, 4, -22, 11, 4); R(c.skin, 15, -23, 4, 5); }
        else if (o.raise) { R(c.gi, 4, -33, 4, 12); R(c.skin, 4, -37, 4, 4); }
        else { R(c.gi, 2, -21, 4, 7); R(c.skin, 3, -14, 4, 3); }
      }
      ctx.save(); ctx.translate(Math.round(x), Math.round(gy));
      if (o.fly) ctx.rotate(-f * 1.2);
      if (o.dead) ctx.rotate(-f * Math.PI / 2);
      ctx.fillStyle = '#0a0610'; for (const [col, px, py, w, h] of parts) if (col[0] === '#') ctx.fillRect(px - 1, py - 1, w + 2, h + 2);
      for (const [col, px, py, w, h] of parts) { ctx.fillStyle = col; ctx.fillRect(px, py, w, h); }
      ctx.restore();
    }
  },
});
