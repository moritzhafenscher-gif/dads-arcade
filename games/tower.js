/* DRAGON TOWER — fight your way along each mountain terrace, beat its guardian, climb to the next. */
Arcade.register({
  id: 'tower', title: 'Dragon Tower', w: 208, h: 160,
  controls: { pad: 'four', labels: { up: 'JUMP', down: 'CROUCH' }, a: 'PUNCH', b: 'KICK', hint: 'Grabbed? Tap ◀▶ fast to break free' },
  help: 'Sixteen terraces with mountain steps, holes, traps and an arena, each with its own fighting style. Walk to the end and beat the guardian to climb higher. Hold CROUCH to duck high stars and hit low. JUMP over low stars — tap ▶ or ◀ first to jump forward. If grabbed, tap ◀ ▶ quickly to shake free. Eight clean hits wake the dragon power. Beat each terrace before the timer runs out.',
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
    // five terraces, each with its own sky, scenery and ground (all painted by hand)
    const seeded = n => { let sd = n; return () => (sd = sd * 16807 % 2147483647) / 2147483647; };
    const bands = (g, cols) => cols.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, TOP + i * 23, W, 23); });
    const peaks = (g, base, amp, col, cap) => { for (let x = 0; x < W; x++) { const y = Math.round(base - Math.abs(((x + amp * 3) % (amp * 4)) - amp * 2) * 0.7); g.fillStyle = col; g.fillRect(x, y, 1, GY - y); if (cap && y < base - amp) { g.fillStyle = cap; g.fillRect(x, y, 1, Math.max(2, (base - amp - y) >> 1)); } } };
    const lantern = (ctx, x, y) => { ctx.fillStyle = '#6a4a2a'; ctx.fillRect(x, TOP + 4, 1, y - TOP - 10); api.disc(ctx, x, y, 6, '#a81a2a'); api.disc(ctx, x, y, 4, '#ff5a3a'); api.disc(ctx, x - 1, y - 1, 1, '#ffd88a'); ctx.fillStyle = '#ffd23b'; ctx.fillRect(x - 3, y - 7, 7, 1); ctx.fillRect(x - 3, y + 7, 7, 1); };
    const THEMES = [
      { name: 'BAMBOO GROVE', rail: '#7a1f1f', ground: ['#6a6a7a', '#9a9aac', '#44445a'],
        paint(g) {
          bands(g, ['#0a0c2a', '#111440', '#1a1c54', '#262466', '#382c70']);
          const r = seeded(11); for (let i = 0; i < 45; i++) { g.fillStyle = r() < 0.3 ? '#ffffff' : '#7a7ab8'; g.fillRect(Math.floor(r() * W), TOP + Math.floor(r() * 70), 1, 1); }
          api.disc(g, 164, TOP + 24, 13, '#fff2c0'); api.disc(g, 160, TOP + 21, 3, '#e8d89a'); api.disc(g, 169, TOP + 29, 2, '#e8d89a');
          peaks(g, 92, 30, '#1c1a48'); peaks(g, 112, 20, '#121034');
        },
        decor(ctx, sx) {
          for (const [bx, h] of [[4, 66], [11, 50], [17, 76]]) { api.box(ctx, sx + bx, GY - h, 3, h, '#1f6a3a', '#3a9a52', '#0e3a22', null); for (let y = GY - h + 9; y < GY; y += 14) { ctx.fillStyle = '#0e3a22'; ctx.fillRect(sx + bx - 1, y, 5, 1); } ctx.fillStyle = '#2a8a44'; ctx.fillRect(sx + bx + 3, GY - h + 4, 5, 1); ctx.fillRect(sx + bx + 6, GY - h + 5, 3, 1); }
          lantern(ctx, sx + 52, TOP + 24);
        } },
      { name: 'SUNSET TEMPLE', rail: '#c8343a', ground: ['#7a4a2a', '#b07a40', '#4a2a14'],
        paint(g) {
          bands(g, ['#3a1450', '#6a1c5a', '#a02c50', '#d8503a', '#ff8a3c']);
          api.disc(g, 60, TOP + 62, 22, '#ffd23b'); api.disc(g, 60, TOP + 62, 17, '#ffe88a');
          for (const [x, s] of [[118, 1], [176, 0.7], [8, 0.6]]) for (let i = 0; i < 4; i++) { const w = Math.round((46 - i * 9) * s), y = GY - Math.round((i + 1) * 20 * s) - 14; g.fillStyle = '#3a0e2c'; g.fillRect(x - w / 2 + 6 * s, y, w - 12 * s, Math.round(20 * s)); g.fillRect(x - w / 2 - 3, y, w + 6, 3); g.fillRect(x - w / 2 - 5, y - 2, 3, 2); g.fillRect(x + w / 2 + 2, y - 2, 3, 2); }
        },
        decor(ctx, sx) {
          api.box(ctx, sx + 6, TOP + 18, 9, GY - TOP - 18, '#a8202a', '#e05a4a', '#5a0c14', '#20040a'); api.box(ctx, sx + 2, TOP + 12, 17, 6, '#d8a028', '#ffe070', '#8a5a10', '#20040a');
          api.box(ctx, sx + 46, TOP + 16, 14, 34, '#f0e0b0', '#fff8e0', '#b89a60', '#3a1a08'); ctx.fillStyle = '#8a1a1a'; for (let i = 0; i < 4; i++) ctx.fillRect(sx + 50, TOP + 20 + i * 7, 6, 4);
        } },
      { name: 'SNOW PASS', rail: '#5a4030', ground: ['#c0d0e4', '#ffffff', '#8aa0c0'], snow: true,
        paint(g) {
          bands(g, ['#16244a', '#24386a', '#3a5890', '#5a7ab0', '#8aa8d0']);
          peaks(g, 96, 34, '#4a5a88', '#e8f0ff'); peaks(g, 120, 22, '#2e3c68', '#c8d8f0');
        },
        decor(ctx, sx) {
          for (const [x, h] of [[10, 58], [58, 40]]) { ctx.fillStyle = '#3a2410'; ctx.fillRect(sx + x - 1, GY - 10, 3, 10); for (let i = 0; i < 4; i++) { const w = 8 + i * 6, y = GY - h + i * (h - 14) / 4; for (let k = 0; k < 9; k++) { const ww = Math.round(w * (k + 1) / 9); ctx.fillStyle = k < 2 ? '#e8f4ff' : '#14503a'; ctx.fillRect(Math.round(sx + x - ww / 2), Math.round(y + k), ww, 1); } } }
        } },
      { name: 'CRYSTAL CAVE', rail: '#3a2a5a', ground: ['#3a3448', '#6a5e88', '#221c30'],
        paint(g) {
          bands(g, ['#08040e', '#0e0818', '#160e24', '#1e1430', '#261a3c']);
          const r = seeded(29); for (let x = 0; x < W; x += 9) { const h = 8 + Math.floor(r() * 34); for (let k = 0; k < h; k++) { const w = Math.max(1, Math.round(8 * (1 - k / h))); g.fillStyle = '#3a2c54'; g.fillRect(x + ((8 - w) >> 1), TOP + k, w, 1); } }
          for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.5 ? '#2a2040' : '#34284c'; api.disc(g, Math.floor(r() * W), GY - 16 - Math.floor(r() * 46), 3 + Math.floor(r() * 5), g.fillStyle); }
        },
        decor(ctx, sx, clock) {
          for (const [x, h, c, l] of [[8, 26, '#2ac8d8', '#b8ffff'], [15, 16, '#c84ad8', '#ffc0ff'], [2, 14, '#2ac8d8', '#b8ffff']]) for (let k = 0; k < h; k++) { const w = Math.min(6, 1 + (k >> 1)); ctx.fillStyle = c; ctx.fillRect(sx + x - (w >> 1), GY - 14 - h + k, w, 1); ctx.fillStyle = l; ctx.fillRect(sx + x - (w >> 1), GY - 14 - h + k, 1, 1); }
          ctx.fillStyle = '#6a4a2a'; ctx.fillRect(sx + 52, TOP + 40, 3, 16); const f = Math.floor(clock * 9 + sx) % 3; api.disc(ctx, sx + 53, TOP + 36, 5, '#ff6a1f'); api.disc(ctx, sx + 53, TOP + 35 - f, 3, '#ffd23b'); ctx.fillStyle = '#ff8a2a'; ctx.fillRect(sx + 52, TOP + 27 - f, 2, 4);
        } },
      { name: 'DRAGON PALACE', rail: '#ffd23b', ground: ['#8a6a20', '#e0b848', '#5a4010'],
        paint(g) {
          bands(g, ['#1c0408', '#30080c', '#480a10', '#601016', '#78161c']);
          // the golden dragon coiling across the wall
          for (let i = 70; i >= 0; i--) { const x = 24 + i * 2.2, y = TOP + 42 + Math.sin(i / 8) * 20, r = Math.max(2, 7 - i / 16); api.disc(g, x, y, Math.round(r), '#8a5a08'); api.disc(g, x, y - 1, Math.round(r) - 1, '#d8a020'); if (i % 4 === 0) { g.fillStyle = '#ff5a2a'; g.fillRect(Math.round(x), Math.round(y - r - 3), 2, 3); } }
          const hy = TOP + 42; api.disc(g, 24, hy, 11, '#8a5a08'); api.disc(g, 24, hy - 1, 9, '#e8b830'); g.fillStyle = '#e8b830'; g.fillRect(6, hy, 16, 6); g.fillStyle = '#8a1a10'; g.fillRect(6, hy + 6, 16, 2); g.fillStyle = '#ffffff'; for (const x of [8, 12, 16]) g.fillRect(x, hy + 6, 1, 2);
          g.fillStyle = '#fff2c0'; g.fillRect(27, hy - 16, 2, 8); g.fillRect(33, hy - 13, 2, 7); g.fillStyle = '#ff2a2a'; g.fillRect(19, hy - 5, 3, 3); g.fillStyle = '#e8b830'; g.fillRect(2, hy - 3, 7, 1); g.fillRect(2, hy + 11, 8, 1);
        },
        decor(ctx, sx) {
          api.box(ctx, sx + 6, TOP + 6, 8, GY - TOP - 6, '#c89018', '#ffe070', '#6a4408', '#20040a'); for (let y = TOP + 14; y < GY - 16; y += 18) { ctx.fillStyle = '#8a1a1a'; ctx.fillRect(sx + 6, y, 8, 4); }
          lantern(ctx, sx + 52, TOP + 18);
        } },
    ];
    // five more terraces further up the mountain
    const torch = (ctx, x, y, clock, a, b) => { ctx.fillStyle = '#4a2a1a'; ctx.fillRect(x - 1, y + 4, 3, 16); const f = Math.floor(clock * 9 + x) % 3; api.disc(ctx, x, y, 5, a); api.disc(ctx, x, y - 1 - f, 3, b); };
    const nightStars = (g, seed, n = 50) => { const r = seeded(seed); for (let i = 0; i < n; i++) { g.fillStyle = r() < 0.3 ? '#ffffff' : '#8a8ac8'; g.fillRect(Math.floor(r() * W), TOP + Math.floor(r() * 66), 1, 1); } };
    THEMES.push(
      { name: 'CHERRY GARDEN', rail: '#a8343a', ground: ['#4a7a4a', '#8ac070', '#2a4a2a'], drift: ['#ffc0e0', 1],
        paint(g) { bands(g, ['#5a90d8', '#80b0e8', '#a8ccf0', '#d0e4f8', '#f0e0f0']); peaks(g, 104, 24, '#8aa0c8', '#ffffff'); },
        decor(ctx, sx) { ctx.fillStyle = '#4a2418'; ctx.fillRect(sx + 22, GY - 52, 6, 52); ctx.fillRect(sx + 14, GY - 40, 10, 3); ctx.fillRect(sx + 26, GY - 48, 12, 3); for (const [x, y, r] of [[24, -60, 16], [10, -46, 11], [40, -54, 11], [30, -70, 9]]) { api.disc(ctx, sx + x, GY + y, r, '#e870a8'); api.disc(ctx, sx + x - 2, GY + y - 2, r - 4, '#ff9ac8'); api.disc(ctx, sx + x - 4, GY + y - 4, 2, '#ffd8ec'); } } },
      { name: 'VOLCANO', rail: '#2a1414', ground: ['#3a2420', '#ff6a1f', '#180a08'], drift: ['#ffb03a', -1],
        paint(g) { bands(g, ['#140404', '#2a0806', '#48100a', '#701c0c', '#a83010']); peaks(g, 100, 36, '#2a0e0c', '#ff6a1f'); for (let x = 0; x < W; x++) { g.fillStyle = (x % 13) < 6 ? '#ff8a1f' : '#ffb03a'; g.fillRect(x, GY - 6 + Math.round(Math.sin(x / 7) * 2), 1, 8); } },
        decor(ctx, sx, clock) { for (const [x, h] of [[6, 30], [58, 20]]) { api.box(ctx, sx + x, GY - h, 10, h, '#201010', '#4a2a20', '#0a0404', null); ctx.fillStyle = '#ff6a1f'; ctx.fillRect(sx + x + 3, GY - h + 4, 2, h - 6); } torch(ctx, sx + 34, TOP + 30, clock, '#ff3b1f', '#ffd23b'); } },
      { name: 'MOON BRIDGE', rail: '#c8c8e8', ground: ['#4a4a78', '#b0b0e0', '#24244a'],
        paint(g) { bands(g, ['#04061a', '#080c2a', '#0e143a', '#161e4c', '#202a60']); nightStars(g, 77, 70); api.disc(g, 104, TOP + 40, 28, '#fff2c0'); api.disc(g, 94, TOP + 32, 6, '#e8d89a'); api.disc(g, 116, TOP + 50, 4, '#e8d89a'); for (let x = 0; x < W; x += 2) { g.fillStyle = '#3a4a8a'; g.fillRect(x, GY - 10 + Math.round(Math.sin(x / 9) * 2), 2, 1); } },
        decor(ctx, sx) { for (let i = 0; i <= 44; i += 4) { ctx.fillStyle = '#8a8ab8'; ctx.fillRect(sx + i, GY - 30 - Math.round(Math.sin(i / 44 * Math.PI) * 18), 4, 3); } ctx.fillRect(sx, GY - 30, 3, 30); ctx.fillRect(sx + 44, GY - 30, 3, 30); lantern(ctx, sx + 66, TOP + 30); } },
      { name: 'THUNDER PEAK', rail: '#5a5a70', ground: ['#3a3a4a', '#8a8aa0', '#20202a'], drift: ['#9ab8ff', 5], storm: true,
        paint(g) { bands(g, ['#0c0e16', '#161a26', '#222838', '#30384c', '#404a60']); peaks(g, 98, 40, '#1a1e2c'); peaks(g, 122, 18, '#10121c'); for (const [x, y] of [[24, 8], [90, 4], [150, 12]]) for (let i = 0; i < 5; i++) api.disc(g, x + i * 11, TOP + y + (i % 2) * 5, 9, '#2a3040'); },
        decor(ctx, sx) { api.box(ctx, sx + 20, GY - 44, 4, 44, '#5a3a20', '#8a6a40', null, null); api.box(ctx, sx + 8, GY - 44, 28, 5, '#8a1a1a', '#c84a3a', null, null); api.box(ctx, sx + 12, GY - 34, 20, 3, '#8a1a1a', null, null, null); } },
      { name: 'SKY THRONE', rail: '#ffe070', ground: ['#e8e8ff', '#ffffff', '#a8a8d8'], drift: ['#ffd23b', -1],
        paint(g) { bands(g, ['#1a0a48', '#3a1a78', '#6a38a8', '#b060b8', '#ffa878']); nightStars(g, 5); for (let i = 0; i < 26; i++) api.disc(g, (i * 41) % W, GY - 8 - (i * 7) % 18, 8 + i % 6, i % 2 ? '#f0e0ff' : '#ffffff'); },
        decor(ctx, sx) { api.box(ctx, sx + 6, TOP + 14, 8, GY - TOP - 14, '#e8e8f8', '#ffffff', '#9a9ac8', '#3a2a6a'); api.box(ctx, sx + 3, TOP + 9, 14, 6, '#ffd23b', '#fff0a0', '#a87808', '#3a2a6a'); api.disc(ctx, sx + 48, TOP + 30, 7, '#ffd23b'); api.disc(ctx, sx + 48, TOP + 30, 4, '#ffffff'); } },
    );
    const skies = THEMES.map(th => api.canvas(W, GY, th.paint));
    // how each guardian fights
    const STYLES = ['staff', 'leap', 'throw', 'stomp', 'dragon', 'leap', 'stomp', 'throw', 'dragon', 'dragon'];
    const BOSS_NAME = ['STAFF MASTER', 'TIGER LEAPER', 'STAR THROWER', 'STONE FIST', 'DRAGON LORD', 'BLOSSOM DANCER', 'LAVA GIANT', 'MOON ARCHER', 'STORM MONK', 'SKY EMPEROR'];
    const nextMove = b => (b.style === 'dragon' || Math.random() < 0.4 ? api.pick(['staff', 'leap', 'throw', 'stomp']) : b.style); // never fully predictable
    const star = [api.sprite(['..s..', '..s..', 'sswss', '..s..', '..s..'], { s: '#c8d0e8', w: '#5a6078' }), api.sprite(['s...s', '.s.s.', '..w..', '.s.s.', 's...s'], { s: '#c8d0e8', w: '#5a6078' })];

    // The ground as stretches [from, to, height], measured from where you start; height null is a hole.
    const flat = [[0, L, 0]];
    const stairs = (heights, len) => heights.map((h, i) => [i * len, i === heights.length - 1 ? L : (i + 1) * len, h]);
    const SHAPES = [
      { name: 'THE CLIMB', note: 'STUFE FUER STUFE HOCH!', theme: 2, ground: stairs([0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200], 108) },
      { name: 'BROKEN BRIDGE', note: 'UEBER DIE LOECHER SPRINGEN!', theme: 7, ground: [[0, 240, 0], [240, 266, null], [266, 430, 0], [430, 458, null], [458, 600, 0], [600, 626, null], [626, 700, 0], [700, 726, null], [726, 900, 0], [900, 928, null], [928, 1060, 0], [1060, 1086, null], [1086, L, 0]] },
      { name: 'THE HILLS', note: 'BERG UND TAL', theme: 0, ground: [[0, 200, 0], [200, 300, 22], [300, 420, 44], [420, 520, 22], [520, 640, 0], [640, 720, 22], [720, 800, 44], [800, 880, 66], [880, 980, 44], [980, 1100, 22], [1100, 1180, 0], [1180, L, 22]] },
      { name: 'THE DESCENT', note: 'HINUNTER INS TAL', theme: 6, ground: stairs([220, 198, 176, 154, 132, 110, 88, 66, 44, 22, 0], 108) },
      { name: 'TRAP HALL', note: 'SPRINGEN UND DUCKEN!', theme: 3, ground: flat, traps: [[260, 'spike'], [400, 'blade'], [520, 'spike'], [640, 'spike'], [760, 'blade'], [900, 'spike'], [1010, 'blade'], [1130, 'spike']] },
      { name: 'FIGHT ARENA', note: 'ERST 10 GEGNER BESIEGEN!', theme: 1, ground: flat, arena: true },
    ];
    const LIST = [];
    THEMES.forEach((th, i) => { LIST.push({ name: th.name, theme: i, ground: flat, tune: i }); if (SHAPES[i]) LIST.push(Object.assign(SHAPES[i], { tune: THEMES.length + i })); });
    const D = api.diff, pace = D ? [0.82, 1.0, 1.42][D.tier] + D.step * [0.01, 0.018, 0.03][D.tier] : 1.03, needKills = D ? [8, 12, 16][D.tier] : 10;
    const trapDmg = D && D.tier === 0 ? 10 : 14;
    const rankOf = () => (D ? [1, 2, 5][D.tier] + Math.floor(D.step / (D.tier ? 4 : 5)) : Math.min(floor, 7)); // how strong the foes are
    let score = 0, lives = D ? D.lives : 3, floor = 1, loop = 0, best = api.best, clock = 0, first = 0; // first: the terrace picked at the start
    const place = () => (floor - 1 + first) % LIST.length;
    let map = LIST[0], theme = 0, len = L, ground = [[0, L, 0]], traps = [], camY = 0, kills = 0;
    const groundAt = (x) => { const g = ground.find(s => x >= s[0] && x < s[1]); return g ? g[2] : ground[ground.length - 1][2]; };
    const high = (o) => o.gy + o.jy; // how high something is above the lowest ground
    let P, foes, knives, boss, camX, dir, spawnT, timeLeft, state, stT, popups, waves = [];

    function startFloor() {
      map = LIST[place()]; theme = map.theme; len = map.arena ? W : L; kills = 0;
      dir = floor % 2 ? -1 : 1;
      ground = map.arena ? [[0, W, 0]] : map.ground.map(([a, b, h]) => (dir < 0 ? [L - b, L - a, h] : [a, b, h])).sort((a, b) => a[0] - b[0]);
      traps = (map.traps || []).map(([x, type], i) => ({ x: dir < 0 ? L - x : x, type, ph: i * 0.9 }));
      const sx = map.arena ? W / 2 : dir < 0 ? L - 60 : 60;
      P = { gy: groundAt(sx), safe: sx, over: false, x: sx, jy: 0, vj: 0, vx: 0, face: dir, crouch: false, att: null, inv: 1, energy: 100, streak: 0, power: 0, grab: 0, lastShake: 0, walkT: 0, walkDir: 0, walkedAt: -1 };
      foes = []; knives = []; popups = []; waves = [];
      const bc = BOSS_COL[theme % 5], rank = rankOf();
      const bx = map.arena ? (dir < 0 ? 26 : W - 26) : dir < 0 ? 46 : L - 46;
      boss = { gy: groundAt(bx), hidden: !!map.arena, x: bx, hp: 7 + rank * 2 + loop * 4, max: 7 + rank * 2 + loop * 4, st: 'idle', t: 0, h: 'high', face: -dir, active: false, col: bc, dead: 0, style: STYLES[theme], name: BOSS_NAME[theme], jy: 0, cd: 0.6, throws: 0, shown: 0, combo: 0, comboT: 0 };
      boss.move = nextMove(boss);
      spawnT = 1.5; timeLeft = D ? [150, 125, 105][D.tier] : 120; state = 'intro'; stT = 2;
      camX = api.clamp(P.x - W / 2, 0, len - W); camY = P.gy;
    }
    startFloor();

    const pop = (x, y, s, gy = P.gy) => popups.push({ x, y: y - gy, s, t: 0 });
    const screenY = (h) => GY - h + camY;
    function hurt(dmg) {
      if (P.inv > 0 || state !== 'play') return;
      P.energy -= dmg * (D ? [0.7, 0.95, 1.5][D.tier] : 0.95); P.inv = 0.7; P.streak = 0; api.sfx.smack(); api.sfx.hurt(); api.vibrate(60);
    }
    function spawn() {
      const front = Math.random() < 0.6, side = front ? dir : -dir;
      const x = map.arena ? (side > 0 ? W - 6 : 6) : side > 0 ? camX + W + 12 : camX - 12;
      if (!map.arena && (x < 10 || x > L - 10)) return;
      const gy = groundAt(x); if (gy === null) return;
      const r = Math.random(), hard = rankOf() + loop * 2;
      let type = 'grab';
      if (r < 0.18 + hard * 0.03) type = 'knife'; else if (hard >= 2 && r < 0.36 + hard * 0.03) type = 'imp';
      foes.push({ type, gy, x, jy: 0, vj: 0, face: -side, hp: type === 'knife' || (type === 'grab' && Math.random() < (hard - 3) * 0.12) ? 2 : 1, st: 'walk', t: 0, speed: (type === 'grab' ? 44 : type === 'imp' ? 50 : 40) + hard * 3, dying: 0, cd: 1 });
    }
    function attackBox() { // returns {x0,x1,low,high} if active
      const a = P.att; if (!a) return null;
      const active = a.type === 'punch' ? a.t > 0.04 && a.t < 0.16 : a.t > 0.06 && a.t < 0.24;
      if (!active || a.done) return null;
      const reach = a.type === 'punch' ? 22 : 28;
      const air = P.jy > 0;
      return { h: high(P), x0: Math.min(P.x + P.face * 4, P.x + P.face * reach), x1: Math.max(P.x + P.face * 4, P.x + P.face * reach), low: P.crouch || (a.type === 'kick' && !air), high: !P.crouch, type: a.type };
    }

    function updatePlayer(dt, I = api.input) {
      const mv = (I.held.right ? 1 : 0) - (I.held.left ? 1 : 0);
      if (P.inv > 0) P.inv -= dt;
      const grabbers = foes.filter(f => f.st === 'hold');
      if (grabbers.length) {
        P.att = null; P.crouch = false;
        if (P.jy > 0) { P.jy = Math.max(0, P.jy - 120 * dt); P.vj = 0; }
        const s = I.pressed.left ? -1 : I.pressed.right ? 1 : 0;
        if (s) { P.grab++; api.sfx.swoosh(); }
        if (I.pressed.a || I.pressed.b) P.grab += 0.5;
        P.energy -= 7 * grabbers.length * dt;
        if (P.grab >= 6) { grabbers.forEach(f => { f.dying = 0.8; f.st = 'fly'; f.face = f.x < P.x ? 1 : -1; score += 100; kills++; pop(f.x, GY - 34, 100); }); P.grab = 0; P.inv = 0.6; api.sfx.hiyah(); api.sfx.smack(); }
        return;
      }
      P.grab = 0;
      const onGround = P.jy <= 0 && P.vj <= 0 && !P.over, was = P.x;
      if (P.att) { P.att.t += dt; if (P.att.t >= P.att.dur) P.att = null; }
      if (!P.att) {
        if (onGround) P.crouch = I.held.down;
        if (mv) P.face = mv;
        if (I.pressed.a || I.pressed.b) {
          P.att = { type: I.pressed.b ? 'kick' : 'punch', t: 0, dur: I.pressed.b ? 0.32 : 0.22 };
          api.sfx.swoosh(); api.sfx[I.pressed.b ? 'hiyah' : 'yah']();
          if (P.power > 0) { waves.push({ x: P.x + P.face * 14, y: high(P), d: P.face, t: 0.75 }); api.sfx.warp(); }
        } else if (onGround && I.pressed.up) { P.vj = 175; P.jy = 0.1; P.vx = (mv || (clock - P.walkedAt < 0.25 ? P.walkDir : 0)) * 62; P.crouch = false; api.sfx.jump(); }
        else if (onGround && !P.crouch && mv) { P.x += mv * 62 * dt; P.walkT += dt; P.walkDir = mv; P.walkedAt = clock; }
      }
      if (!onGround) P.x += P.vx * dt;
      // stay in floor, can't walk through boss
      let lo = 20, hi = len - 20;
      if (map.arena) { lo = 8; hi = W - 8; } else if (!boss.dead) { if (dir < 0) lo = boss.x + 14; else hi = boss.x - 14; }
      P.x = api.clamp(P.x, lo, hi);
      // steps: a higher one stops you, a lower one or a hole makes you fall
      const g = groundAt(P.x), now = high(P);
      if (g !== null && g > now + 1) P.x = was;
      else {
        P.over = g === null;
        if (!P.over) { const fell = onGround && g < P.gy; P.jy = now - g; P.gy = g; if (fell) P.vx = mv * 62; }
      }
      if (!onGround || P.jy > 0 || P.over) { P.jy += P.vj * dt; P.vj -= 540 * dt; if (P.jy <= 0 && !P.over) { P.jy = 0; P.vj = 0; P.vx = 0; } }
      if (P.over && P.jy < -40) { // down a hole: climb back where you last stood
        P.energy -= 20; P.streak = 0; api.sfx.die(); api.vibrate(150); P.x = P.safe; P.gy = groundAt(P.x); P.jy = 0; P.vj = 0; P.vx = 0; P.over = false; P.inv = 1.2; P.att = null;
      }
      if (P.jy <= 0 && !P.over && groundAt(P.x - 14) === P.gy && groundAt(P.x + 14) === P.gy) P.safe = P.x;
      for (const tr of traps) {
        if (tr.type === 'spike') { if (spikeUp(tr) === 2 && Math.abs(P.x - tr.x) < 9 && P.jy < 12) hurt(trapDmg); }
        else if (Math.abs(P.x - bladeX(tr)) < 7 && !P.crouch && P.jy < 26) hurt(trapDmg);
      }
    }
    // spikes: 0 hidden, 1 about to come up, 2 up. blades swing to and fro at head height.
    const spikeUp = (tr) => { const c = (clock + tr.ph) % 2.6; return c < 1.5 ? 0 : c < 1.95 ? 1 : 2; };
    const bladeX = (tr) => tr.x + Math.sin((clock + tr.ph) * 2.2) * 34;
    // foes stay on their level: they drop down steps but never climb or cross holes
    function walkFoe(f, nx) {
      const g = groundAt(nx);
      if (g === null || g > high(f) + 1) return;
      if (g < f.gy) f.jy += f.gy - g; else f.jy = Math.max(0, f.jy - (g - f.gy));
      f.gy = g; f.x = nx;
    }

    function updateFoes(dt) {
      const box = attackBox();
      for (const f of foes) {
        if (f.st === 'fly') { f.dying -= dt; f.x += f.face * 70 * dt; f.jy += (f.dying > 0.4 ? 60 : -80) * dt; continue; }
        const dx = P.x - f.x, ad = Math.abs(dx), level = Math.abs(high(P) - f.gy); f.face = Math.sign(dx) || 1;
        if (f.type !== 'imp' && f.jy > 0 && f.st !== 'hold') f.jy = Math.max(0, f.jy - 140 * dt);
        if (f.type === 'grab') {
          if (f.st === 'hold') { f.x = P.x - f.face * 8; f.gy = P.gy; f.jy = P.jy; continue; }
          walkFoe(f, f.x + f.face * f.speed * dt); f.walkT = (f.walkT || 0) + dt;
          if (ad < 10 && level < 12 && P.inv <= 0 && state === 'play') { f.st = 'hold'; api.sfx.tone(140, 0.2, 'square', 0.1); }
        } else if (f.type === 'knife') {
          f.cd -= dt;
          if (f.st === 'walk') { if (ad > 72) { walkFoe(f, f.x + f.face * f.speed * dt); f.walkT = (f.walkT || 0) + dt; } else if (ad < 56) walkFoe(f, f.x - f.face * f.speed * 0.6 * dt); if (f.cd <= 0 && ad < 110 && level < 30) { f.st = 'wind'; f.t = 0.35; f.h = Math.random() < 0.5 ? 'high' : 'low'; } }
          else if (f.st === 'wind') { f.t -= dt; if (f.t <= 0) { knives.push({ x: f.x + f.face * 8, h: f.h, d: f.face, gy: f.gy }); f.st = 'walk'; f.cd = api.rnd(1.15, 2.0); api.sfx.swoosh(); api.sfx.zap(); } }
        } else if (f.type === 'imp') {
          if (f.jy <= 0) { f.jy = 0; if (ad < 26 && Math.random() < 0.08) { f.vj = 150; f.vx = f.face * 70; } else { walkFoe(f, f.x + f.face * f.speed * dt); f.vj = Math.random() < 0.03 ? 80 : 0; f.vx = f.face * f.speed; } }
          f.jy += (f.vj || 0) * dt; f.vj = (f.vj || 0) - 420 * dt; if (f.jy > 0) walkFoe(f, f.x + (f.vx || 0) * dt);
          if (f.jy < 0) f.jy = 0;
          if (ad < 9 && Math.abs(high(f) + 6 - (high(P) + (P.crouch ? 8 : 16))) < 14 && P.inv <= 0) { hurt(10); walkFoe(f, f.x - f.face * 24); f.jy = 0; }
        }
        // get hit
        if (box && f.st !== 'fly' && f.x > box.x0 - 5 && f.x < box.x1 + 5 && Math.abs(high(f) - box.h) < 24) {
          if (box.high || box.low) { // imps are tall enough for any attack
            f.hp--; P.att.done = true;
            if (f.hp <= 0) {
              const pts = f.type === 'knife' ? 500 : f.type === 'imp' ? 200 : 100;
              score += pts; kills++; pop(f.x, GY - 34, pts, f.gy); f.st = 'fly'; f.dying = 0.8; f.face = f.x < P.x ? -1 : 1; api.sfx.smack(); api.sfx.oof(); api.fx.hit(f.x - camX, screenY(f.gy) - 18, ['#ffd23b', '#ffffff'], { noPop: true }); charge();
            } else { walkFoe(f, f.x + (f.x < P.x ? -1 : 1) * 10); api.sfx.smack(); }
          }
        }
      }
      foes = foes.filter(f => !(f.st === 'fly' && f.dying <= 0) && f.x > camX - 60 && f.x < camX + W + 60);
      // knives
      for (const k of knives) {
        k.x += k.d * 115 * dt;
        if (box && k.x > box.x0 - 3 && k.x < box.x1 + 3 && Math.abs(k.gy - box.h) < 24 && ((k.h === 'high' && box.high) || (k.h === 'low' && box.low))) { k.gone = true; api.sfx.clang(); continue; }
        if (Math.abs(k.x - P.x) < 6) {
          const over = high(P) - k.gy, hit = k.h === 'high' ? (!P.crouch && over < 14 && over > -20) : over < 8 && over > -14;
          if (hit) { k.gone = true; hurt(12); }
        }
      }
      knives = knives.filter(k => !k.gone && k.x > camX - 20 && k.x < camX + W + 20);
    }

    function updateBoss(dt) {
      const b = boss; if (b.dead) return;
      if (b.hidden) { if (kills < needKills) return; b.hidden = false; }
      const dx = P.x - b.x, ad = Math.abs(dx), over = high(P) - b.gy;
      if (!b.active) { if (ad < 170 && Math.abs(over) < 40) { b.active = true; b.st = 'walk'; b.shown = 2; api.sfx.gong(); api.sfx.roar(); api.sfx.seq([196, 0, 185, 0, 175], 0.12, 'sawtooth', 0.1); } return; }
      b.shown -= dt;
      if (b.st !== 'leap') b.face = Math.sign(dx) || b.face;
      const rank = rankOf(), sp = 35 + rank * 4 + loop * 6, quick = Math.max(0.28, 0.58 - rank * 0.035 - loop * 0.08);
      const set = (st, t) => { b.st = st; b.t = t; };
      const walk = d => { b.x += b.face * sp * d * dt; b.walkT = (b.walkT || 0) + dt; };
      b.t -= dt; b.cd -= dt; if ((b.comboT -= dt) <= 0) b.combo = 0;
      if (b.st === 'walk') {
        if (b.move === 'leap') { if (ad > 100) walk(1); else set('crouch', quick); }
        else if (b.move === 'throw') {
          if (ad < 34) { b.h = Math.random() < 0.5 ? 'high' : 'low'; set('wind', quick); } // cornered: swings instead
          else if (b.cd <= 0 && ad < 130) { b.h = Math.random() < 0.5 ? 'high' : 'low'; set('aim', quick); }
          else if (ad > 90) walk(1); else if (ad < 60 && b.x > 30 && b.x < L - 30) walk(-0.6);
        }
        else if (b.move === 'stomp') { if (ad > 100) walk(1); else set('raise', quick + 0.15); }
        else if (ad > 36) walk(1); else { b.h = Math.random() < 0.5 ? 'high' : 'low'; set('wind', quick); }
      }
      else if (b.st === 'guard') { walk(-1.8); if (b.t <= 0) { b.counter = true; b.h = Math.random() < 0.5 ? 'high' : 'low'; set('wind', 0.34); } }
      else if (b.st === 'wind') { if (b.counter && ad > 30) walk(2.6); if (b.t <= 0) { set('swing', 0.2); api.sfx.swoosh(); } }
      else if (b.st === 'swing') {
        if (b.counter && ad > 30) walk(3);
        if (!b.hitDone && ad < 40) { const hit = b.h === 'high' ? (!P.crouch && over < 16 && over > -20) : over < 9 && over > -14; if (hit) { b.hitDone = true; hurt(17); } }
        if (b.t <= 0) { set('back', 0.4); b.hitDone = false; b.counter = false; }
      } else if (b.st === 'crouch') { // tiger leap: aims just in front of where you stand now
        if (b.t <= 0) { b.st = 'leap'; b.vj = 230; b.vx = (P.x - b.face * 16 - b.x) / (460 / 540); api.sfx.jump(); api.sfx.roar(); }
      } else if (b.st === 'leap') {
        b.jy += b.vj * dt; b.vj -= 540 * dt; b.x += b.vx * dt;
        if (b.jy <= 0) { b.jy = 0; api.sfx.thud(); if (Math.abs(P.x - b.x) < 28 && over < 10 && over > -14) hurt(16); set('back', 0.6); }
      } else if (b.st === 'aim') {
        if (b.t <= 0) { knives.push({ x: b.x + b.face * 12, h: b.h, d: b.face, gy: b.gy }); api.sfx.swoosh(); api.sfx.zap(); b.cd = 1.0; set('walk', 0); if (++b.throws >= 3) { b.throws = 0; b.move = b.style === 'dragon' ? nextMove(b) : 'staff'; } }
      } else if (b.st === 'raise') { // stone fist: a shockwave runs along the ground, jump over it
        if (b.t <= 0) { knives.push({ x: b.x + b.face * 14, h: 'wave', d: b.face, gy: b.gy }); api.sfx.boom(); api.vibrate(80); set('back', 0.7); }
      } else if (b.st === 'back') { b.x -= b.face * sp * 0.8 * dt; if (b.t <= 0) { b.st = 'walk'; b.move = nextMove(b); } }
      else if (b.st === 'stun') { b.x -= b.face * 20 * dt; if (b.t <= 0) b.st = 'walk'; }
      // the guardian never leaves its own level
      if (map.arena) b.x = api.clamp(b.x, 14, W - 14); else { const end = ground.find(s => (dir < 0 ? s[0] === 0 : s[1] === L)); b.x = api.clamp(b.x, Math.max(20, end[0] + 8), Math.min(L - 20, end[1] - 8)); }
      const hitBox = attackBox(), box = hitBox && Math.abs(b.gy + b.jy - hitBox.h) < 24 ? hitBox : null;
      if (box && (b.st === 'guard' || b.counter) && b.st !== 'stun' && b.x > box.x0 - 7 && b.x < box.x1 + 7) { P.att.done = true; api.sfx.clang(); }
      else if (box && b.st !== 'stun' && b.jy < 14 && b.x > box.x0 - 7 && b.x < box.x1 + 7) {
        P.att.done = true; b.hp--; b.jy = 0; b.counter = false; b.comboT = 1.3;
        if (++b.combo >= 2 || Math.random() < rank * 0.025) { b.combo = 0; set('guard', 0.4); } else set('stun', 0.3); // after two hits (sometimes one) the guardian blocks, then strikes back
        api.sfx.smack(); api.sfx[P.att.type === 'kick' ? 'kick' : 'punch'](); api.sfx.oof(); api.fx.hit(b.x - camX, screenY(b.gy) - 24, ['#ffd23b', '#ffffff'], { noPop: true }); charge();
        if (b.hp <= 0) beaten(b);
      }
    }
    function beaten(b) {
      b.dead = 1; const pts = 2000 * floor; score += pts; pop(b.x, GY - 40, pts, b.gy); api.sfx.boom(); api.sfx.roar(); api.fx.hit(b.x - camX, screenY(b.gy) - 20, ['#ff3b6b', '#ffd23b'], { big: true, noPop: true }); api.fx.shout('K.O.!', '#ff3b6b');
      state = 'clear'; stT = 3.5; const bonus = Math.floor(timeLeft) * 20 + Math.floor(P.energy) * 10; score += bonus; P.bonus = bonus; api.sfx.win();
    }
    // eight hits without getting hurt wake the dragon: every strike then throws a wave
    function charge() {
      if (P.power > 0) return;
      if (++P.streak >= 8) { P.streak = 0; P.power = 6.5; api.sfx.gong(); api.sfx.roar(); api.fx.shout('DRACHENKRAFT!', '#ffd23b'); }
    }
    function updateWaves(dt) {
      if (P.power > 0) P.power -= dt;
      const b = boss;
      for (const w of waves) {
        w.x += w.d * 170 * dt; w.t -= dt;
        for (const f of foes) if (f.st !== 'fly' && Math.abs(f.x - w.x) < 10 && Math.abs(high(f) - w.y) < 24) { const pts = 200; score += pts; kills++; pop(f.x, GY - 34, pts, f.gy); f.st = 'fly'; f.dying = 0.8; f.face = w.d; api.sfx.smack(); api.fx.hit(f.x - camX, screenY(f.gy) - 16, ['#ffb03a', '#ffffff'], { noPop: true }); }
        knives = knives.filter(k => Math.abs(k.x - w.x) >= 9);
        if (!b.dead && b.active && !w.boss && Math.abs(b.x - w.x) < 12 && Math.abs(b.gy - w.y) < 24) { w.boss = true; w.t = 0; b.hp--; api.sfx.punch(); api.fx.hit(b.x - camX, screenY(b.gy) - 24, ['#ffb03a', '#ffffff'], { big: true, noPop: true }); if (b.hp <= 0) beaten(b); }
      }
      waves = waves.filter(w => w.t > 0);
    }

    return {
      get score() { return score; },
      get theme() { return map.tune; },
      start(n) { first = n - 1; startFloor(); },
      get dbg() { return { P, foes, knives, boss, state, waves, charge, map, ground, traps, kills, win() { kills = 99; }, finish() { beaten(boss); }, probe(dt, keys) { clock += dt; updatePlayer(dt, keys); return { x: P.x, gy: P.gy, jy: P.jy }; }, goto(n) { floor = n; startFloor(); state = 'play'; stT = 0; } }; },
      update(dt) {
        clock += dt;
        for (const p of popups) p.t += dt; popups = popups.filter(p => p.t < 1);
        if (state === 'intro') { stT -= dt; if (stT <= 0) state = 'play'; }
        else if (state === 'dead') { stT -= dt; if (stT <= 0) { lives--; if (lives <= 0) { api.over(score); return; } startFloor(); } return; }
        else if (state === 'clear') { stT -= dt; if (stT <= 0) { if (D) { api.clear(); return; } floor++; if (floor > LIST.length) { floor = 1; loop++; score += 10000; } startFloor(); } return; }
        if (state === 'play') {
          const sec = Math.ceil(timeLeft); timeLeft -= dt; if (Math.ceil(timeLeft) !== sec && timeLeft > 0 && timeLeft < 10) api.sfx.tick();
          if (timeLeft <= 0 || P.energy <= 0) { P.energy = Math.max(0, P.energy); state = 'dead'; stT = 2.2; api.sfx.die(); api.vibrate(250); return; }
          spawnT -= dt * pace;
          // during the fight with a strong guardian one helper keeps joining in
          if (spawnT <= 0 && (boss.active ? rankOf() >= 5 && !boss.dead && foes.length < 1 : foes.length < (map.arena ? 3 : 5) + loop)) { spawn(); spawnT = boss.active ? 4 : Math.max(0.45, api.rnd(0.9, 2.0) - rankOf() * 0.1 - loop * 0.2); }
        }
        updatePlayer(dt); updateFoes(dt * pace); updateBoss(dt * pace); updateWaves(dt);
        camX += (api.clamp(P.x - W / 2 + (map.arena ? 0 : dir * 30), 0, len - W) - camX) * Math.min(1, dt * 5);
        camY += (P.gy - camY) * Math.min(1, dt * 4);
      },
      draw(ctx) {
        const th = THEMES[theme];
        ctx.drawImage(skies[theme], 0, 0);
        const off = -Math.round(camX), cy = Math.round(camY);
        ctx.save(); ctx.translate(0, Math.round(cy * 0.3)); // scenery sinks slowly while you climb
        for (let x = Math.floor(camX / 88) * 88; x < camX + W + 88; x += 88) th.decor(ctx, x + off, clock);
        ctx.restore();
        ctx.fillStyle = '#06040a'; ctx.fillRect(0, GY, W, 160 - GY); // the depth below holes and ledges
        for (const [a, b, h] of ground) { // the ground: blocks of different height, holes in between
          const x0 = Math.max(0, a + off), x1 = Math.min(W, b + off); if (x1 <= x0 || h === null) continue;
          const top = GY - h + cy; if (top >= 160) continue;
          ctx.fillStyle = th.rail; ctx.fillRect(x0, top - 14, x1 - x0, 2);
          for (let x = a + off + 4; x < b + off - 2; x += 20) if (x > -3 && x < W) ctx.fillRect(x, top - 14, 3, 14);
          ctx.fillStyle = th.ground[0]; ctx.fillRect(x0, top, x1 - x0, 160 - top); ctx.fillStyle = th.ground[1]; ctx.fillRect(x0, top, x1 - x0, 2);
          ctx.fillStyle = th.ground[2]; for (let y = top + 7; y < 160; y += 7) ctx.fillRect(x0, y, x1 - x0, 1);
          for (let x = a + off; x < b + off; x += 12) if (x >= 0 && x < W) for (let y = top; y < 160; y += 14) { ctx.fillRect(x, y + 2, 1, 5); ctx.fillRect(x + 6, y + 8, 1, 6); }
          if (a + off >= 0 && a + off < W) ctx.fillRect(a + off, top, 2, 160 - top);
        }
        if (th.snow) { ctx.fillStyle = '#ffffff'; for (let i = 0; i < 40; i++) ctx.fillRect(Math.floor((i * 53 + clock * 12 + Math.sin(clock + i) * 6) % W), TOP + Math.floor((i * 37 + clock * (18 + i % 3 * 8)) % (GY - TOP)), 1, 1); }
        if (th.drift) { const [col, v] = th.drift; ctx.fillStyle = col; for (let i = 0; i < 34; i++) ctx.fillRect(Math.floor((((i * 53 + clock * 14 + Math.sin(clock + i) * 6) % W) + W) % W), TOP + Math.floor(((((i * 37 + clock * v * (16 + i % 3 * 8)) % (GY - TOP)) + (GY - TOP)) % (GY - TOP))), 1, v > 2 ? 4 : 2); }
        if (th.storm && clock % 4.3 < 0.12) { ctx.fillStyle = 'rgba(200,220,255,0.45)'; ctx.fillRect(0, TOP, W, GY - TOP); }
        // steps up to the next terrace
        if (!map.arena) {
          const stx = (dir < 0 ? 0 : L - 42) + off, base = GY - boss.gy + cy;
          for (let i = 0; i < 7; i++) api.box(ctx, dir < 0 ? stx + 36 - i * 6 : stx + i * 6, base - 6 - i * 6, 7, 6 + i * 6, '#7a7a8c', '#a8a8bc', '#4a4a5e', null);
        }
        for (const tr of traps) {
          const base = GY - groundAt(tr.x) + cy;
          if (tr.type === 'spike') {
            const up = spikeUp(tr), x = Math.round(tr.x + off) - 9;
            ctx.fillStyle = '#20101a'; ctx.fillRect(x, base - 2, 19, 3);
            if (up) for (let i = 0; i < 4; i++) { const hh = up === 2 ? 11 : 3; ctx.fillStyle = up === 2 ? '#e8e8f8' : '#ff3b3b'; ctx.fillRect(x + 2 + i * 5, base - hh, 2, hh); ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 2 + i * 5, base - hh - 1, 1, 1); }
          } else {
            const x = Math.round(bladeX(tr) + off);
            api.line(ctx, Math.round(tr.x + off), TOP, x, base - 24, '#8a8aa0');
            api.disc(ctx, x, base - 24, 7, '#c8c8d8'); api.disc(ctx, x, base - 24, 4, '#8a1a2a'); ctx.fillStyle = '#ffffff'; ctx.fillRect(x - 9, base - 25, 3, 2); ctx.fillRect(x + 7, base - 25, 3, 2);
          }
        }
        // characters
        for (const k of knives) {
          if (k.h !== 'wave') { api.spr(ctx, star[Math.floor(clock * 14) % 2], k.x + off - 2, screenY(k.gy) - (k.h === 'high' ? 24 : 8)); continue; }
          const x = Math.round(k.x + off), f = Math.floor(clock * 16) % 2;
          for (const [dx, hh] of [[-6, 4], [-2, 9], [2, 6]]) { ctx.fillStyle = '#ff8a1f'; ctx.fillRect(x + dx, screenY(k.gy) - hh - f, 3, hh + f); ctx.fillStyle = '#ffe04a'; ctx.fillRect(x + dx + 1, screenY(k.gy) - hh + 2, 1, hh - 2); }
        }
        if (!boss.hidden && (!boss.dead || Math.floor(clock * 10) % 2)) { ctx.save(); ctx.translate(0, Math.round(camY - boss.gy)); drawBoss(ctx, off); ctx.restore(); }
        for (const f of foes) {
          const c = f.type === 'grab' ? GRAB : f.type === 'knife' ? KNIF : IMP;
          fighter(ctx, f.x + off, screenY(high(f)), c, { face: f.face, small: f.type === 'imp', walk: f.walkT || 0, punch: f.st === 'hold' || (f.type === 'knife' && f.st === 'wind'), raise: f.type === 'knife' && f.st === 'wind' && f.h === 'high', fly: f.st === 'fly', crouch: f.type === 'knife' && f.st === 'wind' && f.h === 'low' });
        }
        for (const w of waves) { // the dragon wave
          const x = Math.round(w.x + off), y = screenY(w.y) - 16;
          for (let i = 0; i < 5; i++) { ctx.fillStyle = ['#ffffff', '#ffe24a', '#ffb03a', '#ff8a1f', '#ff3b3b'][i]; const h = 9 - i; ctx.fillRect(x - w.d * i * 4, y - h + Math.round(Math.sin(clock * 30 + i) * 2), 3, h * 2); }
        }
        if (P.power > 0) { for (let i = 0; i < 14; i++) { ctx.fillStyle = i % 2 ? '#ffd23b' : '#ff8a1f'; ctx.fillRect(Math.round(P.x + off - 9 + (i * 7 % 18)), Math.round(screenY(high(P)) - ((clock * 45 + i * 11) % 30)), 1, 3); } }
        if (!(P.inv > 0 && state === 'play' && Math.floor(clock * 20) % 2)) {
          const a = P.att, air = P.jy > 0;
          fighter(ctx, P.x + off, screenY(high(P)), HERO, { face: P.face, crouch: P.crouch, walk: P.walkT, punch: a && a.type === 'punch' && a.t > 0.03 && a.t < 0.18, kick: a && a.type === 'kick' && a.t > 0.05 && a.t < 0.27, air, dead: state === 'dead', band: true });
        }
        if (state !== 'clear') for (const p of popups) api.text(ctx, p.s, p.x + off, p.y + camY - p.t * 16, '#fff', 7, 'center');
        // HUD
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, TOP); ctx.fillStyle = '#c8a050'; ctx.fillRect(0, TOP - 1, W, 1);
        api.text(ctx, 'SCORE ' + api.pad(score), 4, 2, '#fff'); api.text(ctx, 'BEST ' + api.pad(Math.max(score, best)), W - 4, 2, '#ffd23b', 8, 'right');
        api.text(ctx, 'YOU', 4, 12, '#35e0d0'); bar(ctx, 30, 12, P.energy / 100, '#35e0d0');
        api.text(ctx, 'FOE', 4, 22, '#ff6b6b'); if (boss.hidden) api.text(ctx, Math.min(kills, needKills) + ' / ' + needKills, 30, 22, '#ffd23b'); else bar(ctx, 30, 22, boss.dead ? 0 : boss.hp / boss.max, '#ff6b6b');
        api.text(ctx, 'TERRACE ' + (place() + 1) + '/' + LIST.length, W - 4, 12, '#ff9a3c', 8, 'right');
        api.text(ctx, 'TIME ' + Math.max(0, Math.ceil(timeLeft)), W - 4, 22, timeLeft < 20 ? '#ff3b3b' : '#9cc8ff', 8, 'right');
        for (let i = 0; i < lives - 1; i++) api.disc(ctx, 103 + i * 8, 15, 2, '#ffd23b');
        if (state === 'intro') { panel(ctx); api.text(ctx, 'TERRACE ' + (place() + 1) + (loop ? '  ★' + loop : ''), W / 2, 78, '#ffd23b', 14, 'center'); api.text(ctx, map.name, W / 2, 95, '#35e0d0', 9, 'center'); api.text(ctx, map.arena ? 'FIGHT!' : dir < 0 ? '◀ GO LEFT' : 'GO RIGHT ▶', W / 2, 107, '#fff', 8, 'center'); if (map.note) { ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(12, 120, W - 24, 12); api.text(ctx, map.note, W / 2, 122, '#ffd23b', 8, 'center'); } }
        if (state === 'play' && boss.active && boss.shown > 0) api.text(ctx, boss.name, W / 2, 44, '#ff6b6b', 10, 'center');
        if (state === 'clear') { panel(ctx); api.text(ctx, 'TERRACE ' + (place() + 1) + ' CLEAR!', W / 2, 82, '#ffd23b', 8, 'center'); api.text(ctx, 'BONUS ' + (P.bonus || 0), W / 2, 100, '#fff', 9, 'center'); }
        if (state === 'dead') { panel(ctx); api.text(ctx, timeLeft <= 0 ? 'TIME UP' : 'K.O.', W / 2, 88, '#ff3b3b', 14, 'center'); }
      },
    };

    function panel(ctx) { ctx.fillStyle = 'rgba(0,0,0,.7)'; ctx.fillRect(24, 72, W - 48, 46); }
    function bar(ctx, x, y, v, c) { const n = Math.ceil(Math.max(0, Math.min(1, v)) * 12 - 0.001); for (let i = 0; i < 12; i++) { ctx.fillStyle = i < n ? c : '#2a2a34'; ctx.fillRect(x + i * 5, y, 4, 7); } }
    function drawBoss(ctx, off) {
      const b = boss, c = b.col, sx = b.x + off;
      fighter(ctx, sx, GY - b.jy, c, { face: b.face, walk: b.walkT || 0, big: true, punch: b.st === 'swing' || b.st === 'aim', raise: b.st === 'wind' || b.st === 'raise', air: b.st === 'leap', kick: b.st === 'leap', crouch: b.st === 'crouch' || ((b.st === 'swing' || b.st === 'wind' || b.st === 'aim') && b.h === 'low'), dead: !!b.dead, stun: b.st === 'stun' });
      if (b.st === 'guard') { ctx.fillStyle = '#9fe8ff'; ctx.fillRect(sx + b.face * 11, GY - 34, 2, 22); ctx.fillRect(sx + b.face * 9, GY - 36, 2, 2); ctx.fillRect(sx + b.face * 9, GY - 12, 2, 2); }
      if (b.st === 'aim') api.spr(ctx, star[Math.floor(clock * 14) % 2], sx + b.face * 14 - 2, b.h === 'high' ? GY - 28 : GY - 14);
      if (b.st === 'raise') { ctx.fillStyle = '#ffe04a'; for (const d of [-9, 0, 9]) ctx.fillRect(sx + d, GY - 46 - Math.floor(clock * 10) % 3, 2, 5); }
      if (b.style !== 'staff' && !(b.style === 'dragon' && b.move === 'staff')) return; // only staff fighters carry one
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
