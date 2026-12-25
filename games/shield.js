/* CITY SHIELD — tap the sky to launch fireworks and save the five villages from falling meteors. */
Arcade.register({
  id: 'shield', title: 'City Shield', w: 224, h: 256,
  controls: { pad: 'none', hint: 'Tap the sky where you want an explosion. Catch meteors in the burst!' },
  help: 'Tap anywhere in the sky. The nearest launcher fires a firework that bursts where you tapped. Any meteor caught in the burst is destroyed, and chain reactions count. Save your villages!',
  previewFrames: 260,
  create(api) {
    const W = 224, H = 256, GY = 236;
    let score = 0, wave = 0, best = api.best, clock = 0, nextCity = 10000;
    let cities = [16, 76, 112, 148, 208].map(x => ({ x, alive: true }));
    let bases = [46, 178].map(x => ({ x, ammo: 14, alive: true }));
    let foes, ours, blasts, toSpawn, spawnT, state, stT, tally;

    const LANDS = [
      { c: [16, 76, 112, 148, 208], b: [46, 178] }, { c: [44, 76, 112, 148, 180], b: [14, 210] },
      { c: [16, 48, 80, 144, 208], b: [112, 176] }, { c: [16, 48, 144, 176, 208], b: [80, 112] },
      { c: [14, 46, 112, 178, 210], b: [80, 144] }, { c: [58, 90, 122, 154, 186], b: [20, 210] },
      { c: [16, 48, 80, 112, 144], b: [180, 210] }, { c: [40, 72, 104, 152, 184], b: [14, 128, 210] },
    ];
    // eight missions of a different kind, with their own land, attackers and pictures
    const spot = (x, y) => ({ x, y });
    const hill = (x) => GY - Math.max(0, Math.round(62 * Math.sin((x - 12) / 200 * Math.PI) ** 2 * (0.75 + 0.25 * Math.cos(x / 15))));
    const hitBy = (o, rad) => blasts.find(b => b.ours && !(b.seen || (b.seen = new Set())).has(o) && blastR(b) > 0 && Math.hypot(o.x - b.x, o.y - b.y) < blastR(b) + rad);
    const wound = (o, rad, pts) => { const b = hitBy(o, rad); if (!b) return false; b.seen.add(o); o.hp--; score += pts * mult(); api.sfx.small(); api.fx.hit(o.x, o.y, ['#ff8a1f', '#ffe24a']); return o.hp <= 0; };
    const SPECIALS = [
      { name: 'SKY ISLAND', note: 'ANGRIFF VON ALLEN SEITEN!', c: [76, 94, 112, 130, 148].map(x => spot(x, 146)), b: [spot(52, 146), spot(172, 146)],
        from() { const k = api.irnd(0, 3); return k === 0 ? [api.rnd(10, 214), 18] : k === 1 ? [-6, api.rnd(30, 230)] : k === 2 ? [W + 6, api.rnd(30, 230)] : [api.rnd(10, 214), H + 4]; },
        ground(g) { g.fillStyle = '#6a4a2a'; for (let y = 0; y < 34; y++) g.fillRect(40 + y * 2 + (y % 5), 152 + y, Math.max(0, 144 - y * 4), 1); g.fillStyle = '#2a7a3a'; g.fillRect(40, 146, 144, 7); g.fillStyle = '#4ab85a'; g.fillRect(40, 146, 144, 2); } },
      { name: 'THE MOUNTAINS', note: 'DOERFER AM BERG', c: [24, 68, 112, 156, 200].map(x => spot(x, hill(x))), b: [46, 178].map(x => spot(x, hill(x))),
        ground(g) { for (let x = 0; x < W; x++) { const y = hill(x); g.fillStyle = '#3a4a3a'; g.fillRect(x, y, 1, GY - y); g.fillStyle = '#8aa88a'; g.fillRect(x, y, 1, 2); if (y < GY - 46) { g.fillStyle = '#e8f4ff'; g.fillRect(x, y + 2, 1, GY - 46 - y); } } } },
      { name: 'SAUCER RAID', note: 'UNTERTASSEN WERFEN BOMBEN!', toSpawn: 0,
        init() { st.ships = []; st.left = 7 + wave; st.t = 0.5; },
        busy: () => st.left > 0 || st.ships.length > 0,
        step(dt) {
          if ((st.t -= dt) <= 0 && st.left > 0) { st.left--; st.t = 2.2; const d = Math.random() < 0.5 ? 1 : -1; st.ships.push({ x: d > 0 ? -10 : W + 10, y: api.rnd(34, 100), d, hp: 1, drop: api.rnd(0.6, 1.6) }); }
          for (const u of st.ships) { u.x += u.d * (32 + wave * 2) * dt; if ((u.drop -= dt) <= 0 && u.x > 8 && u.x < W - 8) { u.drop = api.rnd(1.6, 2.6); launchEnemy(u.x, u.y + 4, true); } if (wound(u, 8, 100) || u.x < -14 || u.x > W + 14) u.gone = true; }
          st.ships = st.ships.filter(u => !u.gone);
        },
        draw(ctx) { for (const u of st.ships) { const x = Math.round(u.x), y = Math.round(u.y); ctx.fillStyle = '#c83a8a'; ctx.fillRect(x - 9, y, 19, 4); ctx.fillRect(x - 6, y + 4, 13, 2); ctx.fillStyle = '#ff8ad0'; ctx.fillRect(x - 4, y - 4, 9, 4); ctx.fillStyle = Math.floor(clock * 8) % 2 ? '#ffe04a' : '#ffffff'; for (let i = -7; i <= 7; i += 4) ctx.fillRect(x + i, y + 1, 2, 2); } } },
      { name: 'THE METEOR KING', note: 'TRIFF DEN RIESEN OFT!', toSpawn: 6,
        init() { st.king = { x: api.rnd(60, 164), y: 6, hp: 9 + wave, max: 9 + wave }; },
        busy: () => st.king.hp > 0,
        step(dt) {
          const k = st.king; if (k.hp <= 0) return;
          k.y += (4.6 + wave * 0.25) * dt;
          if (wound(k, 14, 50)) { score += 1000; api.sfx.boom(); api.sfx.coin(); for (let i = 0; i < 4; i++) explode(k.x + api.rnd(-14, 14), k.y + api.rnd(-12, 12), 14, true); api.fx.flash('#ffffff', 0.3); return; }
          if (k.y > GY - 16) { k.hp = 0; api.sfx.boom(); api.fx.flash('#ff3b3b', 0.5); api.fx.shake(10); explode(k.x, GY - 10, 34, false); for (const c of cities) if (Math.abs(c.x - k.x) < 44) c.alive = false; for (const b of bases) if (Math.abs(b.x - k.x) < 30) { b.alive = false; b.ammo = 0; } }
        },
        draw(ctx) { const k = st.king; if (k.hp <= 0) return; const x = Math.round(k.x), y = Math.round(k.y); for (let i = 1; i < 5; i++) api.disc(ctx, x + Math.sin(clock * 9 + i) * 3, y - i * 7, 12 - i * 2, i % 2 ? '#ff7a1f' : '#ffd23b'); api.disc(ctx, x, y, 15, '#2a0a00'); api.disc(ctx, x, y, 13, '#a8502a'); api.disc(ctx, x - 4, y - 4, 5, '#d88a4a'); api.disc(ctx, x + 5, y + 4, 3, '#5a2410'); ctx.fillStyle = '#300000'; ctx.fillRect(62, 24, 100, 3); ctx.fillStyle = '#ff5a2a'; ctx.fillRect(62, 24, Math.round(100 * k.hp / k.max), 3); } },
      { name: 'FROM THE SIDES', note: 'SIE KOMMEN FLACH VON DER SEITE!',
        from() { return [Math.random() < 0.5 ? -6 : W + 6, api.rnd(24, 130)]; } },
      { name: 'RUBBER METEORS', note: 'SIE PRALLEN VON DEN WAENDEN AB!', bounce: true },
      { name: 'THE SKY DRAGON', note: 'DER HIMMELSDRACHE!', toSpawn: 4,
        init() { st.seg = Array.from({ length: 12 }, (_, i) => ({ i, x: -30, y: -30, hp: i === 0 ? 3 : 1 })); st.t = 0; st.drop = 3; },
        busy: () => st.seg.length > 0,
        step(dt) {
          st.t += dt;
          for (const s of st.seg) { const u = st.t - s.i * 0.2; s.x = W / 2 - Math.cos(u * 0.55) * 128; s.y = 66 + Math.sin(u * 1.7) * 30 + Math.min(40, u * 1.4); if (u < 0) s.x = -40; if (wound(s, 5, 60)) s.gone = true; }
          st.seg = st.seg.filter(s => !s.gone);
          const head = st.seg[0];
          if (head && (st.drop -= dt) <= 0 && head.x > 12 && head.x < W - 12) { st.drop = 2; launchEnemy(head.x, head.y + 6, true); }
        },
        draw(ctx) { for (let k = st.seg.length - 1; k >= 0; k--) { const s = st.seg[k], x = Math.round(s.x), y = Math.round(s.y); api.disc(ctx, x, y, k === 0 ? 8 : 6, '#0e3a14'); api.disc(ctx, x, y, k === 0 ? 6 : 4, k % 2 ? '#3ab84a' : '#8ae05a'); if (k === 0) { ctx.fillStyle = '#ffe04a'; ctx.fillRect(x - 3, y - 3, 2, 2); ctx.fillRect(x + 2, y - 3, 2, 2); ctx.fillStyle = '#ff5a2a'; ctx.fillRect(x - 2, y + 2, 5, 2); } } } },
      { name: 'ROLLING LAUNCHER', note: 'EIN WERFER, DER FAEHRT!', b: [spot(112, GY)], c: [20, 66, 112, 158, 204].map(x => spot(x, GY)), ammo: 30,
        step() { const b = bases[0]; if (b.alive) b.x = W / 2 + Math.sin(clock * 0.9) * 84; } },
    ];
    // homelands and missions take turns; "tune" keeps every land's own music
    const LIST = [];
    LANDS.forEach((l, i) => { LIST.push({ c: l.c.map(x => spot(x, GY)), b: l.b.map(x => spot(x, GY)), sky: i, tune: i }); if (SPECIALS[i]) LIST.push(Object.assign(SPECIALS[i], { sky: (i + 3) % LANDS.length, tune: LANDS.length + i })); });
    const D = api.diff, pace = D ? D.pace : 1, need = D ? [3, 3, 4][D.tier] : 1; // villages that must survive a level
    const blast = D ? [21, 17, 14][D.tier] : 17;
    let fired = 0; // rockets launched: a level is never won by just watching
    let mission = LIST[0], st = {}, lands = [], bonus = 0;
    let off = 0;
    function newWave() {
      wave++; foes = [];
      mission = LIST[(wave - 1 + off) % LIST.length]; st = {}; // every wave is defended somewhere else
      const all = mission.c || LIST[0].c, guns = mission.b || LIST[0].b;
      cities = all.map((s, i) => ({ x: s.x, y: s.y, alive: cities[i] ? cities[i].alive : true })); ours = []; blasts = [];
      bases = guns.map(s => ({ x: s.x, y: s.y, alive: true, ammo: (mission.ammo || 14) + Math.min(6, wave - 1) + (D ? [10, 3, 1][D.tier] : 0) })); // later waves send more meteors
      toSpawn = mission.toSpawn !== undefined ? mission.toSpawn : 10 + wave * 2; if (D) toSpawn = Math.round(toSpawn * [0.95, 1.35, 1.8][D.tier]); spawnT = 1.5; state = 'play'; stT = 0; tally = null;
      if (mission.init) mission.init();
    }
    const village = api.sprite(['.....O............', '....OrO......g....', '...OrrrO....ggg...', '..OrrrrrO..ggggg..', '.OrrrrrrrO.ggggg..', 'OOOOOOOOOOO.gtg...', '.OwwwwwwwO...t....', '.OwyywyywO.ObbbbO.', '.OwyywyywOObbbbbbO', '.OwwwwwwwOOOOOOOOO', '.OwwwddwwO.OccccO.', '.OwwwddwwO.OcyycO.', '.OwwwddwwO.OcyycO.', '.OOOOOOOOO.OOOOOO.'],
      { O: '#101018', r: '#e8503a', w: '#f0e0c0', y: '#ffd23b', d: '#6a3a1a', g: '#2a9a4a', t: '#6a3a1a', b: '#4a7ad8', c: '#c8b898' });
    const rubble = api.sprite(['......O..O........', '..O..OwO.O...OO...', '.OdOOOwwOdO.OrrO..', 'OdddOdOOOdddOOddO.', 'OOOOOOOOOOOOOOOOOO'], { O: '#101018', d: '#5a4a3a', w: '#8a7a6a', r: '#8a3a2a' });
    const meteor = api.sprite(['..OOO..', '.OylO..', 'OylrrO.', 'OlrrdrO', '.OrdrrO', '..OrrO.', '...OO..'], { O: '#2a0a00', y: '#ffffc0', l: '#ffb03a', r: '#a8502a', d: '#5a2410' });
    const night = [['#060a24', '#0e1640', '#1a2458'], ['#14062a', '#2a1048', '#441a62'], ['#04181c', '#0a2a30', '#124044'], ['#200a14', '#3a1220', '#58202a'], ['#2a1400', '#6a3a08', '#c8781a'], ['#000000', '#05050f', '#0c0c24'], ['#1a2a4a', '#3a5a8a', '#8ab0d8'], ['#001a10', '#00402a', '#107a4a']].map(sky => api.canvas(W, H, g => {
      sky.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, i * 80, W, 80); });
      for (let i = 0; i < 50; i++) { g.fillStyle = i % 4 ? '#5a6090' : '#ffffff'; g.fillRect((i * 71) % W, (i * 43) % 190, 1, 1); }
      for (let x = 0; x < W; x++) { g.fillStyle = '#0c1a14'; const y = GY - 10 - Math.round(Math.sin(x / 23) * 5 + Math.sin(x / 9) * 2); g.fillRect(x, y, 1, GY - y); }
      g.fillStyle = '#2a7a3a'; g.fillRect(0, GY, W, H - GY); g.fillStyle = '#4ab85a'; g.fillRect(0, GY, W, 1);
      for (let i = 0; i < 120; i++) { g.fillStyle = '#1f5a2c'; g.fillRect((i * 37) % W, GY + 2 + (i * 13) % (H - GY - 2), 2, 1); }
    }));
    newWave();
    const mult = () => Math.min(6, 1 + Math.floor((wave - 1) / 2));
    function targets() { return [...cities.filter(c => c.alive), ...bases.filter(b => b.alive)]; }
    function launchEnemy(x0, y0, delayParent) {
      const t = targets(); if (!t.length) return;
      const aim = api.pick(t), tx = aim.x + api.rnd(-3, 3), ty = aim.y, sp = 14 + wave * 3.2;
      const bouncy = mission.bounce && !delayParent, wx = bouncy ? tx + (tx < W / 2 ? -W : W) * 0.9 : tx; // bouncers aim at a mirror image of the target
      const d = Math.hypot(wx - x0, ty - y0) || 1;
      if (Math.random() < 0.35) api.sfx.whistle();
      foes.push({ x0, y0, x: x0, y: y0, tx, ty, bouncy, vx: (wx - x0) / d * sp, vy: (ty - y0) / d * sp, split: !delayParent && !mission.from && (wave >= 2 || (D && D.tier > 0)) && Math.random() < (D && D.tier === 2 ? 0.34 : 0.15 + wave * 0.03) ? api.rnd(70, 140) : 0 });
    }
    function explode(x, y, r, ours) { blasts.push({ x, y, t: 0, r, ours }); }

    return {
      get score() { return score; },
      get theme() { return mission.tune; },
      start(n) { off = n - 1; wave--; cities.forEach(c => { c.alive = true; }); newWave(); },
      get dbg() { return { foes, ours, blasts, cities, bases, state, mission, st, toSpawn, win() { fired++; toSpawn = 0; foes.length = 0; ours.length = 0; blasts.length = 0; mission = Object.assign({}, mission, { busy: null, step: null }); } }; },
      update(dt) {
        clock += dt;
        if (state === 'tally') { stT -= dt; if (stT <= 0) { const saved = cities.filter(c => c.alive).length; if (saved < (D ? need : 1) || (D && !fired)) { api.over(score); return; } if (D) { api.clear(); return; } newWave(); } return; }
        // taps
        for (const tp of api.input.taps) {
          if (!mission.from) tp.y = Math.min(tp.y, GY - 20); // a tap near the ground still fires
          const avail = bases.filter(b => b.alive && b.ammo > 0).sort((a, b) => Math.abs(a.x - tp.x) - Math.abs(b.x - tp.x));
          if (!avail.length) { api.sfx.tone(120, 0.1, 'square', 0.08); continue; }
          const b = avail[0]; b.ammo--; fired++;
          const sp = 290, y0 = b.y - 8, d = Math.hypot(tp.x - b.x, tp.y - y0) || 1;
          ours.push({ x: b.x, y: y0, x0: b.x, y0, tx: tp.x, ty: tp.y, vx: (tp.x - b.x) / d * sp, vy: (tp.y - y0) / d * sp, t: d / sp });
          api.sfx.rocket();
        }
        // spawn enemies
        if (toSpawn > 0) {
          spawnT -= dt * pace;
          if (spawnT <= 0) {
            const n = Math.min(toSpawn, api.irnd(1, 2 + Math.floor(wave / 3)));
            for (let i = 0; i < n; i++) launchEnemy(...(mission.from ? mission.from() : [api.rnd(10, W - 10), 22])); // below the score line
            toSpawn -= n; spawnT = api.rnd(1.2, 3.2) / (1 + wave * 0.08);
          }
        }
        if (mission.step) mission.step(dt * pace);
        for (const o of ours) { o.t -= dt; o.x += o.vx * dt; o.y += o.vy * dt; if (o.t <= 0) { o.done = true; explode(o.tx, o.ty, blast, true); api.sfx.firework(); } }
        ours = ours.filter(o => !o.done);
        for (const f of foes) {
          f.x += f.vx * dt * pace; f.y += f.vy * dt * pace;
          if (f.split && f.y >= f.split) { f.dead = true; const n = api.irnd(2, 3); for (let i = 0; i < n; i++) launchEnemy(f.x, f.y, true); continue; }
          if (f.bouncy && ((f.x < 3 && f.vx < 0) || (f.x > W - 3 && f.vx > 0))) { f.vx = -f.vx; f.x0 = f.x; f.y0 = f.y; api.sfx.bounce(200); }
          for (const b of blasts) { const r = blastR(b); if (r > 0 && Math.hypot(f.x - b.x, f.y - b.y) < r) { f.dead = true; if (b.ours) score += 25 * mult(); explode(f.x, f.y, 10, b.ours); api.fx.hit(f.x, f.y, ['#ff8a1f', '#ffe24a']); api.sfx.small(); break; } }
          // it lands when it reaches the height or the point it was aimed at
          if (!f.dead && (mission.from ? (f.tx - f.x) * f.vx + (f.ty - 4 - f.y) * f.vy <= 0 : f.y >= f.ty - 2)) {
            f.dead = true; const hy = f.ty - 4; explode(f.x, hy, 14, false); api.fx.burst(f.x, hy, ['#ff3b3b', '#ffb03a', '#ffffff'], 30, 110); api.fx.flash('#ff8a1f', 0.25); api.sfx.boom(); api.vibrate(80);
            for (const c of cities) if (c.alive && Math.abs(c.x - f.x) < 9 && Math.abs(c.y - f.ty) < 14) c.alive = false;
            for (const b of bases) if (b.alive && Math.abs(b.x - f.x) < 10 && Math.abs(b.y - f.ty) < 14) { b.alive = false; b.ammo = 0; }
          }
        }
        foes = foes.filter(f => !f.dead);
        for (const b of blasts) b.t += dt;
        blasts = blasts.filter(b => b.t < 1.3);
        while (score >= nextCity) { nextCity += 10000; bonus++; } // bonus villages wait until one is lost
        if (bonus) { const dead = cities.find(c => !c.alive); if (dead) { bonus--; dead.alive = true; api.sfx.life(); } }
        const noCities = !cities.some(c => c.alive);
        if (noCities) { toSpawn = 0; foes.length = 0; } // nothing left to save: finish at once
        if ((noCities || (toSpawn <= 0 && !(mission.busy && mission.busy()))) && !foes.length && !ours.length && !blasts.length) {
          const m = mult(), ammo = bases.reduce((s, b) => s + b.ammo, 0), alive = cities.filter(c => c.alive).length;
          tally = { ammo, alive, m, pts: alive ? (ammo * 5 + alive * 100) * m : 0 }; score += tally.pts;
          state = 'tally'; stT = 3; if (alive) api.sfx.win(); else api.sfx.die();
        }
      },
      draw(ctx) {
        ctx.drawImage(night[mission.sky], 0, 0);
        if (mission.ground) mission.ground(ctx);
        for (const b of bases) { // firework stands
          const bx = Math.round(b.x);
          api.box(ctx, bx - 10, b.y - 6, 20, 6, b.alive ? '#8a4a2a' : '#3a3a3a', b.alive ? '#c07a4a' : '#5a5a5a', b.alive ? '#4a2410' : '#202020', '#101018');
          if (!b.alive) { api.text(ctx, 'X', bx, b.y - 17, '#ff3b3b', 10, 'center'); continue; }
          for (let i = 0; i < b.ammo; i++) { const x = bx - 15 + (i % 10) * 3, y = b.y + 3 + Math.floor(i / 10) * 5; ctx.fillStyle = '#ff5a5a'; ctx.fillRect(x, y + 1, 2, 4); ctx.fillStyle = '#ffd23b'; ctx.fillRect(x, y, 2, 1); }
          api.box(ctx, bx - 3, b.y - 12, 6, 6, '#5a5e70', '#a0a4b8', '#2a2e40', '#101018');
        }
        if (state === 'play') bases.forEach(b => { if (b.alive && b.ammo <= 3) api.text(ctx, b.ammo ? 'LOW' : 'OUT', b.x, b.y - 24, '#ff3b3b', 7, 'center'); });
        ctx.imageSmoothingEnabled = false;
        for (const c of cities) { if (c.alive) api.spr(ctx, village, c.x - 9, c.y - 14); else ctx.drawImage(rubble, c.x - 9, c.y - 10, rubble.width, rubble.height * 2); } // taller rubble reads on the grass
        if (mission.draw) mission.draw(ctx);
        // meteors and rockets
        for (const f of foes) {
          const d = Math.hypot(f.vx, f.vy) || 1, ux = f.vx / d, uy = f.vy / d;
          for (let k = 3; k < 30; k += 2) { if (f.y - uy * k < f.y0) break; ctx.fillStyle = k < 9 ? '#ffd23b' : k < 18 ? '#ff7a1f' : '#8a2a2a'; const s = k < 9 ? 2 : 1; ctx.fillRect(Math.round(f.x - ux * k), Math.round(f.y - uy * k), s, s); }
          api.spr(ctx, meteor, f.x - 3, f.y - 3);
        }
        for (const o of ours) {
          api.line(ctx, o.x - o.vx * 0.05, o.y - o.vy * 0.05, o.x, o.y, '#ffe0a0'); ctx.fillStyle = '#ffffff'; ctx.fillRect(Math.round(o.x) - 1, Math.round(o.y) - 1, 3, 3);
          if (Math.floor(clock * 8) % 2) { ctx.fillStyle = '#9cf0ff'; for (const [dx, dy] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) ctx.fillRect(o.tx + dx, o.ty + dy, 1, 1); }
        }
        for (const b of blasts) {
          const r = blastR(b); if (r <= 0) continue;
          const hue = ['#ff5ac8', '#5affc0', '#ffd23b', '#6ab8ff'][Math.floor(b.x + b.y) % 4];
          api.disc(ctx, b.x, b.y, Math.round(r * 0.35), '#ffffff');
          for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8; for (const [k, col] of [[1, hue], [0.72, '#ffffff'], [0.52, hue]]) { ctx.fillStyle = col; const s = k === 1 ? 2 : 1; ctx.fillRect(Math.round(b.x + Math.cos(a + k) * r * k), Math.round(b.y + Math.sin(a + k) * r * k), s, s); } }
        }
        ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, 0, W, 13);
        api.text(ctx, api.pad(score), 4, 3, '#ff3b3b', 9); api.text(ctx, 'HI ' + api.pad(Math.max(best, score)), W - 4, 3, '#ffd23b', 8, 'right');
        api.text(ctx, 'WAVE ' + wave + '  x' + mult(), W / 2, 14, '#3bc8ff', 7, 'center');
        if (D && state === 'play' && clock < 3.5) api.text(ctx, 'RETTE ' + need + (need > 1 ? ' DOERFER' : ' DORF'), W / 2, 36, '#ffd23b', 9, 'center');
        if (state === 'play' && clock < 2.5 && wave === 1) api.text(ctx, 'TAP THE SKY TO FIRE', W / 2, 100, '#fff', 9, 'center');
        if (state === 'play' && mission.note && spawnT > -1 && clock - (st.born || (st.born = clock)) < 2.8) { ctx.fillStyle = 'rgba(0,0,0,.72)'; ctx.fillRect(8, 110, W - 16, 26); api.text(ctx, mission.name, W / 2, 113, '#ff8a1f', 8, 'center'); api.text(ctx, mission.note, W / 2, 124, '#ffffff', 8, 'center'); }
        if (state === 'tally' && tally) {
          ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(30, 80, W - 60, 64);
          if (tally.alive) {
            api.text(ctx, 'WAVE ' + wave + ' SAVED!', W / 2, 86, '#ffd23b', 10, 'center');
            api.text(ctx, 'ROCKETS ' + tally.ammo + ' x ' + 5 * tally.m, W / 2, 104, '#3bc8ff', 8, 'center');
            api.text(ctx, 'VILLAGES ' + tally.alive + ' x ' + 100 * tally.m, W / 2, 116, '#3bc8ff', 8, 'center');
            api.text(ctx, '+' + tally.pts, W / 2, 129, '#fff', 9, 'center');
          } else api.text(ctx, 'THE END', W / 2, 104, '#ff3b3b', 14, 'center');
        }
      },
    };
    function blastR(b) { const t = b.t, R = b.r; return t < 0.45 ? R * t / 0.45 : t < 0.8 ? R : R * Math.max(0, 1 - (t - 0.8) / 0.5); }
  },
});
