/* GARDEN CRAWLER — a giant caterpillar zig-zags down through the flower beds. Shoot it to bits! */
Arcade.register({
  id: 'crawler', title: 'Garden Crawler', w: 224, h: 256,
  controls: { pad: 'four', diagonals: true, a: 'FIRE', hint: 'Move in the bottom area, hold FIRE' },
  help: 'Shoot the caterpillar. Each piece you hit sprouts a flower and the caterpillar splits. Heads are worth 100. Watch out for the zig-zag bee and the falling acorns!',
  previewFrames: 120,
  create(api) {
    const C = 28, R = 32, T = 8, ZONE = 25;
    // ---------------- pixel art (all original): flower beds, a striped caterpillar, a gardener gnome, a bee and acorns
    const PETAL = [['#ff8ab8', '#c83a78'], ['#8ab8ff', '#3a6ac8'], ['#ffd85a', '#c8900a'], ['#d0a0ff', '#8a4ac8']];
    const flowers = PETAL.map(([lite, dark]) => [1, 2, 3, 4].map(h => api.canvas(8, 8, x => {
      x.fillStyle = '#2f8a3a'; x.fillRect(3, 4, 1, 4); x.fillRect(1, 6, 2, 1); x.fillRect(4, 5, 2, 1);
      const petals = [[2, 0, 3, 2], [0, 2, 2, 3], [5, 2, 2, 3], [2, 5, 3, 2]];
      petals.slice(0, h).forEach(([px, py, w, ph]) => { x.fillStyle = dark; x.fillRect(px, py, w, ph); x.fillStyle = lite; x.fillRect(px, py, w - 1, ph - 1); });
      x.fillStyle = '#fff6a0'; x.fillRect(2, 2, 3, 3); x.fillStyle = '#c8900a'; x.fillRect(4, 4, 1, 1);
    })));
    const BODY = [['..OOOO..', '.OllggO.', 'OllggggO', 'OyyyyyyO', 'OggggggO', 'OdddddgO', '.OddddO.', '..OOOO..']];
    const CP = { O: '#0e2a08', l: '#c8ff8a', g: '#6ad83a', d: '#2f8a1a', y: '#ffe04a', w: '#ffffff', k: '#101010', r: '#ff5a5a' };
    const bodyS = api.sprite(BODY[0], CP);
    const headS = api.sprite(['.r....r.', '..OOOO..', '.OggggO.', 'OwwggwwO', 'OwkggkwO', 'OggggggO', '.OgrrgO.', '..OOOO..'], { ...CP, g: '#ff8a2a', r: '#ffe04a' }); // orange head stands out from the green body
    const gnome = api.sprite(['....r....', '...rRr...', '..rRrrr..', '.rrrrrrr.', '..sksks..', '..wsssw..', '.bwwwwwb.', '.sbwwwbs.', '..bbbbb..', '..kk.kk..'],
      { r: '#ff3b3b', R: '#ff9a9a', s: '#f2b48a', k: '#2a1a14', w: '#f4f4ff', b: '#3a7bd8' });
    const beeF = [['.ww...ww.', 'wwww.wwww', '.wwOOOww.', '.OykykyO.', 'OyykykyyO', '.OykykyO.', '..OOOOO..'], ['.........', '...O.O...', 'wwwOOOwww', 'wOykykyOw', 'OyykykyyO', '.OykykyO.', '..OOOOO..']]
      .map(r => api.sprite(r, { w: '#e0f4ff', O: '#3a2400', y: '#ffd23b', k: '#241400' }));
    const acorn = api.sprite(['...k...', '.ddddd.', 'dDdDdDd', 'ddddddd', '.ooooo.', '.olooo.', '..ooo..', '...o...'], { k: '#3a2400', d: '#7a4a1a', D: '#a8702a', o: '#d8a04a', l: '#ffe0a0' });
    const D = api.diff, pace = D ? D.pace : 1;
    let score = 0, lives = D ? D.lives : 3, wave = 0, best = api.best, clock = 0, nextLife = 12000;
    const mush = Array.from({ length: R }, () => new Array(C).fill(0));
    let segs, tickT, pl, shot, spider, spiderT, flea, booms, state, stT, remaining;
    // eight gardens: where the mushrooms grow (x 0..C-1, y 3..R-6) and the colour of the soil
    const GARDENS = [
      { tint: null, at: null },
      { tint: 'rgba(0,90,30,0.30)', at: (x, y) => y % 4 === 1 && x % 9 !== 4 && x % 2 === 0 },
      { tint: 'rgba(90,0,110,0.30)', at: (x, y) => Math.abs(x - 14) + Math.abs(y - 13) === 8 || Math.abs(x - 14) + Math.abs(y - 13) === 3 },
      { tint: 'rgba(0,40,120,0.35)', at: (x, y) => x % 5 === 2 && y % 2 === 1 },
      { tint: 'rgba(130,60,0,0.30)', at: (x, y) => (x === 14 && y % 2) || (y === 12 && x % 2 === 0) },
      { tint: 'rgba(0,100,100,0.28)', at: (x, y) => (x + y) % 9 === 0 && x % 2 === 0 || (x - y + 40) % 9 === 0 && x % 2 === 1 },
      { tint: 'rgba(120,0,20,0.30)', at: (x, y) => { const d = Math.round(Math.hypot(x - 14, (y - 13) * 1.4)); return d === 5 || d === 11; } },
      { tint: 'rgba(60,60,60,0.35)', at: (x, y) => (x * 7 + y * 13) % 11 === 0 },
    ];
    // seven gardens of a different kind. 9 in the bed = a hedge (or water): nothing gets through or destroys it.
    const HEDGE = 9, wall = (x, y) => { if (x >= 0 && x < C && y >= 0 && y < R) mush[y][x] = HEDGE; };
    const SPECIALS = [
      { name: 'HEDGE MAZE', note: 'SCHUESSE FLIEGEN UEBER DIE HECKEN', tint: 'rgba(0,60,20,0.35)', grow() {
        for (let k = 0; k < 5; k++) { const y = 5 + k * 4, gap = [4, 19, 10, 22, 7][k]; for (let x = k % 2 ? 0 : 3; x < (k % 2 ? C - 3 : C); x++) if (x < gap || x > gap + 2) wall(x, y); }
        for (let i = 0; i < 16; i++) { const x = api.irnd(0, C - 1), y = 7 + api.irnd(0, 4) * 4; mush[y][x] = 4; }
      } },
      { name: 'THE POND', note: 'UM DEN TEICH HERUM!', tint: 'rgba(0,70,110,0.30)', water: true, grow() {
        for (let y = 3; y <= R - 8; y++) for (let x = 0; x < C; x++) if (Math.hypot((x - 13.5) / 7.5, (y - 13) / 5) <= 1) wall(x, y); else if ((x * 5 + y * 11) % 13 === 0) mush[y][x] = 4;
      } },
      { name: 'TWIN CRAWLERS', note: 'ZWEI RAUPEN AUF EINMAL!', tint: 'rgba(110,90,0,0.28)', chains: () => [...makeChain(9, 8, 1), ...makeChain(9, 19, -1)], grow() { for (let i = 0; i < 36; i++) mush[api.irnd(4, R - 8)][api.irnd(0, C - 1)] = 4; } },
      { name: 'THE QUEEN', note: 'DIE KOENIGIN HAELT VIEL AUS!', tint: 'rgba(120,0,80,0.28)', chains: () => { const s = makeChain(11, 14, 1); s[0].hp = 14; s[0].queen = true; return s; }, grow() { for (let y = 5; y <= R - 8; y += 3) for (let x = y % 2; x < C; x += 7) mush[y][x] = 4; } },
      { name: 'NIGHT GARDEN', note: 'NUR DEINE LATERNE LEUCHTET', tint: 'rgba(0,0,40,0.4)', dark: true, grow() { for (let i = 0; i < 34; i++) mush[api.irnd(3, R - 6)][api.irnd(0, C - 1)] = 4; } },
      { name: 'CATERPILLAR SWARM', note: 'LAUTER KOEPFE!', tint: 'rgba(130,40,0,0.28)', chains: () => { const out = []; for (let i = 0; i < 16; i++) { const d = i % 2 ? -1 : 1, s = makeChain(1, d > 0 ? 1 + (i >> 1) % 4 : C - 2 - (i >> 1) % 4, d)[0]; s.y = s.py = 2 + (i >> 1); out.push(s); } return out; }, grow() { for (let i = 0; i < 24; i++) mush[api.irnd(11, R - 8)][api.irnd(0, C - 1)] = 4; } },
      { name: 'ACORN STORM', note: 'ES REGNET EICHELN!', tint: 'rgba(90,50,10,0.35)', storm: true, grow() { for (let i = 0; i < 20; i++) mush[api.irnd(3, R - 12)][api.irnd(0, C - 1)] = 4; } },
    ];
    // gardens and specials take turns; "tune" keeps every garden's own music
    const LIST = [];
    GARDENS.forEach((g, i) => { LIST.push({ tint: g.tint, at: g.at, tune: i }); if (SPECIALS[i]) LIST.push(Object.assign(SPECIALS[i], { tune: GARDENS.length + i })); });
    let off = 0, garden = 0, bedKind = LIST[0];
    function plant(n) {
      garden = n % LIST.length;
      const g = bedKind = LIST[garden];
      for (const row of mush) row.fill(0);
      if (g.grow) { g.grow(); return; }
      if (!g.at) { for (let i = 0; i < 42; i++) { const x = api.irnd(0, C - 1), y = api.irnd(3, R - 6); mush[y][x] = 4; } return; }
      for (let y = 3; y <= R - 6; y++) for (let x = 0; x < C; x++) if (g.at(x, y)) mush[y][x] = 4;
    }
    plant(0);

    function makeChain(n, startX, dir) {
      const out = [];
      for (let i = 0; i < n; i++) out.push({ x: startX - dir * i, y: 2, px: startX - dir * i, py: 2, dir, vdir: 1, head: i === 0 });
      for (let i = 0; i < n; i++) { out[i].prev = out[i - 1] || null; out[i].next = out[i + 1] || null; }
      return out;
    }
    function startWave(count) {
      const n = count || (D ? [9, 13, 17][D.tier] + (D.tier === 2 ? Math.floor(D.step / 3) : 0) : 12);
      // a special garden brings its own caterpillars for every new wave
      if (!count && bedKind.chains) {
        segs = bedKind.chains(); if (D && D.tier === 2) for (let i = 0; i < 4; i++) segs.push(...makeChain(1, api.irnd(2, C - 3), api.pick([-1, 1])));
        if (D && D.tier === 2) for (const s of segs) if (s.queen) s.hp = 22;
        tickT = 0; remaining = segs.length; return;
      }
      segs = makeChain(Math.min(n, 12), 14, 1);
      const extra = count || D ? Math.max(0, n - 12) : Math.min(6, wave - 1);
      for (let i = 0; i < extra; i++) segs.push(...makeChain(1, api.irnd(2, C - 3), api.pick([-1, 1])));
      tickT = 0; remaining = segs.length;
    }
    function resetPlayer() { pl = { x: 112, y: 29 * T, alive: true }; shot = null; spider = null; spiderT = 4; flea = null; }
    let waveT = 0;
    function nextWave() { wave++; waveT = 2; if (wave > 1 && wave % 2 === 1) plant(off + (wave - 1) / 2); startWave(); }
    const soil = api.canvas(224, 256, g => {
      let sd = 5; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647;
      g.fillStyle = '#1a120a'; g.fillRect(0, 0, 224, 256);
      for (let i = 0; i < 700; i++) { g.fillStyle = r() < 0.5 ? '#261a0e' : '#120c06'; g.fillRect(Math.floor(r() * 224), Math.floor(r() * 256), 1, 1); }
      g.fillStyle = '#16260e'; g.fillRect(0, ZONE * T, 224, (R - ZONE) * T);
      for (let i = 0; i < 260; i++) { const x = Math.floor(r() * 224), y = ZONE * T + Math.floor(r() * (R - ZONE) * T); g.fillStyle = '#24401a'; g.fillRect(x, y, 1, 2); g.fillRect(x + 1, y + 1, 1, 1); }
      for (let x = 0; x < 224; x += 8) { g.fillStyle = '#8a5a2a'; g.fillRect(x + 2, ZONE * T - 3, 2, 4); g.fillStyle = '#6a421c'; g.fillRect(x, ZONE * T - 2, 8, 1); }
    });
    booms = [];
    resetPlayer(); nextWave(); state = 'play';
    const speed = () => Math.min(16, 8 + wave * 0.8);
    function addScore(n) { score += n; if (score >= nextLife) { nextLife += 12000; lives++; api.sfx.life(); } }
    const mAt = (x, y) => y >= 0 && y < R && x >= 0 && x < C && mush[y][x] > 0;

    function tick() {
      for (const s of segs) { s.px = s.x; s.py = s.y; }
      for (const h of segs) {
        if (!h.head) continue;
        const ox = h.x, oy = h.y;
        let nx = h.x + h.dir;
        if (nx < 0 || nx >= C || mAt(nx, h.y)) {
          let ny = h.y + h.vdir;
          if (ny >= R) { h.vdir = -1; ny = h.y - 1; }
          if (ny < ZONE && h.vdir < 0) { h.vdir = 1; ny = h.y + 1; }
          if (ny >= 0 && ny < R && mush[ny][h.x] === HEDGE) { h.dir = -h.dir; continueSide(h); } else { h.y = ny; h.dir = -h.dir; }
        } else h.x = nx;
        // followers step into the spot ahead of them
        let f = h.next, lx = ox, ly = oy;
        while (f) { const tx = f.x, ty = f.y; if (f.x !== lx) f.dir = Math.sign(lx - f.x); f.x = lx; f.y = ly; f.vdir = h.vdir; lx = tx; ly = ty; f = f.next; }
      }
    }
    // a hedge below: walk on along it until there is a way down
    function continueSide(h) { const nx = h.x + h.dir; if (nx >= 0 && nx < C && mush[h.y][nx] !== HEDGE) h.x = nx; }
    function killSeg(s) {
      if (s.hp > 1) { s.hp--; api.sfx.clang(); api.fx.burst(s.x * T + 4, s.y * T + 4, '#ffd23b', 6, 60); addScore(10); return; }
      if (s.queen) { addScore(1000); api.sfx.boom(); api.fx.flash('#ffffff', 0.3); }
      if (s.prev) { s.prev.next = null; }
      if (s.next) { s.next.head = true; s.next.prev = null; }
      segs.splice(segs.indexOf(s), 1);
      if (s.y < R && s.y >= 0 && s.x >= 0 && s.x < C && mush[s.y][s.x] !== HEDGE) mush[s.y][s.x] = 4;
      addScore(s.head ? 100 : 10); booms.push({ x: s.x * T + 4, y: s.y * T + 4, t: 0 }); api.fx.hit(s.x * T + 4, s.y * T + 4, s.head ? ['#ffd23b', '#ffffff'] : ['#8bff4a', '#e0ffc0'], { big: !!s.head }); api.sfx.small();
    }
    function die() {
      if (!pl.alive) return; pl.alive = false; state = 'dead'; stT = 2.2; api.sfx.die(); api.vibrate(200);
      booms.push({ x: pl.x, y: pl.y, t: 0, big: true });
    }

    return {
      get score() { return score; },
      get theme() { return bedKind.tune; },
      start(n) { off = n - 1; plant(off); startWave(); waveT = 2.6; },
      get dbg() { return { segs, pl, mush, bed: bedKind, kill: killSeg, next: nextWave, flea }; },
      update(dt) {
        clock += dt; waveT -= dt;
        for (const b of booms) b.t += dt; booms = booms.filter(b => b.t < 0.4);
        if (state === 'dead') {
          stT -= dt;
          if (stT <= 0) {
            lives--; if (lives <= 0) { api.over(score); return; }
            for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) if (mush[y][x] > 0 && mush[y][x] < 4) { mush[y][x] = 4; addScore(5); }
            
            const left = segs.length; resetPlayer(); startWave(Math.max(1, left)); state = 'play';
          }
          return;
        }
        const I = api.input;
        // player movement, blocked by mushrooms
        const sp = 95 * dt, mvx = (I.held.right ? 1 : 0) - (I.held.left ? 1 : 0), mvy = (I.held.down ? 1 : 0) - (I.held.up ? 1 : 0);
        const cells = (x, y) => [[x - 3, y - 3], [x + 3, y - 3], [x - 3, y + 3], [x + 3, y + 3]].map(([cx, cy]) => [Math.floor(cx / T), Math.floor(cy / T)]);
        // a mushroom you already stand in (it grew on you) never traps you
        const inside = new Set(cells(pl.x, pl.y).map(String)), blocked = (x, y) => cells(x, y).some(c => mAt(c[0], c[1]) && !inside.has(String(c)));
        const nx = api.clamp(pl.x + mvx * sp, 4, C * T - 4), ny = api.clamp(pl.y + mvy * sp, ZONE * T + 4, R * T - 4);
        if (!blocked(nx, pl.y)) pl.x = nx;
        if (!blocked(pl.x, ny)) pl.y = ny;
        // shooting
        if (!shot && I.held.a) { shot = { x: pl.x, y: pl.y - 5 }; api.sfx.pew(); }
        if (shot) {
          const steps = 4;
          for (let k = 0; k < steps && shot; k++) {
            shot.y -= 440 * dt / steps;
            const tx = Math.floor(shot.x / T), ty = Math.floor(shot.y / T);
            if (shot.y < 16) { shot = null; break; }
            const s = segs.find(s => Math.abs(s.x * T + 4 - shot.x) < 5 && Math.abs(s.y * T + 4 - shot.y) < 5);
            if (s) { killSeg(s); shot = null; break; }
            if (mAt(tx, ty) && mush[ty][tx] !== HEDGE) { mush[ty][tx]--; if (!mush[ty][tx]) addScore(1); api.sfx.thud(); shot = null; break; }
            if (spider && Math.abs(spider.x - shot.x) < 7 && Math.abs(spider.y - shot.y) < 5) {
              const d = Math.abs(spider.y - pl.y), pts = d < 16 ? 900 : d < 40 ? 600 : 300; addScore(pts); booms.push({ x: spider.x, y: spider.y, t: 0, pts }); api.fx.hit(spider.x, spider.y, ['#ff6ba8', '#ffffff'], { big: true, noPop: true }); api.sfx.boom(); api.sfx.coin(); spider = null; shot = null; break;
            }
            if (flea && Math.abs(flea.x - shot.x) < 5 && Math.abs(flea.y - shot.y) < 6) { flea.hp--; shot = null; if (flea.hp <= 0) { addScore(200); booms.push({ x: flea.x, y: flea.y, t: 0 }); api.fx.hit(flea.x, flea.y, ['#3bc8ff', '#ffffff']); flea = null; api.sfx.small(); } else flea.v *= 2; break; }
          }
        }
        if (spider && Math.floor(clock * 7) !== Math.floor((clock - dt) * 7)) api.sfx.buzz();
        // caterpillar
        tickT += dt * speed() * pace;
        while (tickT >= 1) { tickT -= 1; tick(); }
        if (Math.floor(clock * 6) !== Math.floor((clock - dt) * 6) && segs.length) api.sfx.tone(segs.length % 2 ? 160 : 140, 0.05, 'square', 0.04);
        for (const s of segs) { const sx = (s.px + (s.x - s.px) * tickT) * T + 4, sy = (s.py + (s.y - s.py) * tickT) * T + 4; if (Math.abs(sx - pl.x) < 6 && Math.abs(sy - pl.y) < 6) { die(); return; } }
        if (!segs.length) { addScore(0); api.sfx.win(); if (D) { api.clear(); return; } nextWave(); }
        // spider
        spiderT -= dt * pace * (D && D.tier === 0 ? 0.5 : 1);
        if (!spider && spiderT <= 0) { const d = Math.random() < 0.5 ? 1 : -1; spider = { x: d > 0 ? -8 : C * T + 8, y: (ZONE - 2) * T, vx: d * api.rnd(35, 55) * (1 + wave * 0.05), vy: 70 }; }
        if (spider) {
          spider.x += spider.vx * dt * pace; spider.y += spider.vy * dt * pace;
          if (spider.y > R * T - 6) { spider.y = R * T - 6; spider.vy = -api.rnd(50, 90); }
          if (spider.y < (ZONE - 3) * T) { spider.y = (ZONE - 3) * T; spider.vy = api.rnd(50, 90); }
          if (Math.random() < dt * 0.8) spider.vy = -spider.vy;
          const tx = Math.floor(spider.x / T), ty = Math.floor(spider.y / T);
          if (mAt(tx, ty) && mush[ty][tx] !== HEDGE && Math.random() < dt * 3) mush[ty][tx] = 0;
          if (Math.abs(spider.x - pl.x) < 8 && Math.abs(spider.y - pl.y) < 7) { die(); return; }
          if (spider.x < -12 || spider.x > C * T + 12) { spider = null; spiderT = api.rnd(3, 7); }
        }
        // flea, when the bottom area runs low on mushrooms
        if (!flea && (wave >= 2 || bedKind.storm || (D && D.tier === 2))) {
          let n = 0; for (let y = ZONE - 6; y < R; y++) for (let x = 0; x < C; x++) if (mush[y][x]) n++;
          if (bedKind.storm ? Math.random() < dt * 3 : n < 6 && Math.random() < dt * 0.5) flea = { x: api.irnd(0, C - 1) * T + 4, y: 16, v: bedKind.storm ? 90 : 110, hp: bedKind.storm ? 1 : 2 };
        }
        if (flea) {
          const before = Math.floor(flea.y / T); flea.y += flea.v * dt * pace; const after = Math.floor(flea.y / T);
          if (after !== before && after < R - 1 && Math.random() < 0.3) { const tx = Math.floor(flea.x / T); if (!mush[after][tx]) mush[after][tx] = 4; }
          if (Math.abs(flea.x - pl.x) < 6 && Math.abs(flea.y - pl.y) < 7) { die(); return; }
          if (flea.y > R * T + 6) flea = null;
        }
      },
      draw(ctx) {
        ctx.drawImage(soil, 0, 0); if (bedKind.tint) { ctx.fillStyle = bedKind.tint; ctx.fillRect(0, 0, 224, 256); }
        const bed = flowers[(wave - 1) % flowers.length];
        for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) {
          const h = mush[y][x], px = x * T, py = y * T; if (!h) continue;
          if (h !== HEDGE) api.spr(ctx, bed[h - 1], px, py);
          else if (bedKind.water) { ctx.fillStyle = '#1a5a9a'; ctx.fillRect(px, py, T, T); ctx.fillStyle = '#6ab8ff'; if ((x + y * 3 + Math.floor(clock * 3)) % 5 === 0) ctx.fillRect(px + 2, py + 4, 4, 1); }
          else { ctx.fillStyle = '#1c6a28'; ctx.fillRect(px, py, T, T); ctx.fillStyle = '#3ca848'; for (let i = 0; i < 4; i++) ctx.fillRect(px + (i * 3 + x * 5) % 7, py + (i * 5 + y * 3) % 6, 2, 2); ctx.fillStyle = '#0c3414'; ctx.fillRect(px, py + T - 1, T, 1); }
        }
        for (let i = segs.length - 1; i >= 0; i--) {
          const s = segs[i];
          const x = Math.round((s.px + (s.x - s.px) * Math.min(1, tickT)) * T + 4), y = Math.round((s.py + (s.y - s.py) * Math.min(1, tickT)) * T + 4);
          const step = (Math.floor(clock * 10) + i) % 2;
          ctx.fillStyle = '#e8c85a'; ctx.fillRect(x - 3, y + 3 + step, 2, 2); ctx.fillRect(x + 1, y + 4 - step, 2, 2);
          if (s.queen) { ctx.imageSmoothingEnabled = false; ctx.drawImage(headS, x - 8, y - 9, 16, 16); ctx.fillStyle = '#ffd23b'; for (const k of [-5, -1, 3]) ctx.fillRect(x + k, y - 13, 2, 4); ctx.fillRect(x - 5, y - 10, 10, 2); ctx.fillStyle = '#3a0010'; ctx.fillRect(x - 8, y - 16, 16, 2); ctx.fillStyle = '#ff5a5a'; ctx.fillRect(x - 8, y - 16, Math.round(16 * s.hp / 14), 2); }
          else api.spr(ctx, s.head ? headS : bodyS, x - 4, y - 4 - (s.head ? 1 : 0), s.head && s.dir < 0);
        }
        if (spider) api.spr(ctx, beeF[Math.floor(clock * 14) % 2], spider.x - 4, spider.y - 3);
        if (flea) api.spr(ctx, acorn, flea.x - 3, flea.y - 4);
        if (shot) { const x = Math.round(shot.x), y = Math.round(shot.y); ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y - 3, 1, 3); ctx.fillStyle = '#6ad8ff'; ctx.fillRect(x - 1, y, 3, 2); }
        if (pl.alive) api.spr(ctx, gnome, Math.round(pl.x) - 4, Math.round(pl.y) - 6);
        for (const b of booms) {
          const r = (b.big ? 10 : 5) * (b.t / 0.4);
          ctx.fillStyle = b.t < 0.15 ? '#fff' : '#ffd23b'; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; ctx.fillRect(b.x + Math.cos(a) * r, b.y + Math.sin(a) * r, 1.5, 1.5); }
          if (b.pts) api.text(ctx, b.pts, b.x, b.y - 10, '#fff', 7, 'center');
        }
        if (bedKind.dark && pl.alive) { // only the lanterns: around the gnome and around the shot
          const g = ctx.createRadialGradient(pl.x, pl.y - 30, 50, pl.x, pl.y - 30, 150); g.addColorStop(0, 'rgba(0,0,10,0)'); g.addColorStop(1, 'rgba(0,0,10,0.92)'); ctx.fillStyle = g; ctx.fillRect(0, 0, 224, 256);
          ctx.fillStyle = '#ffe04a'; for (const s of segs) if (s.head) { const x = (s.px + (s.x - s.px) * Math.min(1, tickT)) * T + 4, y = (s.py + (s.y - s.py) * Math.min(1, tickT)) * T + 4; ctx.fillRect(x - 2, y - 1, 1, 2); ctx.fillRect(x + 1, y - 1, 1, 2); }
          if (shot) api.disc(ctx, shot.x, shot.y, 3, '#d8f4ff');
        }
        if (waveT > 0) { ctx.fillStyle = '#000'; ctx.fillRect(80, 118, 64, 16); api.text(ctx, 'WAVE ' + wave, 112, 122, '#ffd23b', 9, 'center'); if (bedKind.note) { ctx.fillStyle = 'rgba(0,0,0,.75)'; ctx.fillRect(6, 136, 212, 24); api.text(ctx, bedKind.name, 112, 138, '#8bff4a', 8, 'center'); api.text(ctx, bedKind.note, 112, 149, '#ffffff', 8, 'center'); } }
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 224, 14);
        api.text(ctx, api.pad(score), 4, 3, '#ff3b3b', 8); api.text(ctx, api.pad(Math.max(best, score)), 112, 3, '#ffd23b', 8, 'center');
        for (let i = 0; i < lives - 1; i++) { ctx.fillStyle = '#ff3b3b'; ctx.fillRect(193 + i * 10, 3, 2, 2); ctx.fillRect(192 + i * 10, 5, 4, 2); ctx.fillRect(191 + i * 10, 7, 6, 2); ctx.fillStyle = '#f2b48a'; ctx.fillRect(192 + i * 10, 9, 4, 2); }
      },
    };
  },
});
