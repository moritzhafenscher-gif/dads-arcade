/* STAR SWARM — alien squadrons fly in, line up, and dive-bomb your fighter. */
Arcade.register({
  id: 'swarm', title: 'Star Swarm', w: 224, h: 288,
  controls: { pad: 'horiz', a: 'FIRE', hint: 'Move left/right, hold FIRE' },
  help: 'Shoot the aliens as they fly in and line up. Divers are worth double or more. The big violet commanders take two hits.',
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

    let score = 0, lives = 3, stage = 0, best = api.best, clock = 0, extra = [15000, 50000];
    let ship, shots, ebul, foes, booms, divT, spawnQ, stageT, deadT, sway = 0, msg = '', msgT = 0, form = 0, challenge = false, hits = 0, note = '', noteT = 0, caps = [], tripleT = 0, rapidT = 0, shield = false;
    const CAPS = { T: ['#ff6ba8', 'DREIFACH!'], R: ['#ffd23b', 'TURBO!'], S: ['#3bc8ff', 'SCHUTZSCHILD!'] };
    function take(k) { api.sfx.power(); api.fx.shout(CAPS[k][1], CAPS[k][0]); if (k === 'T') tripleT = 10; else if (k === 'R') rapidT = 10; else shield = true; }

    let off = 0;
    function slotPos(e) {
      const breathe = 1 + 0.07 * Math.sin(clock * 1.6);
      const c = e.col - 4.5, x = W / 2 + c * 17 * breathe + Math.sin(sway) * 14, y = 40 + e.row * 16 * (0.95 + 0.05 * breathe);
      if (form === 1) return { x, y: 40 + e.row * 12 + (4.5 - Math.abs(c)) * 7 }; // arrowhead
      if (form === 2) return { x: W / 2 + (c * 15 + Math.sign(c) * 13) + Math.sin(sway * 1.6) * 13, y: y + (e.col % 2) * 8 }; // two zig-zag wings
      if (form === 3) return { x, y: y + 6 + Math.sin(e.col * 0.8 + clock * 2.4) * 8 }; // rolling wave
      if (form === 4) return { x: W / 2 + c * (7 + e.row * 2.6) * breathe + Math.sin(sway) * 14, y }; // funnel
      if (form === 5) { const a = (e.col / 10) * Math.PI * 2 + clock * 0.5 * (e.row % 2 ? 1 : -1), rr = 26 + e.row * 14; return { x: W / 2 + Math.cos(a) * rr, y: 96 + Math.sin(a) * rr * 0.55 }; } // turning rings
      if (form === 6) return { x: x + Math.sin(clock * 1.8 + e.row) * 14, y: y + 4 }; // swaying rows
      if (form === 7) return { x, y: y + (Math.abs(c) < 2.5 ? 20 : 0) + Math.sin(clock * 3 + Math.abs(c)) * 3 }; // crown
      return { x, y: y + Math.abs(c) * 3.5 }; // arc
    }
    function newStage() {
      stage++; foes = []; spawnQ = []; shots = []; ebul = []; divT = 1.5;
      msg = 'WAVE ' + stage; msgT = 2.2;
      challenge = stage % 4 === 3; hits = 0;
      if (challenge) { // bonus wave: they only fly past, hit as many as you can
        msg = 'BONUS WAVE!';
        for (let g = 0; g < 4; g++) {
          const side = g % 2 ? 1 : -1, high = g < 2, kind = ['drone', 'wasp', 'wasp', 'boss'][g];
          const a = { x: W / 2 + side * 130, y: high ? 60 : 190 }, b = { x: W / 2 - side * 40, y: high ? 250 : 20 }, c = { x: W / 2 - side * 70, y: high ? 20 : 220 }, d = { x: W / 2 - side * 140, y: high ? 110 : 60 };
          for (let i = 0; i < 8; i++) spawnQ.push({ t: 1.8 + g * 3 + i * 0.22, e: { kind, row: 0, col: i, hp: 1, st: 'fly', p: 0, path: [a, b, c], end: d, x: a.x, y: a.y, a: 0 } });
        }
        stageT = 0; return;
      }
      form = (stage - 1 - Math.floor((stage + 1) / 4) + off) % 8;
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
    function resetShip() { ship = { x: W / 2, alive: true, cool: 0 }; deadT = 0; }
    resetShip(); newStage();
    const addScore = (n) => { score += n; if (extra.length && score >= extra[0]) { extra.shift(); lives++; api.sfx.life(); } };
    function boom(x, y, big) { booms.push({ x, y, t: 0, big }); }
    booms = [];

    function startDive(e, lead) {
      api.sfx.whistle();
      e.st = 'dive'; e.a = -Math.PI / 2; e.turn = (e.x < W / 2 ? -1 : 1) * 4.2; e.dt = 0; e.shotsLeft = api.irnd(0, 1 + Math.min(2, stage >> 1)); e.lead = lead;
    }

    return {
      get score() { return score; },
      get theme() { return form; },
      start(n) { off = n - 1; stage--; newStage(); },
      get dbg() { return { ship, foes, form, challenge, shots, caps, take, goto(n) { stage = n - 1; newStage(); } }; },
      update(dt) {
        clock += dt; stageT += dt; sway += dt * 0.9; if (msgT > 0) msgT -= dt;
        for (const s of stars) { s.y += s.v * dt; if (s.y > H) { s.y = 0; s.x = Math.random() * W; } }
        for (const q of spawnQ) if (!q.done && stageT >= q.t) { q.done = true; foes.push(q.e); }
        const I = api.input;
        // ship
        if (ship.alive) {
          const mv = (I.held.right ? 1 : 0) - (I.held.left ? 1 : 0);
          ship.x = api.clamp(ship.x + mv * 100 * dt, 8, W - 8);
          ship.cool -= dt;
          if (tripleT > 0) tripleT -= dt; if (rapidT > 0) rapidT -= dt;
          const limit = (rapidT > 0 ? 5 : 2) * (tripleT > 0 ? 3 : 1);
          if (I.held.a && ship.cool <= 0 && shots.length < limit) { for (const vx of tripleT > 0 ? [-55, 0, 55] : [0]) shots.push({ x: ship.x, y: PY - 6, vx }); ship.cool = rapidT > 0 ? 0.09 : 0.18; api.sfx.shoot(); }
        } else {
          deadT -= dt;
          if (deadT <= 0) {
            if (lives <= 0) { api.over(score); return; }
            if (!foes.some(e => e.st === 'dive')) resetShip();
          }
        }
        for (const s of shots) { s.y -= 320 * dt; s.x += (s.vx || 0) * dt; }
        for (const c of caps) { c.y += 55 * dt; if (ship.alive && Math.abs(c.x - ship.x) < 11 && Math.abs(c.y - PY) < 9) { c.gone = true; take(c.k); } }
        caps = caps.filter(c => !c.gone && c.y < H + 8);
        shots = shots.filter(s => s.y > -8);
        // foes
        const allIn = spawnQ.every(q => q.done) && foes.every(e => e.st === 'form' || e.st === 'dive' || e.st === 'toSlot');
        if (allIn && ship.alive) {
          divT -= dt;
          if (divT <= 0) {
            divT = Math.max(0.7, 2.6 - stage * 0.25) * api.rnd(0.6, 1.3);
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
            if (e.y > H + 12 || e.x < -20 || e.x > W + 20) { e.x = sp.x; e.y = -16; e.st = 'toSlot'; }
          }
          // hits
          for (const s of shots) {
            if (!s.hit && Math.abs(s.x - e.x) < 7 && Math.abs(s.y - e.y) < 6) {
              s.hit = true; e.hp--;
              if (e.hp <= 0 && challenge) hits++;
              if (e.hp <= 0) {
                e.dead = true; const k = kinds[e.kind]; addScore(e.st === 'dive' ? (e.kind === 'boss' ? 400 : k.pts * 2) : k.pts);
                boom(e.x, e.y, e.kind === 'boss'); api.sfx[e.kind === 'boss' ? 'boom' : 'small']();
                api.fx.hit(e.x, e.y, e.kind === 'boss' ? ['#9a5cff', '#d2b8ff'] : e.kind === 'wasp' ? ['#ff7a1f', '#ffc27a'] : ['#35e0d0', '#c8fff8'], { big: e.kind === 'boss' });
                if (caps.length < 2 && (e.kind === 'boss' || Math.random() < 0.05)) caps.push({ x: e.x, y: e.y, k: api.pick(['T', 'R', 'S']) });
              } else api.sfx.clang();
            }
          }
          if (ship.alive && !e.dead && e.st !== 'fly' && Math.abs(e.x - ship.x) < 9 && Math.abs(e.y - PY) < 8) { e.dead = true; boom(e.x, e.y); killShip(); }
        }
        shots = shots.filter(s => !s.hit);
        foes = foes.filter(e => !e.dead);
        for (const b of ebul) { b.x += b.vx * dt; b.y += b.vy * dt; if (ship.alive && Math.abs(b.x - ship.x) < 5 && Math.abs(b.y - PY) < 6) { b.y = H + 99; killShip(); } }
        ebul = ebul.filter(b => b.y < H + 5);
        for (const b of booms) b.t += dt;
        booms = booms.filter(b => b.t < 0.5);
        if (!foes.length && spawnQ.every(q => q.done) && ship.alive) {
          if (challenge) { const bonus = hits * 100 + (hits === 32 ? 3000 : 0); addScore(bonus); note = (hits === 32 ? 'PERFECT! ' : hits + ' HITS ') + bonus; noteT = 2.5; }
          api.sfx.win(); api.sfx.warp(); newStage();
        }
        if (noteT > 0) noteT -= dt;
      },
      draw(ctx) {
        for (const s of stars) if ((Math.floor(clock * 3 + s.x) % 5)) { ctx.fillStyle = s.c; ctx.fillRect(s.x, s.y, 1, 1); }
        const fr = Math.floor(clock * 3) % 2;
        for (const e of foes) {
          const spr = e.kind === 'boss' && e.hp === 1 && !challenge ? hurtBoss[0] : kinds[e.kind].f[e.st === 'form' ? fr : 0];
          ctx.save(); ctx.translate(Math.round(e.x), Math.round(e.y));
          if (e.st !== 'form') ctx.rotate(e.a + Math.PI / 2);
          api.spr(ctx, spr, -Math.floor(spr.width / 2), -Math.floor(spr.height / 2)); ctx.restore();
        }
        for (const s of shots) { const x = Math.round(s.x), y = Math.round(s.y); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y - 4, 1, 4); ctx.fillStyle = '#35e0d0'; ctx.fillRect(x - 1, y, 3, 3); }
        for (const b of ebul) { const x = Math.round(b.x), y = Math.round(b.y); api.disc(ctx, x, y, 2, '#ff3b7b'); ctx.fillStyle = Math.floor(clock * 12) % 2 ? '#ffffff' : '#ffe24a'; ctx.fillRect(x, y, 1, 1); }
        for (const b of booms) {
          const k = Math.min(1, b.t / 0.5), r = Math.round((b.big ? 14 : 9) * Math.sin(k * Math.PI / 2 + 0.2)), bx = Math.round(b.x), by = Math.round(b.y);
          if (k < 0.3) { api.disc(ctx, bx, by, Math.max(1, r), '#ffe24a'); api.disc(ctx, bx, by, Math.max(0, r - 3), '#ffffff'); }
          for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6 + (i % 2) * 0.2, d = r * (i % 2 ? 1 : 0.6); ctx.fillStyle = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? '#ffb020' : '#ff3b3b'; const sz = k < 0.6 && i % 2 ? 2 : 1; ctx.fillRect(Math.round(bx + Math.cos(a) * d), Math.round(by + Math.sin(a) * d), sz, sz); }
        }
        for (const c of caps) { const x = Math.round(c.x), y = Math.round(c.y); api.disc(ctx, x, y, 6, Math.floor(clock * 8) % 2 ? '#ffffff' : CAPS[c.k][0]); api.disc(ctx, x, y, 4, CAPS[c.k][0]); api.text(ctx, c.k, x, y - 3, '#000000', 7, 'center'); }
        if (ship.alive) api.spr(ctx, shipS, ship.x - 6, PY - 5);
        if (ship.alive && shield) { ctx.fillStyle = '#3bc8ff'; for (let i = 0; i < 26; i++) { const a = i / 26 * Math.PI * 2 + clock * 2; ctx.fillRect(Math.round(ship.x + Math.cos(a) * 11), Math.round(PY + Math.sin(a) * 9), 1, 1); } }
        // HUD
        api.text(ctx, 'SCORE', 4, 1, '#35e0d0'); api.text(ctx, api.pad(score), 4, 10, '#fff');
        api.text(ctx, 'BEST', W - 4, 1, '#ff8a1f', 8, 'right'); api.text(ctx, api.pad(Math.max(best, score)), W - 4, 10, '#fff', 8, 'right');
        for (let i = 0; i < lives - (ship.alive ? 1 : 0); i++) { ctx.fillStyle = '#1fc8b8'; ctx.fillRect(5 + i * 10, H - 8, 7, 4); ctx.fillStyle = '#ff8a1f'; ctx.fillRect(8 + i * 10, H - 11, 1, 3); }
        api.text(ctx, 'WAVE ' + stage, W - 4, H - 10, '#ffd23b', 7, 'right');
        if (msgT > 0) api.text(ctx, msg, W / 2, 150, '#3bc8ff', 12, 'center');
        if (noteT > 0) api.text(ctx, note, W / 2, 168, '#ffd23b', 10, 'center');
        if (!ship.alive && lives > 0 && deadT <= 0) api.text(ctx, 'READY', W / 2, 160, '#ff3b3b', 11, 'center');
      },
    };
    function killShip() {
      if (!ship.alive) return;
      if (shield) { shield = false; api.sfx.clang(); api.fx.ring(ship.x, PY, '#3bc8ff', 30); api.fx.shake(4); return; }
      tripleT = rapidT = 0;
      ship.alive = false; lives--; deadT = 2.2; boom(ship.x, PY, true); api.sfx.boom(); api.sfx.die(); api.vibrate(200); ebul = [];
    }
  },
});
