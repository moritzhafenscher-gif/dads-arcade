/* HOP HOME — get the chick across the busy road and the river to its 4 nests, past road, railway and river. */
Arcade.register({
  id: 'hop', title: 'Hop Home', w: 224, h: 240,
  controls: { pad: 'four', hint: 'Tap a direction to hop' },
  help: 'Cross the roads and the railway (watch the red lights!), then ride logs and lily pads over the river. Fill all 4 nests. Some lily pads sink! Every level is a new route with new dangers: crocodile jaws, snakes, a second railway, night.',
  previewFrames: 120,
  create(api) {
    const W = 224, T = 16, P = W + 64, NX = [28, 84, 140, 196];
    // ---------------- pixel art (all original) ----------------
    const CH = { O: '#9a4a00', y: '#ffe04a', h: '#fff7b8', w: '#ffb81e', k: '#101010', b: '#ff7a10', f: '#ff9a3a' };
    const chickA = api.sprite([
      '....OOOO....',
      '...OyhhyO...',
      '..OykyykyO..',
      '..OyybbyyO..',
      '.OOyyyyyyOO.',
      'OwwOyyhyOwwO',
      'OwwyyyyyywwO',
      '.OwyyyyyywO.',
      '..OyyyyyyO..',
      '...OOOOOO...',
      '...f.ff.f...',
      '..f..ff..f..'], CH);
    const chickB = api.sprite([ // mid-hop: wings up, feet tucked
      '....OOOO....',
      '...OyhhyO...',
      'w.OykyykyO.w',
      'wwOyybbyyOww',
      '.wOyyyyyyOw.',
      '..OyyyhyyO..',
      '..OyyyyyyO..',
      '..OyyyyyyO..',
      '...OyyyyO...',
      '....OOOO....',
      '....f..f....',
      '............'], CH);
    const SEDAN = ['...kkk....kkk...', '.OOOOOOOOOOOOOO.', 'OyyyyyyyyyyyyyyO', 'OyyccyyyyyyccyyL', 'OyccyyyyyyyyccyO', 'OyccyyhhhhyyccyO', 'OyccyyyyyyyyccyO', 'OyyccyyyyyyccyyL', 'OyyyyyyyyyyyyyyO', '.OOOOOOOOOOOOOO.', '...kkk....kkk...'];
    const sedanY = api.sprite(SEDAN, { O: '#5a3a00', y: '#ffd23b', h: '#fff2a0', c: '#2a5a9a', k: '#111', L: '#ffffff' });
    const sedanP = api.sprite(SEDAN, { O: '#5a0a3a', y: '#ff5ac8', h: '#ffc0ea', c: '#2a2a6a', k: '#111', L: '#ffffff' });
    const dozer = api.sprite(['kkkkkkkkkkk.....', 'kakakakakak..YY.', '.OOOOOOOOOOOYYY.', '.OgggggccgOOYYY.', '.OgghggcccgOYYY.', '.OgghggcccgOYYY.', '.OgggggccgOOYYY.', '.OOOOOOOOOOOYYY.', 'kakakakakak..YY.', 'kkkkkkkkkkk.....'],
      { k: '#111', a: '#666', O: '#0a3a10', g: '#3bc84a', h: '#9cf0a0', c: '#bfe8ff', Y: '#ffc21e' });
    const racer = api.sprite(['.kkk......kkk...', '.kkk......kkk...', 'OOOOOOOOOOOOOOO.', 'OwwwwwwccwwwwwwO', 'OrrrrrrccrrrrrrL', 'OwwwwwwccwwwwwwO', 'OOOOOOOOOOOOOOO.', '.kkk......kkk...', '.kkk......kkk...'],
      { k: '#111', O: '#3a3a4a', w: '#f4f4ff', r: '#ff2a3a', c: '#1a2a6a', L: '#ffe24a' });
    const truck = api.sprite(['..kkk...kkk.............kkk.....', 'OOOOOOOOOOOOOOOOOOOOOO.OOOOOOOO.', 'OssssssssssssssssssssO.OrrrrrcO.', 'OsllllllllllllllllllsOkOrrrrrccO', 'OssssssssssssssssssssOkOrhrrrccL', 'OssssssssssssssssssssOkOrhrrrccO', 'OsllllllllllllllllllsOkOrrrrrccO', 'OssssssssssssssssssssO.OrrrrrcO.', 'OOOOOOOOOOOOOOOOOOOOOO.OOOOOOOO.', '..kkk...kkk.............kkk.....'],
      { k: '#111', O: '#2a2a3a', s: '#e8e8f0', l: '#ff8a3b', r: '#d8283a', h: '#ff8a9a', c: '#9fd8ff', L: '#ffffff' });
    const LOGP = { O: '#2a1204', b: '#8a5222', h: '#c08440', d: '#5a3010', s: '#6a3a16', t: '#ecc488', r: '#b07a3a' };
    const logL = api.sprite(['..OOOOOO', '.Obhhbbh', 'Obbbbbbb', 'Obbdbbbb', 'Obbbbbdb', 'Obdbbbbb', 'Obbbbdbb', 'Obbbbbbb', 'Obbbdbbb', '.Ossssss', '..OOOOOO'], LOGP);
    const logM = api.sprite(['OOOOOOOO', 'bhhbbhhb', 'bbbbbbbb', 'bbdbbbbd', 'bbbbbdbb', 'dbbbbbbb', 'bbbdbbbb', 'bbbbbbdb', 'bdbbbbbb', 'ssssssss', 'OOOOOOOO'], LOGP);
    const logR = api.sprite(['OOOOOOO.', 'hhbbOttO', 'bbbOtrtt', 'bdbOrtrt', 'bbbOrttr', 'bbbOtrrt', 'dbbOttrt', 'bbbOtrtt', 'bbbbOttO', 'sssssOO.', 'OOOOOO..'], LOGP);
    function padSprite(sinking) {
      const c = document.createElement('canvas'); c.width = 15; c.height = 13; const x = c.getContext('2d');
      api.disc(x, 7, 6, 6, sinking ? '#0e3a18' : '#0c4a14');
      api.disc(x, 7, 6, 5, sinking ? '#2a7a3a' : '#2fae3a');
      x.fillStyle = sinking ? '#3a8a4a' : '#5ed65a'; x.fillRect(4, 3, 3, 1); x.fillRect(3, 4, 2, 2);
      x.fillStyle = sinking ? '#1a5a2a' : '#1f8a2c'; for (const [a, b] of [[7, 6], [9, 8], [5, 8], [10, 5]]) x.fillRect(a, b, 1, 1);
      x.clearRect(7, 0, 2, 3); x.clearRect(8, 3, 1, 2); x.clearRect(7, 2, 1, 1);
      if (!sinking) { x.fillStyle = '#ff9ad8'; x.fillRect(10, 8, 2, 2); x.fillStyle = '#fff'; x.fillRect(10, 8, 1, 1); x.fillStyle = '#ffe04a'; x.fillRect(11, 9, 1, 1); }
      return c;
    }
    const padUp = padSprite(false), padSink = padSprite(true);
    // small but important things are drawn double size, centred on x,y
    const big = (ctx, s, x, y) => ctx.drawImage(s, Math.round(x) - s.width, Math.round(y) - s.height, s.width * 2, s.height * 2);
    const ladybug = api.sprite(['.kk.', 'krrk', 'rkrr', 'rrkr', '.rr.'], { k: '#111', r: '#ff2a3a' });
    const splat = api.sprite(['w...w...w', '.w..w..w.', '..wwwww..', 'wwwrrrwww', '..wwwww..', '.w..w..w.', 'w...w...w'], { w: '#ffffff', r: '#ff3b3b' });
    const ripple = [api.sprite(['...www...', '.ww...ww.', 'w.......w', '.ww...ww.', '...www...'], { w: '#9fd8ff' }), api.sprite(['....w....', '..w...w..', '...www...', '..w...w..', '....w....'], { w: '#ffffff' })];
    function trainCar(front) {
      return api.canvas(44, 14, x => {
        api.box(x, 1, 2, 42, 9, front ? '#d8283a' : '#3a8ad8', front ? '#ff7a8a' : '#8accff', front ? '#7a1020' : '#1a4a8a', '#101018');
        x.fillStyle = '#e8f8ff'; for (let i = 5; i < (front ? 30 : 38); i += 8) x.fillRect(i, 4, 5, 3);
        x.fillStyle = '#ffd23b'; x.fillRect(1, 9, 42, 1);
        x.fillStyle = '#101018'; for (const i of [4, 10, 30, 36]) x.fillRect(i, 11, 4, 3);
        if (front) { x.fillStyle = '#ffffa0'; x.fillRect(40, 4, 3, 3); x.fillStyle = '#9fd8ff'; x.fillRect(32, 4, 5, 4); }
      });
    }
    const engineCar = trainCar(true), coach = trainCar(false);
    const snake = api.sprite(['.....ggg........ggg.......', '...ggyyygg....ggyyygg..OO.', '..gg.....gg..gg.....ggOwOr', '.gg.......gggg.......gOOOr', 'gg.........gg..........gg.'],
      { g: '#3bc84a', y: '#e8e04a', O: '#1f7a2c', w: '#ffffff', r: '#ff3b3b' });
    function croc(len) { // faces right; its head (the last 16 pixels) bites
      return api.canvas(len, 12, x => {
        api.box(x, 4, 3, len - 20, 7, '#2a8a3a', '#5ac85a', '#12501c', '#06200a');
        x.fillStyle = '#2a8a3a'; x.fillRect(0, 6, 5, 3); x.fillStyle = '#5ac85a'; for (let i = 7; i < len - 20; i += 6) x.fillRect(i, 1, 3, 2);
        api.box(x, len - 17, 1, 16, 4, '#2a8a3a', '#5ac85a', '#12501c', '#06200a'); api.box(x, len - 17, 8, 16, 3, '#1f6e2c', null, null, '#06200a');
        x.fillStyle = '#c82a2a'; x.fillRect(len - 16, 5, 15, 3); x.fillStyle = '#ffffff'; for (let i = len - 15; i < len - 1; i += 3) { x.fillRect(i, 5, 1, 2); x.fillRect(i + 1, 7, 1, 1); }
        x.fillStyle = '#ffe04a'; x.fillRect(len - 16, 0, 3, 3); x.fillStyle = '#000'; x.fillRect(len - 15, 1, 1, 2);
      });
    }
    const crocs = {}; // a picture exactly as long as each log, so the jaws are where they bite
    // four routes that take turns. rows 2..12: w = river, g = grass, a = road, r = railway.
    // lanes: [row, kind, speed, how many, length, picture]; 'croc' = one of the logs is a crocodile
    const ROUTES = [
      { name: 'TOWN', rows: 'wwwgaargaaa', lanes: [[12, 'car', -32, 3, 16, sedanY], [11, 'car', 26, 3, 16, dozer], [10, 'car', -44, 3, 16, sedanP], [8, 'train'], [7, 'car', 74, 1, 16, racer], [6, 'truck', -30, 2, 32, truck], [4, 'log', 26, 3, 48], [3, 'pad', -36, 4, 30], [2, 'log', 34, 2, 80]] },
      { name: 'WIDE RIVER', rows: 'wwwwwgaagaa', lanes: [[12, 'car', 30, 3, 16, dozer], [11, 'car', -40, 3, 16, sedanP], [9, 'car', 56, 2, 16, racer], [8, 'truck', -30, 2, 32, truck], [6, 'pad', 30, 4, 30], [5, 'log', -24, 3, 56, 'croc'], [4, 'log', 28, 3, 48], [3, 'pad', -36, 4, 30], [2, 'log', 34, 2, 80]] },
      { name: 'RAIL YARD', rows: 'wwgraargaaa', lanes: [[12, 'car', -36, 3, 16, sedanY], [11, 'car', 30, 3, 16, dozer], [10, 'car', -46, 3, 16, sedanP], [9, 'car', 20, 1, 26, snake], [8, 'train'], [7, 'car', 80, 1, 16, racer], [6, 'truck', -34, 2, 32, truck], [5, 'train'], [3, 'pad', -40, 4, 30], [2, 'log', 38, 3, 64]] },
      { name: 'NIGHT HIGHWAY', night: true, rows: 'wwwgaaagaaa', lanes: [[12, 'car', -34, 3, 16, sedanP], [11, 'truck', 30, 2, 32, truck], [10, 'car', -52, 3, 16, sedanY], [8, 'car', 56, 2, 16, racer], [7, 'car', -84, 1, 16, racer], [6, 'truck', 34, 2, 32, truck], [5, 'car', -24, 1, 26, snake], [4, 'log', 30, 3, 48], [3, 'pad', -38, 4, 30], [2, 'log', 30, 3, 64, 'croc']] },
      { name: 'WINTER', tint: 'rgba(190,225,255,0.30)', rows: 'wwwggaagaaa', lanes: [[12, 'car', -30, 3, 16, sedanP], [11, 'truck', 24, 2, 32, truck], [10, 'car', -38, 3, 16, sedanY], [8, 'car', 44, 3, 16, dozer], [7, 'car', -50, 2, 16, racer], [4, 'log', 30, 3, 56], [3, 'log', -34, 3, 48], [2, 'log', 26, 3, 64]] },
      { name: 'SWAMP', tint: 'rgba(60,110,0,0.22)', rows: 'wwwwgwwgaaa', lanes: [[12, 'car', -28, 3, 16, sedanY], [11, 'car', 36, 2, 26, snake], [10, 'car', -40, 3, 16, dozer], [8, 'log', 24, 3, 64, 'croc'], [7, 'pad', -30, 5, 30], [5, 'log', 30, 3, 56], [4, 'pad', -28, 4, 30], [3, 'log', 34, 3, 48, 'croc'], [2, 'log', -26, 3, 64]] },
      { name: 'DESERT', tint: 'rgba(255,170,40,0.24)', rows: 'wwgraagaaaa', lanes: [[12, 'car', -40, 3, 16, sedanY], [11, 'car', 34, 2, 26, snake], [10, 'truck', -30, 2, 32, truck], [9, 'car', 60, 2, 16, racer], [7, 'car', -44, 3, 16, sedanP], [6, 'car', 30, 2, 26, snake], [5, 'train'], [3, 'log', 32, 3, 48], [2, 'log', -28, 3, 64]] },
      { name: 'CITY RUSH', tint: 'rgba(120,0,160,0.16)', rows: 'wwgaaaaaaaa', lanes: [[12, 'car', -30, 3, 16, sedanP], [11, 'car', 36, 3, 16, sedanY], [10, 'truck', -26, 2, 32, truck], [9, 'car', 48, 2, 16, racer], [8, 'car', -36, 3, 16, dozer], [7, 'car', 30, 3, 16, sedanY], [6, 'car', -60, 1, 16, racer], [5, 'truck', 28, 2, 32, truck], [3, 'pad', -30, 5, 30], [2, 'log', 30, 3, 64]] },
      { name: 'LILY LAKE', rows: 'wwwwwwwgaaa', lanes: [[12, 'car', -32, 3, 16, dozer], [11, 'car', 40, 3, 16, sedanY], [10, 'car', -46, 2, 16, racer], [8, 'pad', 26, 5, 30], [7, 'log', -28, 3, 56], [6, 'pad', 30, 5, 30], [5, 'log', 24, 3, 64], [4, 'pad', -34, 5, 30], [3, 'log', 30, 3, 48], [2, 'log', -26, 3, 72]] },
      { name: 'BIG STATION', rows: 'wwgrgrgrgaa', lanes: [[12, 'car', -34, 3, 16, sedanY], [11, 'car', 40, 3, 16, sedanP], [9, 'train'], [7, 'train'], [5, 'train'], [3, 'log', 34, 3, 56], [2, 'log', -30, 3, 64]] },
      { name: 'JUNGLE RIVER', tint: 'rgba(0,120,60,0.20)', rows: 'wwwwwgwwgaa', lanes: [[12, 'car', 34, 3, 16, dozer], [11, 'car', -30, 2, 26, snake], [9, 'log', 30, 3, 56, 'croc'], [8, 'log', -36, 3, 48], [6, 'log', 28, 3, 64, 'croc'], [5, 'pad', -32, 5, 30], [4, 'log', 38, 3, 48], [3, 'log', -28, 3, 56, 'croc'], [2, 'log', 32, 3, 72]] },
      { name: 'FIRE NIGHT', night: true, tint: 'rgba(255,40,0,0.18)', rows: 'wwwgraagraa', lanes: [[12, 'car', -40, 3, 16, sedanP], [11, 'car', 48, 2, 16, racer], [9, 'train'], [8, 'truck', 34, 2, 32, truck], [7, 'car', -50, 3, 16, sedanY], [5, 'train'], [4, 'log', 34, 3, 48, 'croc'], [3, 'pad', -38, 5, 30], [2, 'log', 36, 3, 56]] },
    ];
    // Routes of a different shape. b = river crossed on bridges, h = hedges and rocks in the way.
    // [row, 'plank', mask]: 13 columns, # plank, r rotten plank that sinks now and then, . water. [row, 'rock', mask]: # blocks.
    const SHAPES = [
      { name: 'BRIDGES', note: 'NUR AUF DEN BRETTERN!', rows: 'bbbbbgaaaaa', lanes: [[12, 'car', -30, 3, 16, sedanY], [11, 'car', 26, 3, 16, dozer], [10, 'car', -40, 2, 16, sedanP], [9, 'car', 52, 2, 16, racer], [8, 'truck', -26, 2, 32, truck],
        [6, 'plank', '.#.....#...#.'], [5, 'plank', '.#r##..###.#.'], [4, 'plank', '....#..#...##'], [3, 'plank', '.####..#r##.#'], [2, 'plank', '##..##.##..##']] },
      { name: 'HEDGE MAZE', note: 'FINDE DIE LUECKEN', rows: 'hahahahahag', lanes: [[11, 'car', -28, 2, 16, sedanY], [9, 'car', 30, 2, 16, dozer], [7, 'car', -34, 2, 16, sedanP], [5, 'car', 38, 2, 16, racer], [3, 'car', -30, 2, 16, sedanY],
        [10, 'rock', '##.#######.##'], [8, 'rock', '######.#####.'], [6, 'rock', '.########.###'], [4, 'rock', '#####.###.###'], [2, 'rock', '..##..#..##..']] },
      { name: 'TOPSY TURVY', note: 'ERST DER FLUSS!', rows: 'aaaagwwwwww', lanes: [[12, 'log', 24, 3, 64], [11, 'pad', -30, 4, 30], [10, 'log', 32, 3, 48], [9, 'log', -26, 3, 56], [8, 'pad', 28, 5, 30], [7, 'log', -34, 3, 64, 'croc'],
        [5, 'car', 36, 3, 16, sedanY], [4, 'truck', -28, 2, 32, truck], [3, 'car', 58, 2, 16, racer], [2, 'car', -40, 3, 16, sedanP]] },
      { name: 'ISLANDS', note: 'VON INSEL ZU INSEL', rows: 'bwbwbwbwbwg', lanes: [[11, 'log', 26, 3, 56], [9, 'log', -28, 3, 56], [7, 'pad', 30, 5, 30], [5, 'log', -32, 3, 48], [3, 'log', 28, 3, 56],
        [10, 'plank', '.###...###..#'], [8, 'plank', '##...###...##'], [6, 'plank', '..###...###..'], [4, 'plank', '###...###..##'], [2, 'plank', '##..##.##..##']] },
      { name: 'ROCKFALL', note: 'ACHTUNG, STEINSCHLAG!', hail: true, rows: 'gghggghgghg', lanes: [[11, 'rock', '##...##...###'], [8, 'rock', '...###...###.'], [4, 'rock', '.##...#...##.']] },
      { name: 'WORM HUNT', note: 'ERST DEN WURM HOLEN', worm: 8, rows: 'wwwgaagaaaa', lanes: [[12, 'car', -30, 3, 16, sedanP], [11, 'car', 34, 3, 16, dozer], [10, 'car', -46, 2, 16, sedanY], [9, 'car', 56, 2, 16, racer], [7, 'truck', -28, 2, 32, truck], [6, 'car', 40, 3, 16, sedanP], [4, 'log', 28, 3, 56], [3, 'pad', -32, 5, 30], [2, 'log', 30, 3, 64]] },
    ];
    // classic and new routes take turns; "tune" keeps every route's own music
    { const classic = ROUTES.splice(0); classic.forEach((r, i) => { r.tune = i; ROUTES.push(r); if (SHAPES[i]) { SHAPES[i].tune = 12 + i; ROUTES.push(SHAPES[i]); } }); }
    const col = (x) => Math.max(0, Math.min(12, Math.round((x - 16) / 16))), colX = (c) => 16 + c * 16;
    let off = 0;
    // static backgrounds, one per route, drawn once
    const bgs = ROUTES.map(route => {
      const bg = document.createElement('canvas'); bg.width = W; bg.height = 240;
      const g = bg.getContext('2d'); let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
      g.fillStyle = '#000'; g.fillRect(0, 0, W, 240);
      // hedge with nests
      g.fillStyle = '#0a3a12'; g.fillRect(0, T, W, T);
      for (let x = -4; x < W; x += 9) { api.disc(g, x + 4, T + 8, 6, '#0a3a12'); api.disc(g, x + 4, T + 7, 5, '#1c7a2a'); g.fillStyle = '#3cb84a'; g.fillRect(x + 2, T + 4, 2, 1); g.fillRect(x + 1, T + 5, 1, 1); }
      g.fillStyle = '#000'; g.fillRect(0, 0, W, T);
      NX.forEach(c => {
        g.fillStyle = '#2a1404'; g.fillRect(c - 12, T, 24, 16);
        for (let yy = 0; yy < 14; yy++) for (let xx = 0; xx < 22; xx++) { const r = Math.hypot((xx - 10.5) / 11, (yy - 9) / 7); if (r < 1 && r > 0.55) { g.fillStyle = (xx + yy * 2) % 3 ? '#8a5a2a' : '#c08a4a'; g.fillRect(c - 11 + xx, T + 1 + yy, 1, 1); } }
        g.fillStyle = '#4a2a0a'; g.fillRect(c - 6, T + 7, 12, 4);
      });
      [...route.rows].forEach((kind, i, all) => {
        const row = i + 2, y0 = row * T;
        if (kind === 'w' || kind === 'b') { g.fillStyle = '#081a5a'; g.fillRect(0, y0, W, T); }
        else if (kind === 'g' || kind === 'h') { // grass with flowers
          g.fillStyle = '#2a8a2a'; g.fillRect(0, y0, W, T);
          for (let y = 0; y < T; y++) for (let x = (y % 2); x < W; x += 2) if (rnd() < 0.35) { g.fillStyle = '#1f6e22'; g.fillRect(x, y0 + y, 1, 1); }
          g.fillStyle = '#5ad84a'; for (let x = 3 + row; x < W; x += 11) { g.fillRect(x, y0 + 4 + (x % 5), 1, 3); g.fillRect(x + 1, y0 + 5 + (x % 5), 1, 2); }
          for (let x = 7 + row; x < W; x += 23) { g.fillStyle = x % 2 ? '#ffffff' : '#ffe24a'; g.fillRect(x, y0 + 9, 1, 1); g.fillRect(x - 1, y0 + 10, 3, 1); g.fillRect(x, y0 + 11, 1, 1); }
          g.fillStyle = '#1a5a1c'; g.fillRect(0, y0, W, 1); g.fillRect(0, y0 + T - 1, W, 1);
        } else if (kind === 'a') { // road
          g.fillStyle = '#26262c'; g.fillRect(0, y0, W, T);
          for (let k = 0; k < 100; k++) { g.fillStyle = rnd() < 0.5 ? '#303038' : '#1e1e24'; g.fillRect(Math.floor(rnd() * W), y0 + Math.floor(rnd() * T), 1, 1); }
          if (all[i - 1] !== 'a') { g.fillStyle = '#ffd23b'; g.fillRect(0, y0 + 1, W, 1); }
          else { g.fillStyle = '#e8e8e8'; for (let x = 2; x < W; x += 16) g.fillRect(x, y0, 8, 1); }
        } else { // railway: gravel, sleepers, rails
          g.fillStyle = '#4a3a30'; g.fillRect(0, y0, W, T);
          for (let k = 0; k < 260; k++) { g.fillStyle = rnd() < 0.5 ? '#6a5a4a' : '#2a201a'; g.fillRect(Math.floor(rnd() * W), y0 + Math.floor(rnd() * T), 1, 1); }
          for (let x = 2; x < W; x += 8) { g.fillStyle = '#6a3a16'; g.fillRect(x, y0 + 2, 4, 12); g.fillStyle = '#2a1204'; g.fillRect(x + 4, y0 + 2, 1, 12); }
          for (const y of [4, 11]) { g.fillStyle = '#d8d8e8'; g.fillRect(0, y0 + y, W, 1); g.fillStyle = '#6a6a7a'; g.fillRect(0, y0 + y + 1, W, 1); }
        }
      });
      // pavement
      for (let x = 0; x < W + 16; x += 16) for (let y = 0; y < T; y += 8) {
        const ox = (y / 8) % 2 ? 8 : 0;
        g.fillStyle = '#7a7a88'; g.fillRect(x + ox - 8, 13 * T + y, 16, 8);
        g.fillStyle = '#9a9aa8'; g.fillRect(x + ox - 8, 13 * T + y, 15, 1); g.fillRect(x + ox - 8, 13 * T + y, 1, 7);
        g.fillStyle = '#4a4a56'; g.fillRect(x + ox + 7, 13 * T + y, 1, 8); g.fillRect(x + ox - 8, 13 * T + y + 7, 16, 1);
      }
      for (const [r, kind, mask] of route.lanes) if (kind === 'rock') for (let c = 0; c < 13; c++) if (mask[c] === '#') { // bushes with a rock in them
        const x = colX(c), y = r * T + 8;
        api.disc(g, x, y, 8, '#08300e'); api.disc(g, x, y - 1, 7, '#1c7a2a'); api.disc(g, x - 3, y - 3, 3, '#3cb84a'); api.disc(g, x + 2, y + 2, 4, '#7a7a88'); api.disc(g, x + 1, y + 1, 2, '#b8b8c8');
      }
      if (route.night) { g.fillStyle = 'rgba(10,0,70,0.38)'; g.fillRect(0, 2 * T, W, 12 * T); g.fillStyle = '#fff2c0'; api.disc(g, 208, 7, 5, '#fff2c0'); api.disc(g, 206, 6, 4, '#000'); }
      if (route.tint) { g.fillStyle = route.tint; g.fillRect(0, T, W, 13 * T); }
      return bg;
    });
    let route;

    const lanes = [];
    let stones = [], stoneT = 0, worm = null, hasWorm = false;
    const newWorm = () => { worm = route.worm ? { r: route.worm, x: colX(api.pick([0, 1, 2, 10, 11, 12])) } : null; hasWorm = false; };
    // rotten planks: 0 fine, 1 flashing, 2 gone
    const rot = (c) => { const t = (clock + c * 0.9) % 6; return t < 4 ? 0 : t < 5 ? 1 : 2; };
    const D = api.diff, pace = D ? D.pace : 1, limit = D ? [45, 32, 22][D.tier] : 30;
    let level = 1, score = 0, lives = D ? D.lives : 4, best = api.best;
    let nests, px, row, hop, face, timer, dead, deadT, deadWater, maxRow, holdT, msg, msgT, bug, bugT, extraGiven;

    function buildLanes() {
      const sp = 1 + (level - 1) * 0.12;
      route = ROUTES[(level - 1 + off) % ROUTES.length];
      lanes.length = 0;
      for (const [r, kind, speed, count, len, spr] of route.lanes) {
        if (kind === 'plank' || kind === 'rock') { lanes[r] = { kind, speed: 0, mask: speed, items: [] }; continue; }
        if (kind === 'train') { lanes[r] = { kind, speed: 250 * sp, items: [{ x: -999, len: 176 }], wait: r === 8 ? 4 : 6.5 }; continue; }
        const items = [];
        for (let i = 0; i < count; i++) items.push({ x: i * (P / count) + (r * 37) % 50, len, sink: kind === 'pad' && i === 0, ph: i, croc: spr === 'croc' && i === 0 });
        lanes[r] = { kind, speed: speed * sp, items, spr: spr === 'croc' ? null : spr };
      }
    }
    function respawn() { stones = []; stoneT = 1.5; hasWorm = false; px = 112; row = 13; hop = null; face = 0; timer = limit; dead = false; maxRow = 13; holdT = 0; }
    function newLevel() { nests = D && D.tier === 0 ? (D.step < 5 ? [1, 0, 0, 1] : [0, 0, 0, 1]) : [0, 0, 0, 0]; buildLanes(); newWorm(); respawn(); }
    newLevel(); msg = 'GO!'; msgT = 1.2; bug = -1; bugT = 4; extraGiven = false;

    function sinkState(it, t) { // 0 up, 1 sinking (flash), 2 under
      if (!it.sink) return 0;
      const c = (t + it.ph) % 7;
      return c < 4.5 ? 0 : c < 5.5 ? 1 : c < 6.6 ? 2 : 1;
    }
    let clock = 0;
    function die(water) {
      if (dead) return; dead = true; deadT = 1.3; deadWater = !!water; api.sfx[water ? 'splash' : 'squash'](); api.sfx.die(); api.vibrate(150);
    }
    function platformAt(r, x) {
      const ln = lanes[r];
      for (const it of ln.items) {
        let from = it.x + 3, to = it.x + it.len - 3;
        if (it.croc) { if (ln.speed > 0) to = it.x + it.len - 17; else from = it.x + 17; } // not on the jaws
        if (x > from && x < to && sinkState(it, clock) < 2) return ln;
      }
      return null;
    }
    function addScore(n) {
      score += n;
      if (!extraGiven && score >= 10000) { extraGiven = true; lives++; api.sfx.life(); }
    }

    return {
      get score() { return score; },
      get theme() { return route.tune; },
      start(n) { off = n - 1; newLevel(); if (route.note) { msg = route.note; msgT = 2.5; } },
      get dbg() { return { lanes, row, px, nests, dead, route, stones, worm, rows: route.rows, put(r, x) { row = r; px = x; hop = null; dead = false; }, goto(n) { level = n; newLevel(); } }; },
      update(dt) {
        clock += dt * pace;
        if (msgT > 0) msgT -= dt;
        for (const r in lanes) {
          const ln = lanes[r];
          if (ln.kind === 'train') {
            const it = ln.items[0];
            if (ln.wait > 0) {
              const was = Math.ceil(ln.wait * 4); ln.wait -= dt * pace;
              if (ln.wait < 1.6 && Math.ceil(ln.wait * 4) !== was) api.sfx.bell(was % 2);
              if (ln.wait <= 0) { it.x = -it.len; api.sfx.horn(); }
            } else { it.x += ln.speed * dt * pace; if (it.x > W) { it.x = -999; ln.wait = api.rnd(4, 7); } }
            continue;
          }
          for (const it of ln.items) {
            it.x += ln.speed * dt * pace;
            if (ln.speed > 0 && it.x > W + 16) it.x -= P;
            if (ln.speed < 0 && it.x + it.len < -16) it.x += P;
          }
        }
        bugT -= dt; if (bugT <= 0) { bug = bug < 0 ? api.irnd(0, 3) : -1; if (nests[bug] === 1) bug = -1; bugT = bug < 0 ? api.rnd(3, 6) : 4; }

        if (route.hail && !dead) { // stones fall where their shadows are
          stoneT -= dt * pace;
          if (stoneT <= 0) {
            stoneT = Math.max(0.28, 0.6 - level * 0.04);
            const near = Math.random() < 0.4, r = near ? api.clamp(row - api.irnd(0, 2), 2, 12) : api.irnd(2, 12), c = near ? col(px + api.irnd(-1, 1) * 16) : api.irnd(0, 12);
            if (!(lanes[r] && lanes[r].mask[c] === '#')) stones.push({ r, x: colX(c), t: 1.2 });
          }
          for (const s of stones) { const was = s.t; s.t -= dt * pace; if (was > 0 && s.t <= 0) { api.sfx.thud(); api.fx.hit(s.x, s.r * T + 8, ['#b8b8c8', '#7a7a88'], { n: 8, noPop: true }); if (!hop && row === s.r && Math.abs(px - s.x) < 10) die(); } }
          for (let i = stones.length - 1; i >= 0; i--) if (stones[i].t < -0.3) stones.splice(i, 1);
        }
        if (dead) {
          deadT -= dt;
          if (deadT <= 0) { lives--; if (lives <= 0) { api.over(score); return; } respawn(); }
          return;
        }
        const sec = Math.ceil(timer); timer -= dt; if (timer <= 0) { die(); return; }
        if (Math.ceil(timer) !== sec && timer < 5) api.sfx.tick();

        const I = api.input;
        if (!hop) {
          let dx = 0, dy = 0;
          const want = I.held.up ? [0, -1, 0] : I.held.down ? [0, 1, 2] : I.held.left ? [-1, 0, 3] : I.held.right ? [1, 0, 1] : null;
          const fresh = I.pressed.up || I.pressed.down || I.pressed.left || I.pressed.right;
          if (want) { holdT -= dt; if (fresh || holdT <= 0) { dx = want[0]; dy = want[1]; face = want[2]; holdT = 0.22; } } else holdT = 0;
          if (dx || dy) {
            const nr = Math.min(13, Math.max(1, row + dy));
            let nx = Math.min(W - 8, Math.max(8, px + dx * T));
            const to = lanes[nr];
            if (to && (to.kind === 'rock' || to.kind === 'plank')) nx = colX(col(nx));
            if (to && to.kind === 'rock' && to.mask[col(nx)] === '#') { if (fresh) api.sfx.tick(); } // a bush is in the way
            else if (nr === 1 && route.worm && !hasWorm) { msg = 'ERST DEN WURM HOLEN'; msgT = 1.2; }
            else if (nr !== row || nx !== px) { hop = { x0: px, r0: row, x1: nx, r1: nr, t: 0 }; api.sfx.hop(); }
          }
        }
        if (hop) {
          hop.t += dt / 0.11;
          if (lanes[hop.r0] && (lanes[hop.r0].kind === 'log' || lanes[hop.r0].kind === 'pad')) { hop.x0 += lanes[hop.r0].speed * dt * pace; hop.x1 += lanes[hop.r0].speed * dt * pace; }
          if (hop.t >= 1) {
            px = hop.x1; row = hop.r1; hop = null;
            if (lanes[row] && (lanes[row].kind === 'plank' || lanes[row].kind === 'rock')) px = colX(col(px));
            if (row < maxRow) { addScore(10); maxRow = row; }
            if (worm && !hasWorm && row === worm.r && Math.abs(px - worm.x) < 10) { hasWorm = true; addScore(100); api.sfx.coin(); msg = 'WURM!  AB INS NEST'; msgT = 1.2; }
            if (row === 1) {
              const i = NX.findIndex(c => Math.abs(c - px) <= 16);
              if (i < 0 || nests[i]) { die(); return; }
              nests[i] = 1; addScore(50 + Math.floor(timer * 2) * 10); newWorm();
              if (bug === i) { addScore(200); bug = -1; msg = 'BUG +200'; msgT = 1; }
              api.sfx.chirp(); api.sfx.coin(); api.fx.hit(NX[i], 26, ['#ffd23b', '#6bff9a'], { big: true });
              if (nests.every(n => n)) { addScore(1000); if (D) { api.clear(); return; } level++; api.sfx.win(); newLevel(); msg = 'LEVEL ' + level + '  ' + route.name; msgT = 2.5; }
              else respawn();
              return;
            }
          }
          return;
        }
        // standing checks
        const ln = lanes[row];
        if (ln && ln.kind === 'plank') {
          const c = col(px), ch = ln.mask[c];
          if (ch === '.' || (ch === 'r' && rot(c) === 2)) { die(true); return; }
        } else if (ln && ln.kind !== 'log' && ln.kind !== 'pad') {
          for (const it of ln.items) if (px + 5 > it.x && px - 5 < it.x + it.len) { die(); return; }
        } else if (ln) {
          const p = platformAt(row, px);
          if (!p) { die(true); return; }
          px += p.speed * dt * pace;
          if (px < 2 || px > W - 2) die(true);
        }
      },
      draw(ctx) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(bgs[(level - 1 + off) % ROUTES.length], 0, 0);
        const wet = (r) => route.rows[r - 2] === 'w' || route.rows[r - 2] === 'b';
        // twinkling water ripples
        const wo = Math.floor(clock * 10);
        for (let r = 2; r <= 12; r++) if (wet(r)) for (let x = (r * 29 + wo) % 32 - 32; x < W; x += 32) {
          ctx.fillStyle = '#1e40b0'; ctx.fillRect(x, r * T + 4, 3, 1); ctx.fillRect(x + 3, r * T + 3, 2, 1);
          ctx.fillStyle = '#3a64d8'; ctx.fillRect(x + 14, r * T + 11, 2, 1); ctx.fillRect(x + 16, r * T + 10, 3, 1);
        }
        // nests
        NX.forEach((c, i) => {
          if (nests[i]) api.spr(ctx, chickA, c - 6, T + 2);
          else if (bug === i) big(ctx, ladybug, c, T + 8 + (Math.floor(clock * 4) % 2));
        });
        // lanes
        for (const r in lanes) {
          const ln = lanes[r], y = r * T;
          if (ln.kind === 'plank') for (let c = 0; c < 13; c++) {
            const ch = ln.mask[c]; if (ch === '.') continue;
            const st = ch === 'r' ? rot(c) : 0, x = colX(c) - 8;
            if (st === 2 || (st === 1 && Math.floor(clock * 8) % 2)) continue;
            api.box(ctx, x, y + 1, 16, 14, ch === 'r' ? '#6a5a2a' : '#8a5222', ch === 'r' ? '#a89a5a' : '#c08440', '#3a1e08', '#1a0a02');
            ctx.fillStyle = '#3a1e08'; ctx.fillRect(x + 2, y + 5, 12, 1); ctx.fillRect(x + 2, y + 10, 12, 1); ctx.fillStyle = '#d8d8e0'; ctx.fillRect(x + 2, y + 3, 1, 1); ctx.fillRect(x + 13, y + 3, 1, 1);
          }
          for (const it of ln.items) {
            const x = Math.round(it.x);
            if (ln.kind === 'train') {
              if (ln.wait <= 0) for (let k = 0; k < 4; k++) api.spr(ctx, k === 3 ? engineCar : coach, x + k * 44, y + 1);
              const warn = ln.wait < 1.6, blink = Math.floor(clock * 8) % 2;
              for (const sx of [2, W - 8]) { api.box(ctx, sx, y + 1, 6, 5, warn && blink ? '#ff2a2a' : '#4a1010', warn && blink ? '#ffb0b0' : null, null, '#101018'); ctx.fillStyle = '#c8c8d8'; ctx.fillRect(sx + 2, y + 7, 2, 6); }
            } else if (it.croc) {
              api.spr(ctx, crocs[it.len] || (crocs[it.len] = croc(it.len)), x, y + 2, ln.speed < 0);
            } else if (ln.kind === 'log') {
              api.spr(ctx, logL, x, y + 3);
              for (let k = 8; k < it.len - 8; k += 8) api.spr(ctx, logM, x + k, y + 3);
              api.spr(ctx, logR, x + it.len - 8, y + 3);
            } else if (ln.kind === 'pad') {
              const st = sinkState(it, clock);
              if (st === 2) { if (Math.floor(clock * 6) % 2) for (let k = 0; k + 14 <= it.len + 1; k += 15) { ctx.fillStyle = '#3a64d8'; ctx.fillRect(x + k + 5, y + 7, 5, 1); } continue; }
              for (let k = 0; k + 14 <= it.len + 1; k += 15) api.spr(ctx, st && Math.floor(clock * 8) % 2 ? padSink : padUp, x + k, y + 2);
            } else {
              const s = ln.spr;
              api.spr(ctx, s, x, y + Math.floor((T - s.height) / 2), ln.speed < 0);
            }
          }
        }
        if (worm && !hasWorm) { const wx = worm.x - 6, wy = worm.r * T + 7; for (let i = 0; i < 6; i++) { api.disc(ctx, wx + i * 2.4, wy + Math.round(Math.sin(clock * 8 + i)) , 2, i === 5 ? '#ff9ab8' : '#ff6a8a'); } if (Math.floor(clock * 3) % 2) api.text(ctx, '▼', worm.x, wy - 14, '#ffe24a', 8, 'center'); }
        for (const s of stones) { // shadow first, then the stone
          const y = s.r * T + 8;
          if (s.t > 0) { const k = 1 - s.t / 1.2; ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.arc(s.x, y, 2 + k * 6, 0, 7); ctx.fill(); if (Math.floor(clock * 8) % 2) { ctx.fillStyle = '#ff3b3b'; ctx.fillRect(s.x - 1, y - 1, 3, 3); } if (s.t < 0.25) api.disc(ctx, s.x, y - s.t * 160, 6, '#9a9aa8'); }
          else { api.disc(ctx, s.x, y, 7, '#2a2a34'); api.disc(ctx, s.x, y - 1, 6, '#9a9aa8'); api.disc(ctx, s.x - 2, y - 3, 2, '#d8d8e8'); }
        }
        // player
        let x = px, y = row * T, sp = chickA;
        if (hop) { x = hop.x0 + (hop.x1 - hop.x0) * hop.t; y = (hop.r0 + (hop.r1 - hop.r0) * hop.t) * T; sp = chickB; }
        if (dead) {
          const s = deadWater ? ripple[Math.floor(Math.max(0, deadT) * 6) % 2] : splat;
          if (Math.floor(deadT * 10) % 2 || deadT > 0.8) big(ctx, s, x, y + 8);
        } else {
          ctx.save(); ctx.translate(Math.round(x), Math.round(y + 8)); ctx.rotate(face * Math.PI / 2);
          api.spr(ctx, sp, -6, -6); ctx.restore();
          if (hasWorm) { ctx.fillStyle = '#ff6a8a'; ctx.fillRect(Math.round(x) - 5, Math.round(y) + 11, 10, 2); }
        }
        // HUD
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, T); ctx.fillRect(0, 14 * T, W, T);
        api.text(ctx, 'SCORE', 4, 0, '#ff3b3b'); api.text(ctx, api.pad(score, 5), 4, 9, '#ffffff');
        api.text(ctx, 'HI-SCORE', W / 2 + 20, 0, '#ff3b3b', 8, 'center'); api.text(ctx, api.pad(Math.max(best, score), 5), W / 2 + 20, 9, '#ffffff', 8, 'center');
        for (let i = 0; i < lives - 1; i++) api.spr(ctx, chickA, 3 + i * 13, 14 * T + 2);
        api.text(ctx, 'LV' + level, W - 4, 0, '#3bc8ff', 8, 'right');
        const tw = Math.max(0, timer / limit) * 90;
        ctx.fillStyle = timer < 8 ? '#ff3b3b' : '#4cff6b'; ctx.fillRect(W - 34 - tw, 14 * T + 5, tw, 6);
        api.text(ctx, 'TIME', W - 4, 14 * T + 4, '#ffd23b', 8, 'right');
        if (msgT > 0) { ctx.fillStyle = '#000'; ctx.fillRect(12, 7 * T + 2, 200, T - 4); api.text(ctx, msg, 112, 7 * T + 4, '#ffd23b', 8, 'center'); }
      },
    };
  },
});
