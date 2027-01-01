(function () {
  'use strict';
  /* ================= palette ================= */
  const C = {
    dark: '#4c2b3b', terra1: '#96434a', terra2: '#c26a50', terra3: '#df9268', terra4: '#f4c193',
    leaf1: '#1f434d', leaf2: '#2f6a5b', leaf3: '#518f5e', leaf4: '#86b46c', leaf5: '#c3d88f',
    plum: '#5b2c62', rose1: '#a23c7a', rose2: '#d66299', rose3: '#f097b6', rose4: '#fdd3da',
    lav1: '#7768b8', lav2: '#a595dc', lav3: '#d2c7f2',
    ochre: '#d68a3a', butter: '#f3c552', cream: '#fcebad',
    glass1: '#93c0b6', glass2: '#b4d7c9', glass3: '#d1e9dc', glass4: '#eaf6ec',
    wood1: '#7c5449', wood2: '#a97b5a', wood3: '#d3a679',
    paper: '#fffaf0', poppy: '#e6563f', gold: '#f8d998',
  };
  const L = {
    D: C.dark, 1: C.terra1, 2: C.terra2, 3: C.terra3, 4: C.terra4,
    a: C.leaf1, b: C.leaf2, c: C.leaf3, d: C.leaf4, e: C.leaf5,
    p: C.plum, q: C.rose1, r: C.rose2, s: C.rose3, t: C.rose4,
    u: C.lav1, v: C.lav2, w: C.lav3, x: C.ochre, y: C.butter, z: C.cream,
    5: C.glass1, 6: C.glass2, 7: C.glass3, 8: C.glass4, f: C.wood1, g: C.wood2, h: C.wood3,
    W: C.paper, o: C.poppy, G: C.gold,
    M: C.wood1, N: C.wood2, K: C.dark, // soil: base, crumb light, crumb dark (swapped for dry / wet)
  };
  const DRY = { M: C.wood3, N: C.terra4, K: C.wood1 };
  const WET = { M: C.dark, N: C.wood1, K: C.dark };

  /* ================= grid helpers: parts are hand-drawn character grids, placed by hand ================= */
  function grid(art) {
    const r = art.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    const w = Math.max.apply(null, r.map(function (s) { return s.length; }));
    return r.map(function (s) { return s + '.'.repeat(w - s.length); });
  }
  const DARKER = { e: 'd', d: 'c', c: 'b', b: 'a', t: 's', s: 'r', r: 'q', q: 'p' };
  /** items: [part, x, y, flags]; f = mirror, k = one ramp step darker. ['stem', [[x,y]..], width] draws a stem. */
  function compose(w, h, items) {
    const o = []; for (let y = 0; y < h; y++) o.push(new Array(w).fill('.'));
    const put = function (x, y, ch) { if (x >= 0 && y >= 0 && x < w && y < h) o[y][x] = ch; };
    items.forEach(function (it) {
      if (it[0] === 'stem') {
        const P = it[1], sw = it[2] || 2;
        for (let i = 0; i < P.length - 1; i++) {
          const n = Math.max(Math.abs(P[i + 1][0] - P[i][0]), Math.abs(P[i + 1][1] - P[i][1])) || 1;
          for (let k = 0; k <= n; k++) {
            const x = Math.round(P[i][0] + (P[i + 1][0] - P[i][0]) * k / n), y = Math.round(P[i][1] + (P[i + 1][1] - P[i][1]) * k / n);
            const c = it[3] || 'db';
            put(x, y, c[0]); if (sw > 1) put(x + 1, y, c[1]); if (sw > 2) put(x + 2, y, c[2] || c[1]);
          }
        }
        return;
      }
      const g = it[0], fl = it[3] || '';
      g.forEach(function (row, y) {
        for (let x = 0; x < row.length; x++) {
          let ch = row[fl.indexOf('f') >= 0 ? row.length - 1 - x : x];
          if (ch === '.') continue;
          if (fl.indexOf('k') >= 0 && DARKER[ch]) ch = DARKER[ch];
          put(it[1] + x, it[2] + y, ch);
        }
      });
    });
    const out = o.map(function (r) { return r.join(''); });
    out.src = { w: w, h: h, items: items }; // kept so a frame can redraw the plant with one part moved
    return out;
  }
  const spr = function (g, over) { return PX.sprite(g.join('\n'), over ? Object.assign({}, L, over) : L); };
  /** Shift whole rows: bands = [[lastRow, dx], ...] from the top. The pixel way to sway. */
  function bend(g, bands) {
    const pad = 3;
    return g.map(function (row, y) {
      let dx = 0; for (let i = 0; i < bands.length; i++) if (y <= bands[i][0]) { dx = bands[i][1]; break; }
      return '.'.repeat(pad + dx) + row + '.'.repeat(pad - dx);
    });
  }

  /* ================= pots ================= */
  const POT = grid(`
    ...KMMMMMMMMMMMK...
    ..KMNNMMMMMMKMMMK..
    .3444333333333221D.
    .3443333333332221D.
    .3433333333322211D.
    ..1111111111111DD..
    ..344333333222211..
    ..34433333322221D..
    ..34433333322221D..
    ...3433333222211...
    ...344333322221D...
    ...344333322221D...
    ....34333322211....
    ....34333222211....
    ....2333222211D....
    .....11111DDDD.....
  `);
  /* ================= peony ================= */
  const PNA = grid(`
    ......ttts.......
    ...tttWttsss.....
    ..tWttsttssssrr..
    .tttsstrsstrsssr.
    .ttsttrrsttrrssr.
    tttstrssttsrsrsrq
    ttsstsrttsrrssrrq
    tttssrstrrstrsrrq
    .ttssrsssttrrsrq.
    .tttssrrrrrrssrq.
    ..tttsssssssssrq.
    ..sttttssssrrrq..
    ...sssssssrrqq...
    .....rrrrrqq.....
    .......cb........
  `);
  const PNB = grid(`
    ....tts.....
    ..ttWtsss...
    .tttstssrsr.
    .ttstrsrssr.
    ttstrststrrq
    ttssrsrrsrrq
    .ttssssssrq.
    .sttttssrrq.
    ..sssrrrqq..
    ....rrqq....
    .....cb.....
  `);
  const PNC = grid(`
    ..tts..
    .ttssr.
    ttssrrq
    tssrrrq
    essrrqb
    .edrcb.
    ..db...
  `);
  const PNL = grid(`
    ........e......
    ..e....edd.....
    .edd...eddc..c.
    ..eddc.eddc.ccb
    ...eddceddcccb.
    eee.eddddcccb..
    .eddddddcccbbbb
    ..cdddcdccbbbb.
    ....ccccbbb....
    ......cbb......
  `);
  const PNM = grid(`
    ......ee.
    ....eedd.
    ..eedddc.
    .edddddc.
    eddeddcb.
    .eddddcb.
    ..cdcccb.
    ....ccbbb
    ......cbb
  `);
  const PNL_S = grid(`
    ......ed.......
    ....eeddcc.....
    ..eedddddccc...
    .edddccdcccbb..
    eddc.edcc.ccbb.
    edc..eddc..ccb.
    dc...edcb...ccb
    dc...ddcb....cb
    .b....cb.....b.
    ......b........
  `);
  const PNM_S = grid(`
    .....dcbb
    ...eddccb
    ..edddcb.
    .edddccb.
    .eddccb..
    eddccb...
    edccb....
    .dcb.....
    .cb......
  `);
  const PEONY_BLOOM = compose(37, 46, [
    ['stem', [[17, 42], [13, 26], [10, 14]], 1], ['stem', [[18, 42], [22, 28], [26, 18]], 1, 'c'], ['stem', [[18, 42], [18, 5]], 1],
    [PNM, 2, 24], [PNM, 27, 26, 'fk'], [PNC, 16, 0], [PNB, 21, 11, 'k'], [PNA, 3, 6], [PNL, 2, 29], [PNL, 19, 29, 'fk'], [PNL, 11, 32],
  ]);

  const PEONY_FLOURISH = compose(45, 58, [
    ['stem', [[21, 54], [17, 34], [11, 16]], 1], ['stem', [[22, 54], [26, 32], [31, 14]], 2, 'cb'], ['stem', [[21, 54], [20, 36], [21, 6]], 1], ['stem', [[23, 54], [32, 44], [38, 34]], 1, 'c'], ['stem', [[20, 54], [11, 44], [5, 34]], 1, 'c'],
    [PNM, 2, 36], [PNM, 34, 35, 'fk'], [PNM, 9, 30], [PNM, 27, 28, 'fk'], [PNC, 18, 1], [PNC, 1, 28],
    [PNB, 32, 26, 'k'],
    [PNA, 23, 6], [PNA, 2, 9], [PNA, 13, 23], [PNL, 5, 40], [PNL, 23, 40, 'fk'], [PNL, 14, 44],
  ]);
  const PEONY_BUD = compose(29, 32, [
    ['stem', [[13, 28], [8, 10]], 1], ['stem', [[14, 28], [15, 5]], 1], ['stem', [[14, 28], [21, 13]], 1, 'c'],
    [PNC, 5, 5], [PNC, 12, 0], [PNC, 18, 8, 'k'], [PNL, 0, 17], [PNL, 14, 17, 'fk'], [PNL, 7, 19],
  ]);
  const PEONY_SMALL = compose(25, 32, [
    ['stem', [[12, 28], [9, 12]], 1], ['stem', [[13, 28], [17, 9]], 1, 'c'], [PNC, 14, 3], [PNB, 3, 5], [PNL, 0, 18], [PNL, 10, 18, 'fk'], [PNL, 5, 19],
  ]);
  /* the small one, before and after: buds alone, then a second flower and one more to come */
  const PEONY_SBUD = compose(25, 28, [
    ['stem', [[12, 24], [8, 11]], 1], ['stem', [[13, 24], [17, 14]], 1, 'c'], [PNC, 5, 6], [PNC, 14, 9, 'k'], [PNL, 0, 14], [PNL, 10, 14, 'fk'], [PNL, 5, 15],
  ]);
  const PEONY_SBEST = compose(29, 36, [
    ['stem', [[14, 32], [8, 16]], 1], ['stem', [[15, 32], [21, 14]], 1, 'c'], ['stem', [[14, 32], [14, 6]], 1], [PNM, 1, 18], [PNM, 19, 18, 'fk'],
    [PNC, 11, 0], [PNB, 16, 8, 'k'], [PNB, 2, 9], [PNL, 1, 22], [PNL, 13, 22, 'fk'], [PNL, 7, 23],
  ]);
  const SPROUT = grid(`
    ..ee.......cc..
    .eddd....ccdcc.
    .edddc..cddccb.
    ..eddcc.cdccb..
    ...cddcdcdcb...
    .....cddcb.....
    ......db.......
    ......db.......
    ......db.......
    ......cb.......
  `);
  const SPROUT2 = grid(`
    .....e.....
    ....edc....
    ....edcb...
    .ee.edcb...
    eddcedb.cc.
    .cddcdbcdcb
    ...ccdccb..
    .....db....
    .....db....
    .....cb....
  `);
  const MOUND = grid(`
    ....NNM....
    ..NNMMMMK..
    .NMMMKMMMK.
  `);
  const MARKER = grid(`
    WWWW6
    WrrW6
    WWWW6
    WccW6
    .WW6.
    ..h..
    ..g..
    ..g..
  `);

  /* ================= oxeye daisy ================= */
  const DH = grid(`
    ....WW.....
    .WW.WWwWW..
    .WWwWWwWWw.
    ..WWWWWWw..
    WWWyzyyxWWW
    WWWzyyyxWWw
    ..wyyyyxw..
    .WWwxxxWWw.
    WWWwWWwWWWw
    .ww.WWw.ww.
    ....WWw....
  `);
  const DT = grid(`
    ...WW.WW...
    .WWwWWwWWw.
    WWWwyyxwWWW
    .wwyzyyxww.
    WWWwxxxwWWw
    .wWWwWWwWw.
    ...ww.ww...
  `);
  const DB = grid(`
    .WwW.
    WWwWw
    WWwww
    cdccb
    .ccb.
  `);
  const DLEAF = grid(`
    .ee..........cc..
    eddd..ee....cccb.
    .cddd.edd..cccb..
    ..cddcdddc.ccb...
    .ee.cdcddcccb.cc.
    edddccdcdcccbcccb
    .ccddccdccbbbccb.
    ....ccbccbbbb....
    ......cbbb.......
  `);
  const DAISY_BLOOM = compose(33, 40, [
    ['stem', [[15, 36], [14, 26], [8, 13]], 1], ['stem', [[16, 36], [17, 22], [19, 6]], 1], ['stem', [[17, 36], [21, 26], [26, 17]], 1, 'c'], ['stem', [[15, 36], [10, 28], [6, 25]], 1, 'c'],
    [DLEAF, 8, 31], [DB, 4, 21], [DH, 2, 6], [DT, 21, 14], [DH, 14, 0], [grid(`ed.\n.cc`), 16, 24], [grid(`.ed\ncc.`), 12, 27],
  ]);
  const DAISY_FLOURISH = compose(41, 48, [
    ['stem', [[19, 44], [16, 30], [9, 15]], 1], ['stem', [[20, 44], [21, 22], [21, 6]], 1], ['stem', [[21, 44], [27, 28], [32, 13]], 1, 'c'],
    ['stem', [[19, 44], [11, 34], [6, 28]], 1, 'c'], ['stem', [[21, 44], [29, 34], [35, 27]], 1, 'c'], ['stem', [[20, 44], [20, 26]], 1],
    [DLEAF, 6, 38], [DLEAF, 17, 38, 'fk'], [DLEAF, 12, 37],
    [DT, 1, 26], [DT, 30, 24, 'f'], [DH, 4, 9], [DH, 27, 8], [DH, 15, 19], [DH, 16, 0], [DB, 12, 1], ['stem', [[14, 6], [18, 24]], 1, 'c'],
  ]);
  const DAISY_SMALL = compose(25, 28, [
    ['stem', [[12, 24], [8, 12]], 1], ['stem', [[13, 24], [17, 9]], 1, 'c'], [DLEAF, 4, 18], [DH, 2, 5], [DT, 12, 2], [DB, 17, 12],
  ]);
  const DAISY_SBEST = compose(31, 32, [
    ['stem', [[14, 28], [8, 14]], 1], ['stem', [[15, 28], [15, 6]], 1], ['stem', [[16, 28], [22, 14]], 1, 'c'], ['stem', [[14, 28], [5, 22]], 1, 'c'],
    [DLEAF, 3, 22], [DLEAF, 11, 22, 'fk'], [DB, 3, 18], [DT, 19, 9, 'f'], [DH, 2, 8], [DH, 10, 0],
  ]);
  const DAISY_BUD = compose(25, 24, [
    ['stem', [[11, 20], [8, 9]], 1], ['stem', [[12, 20], [14, 5]], 1], ['stem', [[13, 20], [18, 12]], 1, 'c'],
    [DLEAF, 4, 15], [DB, 6, 5], [DB, 12, 1], [grid(`.dc.\nedcb\n.cb.`), 17, 9],
  ]);

  /* ================= poppy ================= */
  const PH = grid(`
    ....33oo..ooo....
    ...3oooooooooo...
    ..3ooooooooooo1..
    .33oooooooooo1oo.
    3oo1oooooooo1oooo
    3ooo1oo1DDD11ooo1
    3oooo1DyDyD1oooo1
    oooo1pDDyDDpooo1.
    .ooo1DyDyDyD1o11.
    .1oo33pDDDp33o1..
    ..1333oooooo331..
    ..33oooooooooo1..
    ...ooooo1oooo1...
    ....1oo11o111....
  `);
  const PC = grid(`
    ..33o...ooo....
    .3ooo3.3oooo...
    3oooo33oooooo1.
    3oooo3ooooo1oo1
    3oooo3ooooo1oo1
    .ooo13ooooo1o1.
    .1oo13oooo11o1.
    ..1o11ooo11o1..
    ...1111o1111...
    ......cb.......
  `);
  const PB = grid(`
    ..cdc.
    .c..b.
    cdb..b
    edcb.b
    edcb..
    dccb..
    ocb1..
    .o1...
  `);
  const PLEAF = grid(`
    ..e...........c....
    .eed.e......c.cb...
    e.ddedd....cccb..c.
    .eddcdd.d.ccbb.ccb.
    ddcddcc.dcccbccbb..
    ..ddccddccccccbb.c.
    .dd.ccddccbccbbccb.
    ....cccdccbcbbbb...
    .......ccbcbb......
    .........bb........
  `);
  const POPPY_BLOOM = compose(35, 48, [
    ['stem', [[17, 44], [16, 28], [13, 12]], 1], ['stem', [[18, 44], [22, 32], [27, 22]], 1, 'c'], ['stem', [[16, 44], [10, 36], [8, 26]], 1, 'c'],
    [PLEAF, 7, 36], [PB, 3, 22], [PC, 20, 13], [PH, 5, 0],
  ]);
  const POPPY_FLOURISH = compose(45, 58, [
    ['stem', [[21, 54], [19, 32], [15, 13]], 1], ['stem', [[22, 54], [26, 34], [34, 17]], 1, 'c'], ['stem', [[21, 54], [12, 42], [7, 33]], 1, 'c'], ['stem', [[23, 54], [33, 46], [38, 36]], 1, 'c'], ['stem', [[22, 54], [24, 42], [23, 36]], 1],
    [PLEAF, 3, 45], [PLEAF, 22, 45, 'k'], [PLEAF, 12, 46],
    [PC, 0, 24], [PB, 33, 32], [PC, 16, 27], [PH, 26, 6], [PH, 7, 0],
  ]);
  const POPPY_BUD = compose(25, 30, [
    ['stem', [[12, 26], [12, 14], [14, 3]], 1], ['stem', [[11, 26], [7, 18], [7, 13]], 1, 'c'], [PLEAF, 3, 18], [PB, 9, 0], [PB, 2, 10],
  ]);
  const POPPY_SMALL = compose(27, 32, [
    ['stem', [[13, 28], [12, 12]], 1], ['stem', [[14, 28], [20, 16]], 1, 'c'], [PLEAF, 4, 20], [PH, 3, 0], [PB, 16, 13],
  ]);

  const POPPY_SBEST = compose(35, 36, [
    ['stem', [[15, 32], [12, 13]], 1], ['stem', [[16, 32], [25, 19]], 1, 'c'], ['stem', [[15, 32], [6, 24]], 1, 'c'], [PLEAF, 2, 24], [PLEAF, 12, 24, 'k'], [PB, 1, 19], [PC, 18, 10], [PH, 4, 0],
  ]);

  /* ================= lavender ================= */
  const LS1 = grid(`
    ..w..
    .wvu.
    .vvu.
    ..u..
    .wvu.
    wvvuu
    .vuu.
    ..u..
    .wvu.
    wvvuu
    .vuup
    ..b..
    ..c..
    .wvu.
    ..u..
  `);
  const LS2 = grid(`
    .w..
    .vu.
    wvu.
    .u..
    wvvu
    vvuu
    .u..
    wvvu
    vvuu
    .up.
    .c..
  `);
  const LS3 = grid(`
    .v.
    vvu
    .u.
    vvu
    vuu
    .u.
    vuu
    .p.
  `);
  const LMOUND = grid(`
    .d...d..e..d...c..c..
    ..d..d..d..d..c..c...
    d..d.ed.ed.dc.c.c..c.
    .d.dd.d.dd.c.cc.c.c..
    ..dd.dedcdcdccbcb.c..
    d..dddcdcdcccbcbcb..c
    .dd.dcddcccbccbcbb.c.
    ..ddcdcdcbcccbbcbbc..
    ...dccdccbcbcbbbbb...
    ....ccbccbbbbbbbb....
    .....cbbbbbaabb......
  `);
  const LAV_BLOOM = compose(35, 42, [
    ['stem', [[16, 34], [4, 15]], 1, 'c'], ['stem', [[17, 34], [31, 17]], 1, 'c'], ['stem', [[17, 34], [26, 12]], 1, 'c'], ['stem', [[16, 34], [9, 13]], 1], ['stem', [[17, 34], [20, 9]], 1], ['stem', [[16, 34], [14, 10]], 1],
    [LS3, 30, 13], [LS3, 3, 11, ''], [LS2, 24, 6], [LS2, 7, 6], [LS1, 12, 1], [LS1, 19, 0], [LS3, 23, 17], [LMOUND, 7, 28],
  ]);
  const LAV_FLOURISH = compose(45, 48, [
    ['stem', [[21, 42], [4, 20]], 1, 'c'], ['stem', [[23, 42], [41, 21]], 1, 'c'], ['stem', [[23, 42], [36, 14]], 1, 'c'], ['stem', [[21, 42], [9, 15]], 1], ['stem', [[23, 42], [30, 10]], 1], ['stem', [[22, 42], [24, 9]], 1], ['stem', [[21, 42], [17, 9]], 1], ['stem', [[21, 42], [13, 18]], 1],
    [LS3, 40, 16], [LS2, 3, 13], [LS2, 34, 8], [LS1, 7, 6], [LS1, 29, 3], [LS1, 15, 1], [LS1, 22, 0], [LS2, 12, 17], [LS2, 26, 16], [LS3, 33, 21], [LS3, 20, 19],
    [LMOUND, 4, 34], [LMOUND, 20, 34, 'k'], [LMOUND, 12, 34],
  ]);
  const LAV_BUD = compose(25, 26, [
    ['stem', [[12, 20], [6, 6]], 1], ['stem', [[12, 20], [12, 4]], 1], ['stem', [[13, 20], [18, 7]], 1, 'c'],
    [grid(`.d.\ndvc\ndcb\n.c.\ndvc\n.b.`), 5, 2], [grid(`.d.\ndvc\ndcb\n.c.\ndvc\n.b.`), 11, 0], [grid(`.d.\ndvc\ndcb\n.b.`), 17, 4], [LMOUND, 2, 14],
  ]);

  const LAV_SMALL = compose(27, 30, [
    ['stem', [[13, 24], [4, 10]], 1], ['stem', [[13, 24], [9, 8]], 1], ['stem', [[13, 24], [15, 8]], 1], ['stem', [[14, 24], [21, 9]], 1, 'c'],
    [LS3, 3, 6], [LS2, 7, 1], [LS2, 14, 0], [LS3, 20, 4], [LMOUND, 3, 18],
  ]);

  const LAV_SBEST = compose(33, 34, [
    ['stem', [[16, 28], [3, 13]], 1, 'c'], ['stem', [[16, 28], [8, 10]], 1], ['stem', [[16, 28], [13, 8]], 1], ['stem', [[16, 28], [18, 8]], 1], ['stem', [[17, 28], [23, 9]], 1, 'c'], ['stem', [[17, 28], [28, 13]], 1, 'c'],
    [LS3, 2, 9], [LS2, 6, 3], [LS1, 11, 0], [LS1, 17, 1], [LS2, 22, 4], [LS3, 27, 9], [LMOUND, 1, 22], [LMOUND, 11, 22, 'k'],
  ]);

  /* ================= morning glory: the climber and trailer ================= */
  const GF = grid(`
    ...wvvvv...
    .wvvvwvvvu.
    .vvvvwvvvvu
    wvvvwWwvvuu
    vwwwWzWwwwu
    vvvvwWwvvvu
    .vvvwvwvvu.
    .uvwvvvwuu.
    ..uuvvvuu..
    ....uuu....
  `);
  const GS = grid(`
    ..wvvvu.
    wvvwvvvu
    vvwWzWvu
    uvvWWvuu
    .uuwwuu.
    ...wu...
    ...cb...
  `);
  const GB = grid(`
    .w.
    wvu
    vwu
    .vu
    .cb
  `);
  const HL = grid(`
    .ee..dd.
    eddeddcc
    eddedccc
    edddeccb
    .dddeccb
    .cddccb.
    ..cdcb..
    ...cb...
  `);
  const HM = grid(`
    .e.d.
    eddcc
    edcdb
    .dcb.
    ..b..
  `);
  const GLORY_BLOOM = compose(33, 50, [
    ['stem', [[16, 1], [7, 46]], 1, 'g'], ['stem', [[17, 1], [25, 46]], 1, 'f'], ['stem', [[16, 0], [16, 46]], 1, 'h'],
    ['stem', [[12, 24], [21, 21]], 1, 'g'], ['stem', [[9, 37], [23, 35]], 1, 'g'],
    ['stem', [[14, 46], [9, 38], [18, 34], [24, 30], [14, 24], [12, 19], [19, 14], [15, 8], [17, 3]], 1, 'b'],
    [HL, 18, 36, 'fk'], [HL, 5, 38], [HL, 20, 24, 'k'], [HL, 5, 20], [HM, 19, 11, 'k'], [HM, 11, 7], [HL, 13, 40], [HM, 16, 2, 'k'],
    [GF, 11, 27], [GF, 13, 13], [GS, 4, 31], [GS, 21, 18], [GB, 13, 3], [GB, 24, 33],
  ]);

  const GLORY_BEST = compose(33, 50, GLORY_BLOOM.src.items.slice(0, -3).concat([[GF, 2, 30], [GF, 19, 17], [GF, 9, 2], [GS, 22, 32], [GB, 25, 8]]));
  const GLORY_BUD = compose(33, 44, [
    ['stem', [[16, 1], [8, 40]], 1, 'g'], ['stem', [[17, 1], [24, 40]], 1, 'f'], ['stem', [[16, 0], [16, 40]], 1, 'h'],
    ['stem', [[12, 20], [21, 18]], 1, 'g'], ['stem', [[14, 40], [10, 32], [18, 28], [21, 24], [17, 20]], 1, 'b'],
    [HL, 17, 30, 'fk'], [HL, 6, 32], [HM, 17, 21, 'k'], [HM, 11, 24], [GB, 18, 15],
  ]);
  /* trailing forms, hung from hooks and shelf edges */
  const BASKET = grid(`
    ...........g...........
    ...........g...........
    ..........g.f..........
    .........g...f.........
    ........g.....f........
    .......g.......f.......
    ......g.........f......
    .....g...........f.....
    ....g.............f....
    ..de.edd.dedcdccbcc.b..
    .hhhhhhhhhggggggggggff.
    ..ghhghhghhghggfggfgf..
    ..hgghgghgghggfggfggf..
    ...hhghhghhghggfggff...
    ....ggfggfggfggffgf....
    ......gggggffffff......
  `);
  const TRAIL1 = compose(29, 18, [
    [HL, 3, 1], [HM, 11, 0], [HL, 17, 1, 'fk'], [HM, 10, 5], [HM, 1, 8], [HM, 22, 8, 'k'],
  ]);
  const TRAIL2 = compose(33, 34, [
    ['stem', [[6, 6], [4, 26]], 1, 'c'], ['stem', [[27, 6], [28, 20]], 1, 'b'],
    [HM, 2, 23], [HM, 4, 17], [HL, 0, 9], [HM, 25, 18, 'k'], [HL, 24, 9, 'fk'], [HL, 13, 5], [HL, 4, 1], [HL, 20, 1, 'fk'], [HM, 13, 0],
    [GF, 7, 3], [GS, 19, 7], [GB, 6, 26],
  ]);
  const TRAIL3 = compose(39, 50, [
    ['stem', [[7, 6], [5, 24], [7, 42]], 1, 'c'], ['stem', [[31, 6], [33, 22], [31, 34]], 1, 'b'], ['stem', [[20, 8], [19, 26]], 1, 'c'],
    [HM, 5, 41], [HM, 3, 34], [HL, 3, 25], [HM, 1, 19], [HM, 29, 33, 'k'], [HL, 28, 24, 'fk'], [HM, 32, 18, 'k'], [HM, 17, 24], [HL, 15, 14],
    [HL, 0, 8], [HL, 29, 8, 'fk'], [HL, 5, 1], [HL, 25, 1, 'fk'], [HL, 15, 1], [HM, 12, 0], [HM, 22, 0, 'k'],
    [GF, 2, 3], [GF, 27, 3], [GS, 1, 15], [GF, 27, 14], [GS, 5, 29], [GB, 29, 37], [GB, 18, 28], [GB, 8, 45],
  ]);

  /* ================= small things ================= */
  const POTS = grid(`
    ..KMMMMMMMK..
    .KMNMMMKMMMK.
    3443333332221
    344333333221D
    .11111111DDD.
    .344333322211
    .344333322211
    ..3433332211.
    ..3443332211.
    ...34333221..
    ...333322211.
    ....1111DDD..
  `).map(function (r) { return r.slice(0, 13); });
  const PACKET = grid(`
    hWWWWWWWh
    WWWWWWWW6
    WWWooWWW6
    WWooooWW6
    WWWooWWW6
    WWWWcWWW6
    WWWcWWWW6
    WzzzzzzW6
    WWWWWWWW6
    666666666
  `);
  const SACK = grid(`
    ...hzhhzhhzhhzh...
    ..zzzzzzzzzzzzhh..
    ..zzzhzzzzzhzzhg..
    ...hhhhhhhhhhgg...
    ..zzzzzzzzzzzhhg..
    .zzzzzzzzzzzzzhhg.
    .zzzzzzccezzzzhhg.
    zzzzzzccddezzzhhgg
    zzzzzzbcddezzzhhgg
    zzzzzzbccdzzzzhhgg
    zzzzzzzbczzzzzhhgg
    zzzzzzzbzzzzzzhhgg
    zzzzzzzbzzzzzhhhgg
    zzzzzzzzzzzzzhhhgg
    .zzzzzzzzzzzhhhgg.
    .hzzzzzzzzzhhhhgg.
    ..hhhhhhhhhhhggg..
  `);
  const CRATE = grid(`
    .hf....................hf.
    .hfhhhhhhhhhhhhhhhhhhhhhf.
    .hfggggggggggggggggggggff.
    .hfDDDDDDDDDDDDDDDDDDDDhf.
    .hfhhhhhhhhhhhhhhhhhhhhhf.
    .hfggggggggggggggggggggff.
    .hfDDDDDDDDDDDDDDDDDDDDhf.
    .hfhhhhhhhhhhhhhhhhhhhhhf.
    .hfgggggggggggggggggggghf.
    .ffDDDDDDDDDDDDDDDDDDDDff.
  `);
  const CAN = grid(`
    ...............xyyyyx.........
    .............xy......xx.......
    zy..........xy.........x......
    yzx.........x...........x.....
    .yyx.......zzyyyyyyyxx...x....
    ..xyx......1xxxxxxxx11...x....
    ...xyx.....zzyyyyyyxx1...x....
    ....xyx....zWzyyyyyxx1...x....
    .....xyx...zWzyyyyyxx1...x....
    ......xyx.xzWzyyyyyxx1...x....
    .......xyxyzzzyyyyyxx1..x.....
    ........xyxzzzyyyyyxx1.x......
    .........x.zzzyyyyyxx1x.......
    ...........zzzyyyyyxx1........
    ...........zzyyyyyxxx1........
    ...........xyyyyyxxx11........
    ............1111111D..........
  `);
  /* the two tilted poses are their own drawings, not a turned copy */
  const CAN1 = grid(`
    ...............................
    ...................yyyyy.......
    .................xx.....xx.....
    ................x.........x....
    ...............x...........x...
    ..............x.......y1....x..
    ..............x....yyxxx....x..
    ..............x.zzzxxxxx1....x.
    ..zy..........zzxxxyyyxx1....x.
    .zzyy.........xxzyyyyyxx1....x.
    .xyxxyy.......zzzyyyyyyxx1...x.
    .....xxyy......zWzyyyyyxx1..x..
    .......xxyy....zWzyyyyyxx1..x..
    .........xxyy..zzWyyyyyyxx1x...
    ...........xxyy.zWzyyyyyxx1....
    .............xxyzzzyyyyyxx1....
    ...............xzzzyyyyyyxx1...
    .................zzzyyyxx1.....
    .................zzzxx1........
    .................111...........
    ...............................
    ...............................
    ...............................
    ...............................
  `);
  const CAN2 = grid(`
    ...............................
    ..................yyyyy........
    ................xx.....xx......
    ...............x.........x.....
    ..............x.....y1....x....
    ..............x...yyxx1....x...
    .............x...zzxxx1....x...
    .............x.zzzxyyxx1....x..
    .............xzzxxyyyxx1....x..
    ............zzzxyyyyyyxx1...x..
    ............zxxyyyyyyyyxx1..x..
    .............zzWyyyyyyyxx1.x...
    .............zzzWyyyyyyyxx1x...
    ..............zzWyyyyyyyyxx1...
    ...........yyyyzzWyyyyyyyxx1...
    .zy....yyyyxxxxzzzyyyyyyxx1....
    .zzyyyyxxxx.....zzzyyyxx1......
    .yxxxxx..........zzzyxx1.......
    .xx..............zzzxx1........
    ..................111..........
    ...............................
    ...............................
    ...............................
    ...............................
  `);
  const CANS = [compose(38, 33, [[CAN, 4, 6]]), compose(38, 33, [[CAN1, 0, 3]]), compose(38, 33, [[CAN2, 0, 3]])];
  const TUFT = grid(`
    ...d......c..
    .d..d..c..c..
    .dd.d.dc.c..c
    e.d.dddc.c.c.
    .d.dddcccbcb.
    .ddcddccbbb..
    ..dcdccbcbb..
  `);
  /* ================= frame sets: rest, two sway steps, slack, dip, stretch ================= */
  function cut(g, row, n) { return n > 0 ? g.slice(0, row).concat(g.slice(row + n)) : g.slice(0, row).concat([g[row]], g.slice(row)); }
  function frames(g, slackG) {
    const h = g.length, a = Math.round(h * 0.34), b = Math.round(h * 0.16), m = Math.round(h * 0.62);
    const sl = slackG || cut(g, m, 1);
    const set = {};
    const both = function (name, gr, over) { set[name] = spr(gr, over); };
    both('rest', bend(g, [])); both('s1', bend(g, [[a, 1]])); both('s2', bend(g, [[b, 2], [a, 1]]));
    both('slack', bend(sl, [[Math.round(b * 0.8), -2], [a, -1]]));
    both('dip', bend(cut(sl, m - 3, 1), [[b, -2], [a, -1]]));
    both('up', bend(cut(g, m, -1), []));
    return set;
  }

  const PLANTED = frames(compose(17, 10, [[MOUND, 3, 7], [MARKER, 11, 1]]));
  const SP1 = frames(SPROUT), SP2 = frames(SPROUT2);
  const SEED_S = frames(compose(11, 6, [[grid('.NNMM.\nNMMMMK'), 2, 4], [MARKER.slice(0, 7), 6, 0]]));
  const SET = {
    peony: [PLANTED, SP1, frames(PEONY_BUD), frames(PEONY_BLOOM), frames(PEONY_FLOURISH)],
    poppy: [PLANTED, SP2, frames(POPPY_BUD), frames(POPPY_BLOOM), frames(POPPY_FLOURISH)],
    daisy: [PLANTED, SP1, frames(DAISY_BUD), frames(DAISY_BLOOM), frames(DAISY_FLOURISH)],
    lav: [PLANTED, SP2, frames(LAV_BUD), frames(LAV_BLOOM), frames(LAV_FLOURISH)],
    glory: [PLANTED, SP1, frames(GLORY_BUD), frames(GLORY_BLOOM), frames(GLORY_BEST)],
    sdaisy: [SEED_S, SP1, frames(DAISY_BUD), frames(DAISY_SMALL), frames(DAISY_SBEST)],
    spoppy: [SEED_S, SP2, frames(POPPY_BUD), frames(POPPY_SMALL), frames(POPPY_SBEST)],
    slav: [SEED_S, SP2, frames(LAV_BUD), frames(LAV_SMALL), frames(LAV_SBEST)],
  };
  SET.speony = [SEED_S, SP1, frames(PEONY_SBUD), frames(PEONY_SMALL), frames(PEONY_SBEST)];
  /* ================= a plant that has gone without =================
   * Missed days add up to a thirst (state.py), and a day of study takes QUENCH of it away again, from the first answer on. One
   * missed day shows nothing but a grey sky. Then plants wilt, from the far end of the watering order, and in the end they
   * wither: brown and sunk. They are never gone: the same plant gets up again, and the last one standing only wilts. */
  const QUENCH = 3, AILING = { from: 1, most: 10 };
  const thirstLeft = function (thirst, watered) { return Math.max(0, (thirst || 0) - QUENCH * (watered > 0 ? watered : 0)); };
  /** How many of n plants are poorly: { ill: wilted or worse, dead: withered }. */
  function ailing(n, thirst) {
    const x = Math.max(0, Math.min(1, (thirst - AILING.from) / (AILING.most - AILING.from)));
    return { ill: Math.min(n, x > 0 ? Math.max(thirst >= 2 ? 1 : 0, Math.round(n * Math.min(1, x * 1.8))) : 0), dead: Math.min(Math.max(0, n - 1), Math.round(n * Math.max(0, (x - 0.25) / 0.75))) };
  }
  /** 0 well, 1 wilted, 2 withered: the plant at place `ord` of n in the watering order. */
  function healthOf(ord, n, thirst) { if (!(thirst > AILING.from)) return 0; const a = ailing(n, thirst), k = n - 1 - ord; return k < a.dead ? 2 : k < a.ill ? 1 : 0; }
  const fadeMap = function (text) { const m = new Map(); text.split(' ').forEach(function (p) { const q = p.split('>'); m.set(PX.u32(C[q[0]]), PX.u32(C[q[1]])); }); return m; };
  const AILS = [null,
    fadeMap('leaf5>butter leaf4>ochre leaf3>leaf4 leaf2>leaf3 leaf1>leaf2 rose4>lav3 rose3>rose2 rose2>rose1 lav3>lav2 lav2>lav1 lav1>plum poppy>terra2 butter>ochre paper>cream cream>terra4'),
    fadeMap('leaf5>wood3 leaf4>wood3 leaf3>wood2 leaf2>wood1 leaf1>wood1 rose4>terra3 rose3>terra2 rose2>terra1 rose1>terra1 plum>dark lav3>wood3 lav2>wood2 lav1>wood1 poppy>terra1 butter>wood2 ochre>wood2 paper>terra4 cream>wood3 gold>wood3')];
  const ailed = [null, new WeakMap(), new WeakMap()];
  /** A sprite in poor health. sink: a withered one that stands loses a few rows of stem, and its head comes down. */
  function ail(sp, k, sink) {
    if (!k || !sp) return sp;
    let o = ailed[k].get(sp); if (o) return o;
    const m = AILS[k]; let data = sp.data.map(function (v) { const c = m.get(v); return c === undefined ? v : c; });
    if (k === 2 && sink && sp.h > 14) {
      const out = new data.constructor(data.length), gone = [0.5, 0.62, 0.74, 0.86].map(function (p) { return Math.round(sp.h * p); }); let to = sp.h - 1;
      for (let y = sp.h - 1; y >= 0; y--) { if (gone.indexOf(y) >= 0) continue; out.set(data.subarray(y * sp.w, (y + 1) * sp.w), to * sp.w); to--; }
      data = out;
    }
    o = { w: sp.w, h: sp.h, data: data }; ailed[k].set(sp, o); return o;
  }
  const SPARK = [grid('...\n.W.\n...'), grid('.W.\nWyW\n.W.'), grid('..W..\n.....\nW.y.W\n.....\n..W..'), grid('W...W\n.....\n.....\n.....\nW...W')].map(function (x) { return spr(x); });
  /* ---- thirsty poses for the bench row: heads nod and drop, leaves splay over the rim ---- */
  const DLEAF_S = grid(`
    ...ee......cc....
    ..eddd...cccb....
    .eddcddccdccccb..
    eddcc.cddccb.cccb
    ddc..cdccbb...ccb
    dc....cbbb.....cb
    c......bb.......b
  `);
  const PLEAF_S = grid(`
    .......e...c.......
    ....ed.d..cb.cc....
    ..eeddddcccbccbb...
    .eddcddcdccbccbbb..
    eddc.ccddccbb.ccbb.
    dd.cddcccbcb.bb.cb.
    d..dc..ccbb...cb.bb
    ..dd....bb.....b..b
  `);
  const LMOUND_S = grid(`
    .........d...c...........
    ....d..d.d.d.c..c..c.....
    ..dd.dd.ed.dc.cc.cc.cc...
    .d..dd.dedcdcdccbcbb..c..
    d.dd.ddcddcccbccbcb.cc.c.
    d.d.ddcdcdcbcccbbcbb.c..c
    ..d.ddccdccbcbcbbbb.c.c..
    .d...dccbccbbbbbbb...c...
    .......cbbbbbaabb........
  `);
  const SPROUT_S = grid(`
    ...............
    ....dd...cc....
    ..eddddcdccc...
    .eddcccdcbccb..
    eddc..dcb..ccb.
    edc...db....cb.
    .c....db....b..
    ......db.......
    ......cb.......
  `);
  const DAISY_S = compose(33, 40, [
    ['stem', [[15, 36], [13, 26], [9, 18], [7, 17]], 1], ['stem', [[16, 36], [17, 20], [20, 9]], 1], ['stem', [[17, 36], [22, 26], [27, 20]], 1, 'c'], ['stem', [[15, 36], [10, 30], [5, 29]], 1, 'c'],
    [DLEAF_S, 8, 33], [DB, 2, 25], [DT, 1, 13], [DT, 22, 18], [DH, 15, 4],
  ]);
  const LAV_S = compose(35, 42, [
    ['stem', [[16, 34], [8, 24], [2, 20]], 1, 'c'], ['stem', [[17, 34], [27, 25], [33, 22]], 1, 'c'], ['stem', [[17, 34], [28, 17]], 1, 'c'], ['stem', [[16, 34], [7, 17]], 1], ['stem', [[17, 34], [21, 13]], 1], ['stem', [[16, 34], [13, 14]], 1],
    [LS3, 32, 18], [LS3, 1, 16], [LS2, 27, 10], [LS2, 5, 10], [LS1, 11, 4], [LS1, 20, 3], [LS3, 24, 20], [LMOUND_S, 5, 30],
  ]);
  const POPPY_S = compose(45, 58, [
    ['stem', [[21, 54], [19, 34], [14, 17]], 1], ['stem', [[22, 54], [26, 36], [35, 20]], 1, 'c'], ['stem', [[21, 54], [12, 44], [7, 37]], 1, 'c'], ['stem', [[23, 54], [33, 48], [38, 40]], 1, 'c'], ['stem', [[22, 54], [24, 44], [22, 39]], 1],
    [PLEAF_S, 1, 48], [PLEAF_S, 24, 48, 'k'], [PLEAF_S, 12, 49],
    [PC, 0, 28], [PB, 33, 36], [PC, 15, 30], [PH, 27, 10], [PH, 5, 4],
  ]);
  /** Give a plant its own thirsty drawing. dip = the slack pose 1px lower; half = the way back up. */
  function thirsty(set, restG, slackG, lean) {
    const h = slackG.length, hold = lean || [];
    set.slack = spr(bend(slackG, hold)); set.dip = spr(bend(cut(slackG, Math.round(h * 0.66), 1), hold)); set.half = spr(bend(cut(restG, Math.round(h * 0.6), 1), []));
  }
  thirsty(SET.daisy[1], SPROUT, SPROUT_S);
  thirsty(SET.daisy[3], DAISY_BLOOM, DAISY_S); thirsty(SET.lav[3], LAV_BLOOM, LAV_S); thirsty(SET.poppy[4], POPPY_FLOURISH, POPPY_S);
  const PEONIES = [[SET.peony[2], PEONY_BUD], [SET.peony[3], PEONY_BLOOM], [SET.speony[2], PEONY_SBUD], [SET.speony[3], PEONY_SMALL], [SET.speony[4], PEONY_SBEST], [SET.peony[4], PEONY_FLOURISH]];
  PEONIES.forEach(function (q) { thirsty(q[0], q[1], limp(q[1], [[PNL, PNL_S, 1], [PNM, PNM_S, 1]], 2)); });
  const TRAILS = [null, frames(TRAIL1), frames(TRAIL2), frames(TRAIL3)];
  const GLAZE = {
    teal: { 1: C.leaf1, 2: C.leaf2, 3: C.glass1, 4: C.glass4 },
    lilac: { 1: C.plum, 2: C.lav1, 3: C.lav2, 4: C.lav3 },
    cream: { 1: C.wood2, 2: C.wood3, 3: C.cream, 4: C.paper },
  };
  function potSet(g) {
    const o = {};
    [['clay', {}], ['teal', GLAZE.teal], ['lilac', GLAZE.lilac], ['cream', GLAZE.cream]].forEach(function (k) {
      o[k[0]] = { moist: spr(g, k[1]), dry: spr(g, Object.assign({}, k[1], DRY)), wet: spr(g, Object.assign({}, k[1], WET)) };
    });
    return o;
  }
  const POTB = potSet(POT), POTSM = potSet(POTS);
  const S = { packet: spr(PACKET), packet2: spr(PACKET, { o: C.lav2 }), sack: spr(SACK), crate: spr(CRATE), can: CANS.map(function (c) { return spr(c); }), tuft: spr(bend(TUFT, [])), tuft1: spr(bend(TUFT, [[2, 1]])) };

  /* ================= second-round species: each part is drawn once and placed by hand ================= */
  /** Swap characters in a grid: a second flower colour from the same drawing. */
  function recol(g, m) { return g.map(function (r) { return r.replace(/./g, function (c) { return m[c] || c; }); }); }
  /** Redraw a composed plant with a few of its parts moved or replaced: {index: [dx, dy, otherGrid?]}. */
  function tweak(G, ch) {
    const s = G.src;
    return compose(s.w, s.h, s.items.map(function (it, k) {
      const c = ch[k]; if (!c || it[0] === 'stem') return c && it[0] === 'stem' ? ['stem', it[1].map(function (p, i) { return i === it[1].length - 1 ? [p[0] + c[0], p[1] + c[1]] : p; }), it[2], it[3]] : it;
      return [c[2] || it[0], it[1] + c[0], it[2] + c[1], it[3]];
    }));
  }

  /* ---- fuchsia: hangs from arching branches, skirt under four swept sepals ---- */
  const FUA = grid(`
    ....b....
    ....q....
    ...srq...
    ...srq...
    ..tsrrq..
    .tssrrrq.
    tss.vu.rq
    ts.wvuu.q
    t..wvuu..
    ..wvvuup.
    ..vvuuup.
    ...pupp..
    ...r.q...
    ...r.q...
    ...t.....
  `);
  const FUB = grid(`
    .....b..
    .....q..
    ....sr..
    ...tsrq.
    ..tssrq.
    .tssrrrq
    ts.vu.rq
    s.wvuu.q
    ..wvuu..
    .wvvuup.
    .vvuuup.
    ..pupp..
    ..r.q...
    .t..r...
  `);
  const FUS = grid(`
    ...b..
    ...q..
    ..srq.
    ..srq.
    .tsrrq
    ts.vuq
    s.wvup
    ..vuup
    ...pp.
    ..r.q.
  `);
  const FUD = grid(`
    .b.
    .q.
    srq
    ssq
    srq
    srq
    tsq
    .r.
  `);
  const FLA = grid(`
    ..ee...
    .eddd..
    eeddccb
    edddccb
    .dccbb.
    ..cbb..
  `);
  const FLB = grid(`
    .dd..
    edcc.
    edccb
    .dcbb
    ..cb.
    ...b.
  `);
  const FLC = grid(`
    ..ed
    .edc
    eddc
    edcb
    dccb
    .cb.
    .b..
  `);
  const FLIMP = grid(`
    .dd.
    edcb
    edcb
    edcb
    dccb
    .cb.
    .cb.
    ..b.
  `);
  const FUCH_SPROUT = compose(47, 50, [
    ['stem', [[22, 13], [19, 7]], 1], ['stem', [[24, 13], [28, 8]], 1, 'c'],
    [FLB, 16, 3], [FLB, 26, 4, 'f'], [FLA, 20, 5], [FLB, 13, 9], [FLB, 29, 9, 'fk'],
  ]);
  const FUCH_BUD = compose(47, 50, [
    ['stem', [[22, 13], [15, 8], [9, 11], [6, 17]], 1, 'r'], ['stem', [[24, 13], [32, 8], [38, 12], [40, 18]], 1, 'q'], ['stem', [[23, 13], [22, 4]], 1, 'c'],
    [FUD, 5, 18], [FUD, 39, 19], [FUD, 13, 17], [FUD, 30, 18],
    [FLB, 12, 11], [FLB, 29, 11, 'fk'], [FLC, 5, 9], [FLC, 38, 10, 'fk'], [FLA, 9, 5], [FLA, 30, 5, 'fk'], [FLA, 14, 8], [FLA, 24, 8, 'k'], [FLB, 20, 0], [FLA, 19, 4], [FLB, 25, 3, 'f'],
  ]);
  const FUCH_BLOOM = compose(47, 50, [
    ['stem', [[22, 14], [14, 6], [6, 9], [4, 17]], 1, 'r'], ['stem', [[24, 14], [33, 6], [41, 10], [42, 18]], 1, 'q'], ['stem', [[22, 14], [15, 11], [13, 21]], 1, 'c'], ['stem', [[25, 14], [31, 12], [33, 22]], 1, 'b'], ['stem', [[23, 14], [22, 3]], 1, 'c'], ['stem', [[23, 12], [23, 19]], 1, 'c'],
    [FUA, 0, 17], [FUB, 37, 18], [FUA, 9, 23, ''], [FUA, 29, 24], [FUS, 20, 18], [FUD, 7, 12], [FUD, 36, 13],
    [FLB, 10, 14], [FLB, 31, 15, 'fk'], [FLC, 2, 9], [FLC, 40, 10, 'fk'], [FLA, 5, 5], [FLA, 35, 5, 'fk'], [FLA, 14, 10], [FLA, 26, 11, 'k'], [FLB, 21, 13], [FLA, 11, 3], [FLA, 28, 3, 'f'], [FLB, 17, 0], [FLB, 24, 0, 'f'], [FLA, 19, 5], [FLA, 23, 7, 'k'],
  ]);
  const FUCH_FLOURISH = compose(47, 50, [
    ['stem', [[22, 14], [14, 5], [5, 9], [3, 17]], 1, 'r'], ['stem', [[24, 14], [33, 5], [42, 9], [43, 18]], 1, 'q'], ['stem', [[22, 14], [13, 11], [9, 20], [9, 31]], 1, 'c'], ['stem', [[25, 14], [32, 12], [36, 21], [36, 32]], 1, 'b'], ['stem', [[23, 14], [22, 3]], 1, 'c'], ['stem', [[23, 12], [22, 25]], 1, 'c'],
    [FUA, 5, 32], [FUB, 32, 33], [FUA, 0, 16], [FUA, 38, 17], [FUA, 13, 20], [FUB, 26, 20], [FUS, 20, 27], [FUD, 3, 26], [FUD, 41, 30], [FUD, 21, 18],
    [FLB, 6, 20], [FLB, 34, 22, 'fk'], [FLC, 8, 26], [FLC, 36, 27, 'fk'],
    [FLB, 11, 14], [FLB, 31, 15, 'fk'], [FLC, 1, 9], [FLC, 41, 10, 'fk'], [FLA, 4, 5], [FLA, 36, 5, 'fk'], [FLA, 14, 10], [FLA, 26, 11, 'k'], [FLB, 21, 13], [FLA, 10, 2], [FLA, 29, 2, 'f'], [FLB, 16, 0], [FLB, 25, 0, 'f'], [FLA, 19, 4], [FLA, 23, 7, 'k'],
  ]);

  /* ---- viola: low, flat faces looking out over the rim ---- */
  const VF = grid(`
    .uv..vu.
    uvvuuvvp
    uvvuuvup
    zyzppyyx
    zzypyyyx
    .zyyyyx.
    ..yyyx..
  `);
  const VT = grid(`
    .uvu..
    uvvup.
    uvuzyx
    puzpyx
    .zyyyx
    ..yyx.
  `);
  const VB = grid(`
    ..c.
    .cb.
    uvc.
    vup.
    .p..
  `);
  const VPALE = { u: 'v', v: 'w', p: 'u', z: 'W', y: 'W', x: 'w', o: 'y' };
  const VF2 = recol(VF, VPALE), VT2 = recol(VT, VPALE), VB2 = recol(VB, VPALE);
  const VLA = grid(`
    ..dd...cc..
    .eddcddcccb
    eddcedcbccb
    .dcceddcbb.
    ..cbdccbb..
    ....cbb....
  `);
  const VLB = grid(`
    ...ee....
    .deddcc..
    edccdccb.
    .cbcccbbb
    ...bbb...
  `);
  const VLIMP = grid(`
    ...dd.cc...
    ..ddcdccb..
    .eddccccbb.
    eddcb.bccbb
    edc.....bcb
    dc.......bb
    c.........b
  `);
  const VIO_SPROUT = compose(15, 12, [[VLB, 3, 6]]);
  const VIO_BUD = compose(17, 14, [['stem', [[7, 11], [5, 5]], 1, 'c'], ['stem', [[9, 11], [11, 4]], 1, 'c'], [VLA, 3, 7], [VB, 3, 2], [VB, 10, 1, 'f']]);
  const VIO_BLOOM = compose(19, 19, [
    ['stem', [[8, 16], [4, 8]], 1, 'c'], ['stem', [[10, 16], [14, 8]], 1, 'c'], ['stem', [[9, 16], [9, 5]], 1],
    [VLA, 4, 12], [VB, 15, 9, 'f'], [VT, 11, 4, 'f'], [VF, 1, 5], [VF, 6, 0],
  ]);
  const VIO_FLOURISH = compose(23, 22, [
    ['stem', [[10, 19], [4, 9]], 1, 'c'], ['stem', [[12, 19], [18, 9]], 1, 'c'], ['stem', [[11, 19], [11, 4]], 1],
    [VLA, 1, 14], [VLA, 11, 14, 'fk'], [VLA, 6, 15], [VB, 1, 3], [VT, 0, 10], [VT, 16, 11, 'f'], [VF, 13, 3], [VF, 2, 3], [VF, 8, 9], [VT, 8, 0],
  ]);

  const ROPES = grid(`
    h.............f
    .h...........f.
    .hg.........gf.
    .h.g.......g.f.
    ..h.g.....g.f..
    ..h..g...g..f..
    ...h..g.g..f...
    ...h...g...f...
    ....h.g.g.f....
    ....hg...gf....
    .....h...f.....
    .....hg.gf.....
    ......hgf......
    ......hgf......
    .....hhgff.....
    .....h.g.f.....
    .....h.g.f.....
    .....h.g.f.....
    ......hg.......
  `);
  const ZINC = grid(`
    ..KMMMMMMKMMMMMNNMMMMMMMMKMMMMMMMMNMMMMMKMMMMMMMMK..
    88888888888888877777777777777777777666666666666555a
    87777777777777777777777766666666666666666666555555a
    .aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.
    .8877777777777776666666666666666666666655555555555a.
    .8777777777777776666666666666666666666655555555555a.
    .8777777777777766666666666666666666666655555555555a.
    .8777777777777776666666666666666666666655555555555a.
    ..877777777777666666666666666666666666555555555555a..
    ..877777777766666666666666666666666655555555555555a..
    ..555555555555555555555555555555555555555aaaaaaaaa..
  `).map(function (r) { return r.slice(0, 51); });
  /* each container: its sprite in three soils, how deep the plant sits, and anything drawn over the plant */
  const soils = function (g, m) { return { moist: spr(g, m), dry: spr(g, Object.assign({}, m, DRY)), wet: spr(g, Object.assign({}, m, WET)) }; };
  const ROPEPOT = GLAZE.cream;
  const CONT = {
    wicker: { hang: 1, body: spr(BASKET.slice(10)), turn: spr(BASKET.slice(10).map(function (r, y) { return y < 1 ? r : r.replace(/^(\.*)(.)(.*)(.)(\.*)$/, '$1$4$2$3$5'); })), half: 10, line: 'rope' },
    rope: { hang: 1, body: spr(POTS, ROPEPOT), dry: spr(POTS, Object.assign({}, ROPEPOT, DRY)), wet: spr(POTS, Object.assign({}, ROPEPOT, WET)), over: spr(ROPES), half: 7, line: 'rope', pot: 1 },
    zinc: { spr: soils(ZINC), dx: 0, seat: 3, wide: 51 },
  };

  /* ---- the trough planting: one low drift, two colours of viola ---- */
  const TRO_SPROUT = compose(55, 12, [[VLB, 3, 6], [VLB, 15, 7], [VLB, 27, 6, 'f'], [VLB, 40, 7]]);
  const TRO_BUD = compose(55, 14, [[VLA, 2, 8], [VLA, 13, 8, 'f'], [VLA, 26, 8], [VLA, 39, 8, 'fk'], [VLB, 21, 8], [VLB, 35, 9], [VB, 5, 3], [VB, 17, 2, 'f'], [VB2, 30, 3], [VB, 41, 2], [VB2, 46, 4, 'f']]);
  const TRO_BLOOM = compose(55, 20, [
    ['stem', [[8, 18], [7, 8]], 1], ['stem', [[20, 18], [22, 6]], 1, 'c'], ['stem', [[34, 18], [33, 8]], 1], ['stem', [[45, 18], [46, 7]], 1, 'c'],
    [VLA, 1, 14], [VLA, 11, 14, 'f'], [VLA, 22, 14], [VLA, 33, 14, 'k'], [VLA, 43, 14, 'fk'], [VLB, 19, 15], [VLB, 7, 15],
    [VF, 3, 4], [VT, 12, 9, 'f'], [VF2, 18, 1], [VB, 27, 8], [VT2, 24, 9], [VF, 30, 4], [VT, 38, 10], [VF2, 43, 3], [VB, 51, 10, 'f'], [VB, 0, 11],
  ]);
  const TRO_FLOURISH = compose(55, 24, [
    ['stem', [[8, 22], [7, 9]], 1], ['stem', [[20, 22], [22, 6]], 1, 'c'], ['stem', [[34, 22], [33, 8]], 1], ['stem', [[45, 22], [46, 7]], 1, 'c'], ['stem', [[14, 22], [14, 6]], 1], ['stem', [[39, 22], [40, 4]], 1],
    [VLA, 0, 18], [VLA, 10, 18, 'f'], [VLA, 21, 18], [VLA, 32, 18, 'k'], [VLA, 44, 18, 'fk'], [VLB, 18, 19], [VLB, 7, 19], [VLB, 29, 19], [VLB, 40, 19],
    [VT, 11, 2], [VF, 2, 6], [VF2, 18, 2], [VT, 28, 4, 'f'], [VF, 36, 0], [VF2, 43, 5], [VT, 50, 11, 'f'], [VT2, 0, 13], [VF, 10, 10], [VT, 20, 11, 'f'], [VF2, 27, 11], [VF, 36, 9], [VT2, 46, 13], [VB, 25, 0], [VB, 50, 5, 'f'],
  ]);

  /* ================= thirsty poses and idle frames for everything ================= */
  /** Hang a plant's own parts lower: leaves swap for their limp drawing, flowers and stem ends drop. */
  function limp(G, swaps, drop) {
    const s = G.src;
    return compose(s.w, s.h, s.items.map(function (it) {
      if (it[0] === 'stem') return ['stem', it[1].map(function (p, i) { return i ? [p[0], p[1] + Math.min(drop, i * drop)] : p; }), it[2], it[3]];
      for (let i = 0; i < swaps.length; i++) if (swaps[i][0] === it[0]) return [swaps[i][1], it[1], it[2] + (swaps[i][2] || 0), it[3]];
      return [it[0], it[1], it[2] + drop, it[3]];
    }));
  }
  /** Idle frames: steps = [[{part: [dx, dy, grid?]}, ticks], ...] redrawn from the plant's own parts. */
  function idle(set, G, steps) {
    set.idle = steps.map(function (st, n) { const k = 'i' + n; set[k] = spr(bend(tweak(G, st[0]), [])); return [k, st[1]]; });
    set.idleLen = set.idle.reduce(function (a, b) { return a + b[1]; }, 0);
    return set;
  }
  /** One part after another makes the same small move, the next starting before the last has finished. */
  function chain(parts, move, ticks) {
    const out = [];
    for (let i = 0; i <= parts.length; i++) { const c = {}; if (i < parts.length) c[parts[i]] = move; if (i > 0) c[parts[i - 1]] = move; out.push([c, ticks]); }
    return out;
  }
  const low = function (g, from, dx) { return g.map(function (r, y) { return y < from ? '.' + r + '.' : dx < 0 ? r + '..' : '..' + r; }); }; // lower rows lag 1px behind the top
  const NOD = [0, 1]; // a heavy flower dips 1px
  // peony: the flowers nod one after another, from the top down
  idle(SET.peony[4], PEONY_FLOURISH, chain([9, 12, 13, 11, 14], NOD, 3));
  idle(SET.peony[3], PEONY_BLOOM, chain([5, 7, 6], NOD, 3));
  idle(SET.speony[3], PEONY_SMALL, chain([2, 3], NOD, 3)); idle(SET.speony[4], PEONY_SBEST, chain([5, 7, 6], NOD, 3));
  // daisies: a head bobs down, the next answers
  idle(SET.daisy[3], DAISY_BLOOM, [[{ 8: [0, 1] }, 3], [{ 6: [0, 1] }, 3], [{ 6: [0, 1], 7: [0, 1] }, 3], [{ 7: [0, 1] }, 3]]);
  idle(SET.daisy[4], DAISY_FLOURISH, [[{ 14: [0, 1] }, 3], [{ 11: [0, 1] }, 3], [{ 11: [0, 1], 12: [0, 1] }, 3], [{ 12: [0, 1], 10: [0, 1] }, 3], [{ 10: [0, 1] }, 3]]);
  idle(SET.sdaisy[3], DAISY_SMALL, [[{ 3: [0, 1] }, 4], [{ 4: [0, 1] }, 4], [{ 5: [0, 1] }, 3]]);
  idle(SET.sdaisy[4], DAISY_SBEST, [[{ 9: [0, 1] }, 4], [{ 8: [0, 1] }, 4], [{ 7: [0, 1] }, 3]]);
  // lavender: spikes flick sideways one at a time, left to right
  const FL = [1, 0];
  idle(SET.lav[3], LAV_BLOOM, chain([7, 9, 10, 11, 8, 6], FL, 2));
  idle(SET.lav[4], LAV_FLOURISH, chain([9, 11, 13, 14, 12, 10, 8], FL, 2));
  idle(SET.slav[3], LAV_SMALL, chain([4, 5, 6, 7], FL, 2)); idle(SET.slav[4], LAV_SBEST, chain([6, 7, 8, 9, 10, 11], FL, 2));
  // poppies: the petal rim lifts and drops while the centre stays put
  const PHF = PH.map(function (r, y) { return y < 3 ? r.slice(1) + '.' : y > 11 ? '.' + r.slice(0, -1) : r; });
  const PHG = PH.map(function (r, y) { return y < 4 ? '.' + r.slice(0, -1) : r; });
  const PCF = PC.map(function (r, y) { return y < 3 ? '.' + r.slice(0, -1) : r; });
  const flut = function (a, b) { const A = {}, B = {}; A[a] = [0, 0, PHF]; B[a] = [0, 0, PHG]; const D = {}; D[b] = [0, 0, PCF]; const E = {}; E[a] = [0, 0, PHF]; E[b] = [0, 0, PCF]; return [[A, 2], [B, 2], [E, 2], [B, 2], [D, 2]]; };
  const partsOf = function (G, g) { const r = []; G.src.items.forEach(function (it, k) { if (it[0] === g) r.push(k); }); return r; };
  idle(SET.poppy[3], POPPY_BLOOM, flut(partsOf(POPPY_BLOOM, PH)[0], partsOf(POPPY_BLOOM, PC)[0]));
  idle(SET.poppy[4], POPPY_FLOURISH, flut(partsOf(POPPY_FLOURISH, PH)[1], partsOf(POPPY_FLOURISH, PC)[1]).concat(flut(partsOf(POPPY_FLOURISH, PH)[0], partsOf(POPPY_FLOURISH, PC)[0])));
  idle(SET.spoppy[3], POPPY_SMALL, flut(partsOf(POPPY_SMALL, PH)[0], partsOf(POPPY_SMALL, PB)[0]).slice(0, 2).concat([[{}, 2]], flut(partsOf(POPPY_SMALL, PH)[0], 99).slice(0, 2)));
  idle(SET.spoppy[4], POPPY_SBEST, flut(partsOf(POPPY_SBEST, PH)[0], partsOf(POPPY_SBEST, PC)[0]));
  // morning glory on its canes: leaves tremble up the vine
  idle(SET.glory[3], GLORY_BLOOM, chain([7, 6, 9, 8, 10, 11], [0, 1], 2)); idle(SET.glory[4], GLORY_BEST, chain([7, 6, 9, 8, 10, 11], [0, 1], 2));

  const set5 = function (a) { return a.map(function (g) { return frames(g); }); };
  /* fuchsia, and the white one for the wicker basket */
  const FWHITE = { t: 'W', s: 'W', r: 't', q: 's', u: 'r', v: 's', p: 'q' };
  const tint = function (G, parts, m) { return compose(G.src.w, G.src.h, G.src.items.map(function (it) { return parts.indexOf(it[0]) >= 0 ? [recol(it[0], m), it[1], it[2], it[3]] : it; })); };
  const FPARTS = [FUA, FUB, FUS, FUD];
  const FUCHS = [compose(17, 9, [[MOUND, 3, 6], [MARKER, 10, 0]]), FUCH_SPROUT, FUCH_BUD, FUCH_BLOOM, FUCH_FLOURISH];
  const bells = function (G) { // skirts swing under their stalks, one flower at a time
    const st = [];
    G.src.items.forEach(function (it, k) { if (it[0] === FUA || it[0] === FUB || it[0] === FUS) st.push([k, it[0]]); });
    const steps = [];
    st.forEach(function (q) { const a = {}, b = {}; a[q[0]] = [-1, 0, low(q[1], 5, -1)]; b[q[0]] = [-1, 0, low(q[1], 5, 1)]; steps.push([a, 2], [b, 2]); });
    return steps;
  };
  SET.fuchsia = set5(FUCHS); SET.fuchsiaw = set5(FUCHS.map(function (G) { return tint(G, FPARTS, FWHITE); }));
  [2, 3, 4].forEach(function (n) {
    const LS = [[FLA, FLIMP, 1], [FLB, FLIMP, 1], [FLC, FLIMP, 1]], G = FUCHS[n], Lm = limp(G, LS, 2);
    thirsty(SET.fuchsia[n], G, Lm); thirsty(SET.fuchsiaw[n], tint(G, FPARTS, FWHITE), tint(Lm, FPARTS, FWHITE));
    if (n > 2) { idle(SET.fuchsia[n], G, bells(G)); const w = bells(G).map(function (s) { const o = {}; for (const k in s[0]) o[k] = [s[0][k][0], s[0][k][1], recol(s[0][k][2], FWHITE)]; return [o, s[1]]; }); idle(SET.fuchsiaw[n], tint(G, FPARTS, FWHITE), w); }
  });
  /* violas, single and in the trough: faces nod */
  const VLS = [[VLA, VLIMP, 0], [VLB, VLIMP, -1]];
  const faces = function (G) { const r = []; G.src.items.forEach(function (it, k) { if ([VF, VT, VF2, VT2].indexOf(it[0]) >= 0) r.push(k); }); return r; };
  const VIOS = [compose(11, 6, [[grid('.NNMM.\nNMMMMK'), 2, 4], [MARKER.slice(0, 7), 6, 0]]), VIO_SPROUT, VIO_BUD, VIO_BLOOM, VIO_FLOURISH];
  const TROS = [compose(55, 8, [[MOUND, 1, 5], [MOUND, 14, 5], [MOUND, 27, 5], [MOUND, 40, 5], [MARKER.slice(0, 7), 24, 1]]), TRO_SPROUT, TRO_BUD, TRO_BLOOM, TRO_FLOURISH];
  SET.vio = set5(VIOS); SET.trough = set5(TROS);
  [1, 2, 3, 4].forEach(function (n) {
    thirsty(SET.vio[n], VIOS[n], limp(VIOS[n], VLS, 2)); thirsty(SET.trough[n], TROS[n], limp(TROS[n], VLS, 2));
    if (n > 2) { idle(SET.vio[n], VIOS[n], chain(faces(VIOS[n]), [0, 1], 3)); idle(SET.trough[n], TROS[n], chain(faces(TROS[n]).filter(function (k, i) { return i % 2 === 0; }), [0, 1], 3)); }
  });
  const PEND = [[1, 0, 0], [1, 1, 0], [0, 1, 1], [-1, 0, 1], [-1, -1, 0], [0, -1, -1], [0, 0, -1]];
  thirsty(TRAILS[1], TRAIL1, limp(TRAIL1, [], 2)); thirsty(TRAILS[2], TRAIL2, limp(TRAIL2, [[HL, HL, 2], [GF, GB, 5], [GS, GB, 4]], 2)); thirsty(TRAILS[3], TRAIL3, limp(TRAIL3, [[HL, HL, 2], [GF, GB, 5], [GS, GB, 4]], 2));


  /* ---- small planted baskets, about 24px tall, for the deck-screen strip. Hang each from its top row, centred ---- */
  const MOSS_S = grid(`
    hggggggggggggff
    .cdcbdccbcbbab.
    .bcfdcbfcbfbaa.
    ..cbfcfbcfbba..
    ..bcbfcbfbbaa..
    ...bbcfbbbaa...
    .....baaaa.....
  `);
  const WICK_S = grid(`
    33333333332222
    .322322322321.
    .232232232211.
    ..3223223211..
    ...22222111...
  `);
  const FUCH_MINI = compose(25, 24, [[MOSS_S, 5, 5], [FLC, 3, 3], [FLC, 17, 3, 'f'], [FLB, 8, 0], [FLB, 13, 1, 'f'], [FLC, 10, 4],
    ['stem', [[4, 6], [2, 11]], 1], ['stem', [[20, 6], [22, 11]], 1, 'b'], [FUS, 0, 10], [FUS, 20, 11, 'f'], [FUS, 6, 13], [FUS, 14, 14], [FUD, 11, 11]]);
  const TRAIL_MINI = compose(21, 26, [[WICK_S, 3, 5], ['stem', [[4, 5], [2, 12], [3, 22]], 1], ['stem', [[16, 5], [18, 17]], 1, 'b'],
    [HM, 3, 1], [HM, 12, 1, 'f'], [HM, 7, 2], [GS, 7, 0], [HM, 0, 8], [HM, 15, 8, 'f'], [HM, 1, 15], [GB, 16, 16], [GB, 2, 21]]);
  const MINI = { fuchsia: spr(FUCH_MINI), fuchsiaw: spr(tint(FUCH_MINI, FPARTS, FWHITE)), trail: spr(TRAIL_MINI) };


  /* ================= the glasshouse, baked once per light ================= */
  const GOLDEN = {}; GOLDEN[C.glass4] = C.cream; GOLDEN[C.glass3] = C.gold; GOLDEN[C.glass2] = C.terra4; GOLDEN[C.glass1] = C.wood3;
  const ROSY = {}; ROSY[C.glass4] = C.rose4; ROSY[C.glass3] = C.lav3; ROSY[C.glass2] = C.glass3; // early morning: a pink sky, the far garden still lavender, mist close by
  const MIDLIGHT = {}; MIDLIGHT[C.glass3] = C.terra4; MIDLIGHT[C.glass2] = C.terra3; MIDLIGHT[C.glass1] = C.wood3; // late afternoon: peach, never the cream and gold of caught up
  const RAIN = {}; RAIN[C.glass4] = C.glass3; RAIN[C.glass3] = C.glass2; RAIN[C.glass2] = C.glass1; RAIN[C.paper] = C.glass4;
  /* ================= the season outside =================
   * Painted into the garden beyond the glass: [far trees, near trees, the light on their tops, specks in them]. By day only. After
   * dark the trees are shapes, and only their tone changes: NEARDARK. Without a season it is the plain mist garden. */
  const SEASONS = {
    spring: { far: 'glass3', near: 'glass2', top: 'rose4', speck: 'paper', much: 0.5 },
    summer: { far: 'glass2', near: 'leaf5', top: 'butter', speck: 'glass2', much: 0.1 },
    autumn: { far: 'terra4', near: 'terra3', top: 'ochre', speck: 'butter', much: 0.5 },
    winter: { far: 'lav3', near: 'paper', top: 'glass4', speck: 'glass3', much: 0.2 },
  };
  function seasoned(g, w, h, name) {
    const s = SEASONS[name]; if (!s) return;
    const near = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = g.get(x, y); near[y * w + x] = c === C.glass2 ? 2 : c === C.glass3 ? 1 : 0; }
    for (let x = 0; x < w; x++) {
      let top = h; for (let y = 0; y < h; y++) if (near[y * w + x] === 2) { top = y; break; }
      for (let y = 0; y < h; y++) {
        const k = near[y * w + x]; if (!k) continue;
        if (k === 1) { g.px(x, y, C[s.far]); continue; }
        const d = y - top, clump = PX.hash(x >> 1, y >> 1, 31); // clumps of 2 x 2, thinning out downwards
        g.px(x, y, d < 9 && clump < s.much * (1 - d / 12) ? C[d < 4 && clump < s.much / 3 ? s.speck : s.top] : C[s.near]);
      }
    }
    if (name === 'winter') for (let n = 0; n < w / 22; n++) { // bare trees against the snow
      const x = Math.round(8 + n * 22 + PX.hash(n, 3) * 9), y = Math.round(h * (0.5 + PX.hash(n, 4) * 0.08)), e = Math.round(h * 0.86);
      g.vline(x, y, e - y, C.lav2);
      [[-5, 2, 9], [5, 4, 12], [-4, 10, 15], [4, 13, 18]].forEach(function (b) { g.line(x + b[0], y + b[1] - 3, x, y + b[2], C.lav2); });
    }
  }
  /** Where the flakes are: one of two sizes, drifting a pixel to and fro. fall: how high the sky is. */
  function flakes(f, w, fall, n, put) {
    for (let i = 0; i < n; i++) {
      const sp = 2 + (i & 1), y = (Math.floor(PX.hash(i, 5) * fall) + Math.floor(f / sp)) % fall, x = Math.floor((i + PX.hash(i, 3)) * w / n) + [0, 1, 1, 0][((y >> 2) + i) & 3];
      put(x, y, i % 3 === 0);
    }
  }
  function garden(g, w, h, season) { // the soft garden beyond the glass
    mistGarden(g, w, h); if (season) seasoned(g, w, h, season);
  }
  function mistGarden(g, w, h) {
    g.rect(0, 0, w, h, C.glass4);
    g.gradient(0, 0, w, Math.round(h * 0.5), [C.glass4, C.glass4], 0);
    [[-6, 62, 30], [30, 50, 18], [58, 66, 22], [92, 74, 20], [128, 78, 22], [160, 70, 18], [188, 58, 22], [222, 48, 24], [262, 58, 26], [292, 60, 24], [330, 66, 26]].forEach(function (b) {
      g.ellipse(b[0], b[1] * h / 118, b[2], b[2] - 3, C.glass3); });
    g.rect(0, Math.round(h * 0.62), w, h, C.glass3);
    [[10, 100, 20], [40, 96, 13], [70, 104, 18], [104, 100, 14], [150, 106, 20], [178, 98, 13], [206, 102, 18], [246, 96, 20], [276, 102, 16], [310, 98, 18], [344, 102, 16]].forEach(function (b) {
      g.ellipse(b[0], b[1] * h / 118, b[2], b[2] - 5, C.glass2); });
    g.rect(0, Math.round(h * 0.84), w, h, C.glass2);
  }
  /** A light shaft: everything inside it steps one tone up, with a dithered pixel or two at each edge. */
  function shaft(g, x, wd, y0, y1) {
    const up = {}; up[C.glass2] = C.glass3; up[C.glass3] = C.glass4; up[C.lav3] = C.glass4;
    for (let y = y0; y < y1; y++) for (let k = 0; k < wd; k++) {
      const xx = x + ((y * 3) >> 2) + k, edge = Math.min(k, wd - 1 - k);
      if (edge < 3 && ((xx + y) & 1) === 0) continue;
      if (edge < 1 && (y & 1)) continue;
      const c = up[g.get(xx, y)]; if (c) g.px(xx, y, c);
    }
  }
  // The rain day's glass, over the overcast one: another step down, so white rain shows on it. The nearest trees go to lavender, past the end of the glass ramp.
  const WETTER = {}; WETTER[C.glass3] = C.glass2; WETTER[C.glass2] = C.glass1; WETTER[C.glass1] = C.lav2;
  const RAINING = {}; Object.keys(RAIN).forEach(function (k) { RAINING[k] = WETTER[RAIN[k]] || RAIN[k]; }); RAINING[C.glass1] = C.lav2; // both at once, from the day's colours
  /** Rain cloud over glass in RAINING: a low bank, one tone down, its underside in scallops [x, y, r]. Only the sky takes it. */
  function cloud(g, puffs) {
    puffs.forEach(function (q) { for (let y = -12; y < q[1] + q[2]; y++) for (let x = q[0] - q[2]; x <= q[0] + q[2]; x++) {
      const v = Math.max(0, y - q[1]), u = x - q[0]; if (u * u + v * v * 2 < q[2] * q[2] && g.get(x, y) === C.glass2) g.px(x, y, C.glass1);
    } });
  }
  /* ================= which light it is ================= */
  const LIGHT = { DAY: 0, WARM: 1, GOLD: 2, RAINDAY: 3, EARLY: 4, EVENING: 5, NIGHT: 6 };
  /** When early, day, warm, evening and night begin. shell.py has the same hours, for the settings. */
  const SUN = window.CATALOG.sun;
  /** The light at a local hour (0..24, fractions welcome). Caught up is gold, whatever the hour. Without a season, spring's hours. */
  function lightFor(hour, caughtUp, season) {
    if (caughtUp) return LIGHT.GOLD;
    const h = typeof hour === 'number' && isFinite(hour) ? ((hour % 24) + 24) % 24 : 12;
    const s = SUN[season] || SUN.spring;
    return h < s[0] ? LIGHT.NIGHT : h < s[1] ? LIGHT.EARLY : h < s[2] ? LIGHT.DAY : h < s[3] ? LIGHT.WARM : h < s[4] ? LIGHT.EVENING : LIGHT.NIGHT;
  }
  /* The turn to gold passes through in-between lights, never a daytime one after dark: [light, ticks].
   * 7 (the lamps coming up) and 8 (nearly gold) exist only for this; lightFor never returns them. */
  const TURN = { 5: [[8, 3]], 6: [[7, 2], [8, 2]] };
  /** The light t ticks into the turn from light `from`; 2 once it is over. */
  function turnToGold(from, t) {
    if (from === 2) return 2;
    const S = TURN[from] || [[1, 3]]; let k = t; if (k < 0) return from;
    for (let i = 0; i < S.length; i++) { if (k < S[i][1]) return S[i][0]; k -= S[i][1]; }
    return 2;
  }
  const ramp = function (rows) { const m = {}; rows.forEach(function (q) { const a = q[0].split(' '), b = q[1].split(' '); a.forEach(function (k, i) { m[C[k]] = C[b[i]]; }); }); return m; };
  const THINGS = {
    5: [ // evening: the lamp is lit, but daylight has not all gone, so nothing drops more than one step
      ramp([['wood3 wood2', 'wood3 wood2']]),
      ramp([['paper lav1', 'glass4 plum'], ['glass4 glass3', 'glass3 glass2'], ['leaf5', 'leaf4'], ['terra4 terra3', 'terra3 terra3'], ['wood3', 'wood2'], ['cream gold', 'gold gold']]),
      ramp([['paper lav1', 'glass4 plum'], ['glass4 glass3', 'glass3 glass2'], ['leaf5 leaf4 leaf3 leaf2 leaf1', 'leaf4 leaf3 leaf2 leaf1 leaf1'],
        ['terra4 terra3 terra2 terra1', 'terra3 terra2 terra1 dark'], ['wood3 wood2', 'wood2 wood1'], ['cream gold butter ochre', 'gold wood3 ochre terra2'],
        ['rose4 rose3 rose2 rose1', 'rose3 rose2 rose1 plum']]),
    ],
    6: [
      ramp([['wood3 wood2', 'wood3 wood2']]),
      ramp([['paper', 'glass4'], ['glass4 glass3 glass2 glass1', 'glass3 glass2 glass1 lav1'], ['leaf5 leaf4 leaf3 leaf2 leaf1', 'leaf4 leaf3 leaf2 leaf1 leaf1'],
        ['terra4 terra3 terra2 terra1', 'terra3 terra2 terra1 dark'], ['wood3 wood2 wood1', 'wood2 wood1 dark'], ['cream gold butter ochre', 'gold wood3 ochre terra2'], ['rose4 rose3 rose2 rose1', 'rose3 rose2 rose1 plum']]),
      ramp([['paper', 'lav3'], ['lav3 lav2 lav1', 'lav2 lav2 lav1'], ['glass4 glass3 glass2 glass1', 'lav3 lav3 lav2 lav1'], ['leaf5 leaf4 leaf3 leaf2 leaf1', 'leaf3 leaf3 leaf2 leaf1 leaf1'],
        ['terra4 terra3 terra2 terra1', 'terra2 terra1 terra1 dark'], ['wood3 wood2 wood1', 'wood1 wood1 dark'], ['cream gold butter ochre', 'wood3 wood3 ochre terra1'], ['rose4 rose3 rose2 rose1', 'rose3 rose2 rose1 plum']]),
    ],
  };
  THINGS[7] = [THINGS[6][0], THINGS[5][1], THINGS[5][2]]; THINGS[8] = [THINGS[6][0], THINGS[6][0], THINGS[5][1]];
  const asMap = function (m) { const o = new Map(); Object.keys(m).forEach(function (k) { o.set(PX.u32(k), PX.u32(m[k])); }); return o; };
  /* ================= how a plant gets on ================= */
  const RAIL = -7;
  const TRAILBUD = limp(TRAIL2, [[GF, GB, 5], [GS, GB, 4]], 0); // the bloom-stage vine before its flowers open
  SET.trail = [frames(compose(13, 9, [[MOUND, 1, 6], [MARKER, 8, 0]])), TRAILS[1], frames(TRAILBUD), TRAILS[2], TRAILS[3]];
  thirsty(SET.trail[2], TRAILBUD, limp(TRAILBUD, [[HL, HL, 2]], 2));
  const STAGE_AGES = [0, 0.3, 1, 2, 4.5]; // weeks after planting: planted, sprout, bud, bloom, flourish
  function stageOf(age) { let st = -1; while (st < 4 && age >= STAGE_AGES[st + 1]) st++; return st; }
  /** How grown a plant is: its own clock, no further than `most`, and not flourishing before the week authored for it. */
  function stageAt(week, planted, most, flourishes) { const st = Math.min(most || 4, stageOf(week - planted)); return st === 4 && flourishes !== undefined && week < flourishes ? 3 : st; }
  const LOOP = 240, IDLE = 480;
  const phase = function (i, loop) { return Math.floor(((i * 0.618) % 1) * loop); };
  /** Which sway frame a plant holds: a 4-frame cycle inside a short window, still the rest of the time. */
  function swayFrame(i, f, loop, n) {
    loop = loop || LOOP;
    const t = ((f + phase(i, loop)) % loop + loop) % loop; // golden-ratio phases keep neighbours apart
    if (t >= 16) return 'rest';
    return PX.seq(t, [['s1', 4], ['s2', 4], ['s1', 4], ['rest', 4]]);
  }
  /** The plant's own idle if it has one, the plain sway if it does not. */
  function idleFrame(set, i, f, loop) {
    loop = loop || IDLE;
    if (!set || !set.idle) return swayFrame(i, f, loop);
    const t = ((f + phase(i, loop)) % loop + loop) % loop;
    return t < set.idleLen ? PX.seq(t, set.idle) : 'rest';
  }
  function potted(g, x, base, set, frame, o) {
    o = o || {};
    const k = CONT[o.pot], pots = o.small ? POTSM : POTB, pot = k ? k.spr[o.soil || 'moist'] : pots[o.pot || 'clay'][o.soil || 'moist'];
    if (!o.noShadow) { const w = k && k.wide; g.hline(w ? x - (w >> 1) + 2 : x - (o.small ? 3 : 5), base, w || (o.small ? 13 : 19), C.wood1); }
    g.spr(pot, x + (k ? k.dx : 0), base, { anchor: 'bc' });
    if (o.soil === 'dry' && !k) { const y = base - pot.h + 2; g.px(x - 4, y, C.wood1); g.px(x - 3, y, C.wood1); g.px(x - 2, y + 0, C.wood1); }
    if (set) g.spr(set[frame], x + (o.dx || 0), base - pot.h + (k ? k.seat : 3), { anchor: 'bc' });
    if (k && k.over) g.spr(k.over, x, base, { anchor: 'bc' });
  }
  /** Draw a sprite in three bands, each shifted whole pixels: how a hanging thing swings. */
  function banded(g, sp, x, y, y1, y2, d) {
    [[0, y1, d[0]], [y1, y2, d[1]], [y2, sp.h, d[2]]].forEach(function (b) {
      if (b[1] > b[0]) g.spr({ w: sp.w, h: b[1] - b[0], data: sp.data.subarray(b[0] * sp.w, b[1] * sp.w) }, x + b[2], y + b[0]);
    });
  }
  const STILL = [0, 0, 0];
  /** How far a hanging plant reaches over the rim: a vine lies in its basket, a fuchsia arches out of it. */
  const seatOf = function (sp) { return /^trail/.test(sp) ? 2 : 13; };
  const swingAt = function (i, f, loop) { const t = ((f + phase(i, loop || IDLE)) % (loop || IDLE)); return t < 28 ? PEND[t >> 2] : STILL; };
  /** A hanging container: line to the rail, basket, plant over it. rim = y of the basket rim. */
  function hung(g, x, rim, name, set, frame, d, o) {
    o = o || {}; d = d || STILL;
    const k = CONT[name], top = o.top === undefined ? RAIL : o.top, bx = x + d[0], apex = Math.max(top + 3, rim - 15);
    const a = k.line === 'chain' ? C.wood1 : C.wood2, b = k.line === 'chain' ? C.glass1 : C.wood3;
    g.rect(x - 1, top - 1, 3, 1, C.dark); g.px(x + 1, top, C.dark); g.px(x + 1, top + 1, C.dark);
    for (let y = top + 1; y < apex; y++) g.px(x, y, k.line === 'chain' ? (y & 1 ? a : b) : y % 3 ? b : a);
    g.line(x, apex, bx - k.half, rim, b); g.line(x, apex, bx + k.half, rim, a); g.px(x, apex, C.dark);
    const body = d[0] ? k.turn || k[o.soil] || k.body : k[o.soil] || k.body;
    if (k.pot) { g.spr(body, bx - 6, rim); g.spr(k.over, bx - 7, rim); } else g.spr(body, bx - (body.w >> 1), rim);
    if (!set) return;
    // hung from the top, so the drink moves the whole plant: sag, dip 1px, then 1px up before it settles
    const lift = { dip: 1, half: 1, up: -1 }[frame] || 0, sp = frame === 'dip' ? set.slack : lift ? set.rest : set[frame] || set.rest, y = lift + set.rest.h < 12 ? rim + 2 - set.rest.h : rim - (o.seat === undefined ? name === 'rope' ? 2 : 13 : o.seat); // bare soil sits in the rim
    banded(g, sp, x - (sp.w >> 1), y, 14, 27, d);
  }
  function canAt(g, x, y, k) { g.spr(S.can[k || 0], x - 4, y - 6 - 16); }

  const tipOf = function (g) { for (let x = 0; x < g[0].length; x++) for (let y = 0; y < g.length; y++) if (g[y][x] !== '.') return [x, y + 1]; };
  const TIP2 = tipOf(CANS[2]);
  /* What the other art files use. They add their own names to it. */
  window.GH = {
    HL, HM, GS, GB, SEASONS: Object.keys(SEASONS), flakes, thirstLeft, ailing, healthOf, ail, AILS, C, L, DRY, WET,
    grid, DARKER, compose, spr, bend, POT, PNL, PEONY_BLOOM, PEONY_FLOURISH, PEONY_SMALL, PEONY_SBEST, DAISY_SBEST,
    POPPY_SBEST, GLORY_BEST, DH, DT, DAISY_BLOOM, DAISY_FLOURISH, DAISY_SMALL, PH, POPPY_BLOOM, POPPY_FLOURISH,
    POPPY_SMALL, GF, GLORY_BLOOM, BASKET, POTS, CAN, CANS, TUFT, frames, SET, SPARK, thirsty, TRAILS, potSet, POTB, S,
    GOLDEN, ROSY, MIDLIGHT, RAIN, garden, shaft, stageAt, swayFrame, potted, cloud, RAINING, canAt, TIP2, POTSM, FUA,
    FUB, FUS, FUD, FLA, FLB, FLC, FLIMP, CONT, limp, idle, low, MINI, idleFrame, swingAt, hung, CACHES: [], seatOf,
    lightFor, turnToGold, THINGS, asMap,
  };
})();
