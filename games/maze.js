/* MAZE MOUSE — eat every cheese crumb while four alley cats hunt you. Big cheese turns the tables! */
Arcade.register({
  id: 'maze', title: 'Maze Mouse', w: 224, h: 226,
  controls: { pad: 'four', hint: 'Steer the mouse — you can turn early' },
  help: 'Eat all the crumbs. Big cheese wedges make the cats scared (green) for a few seconds — catch them for 200, 400, 800, 1600 points!',
  previewFrames: 90,
  create(api) {
    // four mazes that take turns (left half; the right half is its mirror image)
    const MAZES = [
      ["##############", "#o.........#..", "#.###.####.#.#", "#.###.####...#", "#.............", "###.#.####.#.#", "###.#......#.#", "###.####.###.#", "#...........  ", "#.###.##.# ##-", "#.###.##.# #  ", " .....##.  #  ", "#.###.##.# #  ", "#.###.##.# ###", "#.............", "###.####.###.#", "#o..#......#.#", "#.#.#.####.#.#", "#.#...####....", "#.###.####.###", "#.....####...#", "#.###.####.#.#", "#.............", "##############"],
      ["##############", "#o.........###", "#.######.#.###", "#........#.###", "#.######.#.###", "#.######.#.#..", "#..........#.#", "######.#.###.#", "#####..#....  ", "#####.##.# ##-", "#####.##.# #  ", " .....##.  #  ", "########.# #  ", "########.# ###", "########......", "########.###.#", "#o..#......#.#", "#.#.#.#.##.#.#", "#...#...#..#..", "###.#.###.##.#", "###.#......#.#", "###.#.####.#.#", "###........#..", "##############"],
      ["##############", "#o....######..", "#.###........#", "#.###.########", "#.###.........", "#.#######.####", "#............#", "###.####.###.#", "###...##....  ", "#####.##.# ##-", "#####.##.# #  ", " .....##.  #  ", "#.######.# #  ", "#.######.# ###", "#...####......", "###.####.###.#", "#o..#........#", "#.###.#.######", "#.###.#.......", "#.#...########", "#.#.###.......", "#.#.###.######", "#.......######", "##############"],
      ["##############", "#o..##########", "#.#..........#", "#.#.########.#", "#.....##......", "#####.##.#####", "##....##.....#", "##.#####.###.#", "#..#####....  ", "#.######.# ##-", "#.######.# #  ", " .....##.  #  ", "#.###.##.# #  ", "#.###.##.# ###", "#.............", "#####.##.###.#", "#o....#..###.#", "#.#####.####.#", "#.#####.####..", "#.#####.######", "#.......##....", "#.###.#.##.###", "#..........###", "##############"],
      ["##############", "#o.....#######", "#.#.##.#######", "#.#.##......##", "#...#..###...#", "#.###.######.#", "#.###....###..", "#.######.###.#", "#.....##....  ", "#####.##.# ##-", "#####.##.# #  ", " .....##.  #  ", "###.#.##.# #  ", "###.#.##.# ###", "###...##......", "###.##...###.#", "#o..##.#...#..", "#.####.###.###", "#.####.#......", "#.####.#.#####", "#.##...#......", "#.##.#.#.###.#", "#....#...###..", "##############"],
      ["##############", "#o.........###", "#.######.#.###", "#.######.#....", "#......#.#####", "##.#.#.#.#####", "##.#.#.#.###..", "##.#.#.#.###.#", "##.....#....  ", "########.# ##-", "########.# #  ", " .....##.  #  ", "#.###.##.# #  ", "#.###.##.# ###", "#...#..#......", "###.##.#.###.#", "#o..#........#", "#.###.#.####.#", "#.........##..", "####.####.####", "#....####.####", "#.#######.####", "#.........####", "##############"],
      ["##############", "#o.........###", "#.##.#.###.#..", "#.##.#.###...#", "#........##..#", "#.###.##.###.#", "#.###....###.#", "#.######.###.#", "#.######....  ", "#.######.# ##-", "#.######.# #  ", " .....##.  #  ", "#.###.##.# #  ", "#.###.##.# ###", "#.###.##......", "#.###.##.###.#", "#o..#.#......#", "###.....##.###", "###.######....", "###.....###.##", "###.###.###.##", "###.###.###.##", "###...........", "##############"],
      ["##############", "#o....########", "#.###.########", "#.###.########", "#.#.........##", "#.#.#.#####.##", "#.#.#.##.....#", "#.#...##.###.#", "#...####....  ", "#.######.# ##-", "#.######.# #  ", " .....##.  #  ", "#####.##.# #  ", "##....##.# ###", "##.##..#......", "##.###.#.###.#", "#o..#..#.###.#", "#.#.#.##.....#", "#.#...##.###..", "#.###....#####", "#.###.##...###", "#.###.####....", "#..........###", "##############"],
      ["##############", "#o...........#", "#.##.#######.#", "#.##.######..#", "#.....####...#", "##.##.####.###", "##.##.##...#..", "##.##.##.###.#", "##.#........  ", "##.#.###.# ##-", "##.#.###.# #  ", " .....##.  #  ", "###.#.##.# #  ", "###.#.##.# ###", "###.#.##......", "###.#.##.###.#", "#o..#....###.#", "#.###.##.###.#", "#.###......#..", "#.#####.##.#.#", "#.....#......#", "#.###.####.#.#", "#.....####...#", "##############"],
      ["##############", "#o.........###", "#.##.##.##.###", "#.##.##.##...#", "#............#", "##########.#.#", "#..........#.#", "#.##.###.###.#", "#...........  ", "########.# ##-", "########.# #  ", " .....##.  #  ", "#####.##.# #  ", "#.....##.# ###", "#.###.........", "#.######.###.#", "#o###....#...#", "#.###.####.###", "#.#...##......", "#...####.#####", "########.#####", "########.#####", "########......", "##############"],
      ["##############", "#o....########", "#.#.#.########", "#.#.#........#", "#...########..", "###.##########", "###..........#", "###.####.###.#", "###...##....  ", "#####.##.# ##-", "#####.##.# #  ", " .....##.  #  ", "#####.##.# #  ", "#####.##.# ###", "###....#......", "###.##.#.###.#", "#o.......###.#", "#.######.....#", "#.....######..", "#####....#####", "#....###.#...#", "#.##.###.#.#.#", "#..........#..", "##############"],
      ["##############", "#o.......#####", "#.#.####.#####", "#.#.####.#..##", "#...###.......", "#.#.###.######", "#.#.###......#", "#.#.####.###.#", "#...####....  ", "########.# ##-", "########.# #  ", " .....##.  #  ", "#.###.##.# #  ", "#.###.##.# ###", "#...#.........", "###.#.##.###.#", "#o..#..#...#.#", "#.####.###.#.#", "#.####.....#..", "#.############", "#.....####....", "#.#.#......###", "#.....########", "##############"],
    ].map(half => half.map(r => r + [...r].reverse().join('')));
    // mazes of other shapes: X is empty space. "portals" are pairs of doors, "dark" leaves only a lantern.
    const SHAPES = [
      { name: "ROUND CELLAR", note: "DAS RUNDE LABYRINTH", rows: [
        "XXXXXXX##############XXXXXXX", "XXXXX###............###XXXXX", "XXXX##...#.######.#...##XXXX", "XXX##..###.######.###..##XXX", "XX##o.##X#...##...#X##.o##XX", "X##..##XX#.#.##.#.#XX##..##X", "X#..##XXX#.#.##.#.#XXX##..#X", "##.##XX###.#.##.#.###XX##.##", "#..#XXX#....    ....#XXX#..#", "#.##XXX# # ##--## # #XXX##.#", "#.#XXXX# # #    # # #XXXX#.#", "#.#XXXX#   #    #   #XXXX#.#", "#.#XXXX# # #    # # #XXXX#.#", "#.#XXXX# # ###### # #XXXX#.#", "#.##XXX#............#XXX##.#", "#..#XXX##############XXX#..#", "##.##XXXXXXXXXXXXXXXXXX##.##", "X#..##XXX##########XXX##..#X", "X##..##XX#........#XX##..##X", "XX##o.##X#.#.##.#.#X##.o##XX", "XXX##..###.#.##.#.###..##XXX", "XXXX##...#.#.##.#.#...##XXXX", "XXXXX###............###XXXXX", "XXXXXXX##############XXXXXXX"] },
      { name: "GIANT MAZE", note: "RIESEN-LABYRINTH!", rows: [
        "XXXXXX############################XXXXXX", "XXXXXX#o........................o#XXXXXX", "XXXXXX#.##.##.##.#.##.#.##.##.##.#XXXXXX", "XXXXXX#.##.##.##.#.##.#.##.##.##.#XXXXXX", "XXXXXX#.......##........##.......#XXXXXX", "XXXXXX####.##.##.######.##.##.####XXXXXX", "XXXXXXXXX#.##.##.#XXXX#.##.##.#XXXXXXXXX", "##########.##.##.######.##.##.##########", "#..................##..................#", "#.##.##.#####.##.#.##.#.##.#####.##.##.#", "#.##.##.#####.##.#.##.#.##.#####.##.##.#", "#......................................#", "####.##.########.#.##.#.########.##.####", "XXX#.##.#XXXXXX#.#.##.#.#XXXXXX#.##.#XXX", "XXX#.##.#XXXX###.#.##.#.###XXXX#.##.#XXX", "XXX#....#XXXX#....    ....#XXXX#....#XXX", "XXX####.#XXXX# # ##--## # #XXXX#.####XXX", "XXXXXX#.#XXXX# # #    # # #XXXX#.#XXXXXX", "XXXXXX#.#XXXX#   #    #   #XXXX#.#XXXXXX", "XXXXXX#.#XXXX# # #    # # #XXXX#.#XXXXXX", "XXX####.###### # ###### # ######.####XXX", "XXX#................................#XXX", "XXX#.##.##.##.##.######.##.##.##.##.#XXX", "XXX#.##.##.##.##.#XXXX#.##.##.##.##.#XXX", "XXX#.##.##.##.##.######.##.##.##.##.#XXX", "XXX#................................#XXX", "XXX####.##.##.##.#.##.#.##.##.##.####XXX", "XXXXXX#.##.##.##.#.##.#.##.##.##.#XXXXXX", "#######.##.##.##.#.##.#.##.##.##.#######", "#..................##..................#", "#.##.##.#####.##.#.##.#.##.#####.##.##.#", "#.##.##.#####.##.#.##.#.##.#####.##.##.#", "#......................................#", "#.##.#####.##.####.##.####.##.#####.##.#", "#.##.#XXX#.##.#XX#.##.#XX#.##.#XXX#.##.#", "#.##.#####.##.####.##.####.##.#####.##.#", "#o....................................o#", "########################################"] },
      { name: "THE CROSS", note: "DAS KREUZ", rows: [
        "XXXXXX################XXXXXX", "XXXXXX#..............#XXXXXX", "XXXXXX#.####.##.####.#XXXXXX", "XXXXXX#.####.##.####.#XXXXXX", "XXXXXX#.##........##.#XXXXXX", "#######.##.######.##.#######", "#o......##.#XXXX#.##......o#", "#.########.######.########.#", "#.#XXXX#....    ....#XXXX#.#", "#.#XXXX# # ##--## # #XXXX#.#", "#.#XXXX# # #    # # #XXXX#.#", "#.#XXXX#   #    #   #XXXX#.#", "#.#XXXX# # #    # # #XXXX#.#", "#.#XXXX# # ###### # #XXXX#.#", "#.#XXXX#............#XXXX#.#", "#.#XXXX###.#.##.#.###XXXX#.#", "#.########.#.##.#.########.#", "#o......##.#.##.#.##......o#", "#######..............#######", "XXXXXX#.##.#.##.#.##.#XXXXXX", "XXXXXX#.##.#.##.#.##.#XXXXXX", "XXXXXX#.##.#.##.#.##.#XXXXXX", "XXXXXX#..............#XXXXXX", "XXXXXX################XXXXXX"] },
      { name: "DARK CELLAR", note: "NUR MIT LATERNE!", dark: true, rows: [
        "############################", "#o......##........##......o#", "#.#####.##.######.##.#####.#", "#.#####.##.######.##.#####.#", "#..........#....#..........#", "####.#######.##.#######.####", "XXX#.#XXXXX#.##.#XXXXX#.#XXX", "####.#X#####.##.#####X#.####", "#....#X#....    ....#X#....#", "#.####X# # ##--## # #X####.#", "#.#XXXX# # #    # # #XXXX#.#", "#.#XXXX#   #    #   #XXXX#.#", "#.#XXXX# # #    # # #XXXX#.#", "#.####X# # ###### # #X####.#", "#....#X#............#X#....#", "####.#X###.######.###X#.####", "XXX#.#XXX#.#XXXX#.#XXX#.#XXX", "XXX#.#####.######.#####.#XXX", "XXX#....................#XXX", "XXX#.#####.######.#####.#XXX", "XXX#.#XXX#.#XXXX#.#XXX#.#XXX", "XXX#.#####.######.#####.#XXX", "XXX#o..................o#XXX", "XXX######################XXX"] },
      { name: "BUTTERFLY", note: "DER SCHMETTERLING", rows: [
        "############################", "#o........................o#", "#.##.##.##.#.##.#.##.##.##.#", "#.##.##.##.#.##.#.##.##.##.#", "#....##..............##....#", "#.########.#.##.#.########.#", "#.######X#.#.##.#.#X######.#", "#......###.#.##.#.###......#", "######.#....    ....#.######", "XXXXX#.# # ##--## # #.#XXXXX", "XXXXX#.# # #    # # #.#XXXXX", "XXXXX#.#   #    #   #.#XXXXX", "XXXXX#.# # #    # # #.#XXXXX", "XXXXX#.# # ###### # #.#XXXXX", "XXXXX#.#............#.#XXXXX", "######.##############.######", "#......#XXXXXXXXXXXX#......#", "#.######XXX######XXX######.#", "#.#XXXXXXXX#....#XXXXXXXX#.#", "#.#XXXXXXXX#.##.#XXXXXXXX#.#", "#.#XXXXXXXX#.##.#XXXXXXXX#.#", "#.##########.##.##########.#", "#o........................o#", "############################"] },
      { name: "MAGIC DOORS", note: "BLAUE TORE TRAGEN DICH WEG", portals: [[4, 4, 26, 18], [23, 4, 1, 18]], rows: [
        "XXX######################XXX", "XXX#o..................o#XXX", "XXX#.##.##.######.##.##.#XXX", "XXX#.##.##.######.##.##.#XXX", "XXX# ......#....#...... #XXX", "XXX#######.#.##.#.#######XXX", "XXXXXXXXX#.#.##.#.#XXXXXXXXX", "XXXXXXX###.#.##.#.###XXXXXXX", "XXXXXXX#....    ....#XXXXXXX", "XXXXXXX# # ##--## # #XXXXXXX", "XXXXXXX# # #    # # #XXXXXXX", "XXXXXXX#   #    #   #XXXXXXX", "XXXXXXX# # #    # # #XXXXXXX", "XXXXXXX# # ###### # #XXXXXXX", "XXXXXXX#............#XXXXXXX", "XXXXXXX###.#.##.#.###XXXXXXX", "XXXXXXXXX#.#.##.#.#XXXXXXXXX", "##########.#.##.#.##########", "# .........#....#......... #", "#.#####.############.#####.#", "#.#XXX#.#XXXXXXXXXX#.#XXX#.#", "#.#####.#XXXXXXXXXX#.#####.#", "#o......#XXXXXXXXXX#......o#", "#########XXXXXXXXXX#########"] },
      { name: "THE DIAMOND", note: "DER DIAMANT", rows: [
        "XXXXXXXX############XXXXXXXX", "XXXXXXX##..........##XXXXXXX", "XXXXXX##..########..##XXXXXX", "XXXXX##..##XXXXXX##..##XXXXX", "XXXX##..##XXXXXXXX##..##XXXX", "XX###..##XXXXXXXXXX##..###XX", "X##o..##XXXXXXXXXXXX##..o##X", "##..####################..##", "#..##XX#....    ....#XX##..#", "#.##XXX# # ##--## # #XXX##.#", "#.#XXXX# # #    # # #XXXX#.#", "#.#XXXX#   #    #   #XXXX#.#", "#.#XXXX# # #    # # #XXXX#.#", "#.#XXXX# # ###### # #XXXX#.#", "#.##XXX#............#XXX##.#", "#..##XX#####.##.#####XX##..#", "##..###XXXX#.##.#XXXX###..##", "X##o..##XXX#.##.#XXX##..o##X", "XX###..##XX#....#XX##..###XX", "XXXX##..##X#.##.#X##..##XXXX", "XXXXX##..###.##.###..##XXXXX", "XXXXXX##..##.##.##..##XXXXXX", "XXXXXXX##..........##XXXXXXX", "XXXXXXXX############XXXXXXXX"] },
      { name: "PILLAR HALL", note: "DIE SAEULENHALLE", rows: [
        "############################", "#o . . . . . . . . . . . o #", "# ##. ##. ##. . ##. ##. ##.#", "#.## .## .## . .## .## .## #", "# . . . . . . . . . . . . .#", "#. . . . . . . . . . . . . #", "# ##. ##. ##. . ##. ##. ##.#", "#.## .## .## . .## .## .## #", "# . . . . .     . . . . . .#", "#. . . . # ##--## #  . . . #", "# ##. ## # #    # # ##. ##.#", "#.## .##   #    #   ## .## #", "# . . .  # #    # # . . . .#", "#. . . . # ###### #  . . . #", "# ##. ##. . . . . . ##. ##.#", "#.## .## .## . .## .## .## #", "# . . . . . . . . . . . . .#", "#. . . . . . . . . . . . . #", "# ##. ##. ##. . ##. ##. ##.#", "#.## .## .## . .## .## .## #", "# . . . . . . . . . . . . .#", "#o . . . . . . . . . . . . #", "# . . . . . . . . . . . . o#", "############################"] },
    ];
    // classic and new mazes take turns; "tune" keeps every maze's own music
    const LEVELS = [];
    MAZES.forEach((rows, i) => { LEVELS.push({ rows, tune: i }); if (SHAPES[i]) LEVELS.push(Object.assign(SHAPES[i], { tune: MAZES.length + i })); });
    let MAP = MAZES[0], off = 0, info = LEVELS[0]; // off: the map picked at the start
    // hx, hy: how far the cats' house is moved in mazes bigger than the screen
    let COLS = 28, ROWS = MAP.length, TUN = 11, hx = 0, hy = 0, jumped = false;
    const TS = 8, OY = 14, VW = 224, VH = 192;
    const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
    const WALLC = [['#b8552a', '#e8844a', '#6a2a12'], ['#4a7a4a', '#7ab06a', '#223a22'], ['#6a5a9a', '#9a8aca', '#2e2650'], ['#8a8a92', '#bcbcc8', '#44444c'], ['#2a7a9a', '#5ab8d8', '#123a4a'], ['#9a3a6a', '#d870a8', '#4a1430'], ['#8a7a1a', '#c8b848', '#423806'], ['#3a5ab8', '#7a9ae8', '#182858'], ['#a83a2a', '#e87a5a', '#501208'], ['#1a8a6a', '#4ac8a0', '#064030'], ['#6a4a2a', '#a8805a', '#301c0a'], ['#5a2a9a', '#9a68d8', '#280c4a']];
    // ---------------- pixel art (all original) ----------------
    const MP = { O: '#1a1420', g: '#c0bcd0', l: '#ecebf6', p: '#ff8ab8', k: '#101018', w: '#ffffff' };
    const mouseF = [
      api.sprite(['...........', '..OOO......', '.OpppO.....', '.OpppOOOO..', '..OOOggggO.', '.OggggggkgO', 'pOgggggggpp', 'p.OOOOOOOO.', '.pp.p..p...', '...........'], MP),
      api.sprite(['...........', '..OOO......', '.OpppO.....', '.OpppOOOO..', '..OOOggggO.', '.OggggggkgO', '.Ogggggggpp', 'pOOOOOOOOO.', 'p.p....p...', '.p.........'], MP),
    ];
    const CATROWS = ['.O.......O.', 'OaO.....OaO', 'OcaOOOOOacO', 'OcccccccccO', 'OcwkcccwkcO', 'OcccccccccO', 'OcccwpwcccO', '.OcccccccO.', '..OcdwdcO..'];
    const catSpr = (c, d, a, eye = '#d8ff4a') => [['..OcOOOcO..', '..OO...OO..'], ['.OcO...OcO.', '.OO.....OO.']].map(legs =>
      api.sprite([...CATROWS, ...legs], { O: '#12080c', c, d, a, w: eye, k: '#101010', p: '#ff7a9a' }));
    const CATS = [catSpr('#ff9a3c', '#c8641a', '#ffc890'), catSpr('#9a9ab4', '#62627a', '#ff9ab0'), catSpr('#4a4466', '#2c2840', '#ff8ab0'), catSpr('#f2e0b8', '#b89a68', '#a0704a', '#6ad8ff')];
    const SCARED = catSpr('#7ae0b0', '#3a9a78', '#c8fff0', '#ffffff'), BLINK = catSpr('#ffffff', '#c8c8d8', '#ffc0c0', '#ff3b3b');
    const cheese = api.sprite(['......OO', '....OOyO', '..OOyydO', 'OOyyyyyO', 'OyydyyyO', 'OyyyyydO', 'OOOOOOOO'], { O: '#7a4a00', y: '#ffd83a', d: '#c8900a' });
    const D = api.diff;
    let score = 0, lives = D ? D.lives + (D.tier === 2 ? 1 : 0) : 3, level = 1, best = api.best, clock = 0, extraGiven = false;
    // cats: slower and fewer when easy; a touch faster than the mouse when hard
    const catPace = D ? [0.72, 0.9, 1.0][D.tier] + D.step * [0.01, 0.01, 0.008][D.tier] : 1;
    const catCount = D && D.tier === 0 ? (D.step < 5 ? 2 : 3) : 4;
    let dots, dotsLeft, mouse, cats, mode, modeT, modeIdx, fright, frightT, eatChain, state, stT, bonus, eaten, popups;
    const MODES = [7, 20, 7, 20, 5, 9999];

    const wall = (x, y) => { if (y < 0 || y >= ROWS) return true; if (x < 0 || x >= COLS) return y !== TUN; const c = MAP[y][x]; return c === '#' || c === '-' || c === 'X'; };
    function newLevel() {
      info = LEVELS[(level - 1 + off) % LEVELS.length]; MAP = info.rows;
      COLS = MAP[0].length; ROWS = MAP.length; hx = (COLS - 28) / 2; hy = (ROWS - 24) / 2; TUN = 11 + hy;
      dots = MAP.map(r => [...r].map(c => (c === '.' ? 1 : c === 'o' ? 2 : 0)));
      dotsLeft = dots.flat().filter(Boolean).length; eaten = 0;
      resetActors();
    }
    function resetActors() {
      jumped = false;
      mouse = { x: 13.5 + hx, y: 18 + hy, dir: [-1, 0], want: [-1, 0], mouth: 0, speed: 7.2 + level * 0.25 };
      const C = [['#ff9a3c', COLS - 3, -3], ['#9a9ab4', 2, -3], ['#4a4466', COLS - 1, ROWS + 3], ['#f2e0b8', 0, ROWS + 3]];
      cats = C.map(([col, cx, cy], i) => ({ i, col, corner: [cx, cy], x: hx + (i === 0 ? 13.5 : 12 + i * 0.75 + 0.25), y: hy + (i === 0 ? 8 : 11), dir: [-1, 0], st: i === 0 ? 'leaveOut' : 'house', wait: [0, 2, 5, 8][i] / (1 + (level - 1) * 0.3) * (D ? [1.6, 1, 0.3][D.tier] : 1), bob: 0, fr: false })).slice(0, catCount);
      mode = 'scatter'; modeT = MODES[0]; modeIdx = 0; fright = false; frightT = 0;
      state = 'ready'; stT = 2; bonus = null; popups = [];
    }
    newLevel();
    const addScore = (n) => { score += n; if (!extraGiven && score >= 10000) { extraGiven = true; lives++; api.sfx.life(); } };
    const isCenter = (v) => Math.abs(v - Math.round(v)) < 1e-6;
    const open = (x, y, d, ent) => !wall(Math.round(x) + d[0], Math.round(y) + d[1]);

    // advance entity by `step` tiles, calling choose() whenever it sits exactly on a tile centre
    function move(e, step, choose) {
      for (let guard = 0; guard < 3 && step > 1e-9; guard++) {
        if (isCenter(e.x) && isCenter(e.y)) { e.x = Math.round(e.x); e.y = Math.round(e.y); choose(e); if (!e.dir[0] && !e.dir[1]) return; if (!open(e.x, e.y, e.dir)) { e.dir = [0, 0]; return; } }
        const ax = e.dir[0] ? 'x' : 'y', d = e.dir[0] || e.dir[1];
        const cur = e[ax], next = d > 0 ? Math.floor(cur + 1e-9) + 1 : Math.ceil(cur - 1e-9) - 1;
        const dist = Math.abs(next - cur);
        if (step < dist) { e[ax] += d * step; step = 0; } else { e[ax] = next; step -= dist; }
        if (e.x < -1) e.x = COLS; if (e.x > COLS) e.x = -1;
      }
    }
    function chooseMouse(e) {
      if (open(e.x, e.y, e.want)) e.dir = e.want.slice();
      else if (!open(e.x, e.y, e.dir)) e.dir = [0, 0];
    }
    function target(c) {
      const m = [Math.round(mouse.x), Math.round(mouse.y)], md = mouse.dir;
      if (c.st === 'eyes') return [13 + hx, 8 + hy];
      if (mode === 'scatter') return c.corner;
      if (c.i === 0) return m;
      if (c.i === 1) return [m[0] + md[0] * 4, m[1] + md[1] * 4];
      if (c.i === 2) { const a = [m[0] + md[0] * 2, m[1] + md[1] * 2]; return [a[0] * 2 - Math.round(cats[0].x), a[1] * 2 - Math.round(cats[0].y)]; }
      return Math.hypot(m[0] - c.x, m[1] - c.y) > 8 ? m : c.corner;
    }
    // eyes take the shortest way home: steps from every tile to the house door (worked out once per maze)
    let homeMap = null, homeSteps = {};
    function stepsHome(x, y) {
      if (homeMap !== MAP) {
        homeMap = MAP; homeSteps = {}; const hx0 = 13 + hx, hy0 = 8 + hy, list = [[hx0, hy0]]; homeSteps[hx0 + ',' + hy0] = 0;
        for (let i = 0; i < list.length; i++) {
          const [px, py] = list[i];
          for (const d of Object.values(DIRS)) { if (!open(px, py, d)) continue; const nx = (px + d[0] + COLS) % COLS, ny = py + d[1], k = nx + ',' + ny; if (!(k in homeSteps)) { homeSteps[k] = homeSteps[px + ',' + py] + 1; list.push([nx, ny]); } }
        }
      }
      const s = homeSteps[((x + COLS) % COLS) + ',' + y];
      return s === undefined ? 1e6 : s;
    }
    function chooseCat(c) {
      if (c.st === 'eyes') {
        if (stepsHome(c.x, c.y) === 0 && c.x === 13 + hx) { c.dir = [0, 0]; return; } // at the door
        let best = 1e9;
        for (const d of Object.values(DIRS)) if (open(c.x, c.y, d)) { const s = stepsHome(c.x + d[0], c.y + d[1]); if (s < best) { best = s; c.dir = d; } }
        return;
      }
      const opts = Object.values(DIRS).filter(d => !(d[0] === -c.dir[0] && d[1] === -c.dir[1]) && open(c.x, c.y, d));
      if (!opts.length) { c.dir = [-c.dir[0], -c.dir[1]]; return; }
      if (c.fr && c.st === 'active') { c.dir = api.pick(opts); return; }
      const t = target(c); let bestD = 1e9;
      for (const d of opts) { const dd = (c.x + d[0] - t[0]) ** 2 + (c.y + d[1] - t[1]) ** 2; if (dd < bestD) { bestD = dd; c.dir = d; } }
    }
    function toward(c, tx, ty, sp) { // free movement for house scripts; returns true on arrival
      const dx = tx - c.x, dy = ty - c.y, d = Math.hypot(dx, dy);
      if (d <= sp) { c.x = tx; c.y = ty; return true; } c.x += dx / d * sp; c.y += dy / d * sp; return false;
    }

    function updateCats(dt) {
      for (const c of cats) {
        const base = (6.8 + level * 0.3) * catPace;
        if (c.st === 'house') {
          c.bob += dt * 6; c.y = 11 + hy + Math.sin(c.bob) * 0.3; c.wait -= dt;
          if (c.wait <= 0) c.st = 'leaveIn';
        } else if (c.st === 'leaveIn') { if (toward(c, 13.5 + hx, 11 + hy, 4 * dt)) c.st = 'leaveUp'; }
        else if (c.st === 'leaveUp') { if (toward(c, 13.5 + hx, 8 + hy, 4 * dt)) c.st = 'leaveOut'; }
        else if (c.st === 'leaveOut') { if (toward(c, 13 + hx, 8 + hy, 4 * dt)) { c.st = 'active'; c.dir = [-1, 0]; } }
        else if (c.st === 'enter') { if (c.y > 8.01 + hy || toward(c, 13.5 + hx, 8 + hy, 10 * dt)) { if (toward(c, 13.5 + hx, 11 + hy, 10 * dt)) { c.st = 'leaveUp'; c.fr = false; } } }
        else {
          let sp = c.st === 'eyes' ? 15 : c.fr ? 4.2 : base;
          if (c.y === TUN && (c.x < 5 || c.x > COLS - 6) && c.st !== 'eyes') sp = 3.6;
          move(c, sp * dt, chooseCat);
          if (c.st === 'eyes' && Math.abs(c.x - 13 - hx) < 0.1 && Math.abs(c.y - 8 - hy) < 0.1) { c.st = 'enter'; c.x = 13 + hx; c.y = 8 + hy; }
        }
        // collisions
        if ((c.st === 'active' || c.st === 'leaveOut') && Math.abs(c.x - mouse.x) < 0.7 && Math.abs(c.y - mouse.y) < 0.7) {
          if (c.fr) {
            c.st = 'eyes'; c.fr = false; const pts = 200 * Math.pow(2, eatChain++); addScore(pts); popups.push({ x: c.x, y: c.y, s: pts, t: 0 });
            api.sfx.gulp(eatChain); api.fx.hit(c.x * TS + TS / 2, OY + c.y * TS + TS / 2, ['#8bd8ff', '#ffffff'], { noPop: true, big: eatChain >= 4 }); state = 'gulp'; stT = 0.5;
            c.x = Math.round(c.x); c.y = Math.round(c.y);
          } else { state = 'dying'; stT = 1.8; api.sfx.die(); api.vibrate(200); return; }
        }
      }
    }

    return {
      get score() { return score; },
      get theme() { return info.tune; },
      start(n) { off = n - 1; newLevel(); },
      get dbg() { return { mouse, cats, dotsLeft, dots, info, win() { state = 'clear'; stT = 0.05; }, goto(n) { level = n; newLevel(); } }; },
      update(dt) {
        clock += dt;
        for (const p of popups) p.t += dt; popups = popups.filter(p => p.t < 1);
        if (state === 'ready') { stT -= dt; if (stT <= 0) state = 'play'; return; }
        if (state === 'gulp') { stT -= dt; if (stT <= 0) state = 'play'; return; }
        if (state === 'dying') { stT -= dt; if (stT <= 0) { lives--; if (lives <= 0) { api.over(score); return; } resetActors(); } return; }
        if (state === 'clear') { stT -= dt; if (stT <= 0) { if (D) { api.clear(); return; } level++; newLevel(); } return; }
        const I = api.input;
        for (const k of ['up', 'down', 'left', 'right']) if (I.held[k]) mouse.want = DIRS[k].slice();
        if (mouse.want[0] === -mouse.dir[0] && mouse.want[1] === -mouse.dir[1] && (mouse.dir[0] || mouse.dir[1])) mouse.dir = mouse.want.slice();
        if (!mouse.dir[0] && !mouse.dir[1] && isCenter(mouse.x) && isCenter(mouse.y)) chooseMouse(mouse);
        if (!isCenter(mouse.x) && !mouse.dir[0] && !mouse.dir[1]) mouse.dir = [-1, 0];
        move(mouse, mouse.speed * dt, chooseMouse);
        if (mouse.dir[0] || mouse.dir[1]) mouse.mouth += dt * 12;
        if (info.portals) { // step into a blue door, come out of its twin
          const ends = info.portals.flatMap(([ax, ay, bx, by]) => [[ax, ay, bx, by], [bx, by, ax, ay]]);
          const at = ends.find(([ax, ay]) => Math.abs(mouse.x - ax) < 0.35 && Math.abs(mouse.y - ay) < 0.35);
          if (!at) { if (ends.every(([ax, ay]) => Math.abs(mouse.x - ax) + Math.abs(mouse.y - ay) > 0.8)) jumped = false; }
          else if (!jumped) { jumped = true; mouse.x = at[2]; mouse.y = at[3]; api.sfx.warp(); if (!open(at[2], at[3], mouse.dir)) mouse.dir = [0, 0]; }
        }
        // eat
        const tx = Math.round(mouse.x), ty = Math.round(mouse.y);
        if (tx >= 0 && tx < COLS && dots[ty][tx] && Math.abs(mouse.x - tx) < 0.4 && Math.abs(mouse.y - ty) < 0.4) {
          const big = dots[ty][tx] === 2; dots[ty][tx] = 0; dotsLeft--; eaten++;
          if (big) {
            addScore(50); fright = true; frightT = D ? [9, 6, 3 - D.step * 0.15][D.tier] : Math.max(1.5, 7 - level * 0.8); eatChain = 0; api.sfx.power(); api.fx.ring(mouse.x * TS + TS / 2, OY + mouse.y * TS + TS / 2, '#ffd23b', 40);
            for (const c of cats) if (c.st !== 'eyes' && c.st !== 'enter') { c.fr = true; if (c.st === 'active') c.dir = [-c.dir[0], -c.dir[1]]; }
          } else { addScore(10); if (eaten % 2) api.sfx.chomp(eaten % 4 === 1); }
          if (eaten === 70 || eaten === 170) bonus = { t: 9, pts: 100 * Math.min(8, level) + 100 };
          if (dotsLeft <= 0) { state = 'clear'; stT = 2.5; api.sfx.win(); return; }
        }
        if (bonus) { bonus.t -= dt; if (bonus.t <= 0) bonus = null; else if (Math.abs(mouse.x - 13.5 - hx) < 0.8 && Math.abs(mouse.y - 14 - hy) < 0.5) { addScore(bonus.pts); api.sfx.coin(); popups.push({ x: 13.5 + hx, y: 14 + hy, s: bonus.pts, t: 0 }); api.sfx.coin(); bonus = null; } }
        // modes
        if (fright) { const q = Math.floor(frightT * 4); frightT -= dt; if (frightT > 0 && frightT < 1.5 && Math.floor(frightT * 4) !== q) api.sfx.tick(); if (frightT <= 0) { fright = false; cats.forEach(c => { c.fr = false; }); } }
        else { modeT -= dt; if (modeT <= 0) { modeIdx = Math.min(MODES.length - 1, modeIdx + 1); mode = modeIdx % 2 ? 'chase' : 'scatter'; modeT = MODES[modeIdx]; cats.forEach(c => { if (c.st === 'active') c.dir = [-c.dir[0], -c.dir[1]]; }); } }
        updateCats(dt);
      },
      draw(ctx) {
        const [face, lit, shade] = WALLC[info.tune % WALLC.length], flash = state === 'clear' && Math.floor(clock * 6) % 2;
        ctx.fillStyle = '#1a100c'; ctx.fillRect(0, 0, 224, 226);
        // the camera follows the mouse through mazes bigger than the screen
        const camX = Math.round(api.clamp(mouse.x * TS + 4 - VW / 2, 0, COLS * TS - VW)), camY = Math.round(api.clamp(mouse.y * TS + 4 - VH / 2, 0, ROWS * TS - VH));
        ctx.save(); ctx.beginPath(); ctx.rect(0, OY, VW, VH); ctx.clip(); ctx.translate(-camX, -camY);
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
          const c = MAP[y][x], px = x * TS, py = y * TS + OY;
          if (c === 'X') { ctx.fillStyle = '#05030a'; ctx.fillRect(px, py, TS, TS); if ((x * 7 + y * 13) % 29 === 0) { ctx.fillStyle = '#4a4a6a'; ctx.fillRect(px + 3, py + 4, 1, 1); } continue; }
          if (c === '#') { // brickwork
            ctx.fillStyle = flash ? '#fff2c0' : face; ctx.fillRect(px, py, TS, TS);
            ctx.fillStyle = shade; ctx.fillRect(px, py + 3, TS, 1); ctx.fillRect(px, py + 7, TS, 1); ctx.fillRect(px + (x % 2 ? 2 : 6), py, 1, 3); ctx.fillRect(px + (x % 2 ? 6 : 2), py + 4, 1, 3);
            const free = (dx, dy) => { const yy = y + dy, xx = x + dx; return yy >= 0 && yy < ROWS && xx >= 0 && xx < COLS && MAP[yy][xx] !== '#' && MAP[yy][xx] !== 'X'; };
            if (free(0, -1)) { ctx.fillStyle = lit; ctx.fillRect(px, py, TS, 1); }
            if (free(-1, 0)) { ctx.fillStyle = lit; ctx.fillRect(px, py, 1, TS); }
            if (free(1, 0)) { ctx.fillStyle = shade; ctx.fillRect(px + TS - 1, py, 1, TS); }
          } else {
            if ((x + y) % 2) { ctx.fillStyle = '#20140e'; ctx.fillRect(px, py, TS, TS); }
            if (c === '-') { ctx.fillStyle = '#d8a050'; ctx.fillRect(px, py + 3, TS, 2); }
          }
          const d = dots[y][x];
          if (d === 1) { ctx.fillStyle = '#ffd83a'; ctx.fillRect(px + 3, py + 3, 2, 2); ctx.fillStyle = '#c8900a'; ctx.fillRect(px + 4, py + 4, 1, 1); }
          else if (d === 2 && Math.floor(clock * 4) % 2) api.spr(ctx, cheese, px, py);
        }
        for (const [i, [ax, ay, bx, by]] of (info.portals || []).entries()) for (const [x, y] of [[ax, ay], [bx, by]]) {
          const px = x * TS + 4, py = y * TS + OY + 4, f = Math.floor(clock * 8) % 3;
          api.disc(ctx, px, py, 5, i ? '#8a3ae8' : '#2a7aff'); api.disc(ctx, px, py, 2 + f % 2, i ? '#e0b0ff' : '#b0e8ff'); api.disc(ctx, px, py, f === 2 ? 1 : 0, '#ffffff');
        }
        if (bonus) drawCake(ctx, (13.5 + hx) * TS + 4, (14 + hy) * TS + OY + 4);
        for (const c of cats) drawCat(ctx, c);
        drawMouse(ctx);
        if (info.dark) { // only the lantern light; the cats' eyes glow in the dark
          const x = mouse.x * TS + 4, y = mouse.y * TS + OY + 4, g = ctx.createRadialGradient(x, y, 34, x, y, 74);
          g.addColorStop(0, 'rgba(0,0,8,0)'); g.addColorStop(1, 'rgba(0,0,8,0.96)'); ctx.fillStyle = g; ctx.fillRect(camX, camY + OY, VW, VH);
          for (const c of cats) if (Math.hypot(c.x * TS + 4 - x, c.y * TS + OY + 4 - y) > 48) { ctx.fillStyle = c.fr ? '#7ae0b0' : '#d8ff4a'; for (const e of [-3, 2]) ctx.fillRect(Math.round(c.x * TS + 4) + e, Math.round(c.y * TS + OY + 3), 2, 2); }
        }
        for (const p of popups) api.text(ctx, p.s, p.x * TS + 4, p.y * TS + OY - p.t * 8, '#ffffff', 7, 'center');
        ctx.restore();
        // HUD
        ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 224, OY - 1);
        api.text(ctx, 'SCORE ' + api.pad(score), 4, 3, '#fff', 8); api.text(ctx, 'BEST ' + api.pad(Math.max(best, score)), 220, 3, '#ffd23b', 8, 'right');
        const by = OY + VH + 1;
        for (let i = 0; i < lives - 1; i++) api.spr(ctx, mouseF[0], 6 + i * 14, by);
        api.text(ctx, 'LEVEL ' + level, 220, by + 2, '#ff8ab8', 8, 'right');
        if (state === 'ready') { ctx.fillStyle = '#000'; ctx.fillRect(96, 14 * TS + OY - 2, 32, 11); api.text(ctx, 'GO!', 112, 14 * TS + OY, '#ffd23b', 9, 'center'); if (info.note) { ctx.fillStyle = '#000'; ctx.fillRect(16, 6 * TS + OY - 2, 192, 12); api.text(ctx, info.note, 112, 6 * TS + OY, '#8ad8ff', 8, 'center'); } }
      },
    };

    function drawMouseAt(ctx, x, y, dir, frame) {
      const spr = mouseF[frame];
      ctx.save(); ctx.translate(Math.round(x), Math.round(y));
      if (dir[0] < 0) ctx.scale(-1, 1); else if (dir[1]) ctx.rotate(dir[1] > 0 ? Math.PI / 2 : -Math.PI / 2);
      ctx.drawImage(spr, -5, -5); ctx.restore();
    }
    function drawMouse(ctx) {
      const x = mouse.x * TS + 4, y = mouse.y * TS + OY + 4;
      if (state === 'dying') { const k = Math.max(0, stT / 1.8); ctx.save(); ctx.translate(x, y); ctx.rotate(Math.floor(clock * 10) * Math.PI / 2); ctx.scale(k, k); ctx.drawImage(mouseF[0], -5, -5); ctx.restore(); return; }
      const d = mouse.dir[0] || mouse.dir[1] ? mouse.dir : mouse.want;
      api.disc(ctx, x, y, 7, 'rgba(255,255,255,0.22)'); // a soft glow: easy to find at a glance
      drawMouseAt(ctx, x, y, d, Math.sin(mouse.mouth) > 0 ? 1 : 0);
    }
    function drawCat(ctx, c) {
      if (state === 'dying' && stT < 1.2) return;
      const x = Math.round(c.x * TS + 4), y = Math.round(c.y * TS + OY + 4);
      const scared = c.fr && c.st !== 'eyes', blink = scared && frightT < 2 && Math.floor(clock * 6) % 2;
      if (c.st === 'eyes' || c.st === 'enter') { // caught: only the eyes run home
        const d = c.dir;
        for (const ex of [-4, 1]) { ctx.fillStyle = '#d8ff4a'; ctx.fillRect(x + ex, y - 2, 3, 3); ctx.fillStyle = '#101010'; ctx.fillRect(x + ex + 1 + d[0], y - 1 + d[1], 1, 1); }
        return;
      }
      const set = scared ? (blink ? BLINK : SCARED) : CATS[c.i];
      api.spr(ctx, set[Math.floor(clock * 8 + c.i) % 2], x - 5, y - 6);
    }
    function drawCake(ctx, x, y) {
      ctx.fillStyle = '#ffe0b0'; ctx.fillRect(x - 4, y - 1, 8, 4); ctx.fillStyle = '#ff6bb0'; ctx.fillRect(x - 4, y - 3, 8, 2); ctx.fillStyle = '#ff3b3b'; ctx.fillRect(x - 1, y - 5, 2, 2);
    }
  },
});
