/* GIRDER CLIMB — climb the construction site while the big robot rolls tires down at you. */
Arcade.register({
  id: 'girder', title: 'Girder Climb', w: 224, h: 256,
  controls: { pad: 'four', a: 'JUMP', hint: 'Walk, climb ladders, jump the tires' },
  help: 'Rescue the kitten on the crane. Jump over rolling tires (100 pts). Grab a hammer to smash them (300 pts), but you can’t climb while you hold it. Use ▲▼ on a ladder to climb. Be quick: if the PRIZE counts down to zero, you lose a life. Some sites have gaps to jump, lifts to ride or bolts to walk over.',
  previewFrames: 200,
  create(api) {
    // four building sites that take turns. Floors: [from x, to x, left y, right y, belt speed]. Ladders: [x, upper floor, lower floor].
    const TOPS = [[16, 208, 60, 60], [168, 224, 32, 32]]; // the robot's and the kitten's floor are the same everywhere
    const STAGES = [
      { name: 'BUILDING SITE', sky: '#04051a', beam: ['#b8f0ff', '#3a9ad8', '#163a6a'],
        floors: [[0, 224, 248, 248], [0, 184, 210, 210], [40, 224, 172, 172], [0, 184, 134, 134], [40, 224, 96, 96]],
        lad: [[160, 1, 0], [56, 2, 1], [128, 2, 1], [88, 3, 2], [168, 3, 2], [56, 4, 3], [144, 4, 3], [152, 5, 4], [192, 6, 5]],
        hammers: [[204, 2], [100, 4]], sparks: [] },
      { name: 'CROOKED BEAMS', sky: '#160610', beam: ['#ffd0a0', '#e0602a', '#6a2008'],
        floors: [[0, 224, 248, 248], [0, 184, 205, 216], [40, 224, 178, 166], [0, 184, 128, 140], [40, 224, 102, 90]],
        lad: [[150, 1, 0], [72, 2, 1], [168, 2, 1], [56, 3, 2], [120, 3, 2], [96, 4, 3], [176, 4, 3], [64, 5, 4], [192, 6, 5]],
        hammers: [[20, 1], [200, 4]], sparks: [] },
      { name: 'CONVEYOR HALL', sky: '#04140e', beam: ['#d8ffc0', '#4ab050', '#14501c'],
        floors: [[0, 224, 248, 248], [0, 184, 210, 210, 20], [40, 224, 172, 172, -20], [0, 184, 134, 134, 20], [40, 224, 96, 96, -20]],
        lad: [[96, 1, 0], [64, 2, 1], [152, 2, 1], [48, 3, 2], [144, 3, 2], [112, 4, 3], [176, 4, 3], [72, 5, 4], [192, 6, 5]],
        hammers: [[20, 3], [208, 2]], sparks: [] },
      { name: 'SPARK TOWER', sky: '#10041e', beam: ['#f0c8ff', '#8a4ac8', '#3a1468'],
        floors: [[0, 224, 248, 248], [0, 200, 210, 210], [24, 224, 172, 172], [0, 200, 134, 134], [24, 224, 96, 96]],
        lad: [[136, 1, 0], [48, 2, 1], [176, 2, 1], [104, 3, 2], [184, 3, 2], [40, 4, 3], [128, 4, 3], [168, 5, 4], [192, 6, 5]],
        hammers: [[16, 1], [208, 4]], sparks: [[2, 120], [4, 200]] },
      { name: 'ZIGZAG', sky: '#1a1004', beam: ['#fff0a0', '#c8a010', '#584404'],
        floors: [[0, 224, 248, 248], [0, 184, 216, 204], [40, 224, 166, 178], [0, 184, 140, 128], [40, 224, 90, 102]],
        lad: [[120, 1, 0], [56, 2, 1], [160, 2, 1], [88, 3, 2], [152, 3, 2], [48, 4, 3], [136, 4, 3], [176, 5, 4], [192, 6, 5]],
        hammers: [[204, 1], [56, 3]], sparks: [] },
      { name: 'DOUBLE BELT', sky: '#04101e', beam: ['#a0f0ff', '#10a0b0', '#044850'],
        floors: [[0, 224, 248, 248], [0, 200, 210, 210, -28], [24, 224, 172, 172, 28], [0, 200, 134, 134, -28], [24, 224, 96, 96, 28]],
        lad: [[40, 1, 0], [184, 1, 0], [112, 2, 1], [56, 3, 2], [176, 3, 2], [104, 4, 3], [48, 5, 4], [192, 6, 5]],
        hammers: [[112, 1], [112, 3]], sparks: [] },
      { name: 'SPARK ALLEY', sky: '#1e040c', beam: ['#ffc0d0', '#d03a68', '#5a0c28'],
        floors: [[0, 224, 248, 248], [0, 196, 210, 210], [28, 224, 172, 172], [0, 196, 134, 134], [28, 224, 96, 96]],
        lad: [[104, 1, 0], [160, 2, 1], [44, 2, 1], [128, 3, 2], [60, 4, 3], [168, 4, 3], [88, 5, 4], [192, 6, 5]],
        hammers: [[204, 2], [20, 3]], sparks: [[1, 100], [3, 40]] },
      { name: 'HIGH LADDERS', sky: '#081404', beam: ['#e8ff90', '#80b020', '#384c08'],
        floors: [[0, 224, 248, 248], [24, 224, 210, 210], [0, 200, 172, 172], [24, 224, 134, 134], [0, 200, 96, 96]],
        lad: [[48, 1, 0], [208, 1, 0], [120, 2, 1], [40, 3, 2], [184, 3, 2], [96, 4, 3], [152, 5, 4], [40, 5, 4], [192, 6, 5]],
        hammers: [[112, 2], [208, 3]], sparks: [] },
      { name: 'CRAZY SLOPES', sky: '#0c0c0c', beam: ['#ffffff', '#8a8a9a', '#383844'],
        floors: [[0, 224, 248, 248], [0, 200, 200, 220], [24, 224, 182, 162], [0, 200, 124, 144], [24, 224, 106, 86]],
        lad: [[88, 1, 0], [184, 1, 0], [64, 2, 1], [136, 3, 2], [56, 3, 2], [104, 4, 3], [176, 4, 3], [80, 5, 4], [192, 6, 5]],
        hammers: [[16, 3], [208, 4]], sparks: [[2, 160]] },
      { name: 'ROBOT LAIR', sky: '#200800', beam: ['#ffb070', '#c02808', '#480800'],
        floors: [[0, 224, 248, 248], [0, 184, 206, 214, 24], [40, 224, 176, 168, -24], [0, 184, 130, 138, 24], [40, 224, 100, 92, -24]],
        lad: [[144, 1, 0], [72, 2, 1], [160, 2, 1], [96, 3, 2], [56, 4, 3], [152, 4, 3], [120, 5, 4], [192, 6, 5]],
        hammers: [[20, 1], [204, 2]], sparks: [[3, 90], [4, 180]] },
    ];
    // Sites of a different shape list every platform themselves: G floors, lad ladders, boss [x, floor],
    // goal floor, cat x, start [x, floor], move [floor, axis, distance, seconds, phase], bolts [x, floor].
    // On these you can jump from platform to platform.
    const f = (x0, x1, y, y1 = y) => [x0, x1, y, y1];
    const SHAPES = [
      { name: 'THE PYRAMID', sky: '#1c1206', beam: ['#ffe8b0', '#d09838', '#6a4808'], note: 'DIE PYRAMIDE HOCH',
        G: [f(0, 224, 248), f(16, 208, 210), f(32, 192, 172), f(48, 176, 134), f(64, 160, 96), f(52, 172, 60)],
        lad: [[40, 1, 0], [184, 1, 0], [56, 2, 1], [168, 2, 1], [72, 3, 2], [152, 3, 2], [100, 4, 3], [140, 4, 3], [156, 5, 4]],
        boss: [92, 5], goal: 5, cat: 140, start: [100, 0], hammers: [[188, 2], [64, 3]], sparks: [] },
      { name: 'THE LIFTS', sky: '#061018', beam: ['#c0fff0', '#20b890', '#085844'], note: 'MIT DEN AUFZUEGEN FAHREN',
        G: [f(160, 224, 248), f(116, 152, 210), f(0, 108, 172), f(160, 224, 172), f(0, 74, 134), f(82, 116, 96), f(124, 224, 58)],
        lad: [[20, 4, 2]], move: [[1, 'y', 38, 7, 0.5], [5, 'y', 38, 7, 0.5]],
        boss: [180, 6], goal: 6, cat: 140, start: [188, 0], hammers: [[204, 3]], sparks: [[2, 40]] },
      { name: 'TWIN TOWERS', sky: '#0a0620', beam: ['#c8d0ff', '#5868d8', '#202870'], note: 'UEBER DIE LUECKE SPRINGEN',
        G: [f(0, 224, 248), f(0, 100, 210), f(116, 224, 210), f(0, 100, 172), f(116, 224, 172), f(0, 100, 134), f(116, 224, 134), f(0, 100, 96), f(116, 224, 96), f(56, 168, 58)],
        lad: [[30, 1, 0], [196, 4, 2], [30, 5, 3], [196, 8, 6], [140, 9, 8], [72, 9, 7]],
        boss: [104, 9], goal: 9, cat: 156, start: [100, 0], hammers: [[60, 3], [160, 6]], sparks: [] },
      { name: 'THE HOURGLASS', sky: '#18041a', beam: ['#ffc8f0', '#c838a8', '#601050'], note: 'ALLE 8 BOLZEN EINSAMMELN',
        G: [f(0, 224, 248), f(8, 216, 210), f(40, 184, 172), f(64, 160, 134), f(32, 192, 96), f(56, 168, 58)],
        lad: [[16, 1, 0], [208, 1, 0], [112, 2, 1], [72, 3, 2], [152, 3, 2], [80, 4, 3], [144, 4, 3]],
        bolts: [[40, 1], [184, 1], [60, 2], [164, 2], [88, 3], [136, 3], [48, 4], [176, 4]],
        boss: [112, 5], goal: 5, cat: 150, start: [60, 0], hammers: [[112, 1], [112, 4]], sparks: [] },
      { name: 'THE STAIRS', sky: '#101804', beam: ['#e0ffb0', '#70a828', '#304c08'], note: 'DIE STUFEN HOCHSPRINGEN',
        G: [f(0, 68, 248), f(80, 110, 232), f(124, 156, 216), f(170, 224, 200), f(92, 224, 160), f(52, 80, 144), f(0, 40, 128), f(0, 224, 90), f(88, 224, 56)],
        move: [[2, 'y', 12, 3.6, 0], [5, 'y', 12, 3.6, 0.5]], // two steps ride up and down: jump at the right moment
        lad: [[204, 4, 3], [20, 7, 6], [204, 8, 7]],
        boss: [136, 8], goal: 8, cat: 184, start: [20, 0], hammers: [[60, 7], [150, 4]], sparks: [[4, 170], [7, 120]] },
      { name: 'THE ISLANDS', sky: '#021420', beam: ['#b0f0ff', '#2888b8', '#0c3c58'], note: 'ACHTUNG, LUECKEN!',
        G: [f(0, 224, 248), f(0, 66, 210), f(82, 142, 210), f(158, 224, 210), f(24, 104, 172), f(120, 200, 172), f(0, 66, 134), f(82, 142, 134), f(158, 224, 134), f(24, 104, 96), f(120, 200, 96), f(56, 176, 58)],
        lad: [[30, 1, 0], [190, 3, 0], [44, 4, 1], [180, 5, 3], [180, 8, 5], [44, 9, 6], [150, 11, 10]],
        boss: [96, 11], goal: 11, cat: 150, start: [100, 0], hammers: [[112, 2], [112, 7]], sparks: [] },
      { name: 'CABLE CARS', sky: '#1a0808', beam: ['#ffc8b0', '#d85838', '#702010'], note: 'AUF DIE GONDELN SPRINGEN',
        G: [f(0, 224, 248), f(164, 224, 210), f(94, 130, 210), f(0, 60, 210), f(0, 60, 172), f(94, 130, 172), f(164, 224, 172), f(164, 224, 134), f(94, 130, 134), f(0, 60, 134), f(0, 60, 96), f(94, 130, 96), f(164, 224, 96), f(94, 224, 58)],
        lad: [[196, 1, 0], [30, 4, 3], [196, 7, 6], [30, 10, 9], [200, 13, 12]], move: [[2, 'x', 30, 6, 0], [5, 'x', 30, 6, 0.5], [8, 'x', 30, 6, 0.25], [11, 'x', 30, 6, 0.75]],
        boss: [140, 13], goal: 13, cat: 184, start: [120, 0], hammers: [[24, 4]], sparks: [] },
      { name: 'ROBOT THRONE', sky: '#0c0c14', beam: ['#f0e8c0', '#a89858', '#504820'], note: 'UM DEN ROBOTER HERUM',
        G: [f(0, 224, 248), f(0, 96, 212, 204), f(128, 224, 204, 212), f(0, 68, 168), f(156, 224, 168), f(72, 152, 140), f(0, 80, 112), f(144, 224, 112), f(48, 176, 72)],
        lad: [[24, 1, 0], [200, 2, 0], [40, 3, 1], [184, 4, 2], [20, 6, 3], [204, 7, 4], [64, 8, 6], [160, 8, 7]],
        boss: [112, 5], goal: 8, cat: 112, start: [112, 0], hammers: [[56, 3], [168, 4]], sparks: [[6, 50], [7, 190]] },
    ];
    { const classic = STAGES.splice(0); for (let i = 0; i < classic.length; i++) { STAGES.push(classic[i]); if (SHAPES[i]) STAGES.push(SHAPES[i]); } }
    let off = 0;
    let stage, G, LAD, sparks = [], bolts = [], mt = 0;
    function useStage(n) {
      stage = STAGES[(n - 1 + off) % STAGES.length];
      G = (stage.G || [...stage.floors, ...TOPS]).map(([x0, x1, y0, y1, belt]) => ({ x0, x1, y0, y1, belt: belt || 0, home: [x0, y0, x1, y1], dx: 0, dy: 0 }));
      LAD = stage.lad.map(([x, top, bot]) => ({ x, top, bot }));
      bolts = (stage.bolts || []).map(([x, g]) => ({ x, g, got: false }));
      mt = 0; moveFloors(0);
    }
    const yAt = (g, x) => { const q = G[g]; return q.y0 + (q.y1 - q.y0) * (x - q.x0) / (q.x1 - q.x0); };
    // the platform something falling from height a to height b lands on (the highest one), or -1
    const land = (x, a, b, skip, tol) => {
      let hit = -1, best = 1e9;
      G.forEach((q, i) => { if (i === skip || x < q.x0 - tol || x > q.x1 + tol) return; const y = yAt(i, x); if (y >= a && y <= b && y < best) { hit = i; best = y; } });
      return hit;
    };
    // lifts and cable cars go back and forth and wait a moment at both ends
    function moveFloors(dt) {
      mt += dt;
      for (const [i, axis, far, secs, phase] of stage.move || []) {
        const q = G[i], u = (mt / secs + phase) % 1, w = api.clamp((u < 0.5 ? u * 4 - 1 : 3 - u * 4) * 1.3, -1, 1);
        const x0 = q.home[0] + (axis === 'x' ? far * w : 0), y0 = q.home[1] + (axis === 'y' ? far * w : 0);
        q.dx = x0 - q.x0; q.dy = y0 - q.y0; q.x0 += q.dx; q.x1 += q.dx; q.y0 += q.dy; q.y1 += q.dy;
      }
    }
    // ---------------- pixel art (all original) ----------------
    const HP = { O: '#1a0c14', h: '#ffd400', H: '#fff6a0', s: '#f2b48a', k: '#111', v: '#ff7a1a', y: '#eaff6a', a: '#3a8ad8', p: '#5a6a8a', w: '#7a3a14' };
    const top = ['....OOOO....', '...OhHHhO...', '..OhhhhhhO..', '.OOOOOOOOOO.', '...OsssskO..', '...OsssssO..', '....OOssO...', '..OOvvvvOO..', '.OavyvvyvaO.', '.OavyvvyvaO.', '.OsOvvvvOsO.', '..OppppppO..'];
    const heroA = api.sprite([...top, '..OppOOppO..', '..OwwOOwwO..'], HP);
    const heroB = api.sprite([...top, '.OppO..OppO.', 'OwwO....OwwO'], HP);
    const heroC = api.sprite(['.OsO....OsO.', '.OaOOOOOOaO.', '.OaOhhhhOaO.', '.OaOhHhhOaO.', '.OOOOOOOOOO.', '..OvvvvvvO..', '..OvyyyyvO..', '..OvvvvvvO..', '..OvyyyyvO..', '..OvvvvvvO..', '..OppppppO..', '..OppOOppO..', '..OppOOppO..', '..OwwOOwwO..'], HP);
    const kitten = api.sprite(['.O.....O..', 'OoO...OoO.', 'OoooooooO.', 'OokooookO.', 'OowoPowoO.', '.OoooooO.O', '.OodoooOOo', '.OoododOoO', '.OoOOOoO..', '..O...O...'],
      { O: '#3a1a08', o: '#ff9a3c', d: '#c8641a', w: '#ffffff', k: '#111', P: '#ff7aa8' });
    const hammerS = api.sprite(['.OOOOOO.', 'OWWWWWGO', 'OGGGGGDO', '.OOObOO.', '...ObO..', '...ObO..', '...ObO..', '...ObO..', '...OOO..'],
      { O: '#ffe04a', W: '#ffffff', G: '#c8c8d8', D: '#8a8a9a', b: '#c88a40' });
    const tireF = [0, 1, 2, 3].map(f => api.canvas(11, 11, x => {
      api.disc(x, 5, 5, 5, '#d8d8e8'); api.disc(x, 5, 5, 4, '#3a3a46'); // light rim: readable on the dark sky
      for (let k = 0; k < 4; k++) { const an = f * Math.PI / 8 + k * Math.PI / 2; x.fillStyle = '#9a9aaa'; x.fillRect(Math.round(5 + Math.cos(an) * 3), Math.round(5 + Math.sin(an) * 3), 1, 1); }
      api.disc(x, 5, 5, 2, '#9a9aaa'); x.fillStyle = '#e8e8f0'; x.fillRect(4, 4, 1, 1); x.fillStyle = '#44444e'; x.fillRect(5, 5, 1, 1);
    }));
    function robotFrame(up) {
      return api.canvas(48, 40, x => {
        const O = '#1a0a10', R = '#c8343a', RL = '#ff6a5a', RD = '#7a1420', M = '#6a6a7a', ML = '#b8b8c8';
        // antenna
        x.fillStyle = O; x.fillRect(23, 0, 3, 5); x.fillStyle = '#ffe24a'; x.fillRect(24, 1, 1, 1); x.fillStyle = ML; x.fillRect(24, 3, 1, 2);
        // head
        api.box(x, 14, 6, 20, 13, R, RL, RD, O);
        api.box(x, 16, 9, 16, 5, '#101018', null, null, null); x.fillStyle = up ? '#ff3b3b' : '#ffe24a'; x.fillRect(18, 10, 4, 3); x.fillRect(26, 10, 4, 3);
        x.fillStyle = '#fff'; x.fillRect(18, 10, 1, 1); x.fillRect(26, 10, 1, 1);
        x.fillStyle = O; for (let i = 0; i < 5; i++) x.fillRect(18 + i * 3, 15, 2, 2);
        x.fillStyle = M; x.fillRect(21, 20, 6, 1);
        // body
        api.box(x, 11, 21, 26, 14, R, RL, RD, O);
        api.box(x, 17, 23, 14, 8, M, ML, '#3a3a4a', O);
        x.fillStyle = '#3bffb0'; x.fillRect(19, 25, 2, 2); x.fillStyle = '#ffe24a'; x.fillRect(23, 25, 2, 2); x.fillStyle = '#3bc8ff'; x.fillRect(27, 25, 2, 2);
        // arms
        const ay = up ? 8 : 22;
        api.box(x, 3, ay, 7, 13, R, RL, RD, O); api.box(x, 38, ay, 7, 13, R, RL, RD, O);
        api.box(x, 2, up ? ay - 4 : ay + 13, 9, 4, M, ML, '#3a3a4a', O); api.box(x, 37, up ? ay - 4 : ay + 13, 9, 4, M, ML, '#3a3a4a', O);
        // treads
        api.box(x, 13, 36, 9, 3, '#2a2a34', M, null, O); api.box(x, 26, 36, 9, 3, '#2a2a34', M, null, O);
      });
    }
    const robotA = robotFrame(false), robotB = robotFrame(true);
    const beams = STAGES.map(st => api.sprite(['LLLLLLLL', 'MMMMMMMM', 'DM....MD', '.DM..MD.', '..DMMD..', '.DM..MD.', 'MMMMMMMM', 'DDDDDDDD'], { L: st.beam[0], M: st.beam[1], D: st.beam[2] }));
    // night-time construction-site backdrop, painted once
    const bgs = STAGES.map(st => api.canvas(224, 256, g => {
      g.fillStyle = st.sky; g.fillRect(0, 0, 224, 256);
      let sd = 3; const r = () => (sd = sd * 16807 % 2147483647) / 2147483647;
      for (let i = 0; i < 40; i++) { g.fillStyle = r() < 0.3 ? '#8a8ac8' : '#2a2c5a'; g.fillRect(Math.floor(r() * 224), Math.floor(r() * 200), 1, 1); }
      for (let x = 0; x < 224;) {
        const w = 14 + Math.floor(r() * 20), h = 30 + Math.floor(r() * 90); g.fillStyle = '#0b0e2e'; g.fillRect(x, 256 - h, w - 2, h);
        for (let yy = 256 - h + 4; yy < 250; yy += 6) for (let xx = x + 3; xx < x + w - 4; xx += 4) if (r() < 0.25) { g.fillStyle = r() < 0.5 ? '#3a3410' : '#1c2050'; g.fillRect(xx, yy, 2, 3); }
        x += w;
      }
    }));
    const D = api.diff, pace = D ? D.pace : 1;
    let score = 0, lives = D ? D.lives : 3, level = 1, best = api.best;
    let throwDir = 1, pl, tires, hammers, bonus, bonusT, throwT, throwAnim, dead, deadT, winT, clock = 0, msgT = 2;

    function reset() {
      useStage(level);
      sparks = stage.sparks.map(([f, x]) => ({ g: f, x, dir: -1, off: 0, scored: false }));
      const [sx, sg] = stage.start || [30, 0];
      pl = { x: sx, y: yAt(sg, sx), from: 0, g: sg, st: 'walk', vx: 0, vy: 0, dir: 1, lad: null, ham: 0, walkT: 0 };
      tires = []; hammers = stage.hammers.map(([x, f]) => ({ x, g: f, taken: false }));
      bonus = D ? [9000, 7000, 5500][D.tier] - (D.tier === 2 ? D.step * 100 : 0) : Math.min(8000, 4000 + level * 1000); bonusT = 0;
      if (D && D.tier === 2) hammers = []; // hard: no hammer to hide behind
      throwT = 1.5; throwAnim = 0; dead = false; winT = 0;
    }
    reset();
    const tireSpeed = () => 48 + level * 8;

    function die() { if (dead) return; dead = true; deadT = 1.8; api.sfx.die(); api.vibrate(200); }

    const free = () => !!stage.G;
    function rescue() { winT = 2.5; api.sfx.meow(); api.sfx.win(); score += bonus; }
    function updatePlayer(dt, I = api.input) {
      const sp = 46;
      if (pl.st === 'walk') pl.x += G[pl.g].dx;
      if (pl.ham > 0) pl.ham -= dt;
      const wasStep = Math.floor(pl.walkT * 7);
      if (pl.st === 'walk') {
        let mv = (I.held.right ? 1 : 0) - (I.held.left ? 1 : 0);
        if (mv) { pl.dir = mv; pl.walkT += dt; }
        pl.x = api.clamp(pl.x + (mv * sp + G[pl.g].belt) * dt, G[pl.g].x0 + 5, G[pl.g].x1 - 5);
        pl.y = yAt(pl.g, pl.x);
        if (pl.ham <= 0) {
          if (I.held.up) { const L = LAD.find(l => l.bot === pl.g && Math.abs(l.x - pl.x) < 7); if (L) { pl.st = 'climb'; pl.lad = L; pl.x = L.x; } }
          if (I.held.down) { const L = LAD.find(l => l.top === pl.g && Math.abs(l.x - pl.x) < 7); if (L) { pl.st = 'climb'; pl.lad = L; pl.x = L.x; pl.y += 2; } }
        }
        if (pl.st === 'walk' && (I.pressed.a || I.pressed.b)) { pl.st = 'jump'; pl.from = pl.y; pl.vy = -150; pl.vx = mv * sp; api.sfx.jump(); }
      } else if (pl.st === 'climb') {
        const L = pl.lad, top = yAt(L.top, L.x), bot = yAt(L.bot, L.x);
        if (I.held.up) { pl.y -= 38 * dt; pl.walkT += dt; }
        if (I.held.down) { pl.y += 38 * dt; pl.walkT += dt; }
        if (pl.y <= top) { pl.y = top; pl.g = L.top; pl.st = 'walk'; }
        if (pl.y >= bot) { pl.y = bot; pl.g = L.bot; pl.st = 'walk'; }
      } else if (pl.st === 'jump') {
        const was = pl.y;
        pl.x = free() ? api.clamp(pl.x + pl.vx * dt, 5, 219) : api.clamp(pl.x + pl.vx * dt, G[pl.g].x0 + 5, G[pl.g].x1 - 5);
        pl.vy += 480 * dt; pl.y += pl.vy * dt;
        if (pl.vy > 0) {
          const n = free() ? land(pl.x, was - 2, pl.y, -1, 2) : pl.y >= yAt(pl.g, pl.x) ? pl.g : -1;
          if (n >= 0) { pl.g = n; pl.y = yAt(n, pl.x); pl.st = 'walk'; }
          else if (pl.y > pl.from + 46 || pl.y > 262) die(); // too far down
        }
      }
      // hammers
      for (const h of hammers) if (!h.taken && Math.abs(pl.x - h.x) < 8 && Math.abs(pl.y - 10 - (yAt(h.g, h.x) - 14)) < 10) { h.taken = true; pl.ham = 9; api.sfx.power(); }
      if (pl.st !== 'jump' && Math.floor(pl.walkT * 7) !== wasStep) api.sfx.step(pl.st === 'climb');
      if (pl.st !== 'walk' || winT) return;
      for (const b of bolts) if (!b.got && b.g === pl.g && Math.abs(b.x - pl.x) < 6) {
        b.got = true; score += 200; api.sfx.clang(); api.fx.hit(b.x, pl.y, ['#ffe24a', '#ffffff'], { n: 10 });
        if (bolts.every(o => o.got)) rescue(); // the robot falls down
      }
      if (!bolts.length && pl.g === (stage.goal ?? 6)) rescue();
    }

    function updateTires(dt) {
      throwT -= dt; if (throwAnim > 0) throwAnim -= dt;
      if (throwT <= 0) {
        throwAnim = 0.4; throwT = Math.max(1.2, 3.0 - level * 0.25) * api.rnd(0.8, 1.3) * (free() ? 1.3 : 1) * (D ? [1.35, 1, 0.75][D.tier] : 1);
        throwDir = -throwDir;
        const [bx, bg] = stage.boss || [112, 5];
        api.sfx.thud(); tires.push({ x: bx, y: yAt(bg, bx) - 5, g: bg, dir: throwDir, st: 'roll', vy: 0, scored: false, spin: 0 });
      }
      const sp = tireSpeed();
      for (const t of tires) {
        t.spin += dt * t.dir * 10;
        if (t.st === 'roll') t.x += G[t.g].dx;
        if (t.st === 'roll') {
          const nx = t.x + (t.dir * sp + G[t.g].belt) * dt;
          const L = LAD.find(l => l.top === t.g && (t.x - l.x) * (nx - l.x) <= 0);
          const under = pl.y > yAt(t.g, t.x);
          if (L && Math.random() < (under && Math.abs(pl.x - L.x) < 50 ? 0.55 : 0.2)) { t.st = 'ladder'; t.x = L.x; t.lad = L; continue; }
          t.x = nx;
          if (t.x < G[t.g].x0 - 2 || t.x > G[t.g].x1 + 2) {
            if (t.g === 0 && !free()) { t.dead = true; continue; }
            t.st = 'fall'; t.vy = 20;
          } else t.y = yAt(t.g, t.x) - 5;
        } else if (t.st === 'ladder') {
          t.y += 50 * dt;
          if (t.y >= yAt(t.lad.bot, t.x) - 5) { t.g = t.lad.bot; t.dir = pl.x < t.x ? -1 : 1; t.st = 'roll'; }
        } else if (t.st === 'fall') {
          const was = t.y;
          t.vy += 300 * dt; t.y += t.vy * dt; t.x += t.dir * 20 * dt;
          const n = land(t.x, was + 4, t.y + 5, t.g, 4);
          if (n >= 0) { t.g = n; t.dir = -t.dir; t.st = 'roll'; t.y = yAt(n, t.x) - 5; }
          else if (t.y > 262) { t.dead = true; continue; }
        }
        // player interactions
        const px = pl.x, py = pl.y - 7;
        if (pl.ham > 0) {
          const hx = px + pl.dir * 9;
          if (Math.abs(t.x - hx) < 9 && Math.abs(t.y - py) < 12) { t.dead = true; score += 300; api.sfx.clang(); api.sfx.small(); api.fx.hit(t.x, t.y, ['#c8ccd8', '#ffb03a'], { big: true }); continue; }
        }
        if (Math.hypot(t.x - px, t.y - py) < 9) die();
        if (pl.st === 'jump' && !t.scored && Math.abs(t.x - px) < 7 && t.y > pl.y && t.y - pl.y < 26) { t.scored = true; score += 100; api.sfx.ding(880); api.fx.hit(pl.x, pl.y - 6, ['#6bff9a', '#ffffff'], { n: 8 }); }
      }
      tires = tires.filter(t => !t.dead);
    }

    function updateSparks(dt) {
      const px = pl.x, py = pl.y - 7;
      for (const k of sparks) {
        if (k.off > 0) { k.off -= dt; continue; }
        const q = G[k.g];
        k.x += k.dir * (20 + level * 3) * dt;
        if (k.x < q.x0 + 6) { k.x = q.x0 + 6; k.dir = 1; } if (k.x > q.x1 - 6) { k.x = q.x1 - 6; k.dir = -1; }
        const y = yAt(k.g, k.x) - 5;
        if (pl.ham > 0 && Math.abs(k.x - (px + pl.dir * 9)) < 9 && Math.abs(y - py) < 12) { api.fx.hit(k.x, y, ['#ffe24a', '#3bc8ff'], { big: true }); k.off = 6; k.x = k.x < 112 ? q.x1 - 8 : q.x0 + 8; score += 300; api.sfx.clang(); api.sfx.zap(); continue; }
        if (Math.hypot(k.x - px, y - py) < 8) die();
        if (pl.st !== 'jump') k.scored = false;
        else if (!k.scored && Math.abs(k.x - px) < 7 && y > pl.y && y - pl.y < 26) { k.scored = true; score += 100; api.sfx.ding(880); }
      }
    }

    return {
      get score() { return score; },
      get theme() { return (level - 1 + off) % STAGES.length; },
      start(n) { off = n - 1; reset(); msgT = 2; },
      get dbg() { return { pl, tires, dead, G, LAD, sparks, goto(n) { level = n; reset(); msgT = 2; }, stage, bolts, get mt() { return mt; }, set mt(v) { mt = v; }, // used by the tests
        probe(dt, keys) { moveFloors(dt); updatePlayer(dt, keys); const r = { won: winT > 0, dead }; winT = 0; dead = false; return r; } }; },
      update(dt) {
        clock += dt; if (msgT > 0) msgT -= dt;
        if (dead) { deadT -= dt; if (deadT <= 0) { lives--; if (lives <= 0) { api.over(score); return; } reset(); } return; }
        if (winT) { winT -= dt; if (winT <= 0) { if (D) { api.clear(); return; } level++; msgT = 2; reset(); } return; }
        bonusT += dt; if (bonusT >= 2) { bonusT = 0; bonus -= 100; if (bonus > 0 && bonus <= 1000) api.sfx.tick(); if (bonus <= 0) { bonus = 0; die(); } }
        moveFloors(dt);
        updatePlayer(dt);
        updateTires(dt * pace);
        updateSparks(dt * pace);
      },
      draw(ctx) {
        const look = (level - 1 + off) % STAGES.length;
        ctx.drawImage(bgs[look], 0, 0);
        // ladders
        for (const L of LAD) {
          const t = Math.round(yAt(L.top, L.x)) + 2, bot = Math.round(yAt(L.bot, L.x));
          for (let y = t + 3; y < bot; y += 5) { ctx.fillStyle = '#ffd23b'; ctx.fillRect(L.x - 4, y, 8, 1); ctx.fillStyle = '#8a5a10'; ctx.fillRect(L.x - 4, y + 1, 8, 1); }
          ctx.fillStyle = '#fff2a0'; ctx.fillRect(L.x - 5, t, 1, bot - t); ctx.fillRect(L.x + 4, t, 1, bot - t);
          ctx.fillStyle = '#8a5a10'; ctx.fillRect(L.x - 6, t, 1, bot - t); ctx.fillRect(L.x + 5, t, 1, bot - t);
        }
        // steel beams (stair-stepped like the old cabinets)
        G.forEach((q, i) => {
          for (let x = q.x0; x < q.x1; x += 8) api.spr(ctx, beams[look], x, Math.round(yAt(i, x + 4)));
          if (q.belt) for (let x = q.x0 + ((clock * q.belt) % 16 + 16) % 16; x < q.x1 - 3; x += 16) { // moving arrows show which way the belt pushes
            const y = Math.round(yAt(i, x)) + 2, d = Math.sign(q.belt); ctx.fillStyle = '#ffe04a';
            ctx.fillRect(Math.round(x), y, 2, 1); ctx.fillRect(Math.round(x) + d, y + 1, 2, 1); ctx.fillRect(Math.round(x), y + 2, 2, 1);
          }
        });
        for (const b of bolts) if (!b.got) { const y = Math.round(yAt(b.g, b.x)); api.box(ctx, b.x - 3, y - 4, 7, 4, '#ffd23b', '#fff6a0', '#8a5a10', '#000000'); api.box(ctx, b.x - 3, y + 1, 7, 7, '#ffd23b', '#fff6a0', '#8a5a10', '#000000'); }
        // hammers
        for (const h of hammers) if (!h.taken) api.spr(ctx, hammerS, h.x - 4, Math.round(yAt(h.g, h.x)) - 16 + (Math.floor(clock * 3) % 2));
        // crane holding the kitten's platform
        if (!free()) {
          for (let y = 38; y < 60; y += 6) { api.line(ctx, 214, y, 220, y + 6, '#c89a10'); api.line(ctx, 220, y, 214, y + 6, '#c89a10'); }
          ctx.fillStyle = '#ffd23b'; ctx.fillRect(213, 38, 1, 22); ctx.fillRect(221, 38, 1, 22);
        } else for (const [i, axis, far] of stage.move || []) { // cables of the lifts and cars
          const q = G[i], cx = Math.round((q.x0 + q.x1) / 2);
          ctx.fillStyle = '#6a6a80';
          if (axis === 'y') { for (let y = q.home[1] - far - 8; y < q.home[1] + far + 8; y += 3) { ctx.fillRect(Math.round(q.x0) + 2, y, 1, 2); ctx.fillRect(Math.round(q.x1) - 3, y, 1, 2); } }
          else { ctx.fillRect(q.home[0] - far, Math.round(q.y0) - 22, q.x1 - q.x0 + 2 * far, 1); api.line(ctx, cx, Math.round(q.y0) - 22, Math.round(q.x0) + 2, Math.round(q.y0), '#6a6a80'); api.line(ctx, cx, Math.round(q.y0) - 22, Math.round(q.x1) - 3, Math.round(q.y0), '#6a6a80'); }
        }
        const catX = free() ? stage.cat : 181, catY = Math.round(yAt(stage.goal ?? 6, catX)) - 10;
        api.spr(ctx, kitten, winT ? Math.round(pl.x) + 8 : catX - 5, winT && bolts.length ? Math.round(pl.y) - 10 : catY); // rescued: it hops to the hero
        if (Math.floor(clock * 2) % 2) api.text(ctx, 'MEOW!', catX - 15, catY - 10, '#ff9ad8', 7, 'right');
        // robot
        const [bx, bg] = stage.boss || [112, 5], drop = winT && bolts.length ? (2.5 - winT) * 130 : 0;
        api.spr(ctx, throwAnim > 0 || drop ? robotB : robotA, bx - 24, Math.round(yAt(bg, bx) - 39 + drop));
        // tires
        for (const t of tires) api.spr(ctx, tireF[((Math.floor(t.spin) % 4) + 4) % 4], Math.round(t.x) - 5, Math.round(t.y) - 5);
        for (const k of sparks) {
          if (k.off > 0) continue;
          const x = Math.round(k.x), y = Math.round(yAt(k.g, k.x)) - 5, f = Math.floor(clock * 14) % 2;
          api.disc(ctx, x, y, 3, f ? '#ffffff' : '#ffe04a');
          ctx.fillStyle = f ? '#ffe04a' : '#6ae8ff';
          for (const [dx, dy] of f ? [[-6, 0], [5, 0], [0, -6], [0, 4]] : [[-5, -4], [4, -4], [-5, 3], [4, 3]]) ctx.fillRect(x + dx, y + dy, 2, 2);
        }
        // player
        if (!dead || Math.floor(deadT * 8) % 2) {
          const walkF = Math.floor(pl.walkT * 8) % 2 ? heroB : heroA;
          if (dead) { ctx.save(); ctx.translate(Math.round(pl.x), Math.round(pl.y) - 6); ctx.rotate(Math.PI / 2); api.spr(ctx, heroA, -6, -7); ctx.restore(); }
          else if (pl.st === 'climb') api.spr(ctx, heroC, pl.x - 6, pl.y - 14, Math.floor(pl.walkT * 6) % 2 === 0);
          else api.spr(ctx, pl.st === 'jump' ? heroB : walkF, pl.x - 6, pl.y - 14, pl.dir < 0);
          if (pl.ham > 0 && !dead && (pl.ham > 2 || Math.floor(clock * 10) % 2)) {
            const up = Math.floor(clock * 8) % 2;
            ctx.save();
            if (up) { ctx.translate(Math.round(pl.x) + pl.dir * 2 - 4, Math.round(pl.y) - 25); api.spr(ctx, hammerS, 0, 0); }
            else { ctx.translate(Math.round(pl.x) + pl.dir * 7, Math.round(pl.y) - 12); ctx.rotate(pl.dir * Math.PI / 2); api.spr(ctx, hammerS, -4, -9); }
            ctx.restore();
          }
        }
        // HUD
        api.text(ctx, 'SC ' + api.pad(score), 3, 1, '#ffffff'); api.text(ctx, 'BEST ' + api.pad(Math.max(score, best)), 221, 1, '#ffd23b', 8, 'right');
        for (let i = 0; i < lives - 1; i++) { ctx.fillStyle = '#ffd400'; ctx.fillRect(4 + i * 9, 12, 6, 3); ctx.fillRect(3 + i * 9, 15, 8, 1); }
        api.text(ctx, 'LEVEL ' + level, 3, 20, '#ff9ad8', 7); api.text(ctx, 'PRIZE ' + bonus, 3, 30, '#3bc8ff', 7);
        if (bolts.length) api.text(ctx, 'BOLZEN ' + bolts.filter(b => b.got).length + '/' + bolts.length, 3, 40, '#ffd23b', 7);
        if (winT) { ctx.fillStyle = '#000'; ctx.fillRect(14, 114, 196, 22); }
        if (winT) api.text(ctx, 'SAVED! +' + bonus, 112, 120, '#ffd23b', 12, 'center');
        else if (msgT > 0) { ctx.fillStyle = '#000'; ctx.fillRect(14, 108, 196, 34); api.text(ctx, 'LEVEL ' + level + ' CLIMB!', 112, 112, '#ffd23b', 12, 'center'); api.text(ctx, stage.name, 112, 129, '#3bc8ff', 8, 'center'); if (stage.note) { ctx.fillStyle = '#000'; ctx.fillRect(14, 142, 196, 12); api.text(ctx, stage.note, 112, 143, '#ffffff', 8, 'center'); } }
      },
    };
  },
});
