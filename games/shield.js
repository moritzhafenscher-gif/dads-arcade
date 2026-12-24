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
    let off = 0;
    function newWave() {
      wave++; foes = [];
      const land = LANDS[(wave - 1 + off) % LANDS.length]; // every wave is defended somewhere else
      cities = land.c.map((x, i) => ({ x, alive: cities[i] ? cities[i].alive : true })); bases = land.b.map(x => ({ x, ammo: 14, alive: true })); ours = []; blasts = [];
      bases.forEach(b => { b.alive = true; b.ammo = 14 + Math.min(6, wave - 1); }); // later waves send more meteors
      toSpawn = 10 + wave * 2; spawnT = 1.5; state = 'play'; stT = 0; tally = null;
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
    function targets() { return [...cities.filter(c => c.alive).map(c => c.x), ...bases.filter(b => b.alive).map(b => b.x)]; }
    function launchEnemy(x0, y0, delayParent) {
      const t = targets(); if (!t.length) return;
      const tx = api.pick(t) + api.rnd(-3, 3), sp = 14 + wave * 3.2;
      const d = Math.hypot(tx - x0, GY - y0);
      if (Math.random() < 0.35) api.sfx.whistle();
      foes.push({ x0, y0, x: x0, y: y0, tx, vx: (tx - x0) / d * sp, vy: (GY - y0) / d * sp, split: !delayParent && wave >= 2 && Math.random() < 0.15 + wave * 0.03 ? api.rnd(70, 140) : 0 });
    }
    function explode(x, y, r, ours) { blasts.push({ x, y, t: 0, r, ours }); }

    return {
      get score() { return score; },
      get theme() { return (wave - 1 + off) % LANDS.length; },
      start(n) { off = n - 1; wave--; cities.forEach(c => { c.alive = true; }); newWave(); },
      get dbg() { return { foes, ours, blasts, cities, bases, state }; },
      update(dt) {
        clock += dt;
        if (state === 'tally') { stT -= dt; if (stT <= 0) { if (!cities.some(c => c.alive)) { api.over(score); return; } newWave(); } return; }
        // taps
        for (const tp of api.input.taps) {
          tp.y = Math.min(tp.y, GY - 20); // a tap near the ground still fires
          const avail = bases.filter(b => b.alive && b.ammo > 0).sort((a, b) => Math.abs(a.x - tp.x) - Math.abs(b.x - tp.x));
          if (!avail.length) { api.sfx.tone(120, 0.1, 'square', 0.08); continue; }
          const b = avail[0]; b.ammo--;
          const sp = 290, d = Math.hypot(tp.x - b.x, tp.y - (GY - 8));
          ours.push({ x: b.x, y: GY - 8, x0: b.x, y0: GY - 8, tx: tp.x, ty: tp.y, vx: (tp.x - b.x) / d * sp, vy: (tp.y - GY + 8) / d * sp, t: d / sp });
          api.sfx.rocket();
        }
        // spawn enemies
        if (toSpawn > 0) {
          spawnT -= dt;
          if (spawnT <= 0) {
            const n = Math.min(toSpawn, api.irnd(1, 2 + Math.floor(wave / 3)));
            for (let i = 0; i < n; i++) launchEnemy(api.rnd(10, W - 10), 22); // below the score line
            toSpawn -= n; spawnT = api.rnd(1.2, 3.2) / (1 + wave * 0.08);
          }
        }
        for (const o of ours) { o.t -= dt; o.x += o.vx * dt; o.y += o.vy * dt; if (o.t <= 0) { o.done = true; explode(o.tx, o.ty, 17, true); api.sfx.firework(); } }
        ours = ours.filter(o => !o.done);
        for (const f of foes) {
          f.x += f.vx * dt; f.y += f.vy * dt;
          if (f.split && f.y >= f.split) { f.dead = true; const n = api.irnd(2, 3); for (let i = 0; i < n; i++) launchEnemy(f.x, f.y, true); continue; }
          for (const b of blasts) { const r = blastR(b); if (r > 0 && Math.hypot(f.x - b.x, f.y - b.y) < r) { f.dead = true; score += 25 * mult(); explode(f.x, f.y, 10, false); api.fx.hit(f.x, f.y, ['#ff8a1f', '#ffe24a']); api.sfx.small(); break; } }
          if (!f.dead && f.y >= GY - 2) {
            f.dead = true; explode(f.x, GY - 4, 14, false); api.fx.burst(f.x, GY - 4, ['#ff3b3b', '#ffb03a', '#ffffff'], 30, 110); api.fx.flash('#ff8a1f', 0.25); api.sfx.boom(); api.vibrate(80);
            for (const c of cities) if (c.alive && Math.abs(c.x - f.x) < 9) c.alive = false;
            for (const b of bases) if (b.alive && Math.abs(b.x - f.x) < 10) { b.alive = false; b.ammo = 0; }
          }
        }
        foes = foes.filter(f => !f.dead);
        for (const b of blasts) b.t += dt;
        blasts = blasts.filter(b => b.t < 1.3);
        if (score >= nextCity) { nextCity += 10000; const dead = cities.find(c => !c.alive); if (dead) { dead.alive = true; api.sfx.life(); } }
        const noCities = !cities.some(c => c.alive);
        if ((toSpawn <= 0 || noCities) && !foes.length && !ours.length && !blasts.length) {
          const m = mult(), ammo = bases.reduce((s, b) => s + b.ammo, 0), alive = cities.filter(c => c.alive).length;
          tally = { ammo, alive, m, pts: alive ? (ammo * 5 + alive * 100) * m : 0 }; score += tally.pts;
          state = 'tally'; stT = 3; if (alive) api.sfx.win(); else api.sfx.die();
        }
      },
      draw(ctx) {
        ctx.drawImage(night[(wave - 1) % night.length], 0, 0);
        for (const b of bases) { // firework stands
          api.box(ctx, b.x - 10, GY - 6, 20, 6, b.alive ? '#8a4a2a' : '#3a3a3a', b.alive ? '#c07a4a' : '#5a5a5a', b.alive ? '#4a2410' : '#202020', '#101018');
          if (!b.alive) { api.text(ctx, 'X', b.x, GY - 17, '#ff3b3b', 10, 'center'); continue; }
          for (let i = 0; i < b.ammo; i++) { const x = b.x - 9 + (i % 7) * 3, y = GY + 3 + Math.floor(i / 7) * 6; ctx.fillStyle = '#ff5a5a'; ctx.fillRect(x, y + 1, 2, 4); ctx.fillStyle = '#ffd23b'; ctx.fillRect(x, y, 2, 1); }
          api.box(ctx, b.x - 3, GY - 12, 6, 6, '#5a5e70', '#a0a4b8', '#2a2e40', '#101018');
        }
        if (state === 'play') bases.forEach(b => { if (b.alive && b.ammo <= 3) api.text(ctx, b.ammo ? 'LOW' : 'OUT', b.x, GY - 24, '#ff3b3b', 7, 'center'); });
        ctx.imageSmoothingEnabled = false;
        for (const c of cities) { if (c.alive) api.spr(ctx, village, c.x - 9, GY - 14); else ctx.drawImage(rubble, c.x - 9, GY - 10, rubble.width, rubble.height * 2); } // taller rubble reads on the grass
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
        if (state === 'play' && clock < 2.5 && wave === 1) api.text(ctx, 'TAP THE SKY TO FIRE', W / 2, 100, '#fff', 9, 'center');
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
