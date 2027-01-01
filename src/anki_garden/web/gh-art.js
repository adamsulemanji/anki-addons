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
  /* the leaf a seedling unrolls into (see unfurl in gh-life.js) */
  const LFB = grid(`
    .ee....
    edde...
    eddde..
    eddedc.
    .cdedc.
    .cdedcb
    ..cdecb
    ..ccdcb
    ...cdcb
    ....ccb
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
  /* a bud on its way to a flower: loosened, then a cup */
  const PNO1 = grid(`
    ..ttts...
    .tttssrr.
    ttstssrrq
    ttsstsrrq
    tssstsrrq
    .tssssrq.
    .essrrqb.
    ..edrcb..
    ...cb....
  `);
  const PNO2 = grid(`
    ...ttttsss...
    ..tttsstssrr.
    .ttsttrstrsr.
    tttstrsstrsrq
    ttsstssrssrrq
    ttssssssssrrq
    .tttssssssrq.
    .stttsssrrrq.
    ..ssssrrrqq..
    ...srrrrqq...
    ......cb.....
  `);
  /* a spent flower, hanging */
  const PNW = grid(`
    ....cb....
    ...ecbb...
    ..ssrrqq..
    .tsssrrrq.
    tssrssrrqq
    tsrssrsrrq
    tsrs.srrq.
    .sr..srq..
    .s....q...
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

  /** The plant in full flower. n: how far its buds have opened, 0..6 (6 = all of them). */
  const peonyHero = function (n) {
    const open = function (k, x, y) { return k <= 0 ? [PNC, x + 5, y + 7] : k === 1 ? [PNO1, x + 4, y + 5] : k === 2 ? [PNO2, x + 2, y + 3] : [PNA, x, y]; };
    return compose(45, 58, [
      ['stem', [[21, 54], [17, 34], [11, 16]], 1], ['stem', [[22, 54], [26, 32], [31, 14]], 2, 'cb'], ['stem', [[21, 54], [20, 36], [21, 6]], 1], ['stem', [[23, 54], [32, 44], [38, 34]], 1, 'c'], ['stem', [[20, 54], [11, 44], [5, 34]], 1, 'c'],
      [PNM, 2, 36], [PNM, 34, 35, 'fk'], [PNM, 9, 30], [PNM, 27, 28, 'fk'], [PNC, 18, 1], [PNC, 1, 28],
      n >= 5 ? [PNB, 32, 26, 'k'] : n >= 3 ? [PNO1, 34, 28, 'k'] : [PNC, 35, 30, 'k'],
      open(n, 23, 6), open(n - 1, 2, 9), [PNA, 13, 23], [PNL, 5, 40], [PNL, 23, 40, 'fk'], [PNL, 14, 44],
    ]);
  };
  const PEONY_FLOURISH = peonyHero(6);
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
  const EMPTY = grid(`
    34444333333332221D.
    34443333333322221D.
    ..1111111111111DD..
    ..344333333222211..
  `);
  const TRAY = grid(`
    .KMMMKMMMMKMMMMKMMMK.
    hhhhhhhhhhhhhhhgggggf
    hggggggggggggggfffffD
    gffffffffffffffffffDD
  `);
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
  const BULBS = grid(`
    ....e........e......
    ...hhg..ehg.hhg..hg.
    ..hhggfhhggfhggfhggf
  `);
  const TROWEL = grid(`
    ............555..
    ooo1hhg5555556555
    .11.ggf5111551555
    ............555..
  `);
  const TAG0 = grid(`
    .g...
    WWWW6
    WqWW6
    WWWW6
    .666.
  `);
  const TAG1 = grid(`
    .g.
    .W6
    .W6
    .W6
    .6.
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
  const WEED = grid(`
    .......vv........
    ......vwvu.......
    .....vvwvuu......
    .....vvvvuu......
    ......xyx1.......
    .y.....y1....y...
    .yy..y.y1.y.yx...
    ..yxyy.y1yyyx1...
    .yyyyx.y1.xyyx1..
    ..1xyyxy1xyyx.1..
    y...1xyyxyx1...y.
    yy.y..xyyx..y.yx.
    .yyyyx.yx.xyyyx1.
    yyxyyyxyxxyyxyx1.
    .1.1xyyyyyyx1.1..
    ....11xyyx11.....
  `);
  const TUFT = grid(`
    ...d......c..
    .d..d..c..c..
    .dd.d.dc.c..c
    e.d.dddc.c.c.
    .d.dddcccbcb.
    .ddcddccbbb..
    ..dcdccbcbb..
  `);
  const LITTER = [grid(`
    .hx.
    hxxf
    .f..
  `), grid(`
    .de
    ddc
    c..
  `), grid(`
    st.
    .rs
  `)];
  const FLY = [grid(`
    y...y
    zyDyx
    .xDx.
  `), grid(`
    ..z..
    .yDx.
    ..D..
  `)];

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
  const HEROF = []; for (let n = 0; n <= 6; n++) HEROF.push(frames(peonyHero(n)));

  const PLANTED = frames(compose(17, 10, [[MOUND, 3, 7], [MARKER, 11, 1]]));
  const SP1 = frames(SPROUT), SP2 = frames(SPROUT2);
  const SEED_S = frames(compose(11, 6, [[grid('.NNMM.\nNMMMMK'), 2, 4], [MARKER.slice(0, 7), 6, 0]]));
  const SET = {
    peony: [PLANTED, SP1, frames(PEONY_BUD), frames(PEONY_BLOOM), HEROF[6]],
    poppy: [PLANTED, SP2, frames(POPPY_BUD), frames(POPPY_BLOOM), frames(POPPY_FLOURISH)],
    daisy: [PLANTED, SP1, frames(DAISY_BUD), frames(DAISY_BLOOM), frames(DAISY_FLOURISH)],
    lav: [PLANTED, SP2, frames(LAV_BUD), frames(LAV_BLOOM), frames(LAV_FLOURISH)],
    glory: [PLANTED, SP1, frames(GLORY_BUD), frames(GLORY_BLOOM), frames(GLORY_BEST)],
    sdaisy: [SEED_S, SP1, frames(DAISY_BUD), frames(DAISY_SMALL), frames(DAISY_SBEST)],
    spoppy: [SEED_S, SP2, frames(POPPY_BUD), frames(POPPY_SMALL), frames(POPPY_SBEST)],
    slav: [SEED_S, SP2, frames(LAV_BUD), frames(LAV_SMALL), frames(LAV_SBEST)],
  };
  SET.speony = [SEED_S, SP1, frames(PEONY_SBUD), frames(PEONY_SMALL), frames(PEONY_SBEST)];
  const FADE = { e: C.glass2, d: C.glass1, t: C.lav3, s: C.lav2, r: C.rose2, y: C.ochre };
  const wiltSpr = function (g) { return spr(g, FADE); };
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
  const PEONIES = [[SET.peony[2], PEONY_BUD], [SET.peony[3], PEONY_BLOOM], [SET.speony[2], PEONY_SBUD], [SET.speony[3], PEONY_SMALL], [SET.speony[4], PEONY_SBEST]].concat(HEROF.map(function (set, n) { return [set, peonyHero(n)]; }));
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
  const S = { empty: spr(EMPTY), tray: spr(TRAY), packet: spr(PACKET), packet2: spr(PACKET, { o: C.lav2 }), trowel: spr(TROWEL), sack: spr(SACK), crate: spr(CRATE), bulbs: spr(BULBS), tag: [spr(TAG0), spr(TAG1)],
    basket: spr(BASKET), can: CANS.map(function (c) { return spr(c); }), weed: spr(bend(WEED, [])), weed1: spr(bend(WEED, [[5, 1]])),
    tuft: spr(bend(TUFT, [])), tuft1: spr(bend(TUFT, [[2, 1]])), litter: LITTER.map(function (l) { return spr(l); }), fly: FLY.map(function (l) { return spr(l); }) };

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

  /* ---- sweet pea: the climber, up three strings to the rail ---- */
  const PEA = grid(`
    ..ts.sss..
    .tssssrssr
    tssrssssrq
    tssrsssrrq
    .tsrssrrrq
    .rsWWwrrq.
    ..WWWwWwq.
    ..WWwWWwq.
    ...wwqww..
  `);
  const PEB = grid(`
    ..tss..
    .tssssr
    tssrssrq
    tssrsrrq
    .tsWwrq.
    .WWWwrq.
    .WWwwq..
    ..ww....
  `);
  const PEC = grid(`
    .cc..
    cbtsr
    ctsrq
    .srq.
    ..q..
  `);
  const PEALILAC = { t: 'w', s: 'v', r: 'u', q: 'p' }, PEAWHITE = { t: 'W', s: 'W', r: 't', q: 's', W: 'W', w: 't' };
  const PEA2 = recol(PEA, PEALILAC), PEB2 = recol(PEB, PEALILAC), PEA3 = recol(PEA, PEAWHITE), PEB3 = recol(PEB, PEAWHITE), PEC2 = recol(PEC, PEALILAC);
  const PLA = grid(`
    .ed....dc.
    eddc..ddcb
    eddcb.dccb
    .ddcbdccb.
    ..dccbcb..
    ....cb....
  `);
  const PLB = grid(`
    ..ed..
    .eddc.
    .edccb
    edccb.
    .dcb..
    ..b...
  `);
  const CURL = grid(`
    .dd.
    d..d
    d.d.
    .c..
    ..c.
  `);
  const PLIMP = grid(`
    ..d..c..
    .edcdcb.
    .edc.cb.
    edcb.ccb
    edc...cb
    dcb...cb
    .c.....b
  `);
  const PEA_SPROUT = compose(33, 112, [['stem', [[16, 111], [15, 102], [12, 96]], 1], ['stem', [[17, 111], [20, 100]], 1, 'c'], [PLA, 10, 103], [PLB, 10, 95], [PLB, 18, 98, 'fk'], [CURL, 15, 92]]);
  const PEA_BUD = compose(33, 112, [
    ['stem', [[16, 111], [10, 100], [11, 84], [9, 74]], 1], ['stem', [[16, 111], [17, 94], [15, 78], [16, 66]], 1, 'c'], ['stem', [[17, 111], [23, 98], [22, 82]], 1, 'b'],
    [PLA, 12, 104, 'k'], [PLA, 5, 99], [PLA, 19, 98, 'fk'], [PLB, 13, 94], [PLA, 6, 87], [PLB, 21, 87, 'fk'], [PLA, 11, 81], [PLB, 7, 75], [PLB, 19, 79, 'k'], [PLB, 14, 68], [CURL, 15, 61], [CURL, 6, 70, 'f'], [CURL, 23, 77],
    [PEC, 23, 92], [PEC, 7, 82], [PEC2, 17, 74],
  ]);
  const PEA_BLOOM = compose(33, 112, [
    ['stem', [[16, 111], [10, 98], [11, 78], [9, 58], [10, 44]], 1], ['stem', [[16, 111], [17, 92], [15, 70], [17, 52], [16, 36]], 1, 'c'], ['stem', [[17, 111], [23, 96], [22, 74], [23, 56], [22, 48]], 1, 'b'],
    [PLA, 12, 104, 'k'], [PLA, 4, 100], [PLA, 19, 99, 'fk'], [PLB, 14, 96, 'k'], [PLA, 2, 86], [PLA, 18, 88, 'fk'], [PLA, 11, 90, 'k'], [PLB, 13, 80], [PLA, 6, 74], [PLA, 20, 75, 'fk'], [PLB, 14, 71, 'k'], [PLA, 3, 60], [PLA, 18, 62, 'fk'], [PLA, 11, 65, 'k'], [PLB, 14, 56], [PLB, 7, 47], [PLB, 20, 50, 'fk'], [PLB, 14, 42], [CURL, 15, 32], [CURL, 7, 39, 'f'], [CURL, 24, 44],
    [PEB, 1, 92], [PEA, 7, 94], [PEA2, 20, 82], [PEA3, 3, 78], [PEB, 25, 68, 'f'], [PEA, 13, 72], [PEB2, 1, 66], [PEA2, 5, 62], [PEA3, 19, 58], [PEB, 4, 50], [PEC, 15, 49], [PEC2, 9, 43], [PEC, 22, 45],
  ]);
  const PEA_FLOURISH = compose(33, 112, [
    ['stem', [[16, 111], [10, 98], [11, 78], [9, 58], [10, 38], [8, 18], [9, 4]], 1], ['stem', [[16, 111], [17, 92], [15, 70], [17, 52], [15, 34], [16, 14], [15, 2]], 1, 'c'], ['stem', [[17, 111], [23, 96], [22, 74], [23, 56], [22, 38], [23, 20], [22, 5]], 1, 'b'],
    [PLA, 12, 104, 'k'], [PLA, 4, 100], [PLA, 19, 99, 'fk'], [PLB, 14, 96, 'k'], [PLA, 2, 86], [PLA, 18, 88, 'fk'], [PLA, 11, 90, 'k'], [PLB, 13, 80], [PLA, 6, 74], [PLA, 20, 75, 'fk'], [PLB, 14, 71, 'k'], [PLA, 3, 60], [PLA, 18, 62, 'fk'], [PLA, 11, 65, 'k'], [PLB, 14, 56], [PLA, 4, 46], [PLA, 19, 49, 'fk'], [PLA, 12, 43, 'k'], [PLB, 5, 36], [PLA, 16, 33, 'k'], [PLA, 3, 22], [PLA, 19, 24, 'fk'], [PLB, 13, 25], [PLA, 11, 12], [PLB, 4, 11], [PLA, 19, 8, 'fk'], [PLA, 2, 2], [PLA, 12, 0], [CURL, 27, 2], [CURL, 1, 15, 'f'], [CURL, 28, 40],
    [PEB, 1, 92], [PEA, 7, 94], [PEA2, 20, 82], [PEA3, 3, 78], [PEB, 25, 68, 'f'], [PEA, 13, 72], [PEB2, 1, 66], [PEA2, 5, 62], [PEA3, 19, 58], [PEB, 4, 50], [PEA, 21, 41], [PEB2, 15, 47, 'f'], [PEA3, 2, 37], [PEA2, 10, 30], [PEB, 25, 31, 'f'], [PEA, 2, 16], [PEB3, 21, 18, 'f'], [PEA2, 18, 9], [PEB, 7, 4], [PEC, 25, 14], [PEC2, 14, 22], [PEC, 1, 28],
  ]);

  /* ---- lemon: a clipped standard in the tub ---- */
  const LEA = grid(`
    ....ee.......
    ..eeddc..dd..
    .eddddcbeddc.
    eddddcbeddccb
    .dccbbedddccb
    .eedddcbdccb.
    eddddccbbcbb.
    .dcccbbdccba.
    ..bbb.dccbba.
    .......bba...
  `);
  const LEB = grid(`
    ...edd...
    .eedddcb.
    eddddccba
    .ddcccbba
    eddcbbdcb
    .dcccdccb
    ..bbccbba
    ....bba..
  `);
  const LED = grid(`
    ...ed....
    .eeddc.d.
    eddcceddb
    .dccbddcb
    ..cbbccb.
    .....bb..
  `);
  const LEMON = grid(`
    ...b...
    ..zyx..
    .zyyyx.
    zWzyyyx
    zzyyyyx
    zyyyyxx
    .yyyxx.
    ..yxx..
    ...x...
  `);
  const LEMON2 = grid(`
    ..b..
    .zyx.
    zWyyx
    zyyyx
    zyyxx
    .yxx.
    ..x..
  `);
  const LGREEN = recol(LEMON2, { z: 'e', W: 'e', y: 'd', x: 'c' });
  const LBL = grid(`
    ..W..
    WW.WW
    .WyW.
    WWyWw
    .w.w.
  `);
  const LBB = grid(`
    .t.
    tWW
    WWw
  `);
  const LELIMP = grid(`
    ...ed....
    ..eddc.d.
    ..edcbddb
    .eddcbdcb
    .edcb.dcb
    eddcb.dcb
    edcb...cb
    .cb....b.
    .b.......
  `);
  const TRUNK = 'hgf';
  /* the shaded inside of the crown, drawn first so no sky shows between the leaf sprays */
  const LCORE = grid(`
    ..............bbbbb................
    ...........bbbbbbbbbba.............
    .........bbbbbbbbbbbbbba...........
    .......bbbbbbbbbbbbbbbbbaa.........
    ......bbbbbbbbbbbbbbbbbbbaa........
    .....bbbbbbbbbbbbbbbbbbbbbaa.......
    ....bbbbbbbbbbbbbbbbbbbbbbbaaa.....
    ...bbbbbbbbbbbbbbbbbbbbbbbbbaaa....
    ..bbbbbbbbbbbbbbbbbbbbbbbbbbaaaa...
    ..bbbbbbbbbbbbbbbbbbbbbbbbbbaaaa...
    .bbbbbbbbbbbbbbbbbbbbbbbbbbbbaaaa..
    .bbbbbbbbbbbbbbbbbbbbbbbbbbbbaaaaa.
    .bbbbbbbbbbbbbbbbbbbbbbbbbbbaaaaaa.
    .bbbbbbbbbbbbbbbbbbbbbbbbbbbaaaaaa.
    ..bbbbbbbbbbbbbbbbbbbbbbbbbaaaaaa..
    ..bbbbbbbbbbbbbbbbbbbbbbbbbaaaaaa..
    ...bbbbbbbbbbbbbbbbbbbbbbbaaaaaa...
    ....bbbbbbbbbbbbbbbbbbbbbaaaaaa....
    .....bbbbbbbbbbbbbbbbbbbaaaaaa.....
    ......abbbbbbbbbbbbbbbaaaaaa.......
    ........aabbbbbbbbbbaaaaaa.........
    ...........aaaaaaaaaaaa............
  `);
  const LEM_SPROUT = compose(47, 78, [['stem', [[23, 77], [23, 62]], 1, 'g'], [PLB, 19, 57], [PLB, 23, 60, 'fk'], [PLB, 21, 52], [PLB, 18, 65, 'k']]);
  const LEM_BUD = compose(47, 78, [
    ['stem', [[23, 77], [23, 44]], 2, 'hf'],
    [LEB, 24, 42, 'k'], [LEB, 14, 42], [LED, 19, 46, 'k'], [LEB, 25, 35, 'fk'], [LEB, 13, 36], [LEB, 19, 32], [LEB, 20, 39], [LBB, 17, 39], [LBB, 27, 37], [LBB, 23, 33],
  ]);
  const LEM_BLOOM = compose(47, 78, [
    ['stem', [[22, 77], [22, 40]], 3, TRUNK], [LCORE, 7, 22],
    [LEA, 26, 38, 'k'], [LEA, 8, 39], [LEB, 19, 42, 'k'], [LEA, 28, 28, 'k'], [LEA, 5, 29], [LEB, 34, 33, 'fk'], [LEA, 17, 33], [LEA, 25, 22, 'k'], [LEA, 9, 20], [LEA, 17, 16], [LEB, 21, 25],
    [LBL, 10, 34], [LBL, 21, 21], [LBL, 32, 30], [LBL, 25, 40], [LBL, 17, 28], [LBB, 14, 23], [LBB, 29, 25], [LBB, 14, 43], [LGREEN, 29, 40],
  ]);
  const LEM_FLOURISH = compose(47, 78, [
    ['stem', [[22, 77], [22, 38]], 3, TRUNK], [LCORE, 6, 25], [LCORE.slice(0, 17), 6, 11],
    [LEA, 27, 40, 'k'], [LEA, 6, 41], [LEB, 19, 44, 'k'], [LEA, 33, 31, 'k'], [LEA, 0, 32], [LEB, 14, 39, 'k'], [LEA, 32, 20, 'k'], [LEA, 2, 21], [LEA, 22, 34, 'k'], [LEA, 11, 30], [LEA, 25, 23], [LEA, 25, 11, 'k'], [LEA, 7, 11], [LEA, 14, 20], [LEA, 16, 5], [LEB, 30, 15, 'fk'],
    [LEMON, 6, 40], [LEMON, 31, 42], [LEMON, 18, 34], [LEMON2, 36, 28], [LEMON2, 12, 22], [LEMON, 26, 21], [LGREEN, 22, 12],
    [LED, 4, 37], [LED, 29, 38, 'k'], [LED, 16, 30], [LED, 25, 17],
    [LBL, 9, 15], [LBL, 33, 37], [LBL, 20, 7], [LBB, 3, 30], [LBB, 40, 25], [LBB, 17, 46],
  ]);


  /* ================= containers: a property of the slot ================= */
  const MOSSB = grid(`
    hggggggggggggggggggggggggff
    .cdcdccdcbccdccdcbcbbcbbab.
    .bcddcbcdccccbdccbbcccbacb.
    .dccccbcccdcbccbcccbbccaab.
    ..bcbcbccbcbcbbccbbbbbbaa..
    ..dcbcbcdcbcbbcbcbbbbabba..
    ...cbcbbcbcbcbbcbbbbabaa...
    ...bcbccbbcbccbbbcabbbaa...
    ....cbbcbcbbcbbcbbbabaa....
    .....cbbcbcbbbbbbabaaa.....
    ......bcbbbcbbbbbaaa.......
    ........bbbbbbbbaa.........
    ..........aaaaaa...........
  `);
  const MOSS = compose(27, 13, [[MOSSB, 0, 0],
    ['stem', [[4, 1], [13, 11]], 1, 'f'], ['stem', [[11, 1], [18, 10]], 1, 'f'], ['stem', [[18, 1], [22, 6]], 1, 'f'],
    ['stem', [[22, 1], [13, 11]], 1, 'f'], ['stem', [[15, 1], [7, 9]], 1, 'f'], ['stem', [[8, 1], [4, 6]], 1, 'f'], ['stem', [[0, 0], [26, 0]], 1, 'g'], ['stem', [[0, 0], [9, 0]], 1, 'h']]);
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
  const RINGARM = grid(`
    DD......DDDDDDDDDDDDDDD
    DfDDDDDDDfffffffffffffD
    Df...D...DDDDDDDDDDDDD.
    Df..D..................
    Df..DD.................
    Df.D.D.................
    DfD.D..................
    DfD....................
    DD.....................
    D......................
  `);
  const CUP = grid(`
    .KMNMMMKMMMK.....
    WWWWWWWWWWWW6....
    WWWWWWWWWWw6.666.
    WWWWWWWWWWw6W..5.
    .WWWsrWWWww6...5.
    .WWrsqcWWww6..5..
    .WWcqWWWWw6555...
    ..WWcWWWww6......
    ...WWWWww6.......
    ....66666........
    WWWWWWWWWWWw65...
    ..6666666665.....
  `);
  const JUG = grid(`
    ...KMNMMMK......
    ..5555555555....
    .5WWWWWWWw65....
    55WWWWWWWw65555.
    ..WWWWWWWw6...55
    ..WWWWWWWw6....5
    ..uvvvvvvuu....5
    .WWWWWWWWww6..55
    .WWWWWWWWww6.55.
    WWWWWWWWWWww655.
    WWWWWWWWWWww65..
    WWWWWWWWWWww65..
    WWWWWWWWWWww65..
    WWWWWWWWWwww65..
    .uvvvvvvvvuup...
    .WWWWWWWwww65...
    ..55555555aa....
  `);
  const DOME = grid(`
    .........55..........
    ........5WW5.........
    ........5W65.........
    .........55..........
    ......555WW555.......
    ....55WWW....655.....
    ...5WWW........65....
    ..5WWW..........65...
    ..5WW............5...
    .5WW.............65..
    .5WW..............5..
    .5W...............5..
    .5W...............5..
    .5W...............5..
    .5W...............5..
    .5W............W..5..
    .5W............W..5..
    .5W............W..5..
    .5W............W..5..
    .5W............W..5..
    .5W...........W...5..
    .5W...........W...5..
    .5W...............5..
    .5W...............5..
    .5W...............5..
    .5W...............5..
    5WWWWWWWWWWWWWWWWW65.
    .555555555555555555..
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
  const TUB = grid(`
    ....KMMMMNNMMMMMMKMMMMMMMMNMMMMKKK...
    ..4444433333333333333333332222222211.
    .444433333333333333333333322222222111
    .443333333333333333333333222222222111
    .33333333333333333333322222222221111D
    ..1111111111111111111111111111DDDDDD.
    ...4443333333333333333332222222211D..
    ...4433333333333333333322222222211D..
    ...44333333333333333333222222222111..
    ...34422333342233334223332212222111..
    ...34344223334422333342222221222111..
    ....3334444433344444333222221111111..
    ....344333333333333333322222222111...
    ....344333333333333333322222222111...
    ....34433333333333333322222222211D...
    ....33433333333333333322222222211D...
    .....344333333333333322222222211D....
    .....344333333333333322222222211D....
    .....334333333333333322222222111D....
    ......3433333333333322222222111D.....
    ......344333333333332222222211DD.....
    .......34333333333322222222111D......
    ......44433333333333322222222111D....
    .....333333333333333322222222211DD...
    .....11111111111111111DDDDDDDDDDDD...
  `);
  /* each container: its sprite in three soils, how deep the plant sits, and anything drawn over the plant */
  const soils = function (g, m) { return { moist: spr(g, m), dry: spr(g, Object.assign({}, m, DRY)), wet: spr(g, Object.assign({}, m, WET)) }; };
  const ROPEPOT = GLAZE.cream;
  const CONT = {
    moss: { hang: 1, rim: 0, body: spr(MOSS), turn: spr(MOSS.map(function (r, y) { return y < 1 || y > 11 ? r : r.replace(/^(\.*)(.)(.*)(.)(\.*)$/, '$1$4$2$3$5'); })), half: 12, line: 'chain' },
    wicker: { hang: 1, body: spr(BASKET.slice(10)), turn: spr(BASKET.slice(10).map(function (r, y) { return y < 1 ? r : r.replace(/^(\.*)(.)(.*)(.)(\.*)$/, '$1$4$2$3$5'); })), half: 10, line: 'rope' },
    rope: { hang: 1, body: spr(POTS, ROPEPOT), dry: spr(POTS, Object.assign({}, ROPEPOT, DRY)), wet: spr(POTS, Object.assign({}, ROPEPOT, WET)), over: spr(ROPES), half: 7, line: 'rope', pot: 1 },
    cup: { spr: soils(CUP), dx: 2, seat: 2 },
    jug: { spr: soils(JUG), dx: 1, seat: 2 },
    zinc: { spr: soils(ZINC), dx: 0, seat: 3, wide: 51 },
    tub: { spr: soils(TUB), dx: 0, seat: 2, wide: 37 },
    cloche: { spr: POTSM.clay, dx: 0, seat: 3, over: spr(DOME), wide: 19 },
    ring: { spr: POTSM.clay, dx: 0, seat: 3, over: spr(RINGARM), arm: 1 },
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
  const P1 = function (g) { return bend(g, []); };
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
  /* sweet pea: flowers flick in turn up the strings */
  const PEAS = [compose(33, 112, [[MOUND, 10, 108], [MARKER, 19, 102]]), PEA_SPROUT, PEA_BUD, PEA_BLOOM, PEA_FLOURISH];
  SET.pea = set5(PEAS);
  [1, 2, 3, 4].forEach(function (n) {
    thirsty(SET.pea[n], PEAS[n], limp(PEAS[n], [[PLA, PLIMP, 2], [PLB, PLIMP, 2], [CURL, CURL, 3]], 3));
    SET.pea[n].half = SET.pea[n].dip = SET.pea[n].slack; // tied to its strings, it sags but never shortens
    if (n > 2) { const r = []; PEAS[n].src.items.forEach(function (it, k) { if ([PEA, PEA2, PEA3].indexOf(it[0]) >= 0) r.push(k); }); idle(SET.pea[n], PEAS[n], chain(r, FL, 2)); }
  });
  /* lemon: a spray lifts, then one fruit bobs on its stalk */
  const LEMS = [compose(47, 78, [[MOUND, 17, 74], [MARKER, 27, 68]]), LEM_SPROUT, LEM_BUD, LEM_BLOOM, LEM_FLOURISH];
  SET.lemon = set5(LEMS);
  const at = function (G, g, n) { return partsOf(G, g)[n]; };
  const mv = function (k, m) { const o = {}; for (let i = 0; i < k.length; i++) o[k[i]] = m; return o; };
  [1, 2, 3, 4].forEach(function (n) { thirsty(SET.lemon[n], LEMS[n], limp(LEMS[n], [[LEA, LELIMP, 2], [LED, LELIMP, 3], [LEB, LELIMP, 1], [PLB, PLIMP, 1], [LCORE, LCORE, 2]], 4)); });
  idle(SET.lemon[3], LEM_BLOOM, [[mv([at(LEM_BLOOM, LEA, 5)], [1, 0]), 3], [mv([at(LEM_BLOOM, LEA, 6), at(LEM_BLOOM, LBL, 1)], [1, 0]), 3], [mv([at(LEM_BLOOM, LEA, 4)], [1, 0]), 3]]);
  idle(SET.lemon[4], LEM_FLOURISH, [[mv([at(LEM_FLOURISH, LED, 0)], [0, -1]), 3], [mv([at(LEM_FLOURISH, LEMON, 0)], [0, 1]), 3], [mv([at(LEM_FLOURISH, LEMON, 0)], [1, 1]), 3], [mv([at(LEM_FLOURISH, LEMON, 0)], [0, 1]), 3], [mv([at(LEM_FLOURISH, LED, 3)], [0, -1]), 3], [mv([at(LEM_FLOURISH, LEMON, 3)], [0, 1]), 3]]);
  /* hanging things swing: the basket leads, the middle follows 4 ticks later, the tip 4 after that */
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
  const W = 320, H = 180, OY = 12, BENCH = 131, STEP = 119, SH1 = 47, SH2 = 86, FLOOR = 163;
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
  const NEARDARK = { autumn: { 5: 'terra1', 6: 'wood1' }, winter: { 5: 'lav2', 6: 'lav1' } };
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
  function arch(g, x, w, yb, h, c) { // upper half of an ellipse, 1px, springing from the transom
    let prev = 0;
    for (let y = h; y >= 0; y--) { const r = Math.round((w / 2) * Math.sqrt(Math.max(0, 1 - (y * y) / (h * h)))); for (let k = prev; k <= Math.max(prev, r); k++) { g.px(x + (w >> 1) - k, yb - y, c); g.px(x + (w >> 1) + k, yb - y, c); } prev = r; }
  }
  function bar(g, x, y0, y1, w) { g.rect(x, y0, w - 1, y1 - y0, C.paper); g.vline(x + w - 1, y0, y1 - y0, C.glass1); }
  function plank(g, x, y, w, th) {
    g.rect(x, y - 1, w, 2, C.terra4); g.rect(x, y + 1, w, th - 2, C.wood2); g.hline(x, y + th - 1, w, C.wood1);
    for (let i = x + 7; i < x + w - 6; i += 23) g.hline(i, y + 2, 9, C.wood1);
  }
  function bracket(g, x, y) { g.vline(x, y, 9, C.wood1); g.vline(x + 1, y, 7, C.wood2); g.line(x + 2, y + 5, x + 6, y, C.wood1); }
  const RAIL_Y = -7;
  function bake(light, season) {
    const g = new PX.Surface(W, H);
    g.push(0, OY); g.rect(0, -OY, W, OY, C.glass4);
    garden(g, W, 118, season); const beyond = season ? g.d.slice() : null;
    if (light !== 3 && light < 5) { shaft(g, -34, 24, 0, 118); shaft(g, 54, 30, 0, 118); shaft(g, 146, 20, 0, 118); shaft(g, 232, 22, 0, 118); }
    // glazing: thin bars, two posts, a transom with fanlights
    [20, 41, 99, 137, 175, 236, 258, 302].forEach(function (x) { bar(g, x, -OY, 116, 3); });
    [[64, 34], [101, 35], [139, 35], [177, 34]].forEach(function (a) { g.vline(a[0] + (a[1] >> 1), 9, 18, C.glass2); arch(g, a[0], a[1] - 1, 27, 18, C.glass2); arch(g, a[0], a[1] - 1, 26, 18, C.paper); arch(g, a[0], a[1] - 1, 25, 18, C.paper); });
    g.rect(0, 27, W, 3, C.paper); g.hline(0, 30, W, C.glass1);
    g.rect(0, 0, W, 4, C.paper); g.hline(0, 4, W, C.glass1);
    bar(g, 59, -OY, 116, 6); bar(g, 212, -OY, 116, 6); bar(g, 281, -OY, 116, 6);
    // the iron rail everything hangs from
    g.hline(0, RAIL_Y, W, C.wood1); g.hline(0, RAIL_Y + 1, W, C.dark);
    [62, 215, 284].forEach(function (x) { g.vline(x, RAIL_Y - 2, 6, C.dark); g.px(x - 1, RAIL_Y + 3, C.dark); g.px(x + 1, RAIL_Y - 2, C.dark); });
    if (season === 'winter') for (let x = 0; x < W; x++) { const n = Math.round(2.5 + 1.8 * Math.sin(x / 9) + 1.2 * Math.sin(x / 3.7)); g.vline(x, 113 - n, n, C.paper); if (x % 3 === 0) g.px(x, 30, C.paper); } // drifts against the glass
    g.rect(0, 113, W, 3, C.paper); g.hline(0, 116, W, C.glass1);
    if (beyond) { g.open = new Uint8Array(W * H); for (let i = 0; i < beyond.length; i++) g.open[i] = beyond[i] === g.d[i] ? 1 : 0; }
    if (light && light < 5) g.remap(0, -OY, W, H, [null, MIDLIGHT, GOLDEN, RAIN, ROSY][light]);
    // knee wall
    const E = 286; // the bench stops here; the floor carries on
    g.rect(0, 117, W, H - 117, C.wood1);
    for (let x = 6; x < W; x += 13) g.vline(x, x < E ? 139 : 121, x < E ? 30 : 35, C.dark);
    g.rect(0, 139, E, 4, C.dark); g.dither(0, 143, E, 2, C.dark, 0.5);
    g.hline(E, 117, W - E, C.wood2); g.hline(E, 120, W - E, C.dark); g.rect(E, 153, W - E, 3, C.wood2); g.hline(E, 153, W - E, C.wood3);
    g.rect(E, 156, W - E, 12, C.glass2); g.hline(E, 156, W - E, C.dark); g.hline(E, 157, W - E, C.glass1); // flagstones
    g.hline(E, 162, W - E, C.glass1); g.vline(296, 158, 4, C.glass1); g.vline(314, 158, 4, C.glass1); g.vline(290, 163, 5, C.glass1); g.vline(307, 163, 5, C.glass1);
    // riser, bench, lower slats
    plank(g, 14, STEP, 252, 5); g.rect(14, STEP + 4, 252, 4, C.wood1);
    g.rect(0, 125, E, 7, C.wood3); g.hline(0, 125, E, C.wood2);
    [[8, 128, 22], [52, 127, 30], [101, 129, 26], [150, 127, 34], [200, 129, 20], [240, 128, 28]].forEach(function (l) { g.hline(l[0], l[1], l[2], C.wood2); });
    g.hline(0, 132, E + 1, C.terra4); g.rect(0, 133, E, 5, C.wood2); g.hline(0, 138, E, C.dark); g.vline(E, 125, 14, C.dark);
    for (let x = 30; x < E - 17; x += 61) g.hline(x, 135, 17, C.wood1);
    [22, 275].forEach(function (x) { g.rect(x, 139, 6, 29, C.wood2); g.vline(x, 139, 29, C.wood3); g.vline(x + 5, 139, 29, C.dark); });
    g.rect(0, 163, E - 4, 2, C.wood3); g.rect(0, 165, E - 4, 2, C.wood2); g.hline(0, 167, E - 4, C.dark); g.vline(E - 4, 163, 5, C.dark); g.rect(E - 3, 143, 3, 25, C.dark);
    const panes = g.open ? g.d.slice() : null;
    // side shelves
    [[0, 58], [218, 62]].forEach(function (s) { [SH1, SH2].forEach(function (y) { plank(g, s[0], y, s[1], 4); }); });
    [[6, SH1], [48, SH1], [6, SH2], [48, SH2], [224, SH1], [268, SH1], [224, SH2], [268, SH2]].forEach(function (b) { bracket(g, b[0], b[1] + 4); });
    if (light === 2) { const m = {}; m[C.wood3] = C.gold; m[C.terra4] = C.cream; m[C.glass2] = C.terra4; m[C.glass1] = C.wood3; g.remap(0, 117, W, H, m); }
    if (panes) for (let i = 0; i < panes.length; i++) if (panes[i] !== g.d[i] || i >= W * (OY + 112)) g.open[i] = 0;
    g.pop();
    return g;
  }
  const BG = [bake(0), bake(1), bake(2), bake(3), bake(4)], BGS = {};
  /** The day house in a season, made the first time it is seen. */
  const houseIn = function (light, season) { if (!SEASONS[season]) return BG[light]; const k = season + light; return BGS[k] || (BGS[k] = bake(light, season)); };
  // The rain day's glass, over the overcast one: another step down, so white rain shows on it. The nearest trees go to lavender, past the end of the glass ramp.
  const WETTER = {}; WETTER[C.glass3] = C.glass2; WETTER[C.glass2] = C.glass1; WETTER[C.glass1] = C.lav2;
  const RAINING = {}; Object.keys(RAIN).forEach(function (k) { RAINING[k] = WETTER[RAIN[k]] || RAIN[k]; }); RAINING[C.glass1] = C.lav2; // both at once, from the day's colours
  /** Rain cloud over glass in RAINING: a low bank, one tone down, its underside in scallops [x, y, r]. Only the sky takes it. */
  function cloud(g, puffs) {
    puffs.forEach(function (q) { for (let y = -OY; y < q[1] + q[2]; y++) for (let x = q[0] - q[2]; x <= q[0] + q[2]; x++) {
      const v = Math.max(0, y - q[1]), u = x - q[0]; if (u * u + v * v * 2 < q[2] * q[2] && g.get(x, y) === C.glass2) g.px(x, y, C.glass1);
    } });
  }
  const rainBGs = {};
  /** The rain day's house: the overcast one with the cloud come down and drops standing on the glass. Made the first time it rains. */
  function rainHouse(season) {
    const key = season || '', from = houseIn(3, season); if (rainBGs[key]) return rainBGs[key];
    const g = new PX.Surface(W, H); g.d.set(from.d); g.open = from.open; g.push(0, OY); g.remap(0, -OY, W, OY + 117, WETTER);
    cloud(g, [[4, 27, 24], [40, 34, 22], [76, 28, 24], [112, 36, 24], [150, 29, 24], [186, 35, 22], [222, 28, 24], [258, 36, 24], [298, 29, 28]]);
    const glass = [C.glass2, C.glass1, C.lav2];
    for (let n = 0; n < 70; n++) {
      const x = Math.floor(PX.hash(n, 21) * W), y = Math.floor(PX.hash(n, 22) * 110);
      if (glass.indexOf(g.get(x, y)) >= 0 && glass.indexOf(g.get(x, y + 1)) >= 0) { g.px(x, y, C.paper); g.px(x, y + 1, C.lav1); }
    }
    g.pop(); return (rainBGs[key] = g);
  }

  /* ================= which light it is ================= */
  const LIGHT = { DAY: 0, WARM: 1, GOLD: 2, RAINDAY: 3, EARLY: 4, EVENING: 5, NIGHT: 6 };
  /** When early, day, warm, evening and night begin. shell.py has the same hours, for the settings. */
  const SUN = { spring: [5, 8, 17, 19, 21], summer: [4, 6.5, 18.5, 20.5, 22], autumn: [5, 8, 17, 19, 21], winter: [6.5, 9, 15.5, 17, 18.5] };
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
  const dayish = function (l) { return l === 0 || l === 1 || l === 4; };

  /* ================= evening and night: held lights =================
   * One colour map over a finished picture cannot do this: it would turn a teal pot into sky and a daisy into a glazing bar.
   * So the scene is drawn in day colours over a copy of the day house whose pixels are TAGGED (alpha 254; every drawing call
   * writes 255). What is still tagged when the plants are in is house, and is copied from a night picture painted for it.
   * Everything else is a thing, and steps down its own ramp: how far depends on the zone it stands in.
   * Zones: 0 in the lantern's pool, 1 the edge of it, 2 the dark.
   */
  const LAMP = { x: 151, y: 33 }; // the middle of the flame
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
  // the house, one row per zone: [sky, far trees, near trees, bar, its shade side]
  const GLASS = {
    5: [['lav3', 'lav1', 'plum', 'rose4', 'lav1'], ['lav3', 'lav1', 'plum', 'rose4', 'lav1'], ['lav3', 'lav1', 'plum', 'rose4', 'lav1']],
    6: [['plum', 'leaf1', 'dark', 'wood2', 'wood1'], ['plum', 'leaf1', 'dark', 'wood1', 'dark'], ['plum', 'leaf1', 'dark', 'lav1', 'dark']],
    7: [['wood3', 'wood2', 'wood1', 'gold', 'wood2'], ['wood3', 'wood2', 'wood1', 'terra4', 'wood2'], ['wood3', 'wood2', 'wood1', 'terra4', 'wood1']],
    8: [['gold', 'terra4', 'wood3', 'cream', 'wood3'], ['gold', 'terra4', 'wood3', 'cream', 'wood3'], ['gold', 'terra4', 'wood3', 'cream', 'wood3']],
  };
  const MOON = { x: 51, y: 15, r: 6.5 };
  function zoneAt(x, y, k) { // y in scene rows. The pool is taller than wide: the lamp hangs high and the bench catches it
    const dx = (x + 0.5 - LAMP.x) / k, dy = (y + 0.5 - LAMP.y) / k, r = Math.sqrt(dx * dx / (68 * 68) + dy * dy / (122 * 122));
    return r < 1 ? 0 : r < 1.42 ? 1 : 2;
  }
  const LAMPART = grid(`
    .....D.....
    ....DgD....
    ....D.D....
    ....DgD....
    ...DggfD...
    ..DhggffD..
    .DDDDDDDDD.
    ..hzyyyxD..
    ..hyzzyxD..
    ..hzWWzxD..
    ..hzWWzxD..
    ..hyzzyxD..
    ..hyyyyxD..
    .DDDDDDDDD.
    ..DgggffD..
    ...DDDDD...
  `), LAMPSPR = spr(LAMPART);
  function lampAt(g, x, y, off) { // hung from the rail; x, y = the middle of the flame
    for (let v = RAIL_Y + 2; v < y - 9; v++) g.px(x, v, v & 1 ? C.wood1 : C.wood2);
    g.spr(off || LAMPSPR, x - 5, y - 9);
  }
  const LAMPOFF = [{}, MIDLIGHT, GOLDEN, RAIN, ROSY].map(function (m) { // the same lantern with no flame: the light of the hour in its panes
    const t = function (c) { return m[c] || c; }; return spr(LAMPART, { y: t(C.glass3), z: t(C.glass4), W: t(C.glass4), x: t(C.glass2) });
  });
  const REACH = { 5: 0.62, 6: 1, 7: 1.25, 8: 2 }; // how far the lamp carries
  const barZone = function (x) { return x < 59 || x > 238 ? 2 : x < 99 || x > 211 ? 1 : 0; }; // glazing changes tone only behind a post, so no bar is cut in two
  const TAG = 0xfeffffff, asMap = function (m) { const o = new Map(); Object.keys(m).forEach(function (k) { o.set(PX.u32(k), PX.u32(m[k])); }); return o; };
  const MAPS = {}; [5, 6, 7, 8].forEach(function (l) { MAPS[l] = THINGS[l].map(asMap); });
  const heldCache = {};
  /** The house painted for a held light, and what the last pass needs to finish a frame. Rain hides the moon and the stars. */
  function heldFor(light, wet, season) {
    const nd = (NEARDARK[season] || {})[light], name = light + (wet ? 'r' : '') + (nd ? season : ''); if (heldCache[name]) return heldCache[name];
    const day = bake(5), pic = new PX.Surface(W, H), key = new Uint32Array(W * H), zone = new Uint8Array(W * H), open = new Uint8Array(W * H), G = nd ? GLASS[light].map(function (r) { return [r[0], r[1], nd, r[3], r[4]]; }) : GLASS[light], T = THINGS[light], night = light === 6;
    const kind = {}, tree = []; kind[C.glass4] = 0; kind[C.glass3] = 1; kind[C.glass2] = 2; kind[C.paper] = 3; kind[C.glass1] = 4;
    day.push(0, OY); pic.push(0, OY);
    for (let y = -OY; y < H - OY; y++) for (let x = 0; x < W; x++) {
      const i = (y + OY) * W + x, z = zone[i] = zoneAt(x, y, REACH[light]), c = day.get(x, y); let k = y < 117 ? kind[c] : undefined;
      key[i] = (day.d[i] & TAG) >>> 0;
      if (y >= 30 && (k === 1 || k === 2)) tree[x] = 1;
      if (k === 0 && tree[x]) k = 1; // no holes in the trees
      if (k === 2 && y < 30) k = 4;  // the lead of the fanlights, not a hedge
      const nook = night && y > SH2 && y < SH2 + 16 && (x < 59 || x > 217 && x < 282); if (nook && k === 1) k = 2; // under a low shelf only the near trees show: slivers of the far ones read as dirt
      const under = y > 132 && y < 163, lx = x + 0.5 - LAMP.x, ly = y + 0.5 - LAMP.y, l = Math.sqrt(lx * lx + ly * ly);
      let out = k !== undefined ? C[G[k > 2 ? barZone(x) : z][k]] : T[under && z === 0 && night ? 1 : z][c] || c; // the bench keeps the lamp off the wall under it
      if (night && !nook && k === 2 && y > 30 && kind[day.get(x, y - 1)] < 2) out = season === 'winter' ? C.lav3 : C.leaf2; // moonlight along the top of the near trees, or the two rows merge
      if (night && under && c === C.dark && y > 144) out = C.plum; // the slats of the knee wall
      if (night && k < 3) { // the lamp's own glow on the pane, the moon and a few stars
        const mx = x + 0.5 - MOON.x, my = y + 0.5 - MOON.y, m = Math.sqrt(mx * mx + my * my);
        if (l < 8.5 || l < 13 && (x + y) & 1) out = C.wood1;
        else if (k || wet) { /* trees, or cloud */ }
        else if (m < MOON.r) out = Math.sqrt((mx + 2) * (mx + 2) + (my + 2) * (my + 2)) > MOON.r - 0.3 || [[-2, -1], [-1, -1], [1, 1], [-3, 2], [1, -3]].some(function (q) { return q[0] === Math.floor(mx) && q[1] === Math.floor(my); }) ? C.lav3 : C.paper;
        else if (m < MOON.r + 3.5 && (x + y) & 1) out = C.lav1;
        else if (PX.hash(x, y, 77) < 0.005) out = PX.hash(x, y, 5) < 0.4 ? C.lav3 : C.lav1;
      }
      if (k > 2 && l < 16 && light < 7) out = k === 3 ? C.gold : C.wood2;
      if (light === 5 && k === 0 && y < 4) out = C.lav2;
      open[i] = k < 3 && y < 112 && l > 13 ? 1 : 0;
      pic.px(x, y, out);
    }
    lampAt(pic, LAMP.x, LAMP.y);
    if (wet) for (let n = 0; n < 70; n++) { // drops standing on the glass
      const x = Math.floor(PX.hash(n, 21) * W), y = Math.floor(PX.hash(n, 22) * 118), i = y * W + x; if (!open[i] || !open[i + W]) continue;
      pic.d[i] = PX.u32(night ? C.lav2 : C.paper); pic.d[i + W] = PX.u32(night ? C.lav1 : C.lav2);
    }
    return (heldCache[name] = { key: key, pic: pic.d, zone: zone, open: open, maps: MAPS[light] });
  }
  const STREAK = { 2: ['paper', 'cream'], 3: ['paper', 'glass4'], 5: ['paper', 'lav2'], 6: ['lav3', 'lav2'], 7: ['paper', 'cream'], 8: ['paper', 'cream'] }; // foot of a streak, then its tail
  const FALLS = 100, FALL = 8;
  /** Rain beyond the glass: long leaning streaks, one to a column so a still frame shows them everywhere. at(x, y) says where the open glass is. */
  function snow(g, f, at, c) { flakes(f, W, 124, 190, function (x, y, big) { y -= OY; [[0, 0], [1, 0], [0, 1], [1, 1]].slice(0, big ? 4 : 1).forEach(function (q) { if (at(x + q[0], y + q[1])) g.px(x + q[0], y + q[1], c); }); }); }
  function streaks(g, f, light, at) {
    const c = STREAK[light], foot = C[c[0]], tail = C[c[1]];
    for (let i = 0; i < FALLS; i++) {
      const x = Math.floor((i + PX.hash(i, 3)) * (W + 4) / FALLS), y = (Math.floor(PX.hash(i, 5) * 120) + f * 7) % 120 - FALL;
      for (let k = 0; k < FALL; k++) { const X = x - (k >> 2); if (at(X, y + k)) g.px(X, y + k, k < FALL - 2 ? tail : foot); }
    }
  }
  /** The last pass of a held light: house from its own picture, things down their ramps. */
  function settleDark(g, h, light, rainF, season) {
    const d = g.d;
    if (rainF !== null) { // the plants are in, so the tag says which glass is still open. 253 marks a pixel that is finished
      const wet = new PX.Surface(W, H), n = PX.u32(C.paper) >>> 24; wet.push(0, OY);
      const at = function (x, y) { const i = (y + OY) * W + x; return x >= 0 && x < W && y + OY >= 0 && y + OY < H && h.open[i] && d[i] >>> 24 === 254; };
      if (season === 'winter') snow(wet, rainF, at, light === 6 ? C.lav3 : C.paper); else streaks(wet, rainF, light, at);
      for (let i = 0; i < d.length; i++) if (wet.d[i] >>> 24 === n) d[i] = (wet.d[i] & 0xfdffffff) >>> 0;
    }
    for (let i = 0; i < d.length; i++) {
      const v = d[i], a = v >>> 24;
      if (a === 254) d[i] = h.pic[i]; else if (a === 253) d[i] = (v | 0xff000000) >>> 0; else { const c = h.maps[h.zone[i]].get(v); if (c !== undefined) d[i] = c; }
    }
  }

  /* ================= the slot table: one authored planting order =================
   * [x, base, species, week planted, container, small?, the most grown it gets, week it flourishes]
   * Planting is spread over the whole term so that every week adds something, and "the most grown it gets" is authored,
   * so week 16 is a composed picture: some pots are still in bud on the last day. A plant comes up on its own clock
   * (STAGE_AGES) as far as bloom; flourishing is the big change, so each plant's week for it is authored here, one or two
   * a week from week 5 to the end. Retime freely; change "the most grown" only to change the last picture.
   * The container is a property of the slot: a pot glaze (clay, teal, lilac, cream) or a name in CONT.
   * For anything hung, base is the height of the basket rim, so the chain length is authored too.
   */
  const RAIL = -7;
  const SLOTS = [
    // hanging from the rail
    [82, 26, 'fuchsia', 0.8, 'moss', 0, 4, 10], [184, 17, 'trail', 3, 'rope', 0, 4, 11.2], [297, 19, 'fuchsiaw', 7.2, 'wicker', 0, 3],
    // upper shelves
    [28, SH1, 'trough', 3.8, 'zinc', 0, 4, 11.8],
    [229, SH1, 'slav', 7.6, 'clay', 1, 4, 14.8], [248, SH1, 'sdaisy', 10, 'lilac', 1, 3], [268, SH1, 'spoppy', 5, 'jug', 1, 4, 12.4],
    [11, SH2, 'speony', 8, 'cloche', 1, 1], [32, SH2, 'slav', 1.7, 'clay', 1, 4, 5.8], [49, SH2, 'sdaisy', 11.3, 'clay', 1, 3],
    [230, SH2, 'sdaisy', 2.5, 'clay', 1, 4, 8.7], [249, SH2, 'vio', 7, 'cup', 1, 4, 14.2], [269, SH2, 'slav', 10.6, 'cream', 1, 3],
    // the ring on the left post
    [76, 79, 'vio', 9.4, 'ring', 1, 3],
    // riser
    [62, STEP, 'poppy', 5.8, 'clay', 0, 3], [160, STEP, 'glory', 6, 'clay', 0, 4, 13], [181, STEP, 'peony', 3.4, 'clay', 0, 3], [211, STEP, 'pea', 8.8, 'clay', 0, 4, 15.9], [240, STEP, 'poppy', 12.8, 'clay', 0, 2],
    // floor, under the bench
    [64, FLOOR, 'slav', 13.4, 'clay', 1, 2], [82, FLOOR, 'sdaisy', 8.4, 'clay', 1, 4, 15.4], [108, FLOOR, 'sdaisy', 14, 'clay', 1, 2], [162, FLOOR, 'slav', 6.7, 'clay', 1, 4, 13.6], [184, FLOOR, 'sdaisy', 12, 'clay', 1, 3], [206, FLOOR, 'spoppy', 14.6, 'clay', 1, 2],
    // bench, front row
    [14, BENCH, 'daisy', 4.6, 'clay', 0, 3], [44, BENCH, 'lav', 0.6, 'clay', 0, 4, 9.3], [72, BENCH, 'daisy', 1, 'clay', 0, 4, 7.2], [114, BENCH - 6, 'peony', 0, 'teal', 0, 4, 8], [171, BENCH, 'lav', 0.3, 'clay', 0, 4, 5], [196, BENCH, 'poppy', 0, 'clay', 0, 4, 6.5], [226, BENCH, 'daisy', 8.9, 'cream', 0, 3],
    // the tub on the floor past the end of the bench
    [296, 165, 'lemon', 0.6, 'tub', 0, 4, 10.6],
  ];
  const TRAILBUD = limp(TRAIL2, [[GF, GB, 5], [GS, GB, 4]], 0); // the bloom-stage vine before its flowers open
  SET.trail = [frames(compose(13, 9, [[MOUND, 1, 6], [MARKER, 8, 0]])), TRAILS[1], frames(TRAILBUD), TRAILS[2], TRAILS[3]];
  thirsty(SET.trail[2], TRAILBUD, limp(TRAILBUD, [[HL, HL, 2]], 2));
  /* a hanging plant comes round in steps: thirsty, m1, m2, then its own bloom. Same size as rest, so nothing jumps. */
  const GH1 = grid(`
    .wv..
    wvvu.
    wvvu.
    .vuu.
    .vu..
    ..cb.
  `); // a morning glory still furled
  const redraw = function (G, dy, swap) { let n = 0; return spr(bend(compose(G.src.w, G.src.h, G.src.items.map(function (it) {
    if (it[0] === 'stem') return it;
    const q = swap(it[0], n); if (q) n++;
    return q ? [q[0], it[1] + q[1], it[2] + q[2], it[3]] : [it[0], it[1], it[2] + dy, it[3]];
  })), [])); };
  [[2, TRAILBUD], [3, TRAIL2], [4, TRAIL3]].forEach(function (q) {
    SET.trail[q[0]].m1 = redraw(q[1], 1, function (p) { return p === GF ? [GH1, 2, 4] : p === GS ? [GB, 1, 3] : null; });
    SET.trail[q[0]].m2 = redraw(q[1], 0, function (p) { return p === GF ? [GS, 1, 2] : p === GS ? [GH1, 1, 1] : null; });
  });
  [2, 3, 4].forEach(function (n) { // fuchsia: the leaves lift a third at a time
    const leaf = function (keep) { return function (p, k) { return p === FLA || p === FLB || p === FLC ? k % 3 < keep ? [p, 0, 0] : [FLIMP, 0, 1] : null; }; };
    SET.fuchsia[n].m1 = redraw(FUCHS[n], 1, leaf(1)); SET.fuchsia[n].m2 = redraw(FUCHS[n], 0, leaf(2));
  });
  /* ================= dry: how a plant waits for today's water =================
   * 'slack' is a short breath inside the watering demo and hardly shows across the room. 'dry' is the pose of a whole morning:
   * stems arch over, flowers hang under the arch, leaves fold down over the rim. The colours stay the plant's own, so it reads
   * as waiting and not as ill. The way back up is dry, slack, half, up, rest.
   */
  const HLIMP = grid(`
    ..ee.dd..
    .eddcdcc.
    .edccccb.
    eddc.ccb.
    edcb..ccb
    ddc...ccb
    .cb....cb
    .b.....b.
  `), HMLIMP = grid(`
    .e.d.
    edccb
    ed.cb
    dc.cb
    dc..b
    .b...
  `), SPROUT2_S = grid(`
    ................
    .......edd......
    .....eddcdd.....
    ....edcb..cdc...
    ....db.db..ccb..
    .eddb..db...cb..
    eddcb..dbccc.b..
    edc....dbbccb...
    dc.....db..cb...
    .......cb...b...
  `);
  /** Redraw a plant from its own parts with every stem bent over. k: how far the top falls and out: how far it leans, both as a
   *  share of the stem's height; pow: how late along the stem it starts; side: which way a straight stem goes; pad: extra canvas each side.
   *  limp: [[leaf, its limp drawing, dy]], parts that stay at the foot of the plant. */
  function droop(G, o) {
    const src = G.src, pad = o.pad || 0, pow = o.pow || 3, stems = [], foot = Math.max.apply(null, src.items.map(function (it) { return it[0] === 'stem' ? Math.max.apply(null, it[1].map(function (p) { return p[1]; })) : 0; }));
    src.items.forEach(function (it, n) {
      if (it[0] !== 'stem') return;
      const P = it[1].slice(); if (P[0][1] < P[P.length - 1][1]) P.reverse();
      const b = [P[0][0], foot], tip = P[P.length - 1], h = Math.max(1, b[1] - tip[1]), dir = Math.abs(tip[0] - b[0]) < 2 ? o.side || (n % 2 ? 1 : -1) : tip[0] < b[0] ? -1 : 1;
      const move = function (x, y) { const t = Math.max(0, Math.min(1.1, (b[1] - y) / h)); return [x + dir * o.out * h * t * t, y + o.k * h * Math.pow(t, pow)]; };
      const line = [];
      for (let i = 0; i < P.length - 1; i++) { const m = Math.max(1, Math.abs(P[i + 1][1] - P[i][1]), Math.abs(P[i + 1][0] - P[i][0])); for (let j = i ? 1 : 0; j <= m; j++) line.push([P[i][0] + (P[i + 1][0] - P[i][0]) * j / m, P[i][1] + (P[i + 1][1] - P[i][1]) * j / m]); }
      stems[n] = { line: line, move: move, item: it };
    });
    const live = stems.filter(Boolean);
    const at = function (p) { return [Math.round(p[0]) + pad, Math.round(p[1])]; };
    return compose(src.w + pad * 2, src.h, src.items.map(function (it, n) {
      if (it[0] === 'stem') return ['stem', stems[n].line.map(function (p) { return at(stems[n].move(p[0], p[1])); }), it[2], it[3]];
      for (let i = 0; i < o.limp.length; i++) if (o.limp[i][0] === it[0]) { const L2 = o.limp[i]; return [L2[1], it[1] + pad + Math.round((it[0][0].length - L2[1][0].length) / 2), it[2] + (L2[2] || 0), it[3]]; }
      const cx = it[1] + it[0][0].length / 2, cy = it[2] + it[0].length / 2; let best = null, bd = 1e9;
      live.forEach(function (q) { q.line.forEach(function (p) { const d = Math.abs(p[0] - cx) + Math.abs(p[1] - cy); if (d < bd) { bd = d; best = [q, p]; } }); });
      if (!best) return [it[0], it[1] + pad, it[2], it[3]];
      const m = best[0].move(best[1][0], best[1][1]);
      return [it[0], it[1] + pad + Math.round(m[0] - best[1][0]), it[2] + Math.round(m[1] - best[1][1]), it[3]];
    }));
  }
  const dryAs = function (set, G) { set.dry = spr(bend(G, [])); };
  const arch2 = function (set, G, o) { dryAs(set, droop(G, o)); set.rise = spr(bend(droop(G, Object.assign({}, o, { k: o.k * 0.45, out: o.out * 0.5 })), [])); }; // rise: the arch half undone
  (function () {
    const pn = [[PNL, PNL_S, 2], [PNM, PNM_S, 5]], dl = [[DLEAF, DLEAF_S, 2]], pl = [[PLEAF, PLEAF_S, 3]], ll = [[LMOUND, LMOUND_S, 2]], hl = [[HL, HLIMP, 2], [HM, HMLIMP, 2]];
    dryAs(SP1, SPROUT_S); dryAs(SP2, SPROUT2_S);
    [[PLANTED, compose(17, 10, [[MOUND, 3, 7], [MARKER, 11, 1]])], [SEED_S, compose(11, 6, [[grid('.NNMM.\nNMMMMK'), 2, 4], [MARKER.slice(0, 7), 6, 0]])]].forEach(function (q) { q[0].dry = spr(bend(q[1], []), DRY); });
    PEONIES.forEach(function (q) { arch2(q[0], q[1], { k: 0.42, out: 0.14, limp: pn, pad: 5 }); });
    // for the study sheets: worn out, and gone over
    const spent = PEONY_BLOOM.src, tired = droop(PEONY_BLOOM, { k: 0.3, out: 0.1, limp: pn, pad: 5 });
    SET.tired = frames(tired, tired);
    const gone = droop(compose(spent.w, spent.h, spent.items.map(function (it) { return it[0] === PNA ? [PNW, it[1] + 3, it[2] + 6, it[3]] : it[0] === PNB ? [PNW, it[1] + 1, it[2] + 4, it[3]] : it; })), { k: 0.55, out: 0.2, limp: pn, pad: 6 });
    SET.wilt = { rest: wiltSpr(bend(gone, [])), s1: wiltSpr(bend(gone, [[24, -1]])), s2: wiltSpr(bend(gone, [[24, -1]])) };
    const D = { k: 0.48, out: 0.12, limp: dl, pad: 5 }, P = { k: 0.46, out: 0.12, limp: pl, pad: 5 }, V = { k: 0.42, out: 0.22, limp: ll, pad: 5 };
    [[SET.daisy[2], DAISY_BUD, D], [SET.daisy[3], DAISY_BLOOM, D], [SET.daisy[4], DAISY_FLOURISH, D], [SET.sdaisy[2], DAISY_BUD, D], [SET.sdaisy[3], DAISY_SMALL, D], [SET.sdaisy[4], DAISY_SBEST, D],
      [SET.poppy[2], POPPY_BUD, P], [SET.poppy[3], POPPY_BLOOM, P], [SET.poppy[4], POPPY_FLOURISH, P], [SET.spoppy[2], POPPY_BUD, P], [SET.spoppy[3], POPPY_SMALL, P], [SET.spoppy[4], POPPY_SBEST, P],
      [SET.lav[2], LAV_BUD, V], [SET.lav[3], LAV_BLOOM, V], [SET.lav[4], LAV_FLOURISH, V], [SET.slav[2], LAV_BUD, V], [SET.slav[3], LAV_SMALL, V], [SET.slav[4], LAV_SBEST, V]].forEach(function (q) { arch2(q[0], q[1], q[2]); });
    // tied to canes and strings these cannot fall: leaves hang, flowers furl or drop
    [[SET.glory[2], GLORY_BUD], [SET.glory[3], GLORY_BLOOM], [SET.glory[4], GLORY_BEST]].forEach(function (q) { const G = q[1], s = G.src; dryAs(q[0], compose(s.w, s.h, s.items.map(function (it) { return it[0] === 'stem' ? it : it[0] === GF ? [GH1, it[1] + 3, it[2] + 5, it[3]] : it[0] === GS ? [GB, it[1] + 3, it[2] + 5, it[3]] : it[0] === HL ? [HLIMP, it[1], it[2] + 2, it[3]] : it[0] === HM ? [HMLIMP, it[1], it[2] + 2, it[3]] : [it[0], it[1], it[2] + 2, it[3]]; }))); });
    [1, 2, 3, 4].forEach(function (n) {
      dryAs(SET.pea[n], limp(PEAS[n], [[PLA, PLIMP, 3], [PLB, PLIMP, 3], [CURL, CURL, 6]], 5));
      dryAs(SET.lemon[n], limp(LEMS[n], [[LEA, LELIMP, 3], [LED, LELIMP, 4], [LEB, LELIMP, 2], [PLB, PLIMP, 2], [LCORE, LCORE, 3]], 6));
      dryAs(SET.vio[n], limp(VIOS[n], [[VLA, VLIMP, 0], [VLB, VLIMP, -1]], 4)); dryAs(SET.trough[n], limp(TROS[n], [[VLA, VLIMP, 0], [VLB, VLIMP, -1]], 4));
      const LS = [[FLA, FLIMP, 3], [FLB, FLIMP, 3], [FLC, FLIMP, 3]], F = limp(FUCHS[n], LS, 5);
      dryAs(SET.fuchsia[n], F); dryAs(SET.fuchsiaw[n], tint(F, FPARTS, FWHITE));
      const T = [null, TRAIL1, TRAILBUD, TRAIL2, TRAIL3][n]; dryAs(SET.trail[n], limp(T, [[HL, HLIMP, 3], [HM, HMLIMP, 3], [GF, GB, 6], [GS, GB, 5]], 3));
    });
    ['fuchsia', 'fuchsiaw', 'vio', 'trough', 'pea', 'lemon', 'trail'].forEach(function (k) { // bare soil with a marker: it only pales
      const G = { fuchsia: FUCHS, fuchsiaw: FUCHS, vio: VIOS, trough: TROS, pea: PEAS, lemon: LEMS }[k]; SET[k][0].dry = spr(bend(G ? G[0] : compose(13, 9, [[MOUND, 1, 6], [MARKER, 8, 0]]), []), DRY);
    });
  })();
  // the white fuchsia hangs hard against the right edge: from bloom on, its outer branch comes in 2px so no bell is cut
  const EDGE = {};
  [2, 3, 4].forEach(function (n) {
    const tuck = function (G) { return compose(G.src.w, G.src.h, G.src.items.map(function (it) { return it[0] === 'stem' ? ['stem', it[1].map(function (q) { return q[0] > 36 ? [q[0] - 2, q[1]] : q; }), it[2], it[3]] : it[1] > 34 ? [it[0], it[1] - 2, it[2], it[3]] : it; })); };
    const own = SET.fuchsiaw[n], e = EDGE[n] = {}, LS = [[FLA, FLIMP, 1], [FLB, FLIMP, 1], [FLC, FLIMP, 1]], w = function (G) { return tint(G, FPARTS, FWHITE); }, G = tuck(FUCHS[n]);
    Object.assign(e, frames(w(G))); thirsty(e, w(G), w(limp(G, LS, 2))); dryAs(e, w(limp(G, LS.map(function (q) { return [q[0], q[1], 3]; }), 5)));
    const leaf = function (keep) { return function (p, k) { return p === FLA || p === FLB || p === FLC ? k % 3 < keep ? [p, 0, 0] : [FLIMP, 0, 1] : null; }; }, wg = w(G);
    e.m1 = redraw(wg, 1, leaf(1)); e.m2 = redraw(wg, 0, leaf(2));
    if (own.idle) idle(e, wg, bells(G).map(function (st) { const o = {}; for (const k in st[0]) o[k] = [st[0][k][0], st[0][k][1], recol(st[0][k][2], FWHITE)]; return [o, st[1]]; }));
  });
  const setOf = function (i, st) { return SLOTS[i][2] === 'fuchsiaw' && EDGE[st] || SET[SLOTS[i][2]][st]; };
  const HERO = SLOTS.findIndex(function (s) { return s[4] === 'teal' && s[2] === 'peony'; });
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
    if (k && k.arm) { // ring bracket: the hoop crosses in front of the pot
      g.spr(pot, x, base, { anchor: 'bc' }); if (set) g.spr(set[frame], x + (o.dx || 0), base - pot.h + 3, { anchor: 'bc' }); g.spr(k.over, x - 14, base - 9); return;
    }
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
  /** Where the life layer may play at a given week: measured from SLOTS by the layer, plus the flowers it has no grids for. */
  const VISIT = [ // [from week, to week, species, container, x, y] middle of an open flower, by eye
    [9, 13, 'trough', 'zinc', 35, 27], [13, 99, 'trough', 'zinc', 41, 20], [15, 99, 'vio', 'cup', 249, 60], [14, 99, 'trail', 'rope', 172, 22],
  ];
  const anchorCache = {};
  /** wet: how many pots are watered. A visitor only calls on a plant that has had its water. */
  function anchors(week, wet) {
    const life = window.GH.life; if (!life) return null;
    const L = planted(week); if (wet !== undefined && wet < L.length) {
      const key = week + ':' + wet; if (anchorCache[key]) return anchorCache[key];
      const A = anchors(week), up = L.slice(0, wet), ok = function (q) { return up.indexOf(q.plant) >= 0; };
      return (anchorCache[key] = Object.assign({}, A, { flowers: A.flowers.filter(ok), bees: (A.bees || A.flowers).filter(ok), rims: A.rims.filter(ok), drips: A.drips.filter(ok), petals: (A.petals || []).filter(ok) }));
    }
    if (anchorCache[week]) return anchorCache[week];
    const A = Object.assign({}, life.sceneAnchors(week));
    A.flowers = A.flowers.filter(function (q) { return q.y < 118; }); // nobody flies in under the bench
    A.drips = A.drips.map(function (d) { const k = CONT[SLOTS[d.plant][4]]; return k && k.hang ? Object.assign({}, d, { y: d.y - 1 }) : d; }); // a basket does not bow, so the drop starts touching it
    VISIT.forEach(function (v, n) {
      if (week < v[0] || week >= v[1]) return;
      const i = SLOTS.findIndex(function (s) { return s[2] === v[2] && s[4] === v[3] && s[3] <= week; }); if (i < 0) return; // something else grows there
      A.flowers.push({ id: i + ':v' + n, plant: i, x: v[4], y: v[5] });
    });
    if (week >= 13 && /^fuchsia/.test(SLOTS[0][2]) && SLOTS[0][3] <= week) { // the right side is too full to read a butterfly: it comes to the fuchsia
      A.bees = A.flowers; A.flowers = [{ id: '0:leaf', plant: 0, x: 70, y: 18 }];
    }
    return (anchorCache[week] = A);
  }
  function dropOnGlass(g, x, f, off, loop, y0, y1) { // a bead gathers, then runs in whole steps
    y0 = y0 || 36; y1 = y1 || 98;
    const t = (f + off) % loop, y = y0 + ((t - 24) >> 1) * 2;
    if (t < 24) g.px(x, y0, C.paper);
    else if (y + 1 < y1) { g.px(x, y, C.paper); g.px(x, y + 1, C.paper); g.px(x + 1, y + 1, C.glass1); if (y > y0 + 4) g.px(x, y - 3, C.paper); }
  }
  function butterfly(g, f, path, map) {
    const t = f % LOOP, n = path.length;
    for (let i = 0; i < n - 1; i++) if (t >= path[i][0] && t < path[i + 1][0]) {
      const a = path[i], b = path[i + 1], k = Math.floor((t - a[0]) / 2) * 2 / (b[0] - a[0]);
      const x = Math.round(a[1] + (b[1] - a[1]) * k), y = Math.round(a[2] + (b[2] - a[2]) * k) + (a[1] === b[1] ? 0 : [0, -1, -2, -1][(t >> 1) & 3]);
      g.spr(S.fly[(a[1] === b[1] ? (t >> 3) : (t >> 1)) & 1], x, y);
    }
  }
  function rain(g, f, season, open) { // the rain day: only where there is open glass
    if (open) {
      const at = function (x, y) { return x >= 0 && x < W && y >= -OY && open[(y + OY) * W + x]; };
      if (season === 'winter') snow(g, f, at, C.paper); else streaks(g, f, 3, at); return;
    }
    streaks(g, f, 3, function (x, y) { if (y >= 112) return false; const c = g.get(x, y); return c === C.glass2 || c === C.glass1 || c === C.lav2; });
  }
  function canAt(g, x, y, k) { g.spr(S.can[k || 0], x - 4, y - 6 - 16); }

  const given = function (v) { return v !== undefined && v !== null; };
  /* ================= today's water =================
   * Every pot that is planted waits for water, in one fixed order: a walk round the room that starts at the can. The right end of
   * the bench, the riser behind it, the vine over it, the right shelves from the top down, the lemon, the floor from right to left,
   * the left end of the bench, up the left side, and last of all the first peony. So a half watered garden is upright on the
   * right and drooping on the left, and the last plant to stand is the one in the middle.
   */
  const ORDER = [31, 30, 29, 18, 17, 16, 15, 1, 4, 5, 6, 2, 12, 11, 10, 32, 24, 23, 22, 21, 20, 19, 27, 26, 25, 14, 13, 9, 8, 7, 3, 0, 28];
  const stAt = function (i, week) { const s = SLOTS[i]; return stageAt(week, s[3], s[6], s[7]); };
  const memo = function (fn, most) { let m = new Map(); return function () { const k = Array.prototype.join.call(arguments, '|') + '|' + (window.GH && window.GH.planting || ''); if (!m.has(k)) { if (m.size > most) m = new Map(); m.set(k, fn.apply(null, arguments)); } return m.get(k); }; };
  const planted = memo(function (week) { return ORDER.filter(function (i) { return stAt(i, week) >= 0; }); }, 60);
  /** How many pots are watered at a level. Any water at all shows in one pot; the last pot waits for 1. */
  function sceneWet(week, watered) {
    const n = planted(week).length; return n < 1 ? 0 : !given(watered) || watered >= 1 ? n : !(watered > 0) ? 0 : Math.min(n - 1, Math.max(1, Math.round(watered * n)));
  }

  /* ================= growth: what changed since the window was last open =================
   * [i] one pot after another in planting order, GSTEP ticks each: the old plant, then the new one rising out of the pot in two held
   * steps (a hanging one lets down its length), one row too tall, then at rest, with a sparkle. A new pot is set down instead.
   * More than six: the earlier changes go by first, one a tick, and the six latest get the full moment.
   */
  const GSTEP = 16, GFULL = 6;
  const growPlan = memo(function (week, from) {
    const L = []; SLOTS.forEach(function (s, i) { const a = stAt(i, from), b = stAt(i, week); if (b > a) L.push({ i: i, old: a, st: b, at: b === 4 && s[7] !== undefined ? s[7] : s[3] + STAGE_AGES[b], born: s[3] }); });
    L.sort(function (p, q) { return p.at - q.at || p.i - q.i; });
    const rest = L.slice(0, Math.max(0, L.length - GFULL)), full = L.slice(rest.length).sort(function (p, q) { return p.born - q.born || p.i - q.i; }), t0 = rest.length ? rest.length + 6 : 2, by = {};
    rest.forEach(function (q, n) { q.t = 2 + n; q.quick = 1; by[q.i] = q; }); full.forEach(function (q, n) { q.t = t0 + n * GSTEP; by[q.i] = q; });
    return { by: by, full: full, len: L.length ? t0 + full.length * GSTEP + 2 : 0 };
  }, 40);
  const sceneGrowLength = function (week, from) { return given(from) ? growPlan(week, from).len : 0; };
  const span = new WeakMap(); // first and last drawn row of a sprite
  function rows(sp) {
    let r = span.get(sp); if (r) return r; r = [sp.h, 0];
    for (let n = 0; n < sp.data.length; n++) if (sp.data[n]) { const y = Math.floor(n / sp.w); if (y < r[0]) r[0] = y; r[1] = y + 1; }
    span.set(sp, r); return r;
  }
  const part = new WeakMap();
  /** A plant part way to its new size: a standing one is still sunk `by` rows into the pot, a hanging one has only its first `by` rows. */
  function coming(sp, by, hang) {
    let m = part.get(sp); if (!m) part.set(sp, m = {}); const k = (hang ? 'h' : 's') + by; if (m[k]) return m[k];
    const d = new sp.data.constructor(sp.data.length);
    if (hang) d.set(sp.data.subarray(0, by * sp.w)); else d.set(sp.data.subarray(0, (sp.h - by) * sp.w), by * sp.w);
    return (m[k] = { w: sp.w, h: sp.h, data: d });
  }

  /* ================= one tick of the garden, as plain facts ================= */
  /** When a growth and a settle play, in absolute ticks: { growStart, growEnd, settleStart, settleEnd, end }. The settle waits for the
   *  growth: it starts at max(event.since, grow.since + sceneGrowLength). null for a part that is not given or has no since yet, and the
   *  settle has no start while a growth is still waiting for its own. end is the later of the two ends, null when nothing is scheduled. */
  function sceneSequence(week, o) {
    const gw = o && o.grow && given(o.grow.from) ? o.grow : null, ev = o && o.event, q = { growStart: null, growEnd: null, settleStart: null, settleEnd: null, end: null };
    if (gw && given(gw.since)) { q.growStart = gw.since; q.end = q.growEnd = gw.since + sceneGrowLength(week, gw.from); }
    if (ev && given(ev.since) && (!gw || given(gw.since))) { q.settleStart = gw ? Math.max(ev.since, q.growEnd) : ev.since; q.end = q.settleEnd = q.settleStart + sceneEventLength(week, ev.from, ev.to); }
    return q;
  }
  /** Ticks after the end of a sequence during which a visit that was hidden by it may still be going on: no visit lasts longer. Give the
   *  scene its event and grow until end + SCENE_TAIL; from then on the picture is the same with and without them. */
  const SCENE_TAIL = 340;
  /** Where the scene stands at tick f. wet = pots watered; ev/et = the settle and its tick; gr/gt = growth and its tick; S and E = the span
   *  of the whole sequence; was/from = the week and the level before it. */
  function nowOf(f, o) {
    const still = o.still && !o.loop, gw = !still && o.grow && given(o.grow.from) ? o.grow : null, ev = o.event, q = sceneSequence(o.week, still ? null : o);
    const N = { week: o.week, level: o.watered, ev: null, gr: null, S: Infinity, E: -Infinity, was: gw ? gw.from : o.week, from: ev ? ev.from : o.watered };
    if (q.end !== null) { N.S = q.growStart === null ? q.settleStart : q.growStart; N.E = q.end; }
    if (gw) {
      if (q.growStart === null || f < q.growStart) N.week = gw.from; else if (f < q.growEnd) { N.gr = growPlan(o.week, gw.from); N.gt = f - q.growStart; if (N.gt < 2) N.props = gw.from; }
    }
    if (ev) {
      N.level = ev.to;
      if (!still && (q.settleStart === null || f < q.settleStart)) N.level = ev.from;
      else if (!still && f < q.settleEnd) { N.ev = settlePlan(o.week, sceneWet(o.week, ev.from), sceneWet(o.week, ev.to), ev.to >= 1 && !(ev.from >= 1) ? 1 : 0); N.et = f - q.settleStart; N.level = ev.from; }
    }
    N.thirst = thirstLeft(o.thirst, N.level); N.list = planted(N.week); N.wet = N.ev ? N.ev.a : sceneWet(N.week, N.level);
    return N;
  }
  /** What the options add up to: { light, wet: rain or not }. An explicit light wins over the hour. With N, the light of that tick. */
  function lightOf(o, N) {
    const level = N ? N.level : o.watered; let light = given(o.light) ? o.light : given(o.hour) || given(level) ? lightFor(o.hour, level >= 1, o.season) : 0; const wet = !!o.rain || light === 3;
    if (N && N.ev && N.ev.gold && N.et >= N.ev.turn && !given(o.light)) light = turnToGold(light, N.et - N.ev.turn);
    // overcast: yesterday was missed and today is not half watered. The grey glass of a rain day with no rain; after dark it shows nothing.
    return { light: (wet || o.overcast) && dayish(light) ? 3 : light, wet: wet };
  }
  const WAKE = [['dry', 2], ['rise', 3], ['slack', 3], ['up', 4]], WAKEH = [['dry', 1], ['slack', 2], ['m1', 3], ['m2', 4], ['up', 4]], WAKEN = 16;
  const SLOW = 1440, CREEP = 720, TAGT = 480; // how often a plant moves by itself, the shaft crosses its few pixels, the tag turns: rarely, so the room is mostly still
  const creepAt = function (f, o) { const L = o.loop || CREEP; return [0, 1, 2, 3, 3, 2, 1, 0][Math.floor((((f % L) + L) % L) / (L / 8))]; };
  const tagAt = function (f, o) { const L = o.loop || TAGT, t = ((f % L) + L) % L, q = o.loop ? 0 : 90; return t > 100 + q && t < 106 + q || t > 112 + q && t < 120 + q ? 1 : 0; };
  /** One slot at one tick: { set, frame, soil, d: its swing, dx, dy }, or null when there is nothing there yet. */
  function lookOf(i, f, o, N, held) {
    const s = SLOTS[i], k = CONT[s[4]], hang = !!(k && k.hang), rest = o.still && !o.loop; let st = stAt(i, N.week), g = N.gr && N.gr.by[i], u = g ? N.gt - g.t : 0;
    if (g && (u < 0 || !g.quick && u < 3)) st = g.old;
    if (st < 0) return null;
    const n = N.list.indexOf(i), T = N.ev, bad = n < 0 || st < 1 ? 0 : healthOf(n, N.list.length, N.thirst);
    if (bad) { // it hangs its head, watered or not, until there has been enough study to get it up
      const own = setOf(i, st), sp = ail(own.dry || own.slack || own.rest, bad, !hang);
      return { set: { rest: sp, dry: sp }, frame: 'dry', soil: n < N.wet || T && T.land[i] !== undefined && N.et >= T.land[i] ? 'wet' : 'dry', d: hang ? STILL : null, dx: 0, dy: 0, bad: bad };
    }
    const w = T && T.land[i] !== undefined ? N.et - T.land[i] : null; let wet = n < N.wet, set = setOf(i, st), soil = 'moist', frame = null, d = null, dx = 0, dy = 0;
    if (w !== null) { wet = w >= WAKEN; if (w < 0) wet = false; else if (w < WAKEN) { frame = PX.seq(w, (hang ? WAKEH : WAKE).concat([['rest', 9]]), false); if (!set[frame]) frame = frame === 'rise' ? 'slack' : 'rest'; soil = 'wet'; } if (hang && w >= 0 && w < 36) d = PUSH[w >> 2]; }
    if (!frame) { if (!wet) { soil = 'dry'; frame = 'dry'; } else frame = rest || held || w !== null && w < 24 ? 'rest' : idleFrame(set, i, f, o.idle || SLOW); }
    if (g && !g.quick && u >= 3 && u < 13) {
      const to = set[wet ? 'rest' : 'dry'];
      if (g.old < 0) { frame = wet ? 'rest' : 'dry'; dy = u < 6 ? -4 : u < 8 ? -1 : 0; }
      else {
        if (g.old === 0 && st === 1 && !hang && window.GH.life && u < 9) return { set: null, frame: 'rest', soil: soil, d: null, dx: 0, dy: 0, spear: u < 6 ? 4 : 20 }; // a seed: the rolled leaf first
        const was = setOf(i, g.old)[wet ? 'rest' : 'dry'], A = rows(was), B = rows(to), p = u < 6 ? 0 : u < 9 ? 1 : 2;
        if (hang && B[1] > 14) frame = p < 2 ? coming(to, Math.max(8, Math.round(A[1] + (B[1] - A[1]) * (p ? 0.75 : 0.35))), 1) : wet ? 'up' : 'dry';
        else { const h = Math.max(3, B[1] - B[0] - (A[1] - A[0])); frame = p < 2 ? coming(to, Math.round(h * (p ? 0.3 : 0.65)), 0) : wet ? 'up' : 'dry'; }
      }
      if (typeof frame !== 'string') { set = { rest: set.rest, now: frame }; frame = 'now'; }
    }
    if (hang && !d) d = rest || held || g ? STILL : swingAt(i + 7, f, o.idle || SLOW);
    const P = o.pointer; if (P && !rest && !N.ev && !N.gr && given(P.since)) { // the plant under the pointer answers once
      const t = f - P.since; if (t >= 0 && t < 12 && sceneHit(N.week, P.x, P.y) === i) {
        if (hang) d = [[0, 1, 0], [0, 1, 1], [0, 0, 1]][t >> 2]; else if (frame === 'dry') dx = t < 3 ? 1 : t < 6 ? -1 : 0; else if (t < 6) frame = t < 3 ? 'up' : 's1'; }
    }
    return { set: set, frame: frame, soil: soil, d: d, dx: dx, dy: dy };
  }
  /** What the life layer plays. A visit that was on when a settle or a growth started flies on to its own end. Nothing begins while one
   *  runs, and what would by now be half way through when it is over stays away: the next to come is one that begins after the end. */
  function lifeAt(f, o, N, light) {
    const life = o.life && !(o.still) && window.GH.life; if (!life) return null;
    if (o.water) return life.ambient(f, anchors(o.week), { mode: 'garden', light: light });
    const at = function (week, level) { // nobody visits a plant that is poorly
      const n = planted(week).length, well = n - ailing(n, thirstLeft(o.thirst, level)).ill, wet = given(level) || o.event ? sceneWet(week, level) : undefined;
      return anchors(week, well < n ? Math.min(well, wet === undefined ? n : wet) : wet);
    }, opt = { mode: 'garden', light: light };
    if (!(f >= N.S && f < N.E + SCENE_TAIL)) return life.ambient(f, at(N.week, N.level), opt);
    opt.window = { start: N.S, end: N.E, before: at(N.was, N.from), light: lightOf(o, { level: N.from }).light };
    return life.ambient(f, at(N.props === undefined ? N.week : N.props, o.event ? o.event.to : o.watered), opt);
  }
  const sameCue = function (a, b) { // two ticks of the life layer that draw the same thing
    const eq = function (p, q) { if (p === q) return true; if (!p || !q || typeof p !== 'object' || typeof q !== 'object' || p.data) return false; const k = Object.keys(p); return k.length === Object.keys(q).length && k.every(function (n) { return n === 'part' ? p[n] === q[n] || !!p[n] === !!q[n] : eq(p[n], q[n]); }); };
    return a === b || !!a && !!b && ['behind', 'front', 'nudges', 'hold'].every(function (k) { return eq(a[k], b[k]); });
  };
  const hitMap = memo(function (week) { // whose pixel is it: the plants and pots at rest, and where a thirsty one hangs beside itself
    const own = new Int8Array(W * H).fill(-1), g = new PX.Surface(W, H);
    [0, 1].forEach(function (pass) { SLOTS.forEach(function (s, i) {
      const st = stAt(i, week), k = CONT[s[4]]; if (st < 0) return; g.d.fill(0); g.push(0, OY);
      if (k && k.hang) hung(g, s[0], s[1], s[4], setOf(i, st), pass ? 'dry' : 'rest', STILL, { soil: 'moist', seat: seatOf(s[2]) }); else potted(g, s[0], s[1], setOf(i, st), pass ? 'dry' : 'rest', { pot: s[4], small: s[5], noShadow: 1 });
      g.pop(); for (let n = 0; n < own.length; n++) if (g.d[n] && (!pass || own[n] < 0)) own[n] = i;
    }); });
    return own;
  }, 3);
  /** The slot under a point of the picture (art pixels, 0..320 by 0..180), or -1. One pixel of slack all round, or a stem could not be touched. */
  function sceneHit(week, x, y) {
    x = Math.floor(x); y = Math.floor(y); if (!(x >= 0 && y >= 0 && x < W && y < H)) return -1; const own = hitMap(week);
    for (const q of [[0, 0], [0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]]) { const a = x + q[0], b = y + q[1]; if (a >= 0 && b >= 0 && a < W && b < H && own[b * W + a] >= 0) return own[b * W + a]; }
    return -1;
  }
  const moonlit = new WeakMap(); // out of the lamp's reach at night a poppy's lit edge goes rose, or the flower sinks into the dark glass
  const poppyByMoon = function (sp) { let q = moonlit.get(sp); if (!q) { const a = PX.u32(C.terra3), b = PX.u32(C.rose4); moonlit.set(sp, q = { w: sp.w, h: sp.h, data: sp.data.map(function (v) { return v === a ? b : v; }) }); } return q; };
  /** The garden, 320 x 180. A pure function of the tick f and the options. o:
   *   week     0..16, fractions welcome
   *   hour     0..24 local time: picks the light through lightFor. Without it (and without light) it is day
   *   watered  0..1: how much of today is done. The first sceneWet(week, watered) pots of ORDER stand on dark soil, the rest droop over
   *            pale soil; 1 also turns the light to gold. Left out, everything is cared for and the light is the hour's
   *   event    { from, to, since }: the settle. Before tick since (or while it is null) the picture is the one for from; then the can goes
   *            round, sceneEventLength(week, from, to) ticks long; after that the picture is the one for to. It takes the place of watered
   *   grow     { from, since }: from = the week last seen. Until since the picture shows that week; then what changed grows, one pot
   *            at a time, sceneGrowLength(week, from) ticks long. With event as well, the settle starts when the growth is over
   *            Keep giving event and grow until sceneSequence(week, o).end + SCENE_TAIL: until then a visit that the sequence kept away
   *            stays away, so no creature appears in mid air. After that they make no difference and can go
   *   pointer  { x, y, since } in art pixels: the plant there answers once, starting at tick since
   *   rain     true: rain on the glass, in the hour's own light. By day that is the rain day, light 3
   *   light    a light id, which overrides the hour (dev panels)
   *   life     true: creatures and small events from GH.life       still  true: rest poses, no life, no settle, nothing moves
   *   loop, idle, water, behind, bare: for the scripted scenes below */
  function scene(g, f, o) {
    if (o.still && !o.loop) f = 0;
    const N = nowOf(f, o), wk = N.props === undefined ? N.week : N.props, lit = lightOf(o, N), light = lit.light, held5 = light > 4 ? heldFor(light, lit.wet, o.season) : null, house = held5 ? null : light === 3 && lit.wet ? rainHouse(o.season) : houseIn(light, o.season);
    g.d.set(held5 ? held5.key : house.d);
    g.push(0, OY);
    // the shaft creeps 1px at a time and back
    const creep = creepAt(f, o);
    if (light === 3 && lit.wet) rain(g, f, o.season, house.open);
    if (light === 2 && lit.wet && o.season === 'winter') snow(g, f, function (x, y) { return x >= 0 && x < W && y >= -OY && house.open[(y + OY) * W + x]; }, C.paper);
    else if (light === 2 && lit.wet) streaks(g, f, 2, function (x, y) { const c = g.get(x, y); return c === C.gold || c === C.terra4 || c === C.wood3; });
    if (light < 2 || light === 4) for (let y = 32; y < 112; y++) { // only the shaft's leading edge moves
      const x = 84 + ((y * 3) >> 2);
      for (let k = -3; k < creep; k++) { const c = g.get(x + k, y), up = light === 4 ? (c === C.glass3 ? C.lav3 : c === C.lav3 ? C.rose4 : null) : c === C.glass3 ? C.glass4 : c === C.glass2 ? C.glass3 : null; if (up) g.px(x + k, y, up); } // one tone up the hour's own ramp
    }
    if (!held5 && !o.bare) lampAt(g, LAMP.x, LAMP.y, LAMPOFF[light]); // hanging there all day, lit from evening
    // visitors and small events, when the caller asks for them and gh-life.js is loaded
    const life = window.GH.life, now = lifeAt(f, o, N, light);
    const held = function (i) { return !!now && now.hold.indexOf(i) >= 0; };
    if (now) life.paint(g, now, 'behind');
    // what is waiting: stacks of empty pots, seed packets, a tray
    const emptyStack = function (x, base, n) { g.spr(POTB.clay.moist, x, base - 15); for (let i = 1; i < n; i++) g.spr(S.empty, x, base - 13 - i * 4); };
    if (wk < 3.8) { g.spr(S.packet, 9, SH1 - 10); g.spr(S.packet2, 20, SH1 - 10); g.spr(POTSM.clay.dry, 44, SH1, { anchor: 'bc' }); }
    if (wk < 3) { g.spr(S.packet, 9, SH2 - 10); if (wk < 1.7) { g.spr(S.packet2, 21, SH2 - 10); g.spr(S.packet, 33, SH2 - 10); } }
    if (wk < 2.5) g.spr(POTSM.clay.dry, 232, SH2, { anchor: 'bc' });
    if (wk < 7) g.spr(POTSM.lilac.dry, 252, SH2, { anchor: 'bc' });
    if (wk < 9) emptyStack(182, FLOOR, wk < 3 ? 5 : 2);
    if (wk < 13) emptyStack(72 + 24, FLOOR, wk < 3 ? 4 : 3);
    if (wk < 3) { emptyStack(64, FLOOR, 2); emptyStack(202, BENCH, 4); }
    if (wk < 9) { g.spr(S.tray, 130, FLOOR - 3); if (wk > 2) { [134, 140, 146].forEach(function (x) { g.px(x, FLOOR - 4, C.leaf4); g.px(x + 1, FLOOR - 5, C.leaf4); g.px(x - 1, FLOOR - 5, C.leaf5); }); } }
    g.spr(S.sack, 34, FLOOR - 16);
    g.spr(S.crate, 224, FLOOR - 9); if (wk < 12) g.spr(S.bulbs, 227, FLOOR - 11);
    if (wk < 0.6 && SLOTS[32][3] <= 16) { potted(g, 296, 165, null, 'rest', { pot: 'tub', soil: 'dry' }); } // the tub waits, empty
    // plants, back to front. Hanging things first, then whatever the caller puts behind the riser, then the rest.
    let behind = o.behind;
    SLOTS.forEach(function (s, i) {
      const k = CONT[s[4]], hang = k && k.hang; let q;
      if (behind && !hang) { behind(g); behind = null; }
      if (s[2] === 'pea' && s[3] <= 16) [-8, 0, 7].forEach(function (d, n) { g.line(s[0] + d, RAIL + 2, s[0] + [-3, 0, 3][n], STEP - 15, C.wood3); }); // its strings are up from the first day
      if (o.water) {
        const st = stAt(i, wk); if (st < 0) return;
        const plan = o.water(i, s), set = plan && plan.hero !== undefined ? HEROF[plan.hero] : setOf(i, st);
        const frame = plan && plan.frame ? plan.frame : o.still || held(i) ? 'rest' : idleFrame(set, i, f, o.idle);
        q = { set: set, frame: frame, soil: plan ? plan.soil : 'moist', d: plan && plan.swing || (o.still || held(i) || plan && plan.frame ? STILL : swingAt(i + 7, f, o.idle)), dx: 0, dy: 0 };
      } else q = lookOf(i, f, o, N, held(i));
      if (!q) return;
      if (hang) { hung(g, s[0] + q.dx, s[1] + q.dy, s[4], q.set, q.frame, q.d, { soil: q.soil, seat: seatOf(s[2]) }); return; }
      if (i === HERO) { g.rect(101, BENCH - 6, 27, 2, light === 2 ? C.cream : C.terra4); g.rect(101, BENCH - 4, 27, 1, C.wood1); g.rect(103, BENCH - 3, 23, 3, C.dark); g.rect(103, BENCH - 3, 4, 4, C.wood2); g.rect(122, BENCH - 3, 4, 4, C.wood2); g.hline(107, BENCH, 26, C.wood1); }
      let set = q.set; if (set && light === 6 && (s[2] === 'poppy' || s[2] === 'spoppy') && zoneAt(s[0], s[1] - 40, 1) === 2) { set = {}; set[q.frame] = poppyByMoon(q.set[q.frame]); }
      potted(g, s[0], s[1] + q.dy, set, q.frame, { pot: s[4], small: s[5], noShadow: i === HERO || q.dy, soil: q.soil, dx: q.dx });
      if (q.spear) life.paint(g, life.unfurl(q.spear, { x: s[0], y: STOP[i].y }), 'front');
      if (i === HERO) g.spr(S.tag[tagAt(f, o)], s[0] + 4, s[1] - 9);
    });
    if (wk < 3) { g.spr(S.tray, 7, BENCH - 3); g.spr(S.trowel, 172, BENCH - 3); }
    if (!o.water && !N.ev) canAt(g, RESTX, BENCH, 0);
    if (now) { life.applyNudges(g, N.gr ? now.nudges.filter(function (n) { const c = N.gr.by[n.plant]; return !c || N.gt < c.t; }) : now.nudges); /* not on a plant that has just grown */ life.paint(g, now, 'front'); }
    if (N.gr) sparkles(g, N, light);
    if (N.ev) drawSettle(g, N.ev, N.et, o.week);
    if (light === 2) { const m = {}; m[C.leaf5] = C.gold; g.remap(0, -OY, W, H, m); }
    if (held5) settleDark(g, held5, light, lit.wet ? f : null, o.season);
    g.pop();
  }
  /** False only when scene(f + 1) is the same picture as scene(f). Compares what each tick is made of, so it may say true for two equal pictures. */
  function sceneBusy(f, o) {
    if (o.water || o.behind) return true;
    if (o.still && !o.loop) return false;
    const N = nowOf(f, o), M = nowOf(f + 1, o); if (f + 1 >= N.S && f < N.E) return true; // a settle or a growth is on, or starts next
    const lit = lightOf(o, N); if (lit.wet) return true;
    if (dayish(lit.light) && creepAt(f, o) !== creepAt(f + 1, o) || tagAt(f, o) !== tagAt(f + 1, o)) return true;
    const a = lifeAt(f, o, N, lit.light), b = lifeAt(f + 1, o, M, lit.light); if (!sameCue(a, b)) return true;
    return SLOTS.some(function (s, i) {
      const p = lookOf(i, f, o, N, !!a && a.hold.indexOf(i) >= 0), q = lookOf(i, f + 1, o, M, !!b && b.hold.indexOf(i) >= 0);
      return p !== q && (!p || !q || p.frame !== q.frame || p.d !== q.d || p.dx !== q.dx || p.dy !== q.dy);
    });
  }
  const FLYPATH = [[0, 330, 60], [40, 176, 44], [52, 128, 50], [100, 128, 50], [124, 90, 90], [150, 84, 96], [196, 84, 96], [239, -10, 40]];
  function hero(g, f) { scene(g, f, { week: 9, life: 1 }); }


  /* ================= the watering demo: one 256-tick day, week 9 =================
   * A scripted loop for the dev board and the mockup. The real garden waters every planted pot: see ORDER, sceneWet and the settle.
   * In this loop only the bench row and the two baskets over it go dry. Nothing changes without a cause on screen,
   * and only things that honestly reverse overnight are allowed in here: soil, posture, light.
   */
  const TL = 256;
  const RIDE = BENCH - 6; // base of the can while it travels: level with the pots, below the blooms
  const tipOf = function (g) { for (let x = 0; x < g[0].length; x++) for (let y = 0; y < g.length; y++) if (g[y][x] !== '.') return [x, y + 1]; };
  const TIP2 = tipOf(CANS[2]);
  // [slot x, walk ticks, pour ticks, spout x and y from the middle of the soil]. The bench first, the first peony last.
  const ROUND = [[226, 3, 6, 11, -10], [196, 4, 6, 11, -10], [171, 4, 6, 10, -6], [72, 9, 6, 7, -8], [44, 4, 6, 9, -6], [14, 4, 6, 8, -9], [114, 9, 8, 8, -8]];
  /* The way up to the baskets: out into the clear glass right of the first peony, where nothing overlaps the can,
   * so it can pass from in front of the plants to behind them unseen; up, along under the rail, and down on the right. */
  const GAP = [124, 125], UPS = [
    { x: 82, dx: 11, dy: -11, path: [[126, 100], [126, 58], [110, 24]], n: 12 },
    { x: 184, dx: 11, dy: -10, path: [[130, 10]], n: 11 },
  ], DOWN = [[222, 12], [230, 40], [234, 100]];
  const RESTX = 243; // where the can is left
  /** The can, written down tick by tick: path = [x, y, pose, pouring, behind?, soil x, soil y, first pour tick, mirrored?]. */
  function canRoute() {
    const T = []; let at = [RESTX, RIDE], face = 0;
    const R = {
      path: T, lands: [],
      wait: function (n, y) { for (let i = 0; i < n; i++) T.push([RESTX, y, 0, 0]); },
      // a move eases out of rest and into the next stop, in whole pixels, along straight legs
      go: function (pts, n, back, turn) {
        const P = [at].concat(pts), L = P.slice(1).map(function (p, i) { return Math.hypot(p[0] - P[i][0], p[1] - P[i][1]); }), sum = L.reduce(function (a, b) { return a + b; }, 0);
        for (let k = 1; k <= n; k++) {
          const u = k / n; let d = u * u * (3 - 2 * u) * sum, i = 0;
          while (i < L.length - 1 && d > L[i]) d -= L[i++];
          const e = L[i] ? Math.min(1, d / L[i]) : 1, step = [Math.round(P[i][0] + (P[i + 1][0] - P[i][0]) * e), Math.round(P[i][1] + (P[i + 1][1] - P[i][1]) * e), 0, 0, back];
          if (turn !== undefined && 2 * k >= n) face = turn; if (face) step[8] = 1;
          T.push(step);
        }
        at = P[P.length - 1];
      },
      // at the stop: tilt, pour, let the last of it fall, tilt back
      water: function (sx, sy, dx, dy, n, up) {
        const to = canX(sx, dx, face), y = sy + dy - TIP2[1] + 22, mid = up ? y : (y + RIDE) >> 1, push = function (c) { if (face) c[8] = 1; T.push(c); };
        push([to, mid, 1, 0, up]); R.lands.push(T.length + 3); const t0 = T.length;
        for (let k = 0; k < n; k++) push([to, y, 2, 1, up, sx, sy, t0]);
        push([to, y, 2, 2, up, sx, sy, t0]); push([to, y, 2, 3, up, sx, sy, t0]); push([to, mid, 1, 0, up]); at = [to, mid];
      },
    };
    return R;
  }
  /** Where the can stands so that its spout ends dx to the right of the soil, or to the left when it is mirrored. */
  const CANW = S.can[0].w, canX = function (sx, dx, face) { return face ? sx - dx - (CANW - 1 - TIP2[0]) + 4 : sx + dx - TIP2[0] + 4; };
  let PARK = 0; // the tick the can is back at rest
  const RIM = {}; // tick the water lands, per slot x
  const CANT = (function () {
    const R = canRoute(), T = R.path;
    R.wait(10, BENCH); R.wait(1, BENCH - 3);
    ROUND.forEach(function (r) {
      const slot = SLOTS.find(function (s) { return s[0] === r[0] && s[1] >= BENCH - 6 && s[1] <= BENCH; });
      R.go([[canX(r[0], r[3], 0), RIDE]], r[1], 0); R.water(r[0], slot[1] - 14, r[3], r[4], r[2], 0); RIM[r[0]] = R.lands[R.lands.length - 1];
    });
    R.go([GAP], 2, 0);
    UPS.forEach(function (u) {
      const sy = SLOTS.find(function (s) { return s[0] === u.x && s[1] < 40; })[1] + 1;
      R.go(u.path.concat([[canX(u.x, u.dx, 0), sy + u.dy - TIP2[1] + 22]]), u.n, 1); R.water(u.x, sy, u.dx, u.dy, 8, 1); RIM[u.x] = R.lands[R.lands.length - 1];
    });
    R.go(DOWN.concat([[RESTX, RIDE]]), 13, 1);
    R.wait(1, BENCH - 3);
    PARK = T.length;
    R.wait(TL - T.length, BENCH);
    return T;
  })();
  const WT = SLOTS.map(function (s) { return s[1] === BENCH || s[1] === BENCH - 6 || s[4] === 'moss' || s[4] === 'rope' ? RIM[s[0]] : undefined; });
  const HEROW = WT[HERO], GOLD = PARK + 7, MORNING = GOLD + 40, NEXT = MORNING + 6, DAWN = MORNING + 3; // night runs from MORNING to NEXT, and is fully dark either side of DAWN
  const lightAt = function (t) { return t < PARK + 2 ? 4 : t < GOLD - 3 ? 0 : t < GOLD ? 1 : t < DAWN ? 2 : 4; };
  /** The arc the water takes from the spout to the soil: level at first, then falling. One [x, y] per pixel of path. */
  function arcOf(dx, dy) {
    const P = []; let px = 0;
    for (let y = 0; y <= dy; y++) { const x = Math.round(dx * Math.sqrt(y / dy)); for (let q = Math.min(px + 1, x); q <= x; q++) P.push([-q, y]); if (x === px && y) P.push([-x, y]); px = x; }
    return P;
  }
  function pour(g, c, t) {
    const m = c[8] ? -1 : 1, x = c[0] - 4 + (c[8] ? CANW - 1 - TIP2[0] : TIP2[0]), y = c[1] - 22 + TIP2[1], P = arcOf(m * (x - c[5]), c[6] - y), n = P.length, k = t - c[7];
    const from = c[3] === 2 ? Math.floor(n / 3) : c[3] === 3 ? Math.floor(n * 2 / 3) : 0, to = c[3] === 1 ? Math.min(n, Math.ceil(n * (k + 1) / 3)) : n;
    for (let i = from; i < to; i++) { // a two-tone rope of water with lights running down it
      const a = x + m * P[i][0], b = y + P[i][1], lit = ((i - t * 2) % 7 + 7) % 7;
      g.px(a, b, lit < 3 ? C.paper : C.glass2); g.px(a, b + 1, C.glass1);
      if (i > n / 3) g.px(a - 1, b, lit < 2 ? C.paper : C.glass1);
      if (i > n / 2) g.px(a + 1, b + 1, C.glass1);
    }
    if (to === n) SPLASH[t & 1].forEach(function (q) { g.px(c[5] + q[0], c[6] + q[1], C.paper); g.px(c[5] + q[0], c[6] + q[1] + 1, C.glass1); });
  }
  const SPLASH = [[[-5, -2], [3, -3], [-2, -4]], [[-7, 0], [5, -1], [0, -5]]];
  /* a watered basket drips, with the life layer's drop: [ticks after the water lands, x, y it leaves, y it lands on, on a leaf?] */
  const DRIPS = { moss: [[18, 88, 38, 129, 0], [28, 82, 40, 70, 1], [42, 88, 38, 129, 0]], rope: [[18, 184, 37, 59, 1], [28, 184, 37, 59, 1], [42, 184, 37, 59, 1]] };
  function drips(g, t, i) {
    const life = window.GH && window.GH.life, L = DRIPS[SLOTS[i][4]]; if (!life || !L || WT[i] === undefined) return;
    L.forEach(function (d) { const k = t - WT[i] - d[0]; if (k >= 0) life.paint(g, life.drip(k + 24, { x: d[1], y: d[2], y1: d[3], soft: d[4] }), 'front'); }); // it joins the drop when it is already fat
  }
  const PUSH = [[1, 0, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1], [0, 0, 1], [-1, 0, 0], [-1, -1, 0], [0, -1, -1], [0, 0, -1]]; // the water sets a basket swinging
  /* ================= the settle: today's new water, any week, any run of pots =================
   * Up to six pots get a visit each: the can travels, tips, pours for five ticks, and is on its way before the plant is up. More than
   * six: the first four get the visit, and the rest are watered behind the can, a big drop into each pot in quick order.
   */
  const VISITS = 6, FIRST = 4, POURT = 5;
  /** Middle of the soil a stop is aimed at, and how the can stands to it: { x, y, dx, dy, face }. The cloche keeps its glass on, so it is never a stop. */
  const STOP = SLOTS.map(function (s) {
    const k = CONT[s[4]], hang = k && k.hang, h = k && !hang && !k.arm && s[4] !== 'cloche' ? k.spr.moist.h : s[5] ? 12 : 16;
    return { x: s[0], y: hang ? s[1] + 1 : s[1] - h + 2, dx: s[5] ? 8 : 10, dy: -9, face: s[0] > 275 ? 1 : 0, shut: s[4] === 'cloche' };
  });
  const SOAK = 36; // a basket swings this long after its water
  const settlePlan = memo(function (week, a, b, gold) {
    const run = planted(week).slice(a, b), P = { a: a, b: b, gold: gold, land: {}, drop: {}, path: null, len: 0, turn: 0 }; if (!run.length) return P;
    const full = run.length > VISITS ? FIRST : run.length, R = canRoute(); let end = 0, last = 0;
    const lands = function (i, t) { P.land[i] = t; const k = CONT[SLOTS[i][4]]; end = Math.max(end, t + (k && k.hang ? SOAK : WAKEN + 8)); };
    R.wait(3, BENCH); R.wait(1, BENCH - 1); R.wait(1, BENCH - 3);
    let from = [RESTX, RIDE], late = [];
    run.forEach(function (i, n) {
      const q = STOP[i]; if (n >= full || q.shut) { late.push(i); return; }
      const to = [canX(q.x, q.dx, q.face), q.y + q.dy - TIP2[1] + 22], d = Math.hypot(to[0] - from[0], to[1] - from[1]);
      R.go([to], Math.max(4, Math.min(11, Math.round(d / 11))), 0, q.face); R.water(q.x, q.y, q.dx, q.dy, POURT, 1); last = R.lands[R.lands.length - 1]; lands(i, last); from = to;
    });
    const home = Math.hypot(from[0] - RESTX, from[1] - RIDE); if (home > 1 || R.lands.length) R.go([[RESTX, RIDE]], Math.max(4, Math.min(13, Math.round(home / 11))), 0, 0);
    R.wait(1, BENCH - 3); P.path = R.path;
    const gap = Math.min(4, 38 / Math.max(1, late.length)); late.forEach(function (i, n) { const t = Math.max(last, 6) + 7 + Math.round(n * gap); P.drop[i] = 1; lands(i, t); });
    P.turn = Math.max(end, P.path.length) + 4; P.len = P.turn + (gold ? 5 : 0); if (!gold) P.len -= 4;
    return P;
  }, 40);
  /** Ticks from the start of a settle until the picture is simply the one for `to`. 0 when no new pot is earned. */
  const sceneEventLength = function (week, from, to) { return settlePlan(week, sceneWet(week, from), sceneWet(week, to), to >= 1 && !(from >= 1) ? 1 : 0).len; };
  const BLOB = [[0, -1, 'glass1'], [0, 0, 'glass1'], [-1, 1, 'glass1'], [0, 1, 'paper'], [1, 1, 'glass1'], [-1, 2, 'glass1'], [0, 2, 'paper'], [1, 2, 'lav2'], [0, 3, 'glass1']], BFALLS = [-22, -19, -14, -7];
  function drawSettle(g, P, t, week) {
    const life = window.GH.life, A = life && anchors(week), c = P.path[t] || [RESTX, BENCH, 0, 0];
    Object.keys(P.land).forEach(function (n) {
      const i = +n, k = t - P.land[i], q = STOP[i];
      if (P.drop[i] && k >= -4 && k < 0) BLOB.forEach(function (b) { g.px(q.x + b[0], q.y + BFALLS[k + 4] + b[1], C[b[2]]); });
      if (P.drop[i] && k >= 0 && k < 4) SPLASH[k >> 1].forEach(function (b) { g.px(q.x + b[0], q.y + b[1], C.paper); g.px(q.x + b[0], q.y + b[1] + 1, C.glass1); });
      const hang = CONT[SLOTS[i][4]] && CONT[SLOTS[i][4]].hang, d = hang && A && k >= 8 && A.drips.find(function (e) { return e.plant === i; }); // a watered basket lets one drop go
      if (d) life.paint(g, life.drip(k + 14, Object.assign({}, d, { soft: 1 })), 'front');
    });
    g.spr(c[8] ? CANF[c[2]] : S.can[c[2]], c[0] - 4, c[1] - 22); if (c[3]) pour(g, c, t);
  }
  const CANF = S.can.map(function (sp) { const d = new sp.data.constructor(sp.data.length); for (let y = 0; y < sp.h; y++) for (let x = 0; x < sp.w; x++) d[y * sp.w + x] = sp.data[y * sp.w + sp.w - 1 - x]; return { w: sp.w, h: sp.h, data: d }; });
  const TWINKLE = ['.....\n.....\n..W..\n.....\n.....', '.....\n..W..\n.WyW.\n..W..\n.....', '..W..\n..y..\nWyyyW\n..y..\n..W..', '..W..\n.....\nW...W\n.....\n..W..'].map(function (t) { return [spr(grid(t), { W: C.ochre, y: C.gold }), spr(grid(t), { W: C.gold, y: C.paper })]; });
  /** The sparkle that goes with a plant's new size: at its shoulder, then over its top. Ochre against daylight, gold against the dark. */
  function sparkles(g, N, light) {
    N.gr.full.forEach(function (q) {
      const u = N.gt - q.t - 5, s = SLOTS[q.i], k = CONT[s[4]], hang = k && k.hang; if (u < 0 || u >= 11) return;
      const dry = N.list.indexOf(q.i) >= N.wet, sp = setOf(q.i, q.st)[dry ? 'dry' : 'rest'], r = rows(sp), top = hang ? s[1] - 6 : s[1] - (STOP[q.i].y ? s[1] - STOP[q.i].y : 14) - (r[1] - r[0]);
      [[0, -7, 4], [3, 8, -1]].forEach(function (e) { const n = (u - e[0]) >> 1; if (u >= e[0] && n < 4) g.spr(TWINKLE[n][light > 4 ? 1 : 0], Math.max(4, Math.min(W - 5, s[0] + e[1])), top + e[2], { anchor: 'c' }); });
    });
  }
  /* the day ends in a short night: dusk, night, dark, dark, night, dusk, one tick each */
  const nightMap = function (rows) { const m = {}; rows.forEach(function (q) { q[0].split(' ').forEach(function (k) { m[C[k]] = C[q[1]]; }); }); return m; };
  const DUSK = nightMap([['paper rose4', 'lav3'], ['glass4 glass3 cream gold lav3', 'lav2'], ['glass2 glass1 terra4 lav2', 'lav1'], ['lav1 rose1', 'plum'], ['wood3', 'wood2'], ['wood2', 'wood1'], ['wood1 terra1', 'dark'],
    ['terra3', 'terra2'], ['terra2 poppy', 'terra1'], ['leaf5 leaf4', 'leaf3'], ['leaf3', 'leaf2'], ['leaf2', 'leaf1'], ['butter', 'ochre'], ['ochre', 'terra2'], ['rose3', 'rose2'], ['rose2', 'rose1']]);
  const NIGHT = nightMap([['paper lav3', 'lav1'], ['glass4 glass3 glass2 glass1 cream gold terra4 lav2 lav1 rose3 rose2 rose1', 'plum'], ['rose4', 'rose1'], ['wood3 wood2 wood1 terra3 terra2 terra1 poppy plum', 'dark'], ['leaf5 leaf4 leaf3 leaf2', 'leaf1'], ['butter ochre', 'terra1']]);
  function watering(g, f) {
    const t = ((f % TL) + TL) % TL, c = CANT[t];
    const drawCan = function (gg) { canAt(gg, c[0], c[1], c[2]); if (c[3]) pour(gg, c, t); };
    scene(g, t, { week: 9, bare: 1, loop: TL, idle: TL, light: lightAt(t), behind: function (gg) { if (c[4]) drawCan(gg); }, water: function (i) {
      if (WT[i] === undefined) return { soil: 'moist', frame: i % 3 ? 'rest' : null }; // a third of the rest keep their idle, so the can stays the loudest thing
      const w = t - WT[i], r = {};
      if (t >= DAWN) return { soil: 'dry', frame: 'slack' }; // swapped while the scene is dark
      r.soil = w < 0 ? 'dry' : 'wet';
      if (CONT[SLOTS[i][4]] && CONT[SLOTS[i][4]].hang) r.frame = w < 1 ? 'slack' : w < 4 ? 'm1' : w < 8 ? 'm2' : w < 10 ? 'half' : w < 14 ? 'up' : 'rest';
      else r.frame = w < 2 ? 'slack' : w < 5 ? 'dip' : w < 7 ? 'half' : w < 11 ? 'up' : 'rest';
      if (w >= 0 && w < 36) r.swing = PUSH[w >> 2];
      return r;
    } });
    g.push(0, OY); if (!c[4]) drawCan(g); SLOTS.forEach(function (s, i) { drips(g, t, i); }); g.pop();
    const n = t < MORNING || t >= NEXT ? 0 : [1, 2, 3, 3, 2, 1][t - MORNING];
    if (n === 3) g.rect(0, 0, W, H, C.dark); else if (n) g.remap(0, 0, W, H, n === 1 ? DUSK : NIGHT);
  }

  /* ================= the growth moment: plays once, then an obvious cut ================= */
  const GROW = 108; // 6 blank, 14 held in bud, then the opening, then a long hold
  let growOff = null;
  function growthMoment(g, f) {
    const t = (((f + 6) % GROW) + GROW) % GROW; // the dark beat comes last
    if (t < 6) { g.rect(0, 0, g.w, g.h, C.dark); if (t > 1) { const w = (t - 1) * 5; g.rect((g.w >> 1) - 12, g.h >> 1, 25, 1, C.wood1); g.rect((g.w >> 1) - 12, g.h >> 1, w, 1, C.cream); } return; }
    if (!growOff) growOff = new PX.Surface(W, H);
    growOff.ox = growOff.oy = 0; growOff._stack.length = 0;
    const o = t - 20, n = o < 0 ? 0 : Math.min(6, 1 + Math.floor(o / 4));
    const fr = o >= 0 && o < 24 && o % 4 === 0 ? 'up' : 'rest';
    scene(growOff, t, { week: 9, bare: 1, still: 1, loop: GROW * 2, water: function (i) { return { soil: 'moist', frame: i === HERO ? fr : null, hero: i === HERO ? n : undefined }; } });
    growOff.push(0, OY); [[8, 128, 62], [14, 98, 66], [20, 112, 76], [26, 134, 82], [30, 113, 54]].forEach(function (q) { const k = (o - q[0]) >> 1; if (o >= q[0] && k < 4) growOff.spr(SPARK[k], q[1], q[2], { anchor: 'c' }); }); growOff.pop();
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) g.d[y * g.w + x] = growOff.d[(y + 48) * W + x + 64];
  }

  const clockPanel = function (label, o, caption) { return { label: label, w: W, h: H, scale: 2, caption: caption, draw: function (g, f) { scene(g, f, Object.assign({ week: 9, life: 1 }, typeof o === 'function' ? o(f) : o)); } }; };

  /* ---- the garden's own states and events, for the dev board ---- */
  let side = null;
  const levels = function (week) { // nothing watered, half, all, side by side
    return { label: 'Watered 0, half, all: week ' + week, w: W * 3 + 8, h: H, scale: 1, caption: 'Thirsty plants droop over pale soil. The order runs from the right of the bench round the room to the first peony. All watered is gold.',
      draw: function (g, f) { if (!side) side = new PX.Surface(W, H); g.rect(0, 0, g.w, g.h, C.dark); [0, 0.5, 1].forEach(function (d, n) { side.ox = side.oy = 0; side._stack.length = 0; scene(side, f, { week: week, watered: d, life: 1 }); for (let y = 0; y < H; y++) g.d.set(side.d.subarray(y * W, y * W + W), y * g.w + n * (W + 4)); }); } };
  };
  /** A loop round one event: 24 ticks of before, the event, 60 of after. */
  const replay = function (label, o, caption) {
    const ev = o.event, gr = o.grow, len = (gr ? sceneGrowLength(o.week, gr.from) : 0) + (ev ? sceneEventLength(o.week, ev.from, ev.to) : 0);
    return { label: label, w: W, h: H, scale: 2, caption: caption + ' ' + len + ' ticks.', draw: function (g, f) {
      const n = len + 84, k = ((f % n) + n) % n, q = Object.assign({}, o); if (ev) q.event = Object.assign({ since: 24 }, ev); if (gr) q.grow = Object.assign({ since: 24 }, gr); scene(g, k, q);
    } };
  };

  /* ================= study panels: a short length of bench against the glass ================= */
  const studies = {};
  function study(g, base, bars, light) {
    const key = g.w + ':' + base + ':' + (light || 0);
    if (!studies[key]) {
      const b = new PX.Surface(g.w, g.h);
      garden(b, g.w, base);
      shaft(b, -20, 26, 0, base); shaft(b, 84, 34, 0, base); shaft(b, 190, 18, 0, base);
      bars.forEach(function (x) { bar(b, x, 0, base, 3); });
      b.rect(0, base - 11, g.w, 3, C.paper); b.hline(0, base - 8, g.w, C.glass1);
      b.rect(0, base - 7, g.w, 9, C.wood3); b.hline(0, base - 7, g.w, C.wood2);
      for (let i = 0; i < g.w; i += 47) { b.hline(i + 5, base - 3, 25, C.wood2); }
      b.hline(0, base + 2, g.w, C.terra4); b.rect(0, base + 3, g.w, g.h - base, C.wood1); b.hline(0, base + 3, g.w, C.wood2);
      studies[key] = b;
    }
    g.d.set(studies[key].d);
  }
  function label(g, str, x, y) {
    if (str.indexOf(' ') > 0 && str.length > 10) { const k = str.indexOf(' '); label(g, str.slice(0, k), x, y); label(g, str.slice(k + 1), x, y + 7); return; }
    g.text(str, x - (PX.textWidth(str) >> 1), y, C.cream); }
  function growth(g, f) {
    study(g, 92, [-1, 44, 89, 134, 179]);
    [['planted', 22], ['sprout', 64], ['bud', 106], ['bloom', 150], ['flourish', 196]].forEach(function (q, i) {
      potted(g, q[1], 92, SET.peony[i], idleFrame(SET.peony[i], i + 20, f, 160), { pot: i === 4 ? 'teal' : 'clay' }); label(g, q[0], q[1], 98);
    });
  }
  function species(g, f) {
    study(g, 82, [-1, 40, 84, 128, 172, 216]);
    [['peony', 'peony', 20], ['poppy', 'poppy', 63], ['lav', 'lavender', 106], ['daisy', 'oxeye daisy', 150], ['glory', 'morning glory', 196]].forEach(function (q, i) {
      potted(g, q[2], 82, SET[q[0]][3], idleFrame(SET[q[0]][3], i + 40, f, 160)); label(g, q[1], q[2], 88);
    });
  }
  function states(g, f) {
    study(g, 82, [33, 73, 113, 147, 180, 212]);
    const B = 82;
    potted(g, 18, B, SET.peony[3], idleFrame(SET.peony[3], 3, f, 160)); label(g, 'lush', 18, 88);
    potted(g, 56, B, SET.tired, swayFrame(9, f, 240)); label(g, 'tired', 56, 88);
    potted(g, 96, B, SET.wilt, f % 48 < 40 ? 'rest' : 's1'); label(g, 'wilting', 96, 88);
    potted(g, 131, B, null, 'rest', { small: 1 }); g.spr(f % 36 < 30 ? S.weed : S.weed1, 131, B - 9, { anchor: 'bc' }); label(g, 'weed', 131, 88);
    potted(g, 166, B, SET.sdaisy[2], 'rest', { small: 1 });
    [[155, 1], [177, 0], [170, 2]].forEach(function (q, i) { g.spr(((f + i * 7) % 60) < 8 ? S.tuft1 : S.tuft, q[0], B + 2 - (i === 1 ? 1 : 0), { anchor: 'bc' }); }); label(g, 'long grass', 166, 88);
    potted(g, 206, B, SET.slav[2], 'rest', { small: 1 });
    [[190, B - 2, 0], [196, B - 1, 2], [213, B - 1, 0], [218, B - 3, 1], [201, B, 1], [208, B, 0]].forEach(function (q) { g.spr(S.litter[q[2]], q[0], q[1] - 1); }); label(g, 'litter', 206, 88);
    potted(g, 234, B, SET.peony[2], 'slack', { soil: 'dry' }); canAt(g, 250, B, 0); label(g, 'thirsty', 250, 88);
  }

  /* ================= study sheets for this round ================= */
  function wallStudy(g, base, bars) { study(g, base, bars); }
  const TIDY = 3;
  function contSheet(g, f) { // every container, each planted with what suits it
    const key = 'cont'; if (!studies[key]) {
      const b = studies[key] = new PX.Surface(g.w, g.h);
      garden(b, g.w, 96); shaft(b, 10, 26, 0, 90); shaft(b, 150, 30, 0, 90); shaft(b, 250, 20, 0, 90);
      [38, 92, 150, 204, 262].forEach(function (x) { bar(b, x, 0, 90, 3); }); bar(b, 199, 0, 90, 6);
      b.hline(0, 5, g.w, C.wood1); b.hline(0, 6, g.w, C.dark);
      b.rect(0, 88, g.w, 12, C.wood1);
      b.rect(0, 100, g.w, 90, C.glass3); [40, 88, 134, 178, 262].forEach(function (x) { bar(b, x, 100, 186, 3); });
      b.rect(0, 180, g.w, 8, C.wood3); b.hline(0, 180, g.w, C.wood2); for (let i = 7; i < g.w; i += 51) b.hline(i, 183, 24, C.wood2); b.hline(0, 188, g.w, C.terra4); b.rect(0, 189, g.w, 14, C.wood1); b.hline(0, 189, g.w, C.wood2);
    }
    g.d.set(studies[key].d);
    const sw = function (i) { return swingAt(i, f, 180); };
    [['moss', 'fuchsia', 3, 32, 36, 'moss basket'], ['rope', 'trail', 4, 92, 24, 'rope hanger'], ['wicker', 'fuchsiaw', 3, 156, 26, 'wicker basket']].forEach(function (q, i) {
      const set = SET[q[1]][q[2]]; hung(g, q[3], q[4], q[0], set, idleFrame(set, i + 3, f, 180), sw(i), { top: 5 }); g.text(q[5], q[3] - (PX.textWidth(q[5]) >> 1), 92, C.cream);
    });
    potted(g, 216, 66, SET.vio[4], idleFrame(SET.vio[4], 5, f, 180), { pot: 'ring', small: 1 }); g.text('post ring', 199, 92, C.cream);
    potted(g, 279, 87, SET.trough[4], idleFrame(SET.trough[4], 8, f, 180), { pot: 'zinc' }); g.text('zinc trough', 261, 92, C.cream);
    [[20, 'spoppy', 3, 'jug', 'enamel jug', 1], [66, 'vio', 3, 'cup', 'teacup', 1], [112, 'speony', 1, 'cloche', 'cloche', 1], [156, 'peony', 4, 'teal', 'first pot'], [200, 'poppy', 3, 'clay', 'clay'], [240, 'daisy', 3, 'lilac', 'glazed']].forEach(function (q, i) {
      const set = SET[q[1]][q[2]]; potted(g, q[0], 187, set, idleFrame(set, i + 11, f, 180), { pot: q[3], small: q[5] }); g.text(q[4], q[0] - (PX.textWidth(q[4]) >> 1), 194, C.cream);
    });
    potted(g, 290, 187, SET.lemon[2], idleFrame(SET.lemon[2], 20, f, 180), { pot: 'tub' }); g.text('floor tub', 272, 194, C.cream);
  }
  const STG = ['planted', 'sprout', 'bud', 'bloom', 'flourish', 'thirsty'];
  function stageSheet(key, cont, o) { // five stages and the thirsty pose of one species in its own container
    return function (g, f) {
      const base = g.h - 14, n = 6, w = g.w / n;
      study(g, base, [0, 1, 2, 3, 4, 5].map(function (i) { return Math.round(i * w) - 2; }));
      if (o.hang) { g.hline(0, 3, g.w, C.wood1); g.hline(0, 4, g.w, C.dark); }
      for (let i = 0; i < n; i++) {
        const st = Math.min(4, i), set = SET[key][st], x = Math.round(w * (i + 0.5)), dry = i === 5, fr = dry ? 'slack' : idleFrame(set, i + 2, f, 150);
        if (o.strings) [-8, 0, 7].forEach(function (d, k) { g.line(x + d, 0, x + [-3, 0, 3][k], base - 14, C.wood3); });
        if (o.hang) hung(g, x, o.hang, cont, set, fr, dry ? STILL : swingAt(i, f, 150), { top: 3 });
        else potted(g, x, base, set, fr, { pot: cont, small: o.small, soil: dry ? 'dry' : 'moist' });
        g.text(STG[i], x - (PX.textWidth(STG[i]) >> 1), g.h - 8, C.cream);
      }
    };
  }

  /* ================= the sill ================= */
  let sillBG = null;
  function sill(g, f) {
    if (!sillBG) {
      const b = sillBG = new PX.Surface(g.w, g.h);
      garden(b, g.w, 52); shaft(b, 20, 22, 0, 50); shaft(b, 128, 30, 0, 50); shaft(b, 166, 8, 0, 50); shaft(b, 262, 24, 0, 50);
      [42, 86, 131, 218, 262, 306].forEach(function (x) { bar(b, x, 0, 50, 3); }); bar(b, 173, 0, 50, 6); bar(b, -2, 0, 50, 5); bar(b, 349, 0, 50, 5);
      b.rect(0, 0, g.w, 3, C.paper); b.hline(0, 3, g.w, C.glass1);
      b.rect(0, 44, g.w, 7, C.wood3); b.hline(0, 44, g.w, C.wood2); for (let i = 9; i < g.w; i += 58) b.hline(i, 47, 26, C.wood2);
      b.hline(0, 51, g.w, C.terra4); b.rect(0, 52, g.w, 3, C.wood2); b.hline(0, 55, g.w, C.wood1);
    }
    g.d.set(sillBG.d);
    dropOnGlass(g, 86 + 8, f, 0, 240, 7, 42); dropOnGlass(g, 284, f, 120, 240, 7, 42);
    [[20, 'sdaisy', 3, 'clay'], [41, 'slav', 3, 'cream'], [70, 'spoppy', 1, 'clay'], [104, 'speony', 3, 'teal'], [127, 'spoppy', 3, 'clay'], [153, 'sdaisy', 2, 'clay'],
      [196, 'slav', 3, 'clay'], [219, 'speony', 1, 'clay'], [243, 'sdaisy', 3, 'lilac'], [270, 'spoppy', 2, 'clay'], [291, 'slav', 0, 'clay']].forEach(function (p, i) {
      potted(g, p[0], 49, SET[p[1]][p[2]], swayFrame(i + 60, f, 180), { small: 1, pot: p[3] });
    });
    canAt(g, 314, 49, 0);
    butterfly(g, f, [[0, 360, 30], [40, 262, 14], [56, 236, 8], [104, 236, 8], [140, 170, 18], [184, 84, 10], [239, -10, 22]]);
  }

  /* ================= a rough day: rain on the glass, seen through a crop of the same scene ================= */
  let off = null;
  function rainDay(g, f) {
    if (!off) off = new PX.Surface(W, H);
    off.ox = off.oy = 0; off._stack.length = 0;
    scene(off, f, { week: 9, light: 3 });
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) g.d[y * g.w + x] = off.d[(y + 30 + OY) * W + x + 56];
  }

  /* ================= spec ================= */
  const ROLES = {
    dark: ['Aubergine', 'deepest shadow, wet soil, pot outline'], terra1: ['Kiln red', 'terracotta shadow, poppy crease'], terra2: ['Terracotta deep', 'pot shade side'], terra3: ['Terracotta', 'pot body'], terra4: ['Terracotta light', 'pot rim light, plank edge'],
    leaf1: ['Deep blue-green', 'leaf underside, outline'], leaf2: ['Bottle green', 'leaf shade'], leaf3: ['Leaf', 'leaf body'], leaf4: ['Sage', 'lit leaf'], leaf5: ['Pale sage', 'leaf highlight, veins'],
    plum: ['Plum', 'petal outline, deepest shade'], rose1: ['Magenta', 'petal shade'], rose2: ['Rose', 'petal body'], rose3: ['Pink', 'lit petal'], rose4: ['Shell', 'petal light'],
    lav1: ['Violet', 'lavender shade'], lav2: ['Lavender', 'lavender body'], lav3: ['Pale lavender', 'lavender light, white-petal shade'],
    ochre: ['Ochre', 'brass shade, weed'], butter: ['Butter', 'brass, flower discs, weed light'], cream: ['Cream', 'brass light, golden sky, labels'],
    glass1: ['Glass teal', 'glazing shadow, glaze'], glass2: ['Hedge mist', 'garden beyond, near'], glass3: ['Tree mist', 'garden beyond, far'], glass4: ['Morning sky', 'sky, lit glass'],
    wood1: ['Walnut', 'wood shade, moist soil'], wood2: ['Oak', 'shelf and bench front'], wood3: ['Pine', 'bench top, dry soil'],
    paper: ['Paper', 'glazing bars, daisy, tags'], poppy: ['Poppy', 'poppy petals'], gold: ['Honey', 'golden-hour glass and leaf light'],
  };
  const SIZE = { w: W, h: H };
  /* Everything above, exported for the strip, the life layer and the mockup page. Add names; never rename or remove one. */
  window.GH = { SUN: SUN, SEASONS: Object.keys(SEASONS), flakes: flakes, thirstLeft: thirstLeft, ailing: ailing, healthOf: healthOf, ail: ail, AILS: AILS, C: C, L: L, DRY: DRY, WET: WET, grid: grid, DARKER: DARKER, compose: compose, spr: spr, bend: bend, POT: POT, LFB: LFB, PNA: PNA, PNB: PNB, PNC: PNC, PNO1: PNO1, PNO2: PNO2, PNW: PNW, PNL: PNL, PNM: PNM, PNL_S: PNL_S, PNM_S: PNM_S, PEONY_BLOOM: PEONY_BLOOM, PEONY_FLOURISH: PEONY_FLOURISH, PEONY_BUD: PEONY_BUD, PEONY_SMALL: PEONY_SMALL, PEONY_SBUD: PEONY_SBUD, PEONY_SBEST: PEONY_SBEST, DAISY_SBEST: DAISY_SBEST, POPPY_SBEST: POPPY_SBEST, LAV_SBEST: LAV_SBEST, GLORY_BEST: GLORY_BEST, SPROUT: SPROUT, SPROUT2: SPROUT2, MOUND: MOUND, MARKER: MARKER, DH: DH, DT: DT, DB: DB, DLEAF: DLEAF, DAISY_BLOOM: DAISY_BLOOM, DAISY_FLOURISH: DAISY_FLOURISH, DAISY_SMALL: DAISY_SMALL, DAISY_BUD: DAISY_BUD, PH: PH, PC: PC, PB: PB, PLEAF: PLEAF, POPPY_BLOOM: POPPY_BLOOM, POPPY_FLOURISH: POPPY_FLOURISH, POPPY_BUD: POPPY_BUD, POPPY_SMALL: POPPY_SMALL, LS1: LS1, LS2: LS2, LS3: LS3, LMOUND: LMOUND, LAV_BLOOM: LAV_BLOOM, LAV_FLOURISH: LAV_FLOURISH, LAV_BUD: LAV_BUD, LAV_SMALL: LAV_SMALL, GF: GF, GS: GS, GB: GB, HL: HL, HM: HM, GLORY_BLOOM: GLORY_BLOOM, GLORY_BUD: GLORY_BUD, BASKET: BASKET, TRAIL1: TRAIL1, TRAIL2: TRAIL2, TRAIL3: TRAIL3, POTS: POTS, EMPTY: EMPTY, TRAY: TRAY, PACKET: PACKET, SACK: SACK, CRATE: CRATE, BULBS: BULBS, TROWEL: TROWEL, TAG0: TAG0, TAG1: TAG1, CAN: CAN, CAN1: CAN1, CAN2: CAN2, CANS: CANS, WEED: WEED, TUFT: TUFT, LITTER: LITTER, FLY: FLY, cut: cut, frames: frames, peonyHero: peonyHero, HEROF: HEROF, PLANTED: PLANTED, SP1: SP1, SEED_S: SEED_S, SET: SET, PEONY_SMALL: PEONY_SMALL, FADE: FADE, wiltSpr: wiltSpr, SPARK: SPARK, DLEAF_S: DLEAF_S, PLEAF_S: PLEAF_S, LMOUND_S: LMOUND_S, SPROUT_S: SPROUT_S, DAISY_S: DAISY_S, LAV_S: LAV_S, POPPY_S: POPPY_S, thirsty: thirsty, TRAILS: TRAILS, GLAZE: GLAZE, potSet: potSet, POTB: POTB, S: S, W: W, GOLDEN: GOLDEN, ROSY: ROSY, MIDLIGHT: MIDLIGHT, RAIN: RAIN, garden: garden, shaft: shaft, arch: arch, bar: bar, plank: plank, bracket: bracket, bake: bake, BG: BG, SLOTS: SLOTS, HERO: HERO, stageOf: stageOf, stageAt: stageAt, LOOP: LOOP, swayFrame: swayFrame, potted: potted, dropOnGlass: dropOnGlass, butterfly: butterfly, rain: rain, cloud: cloud, RAINING: RAINING, canAt: canAt, scene: scene, FLYPATH: FLYPATH, hero: hero, TL: TL, RIDE: RIDE, ROUND: ROUND, tipOf: tipOf, TIP2: TIP2, RIM: RIM, CANT: CANT, WT: WT, HEROW: HEROW, lightAt: lightAt, watering: watering, studies: studies, study: study, label: label, growth: growth, species: species, states: states, sill: sill, rainDay: rainDay, ROLES: ROLES, SIZE: SIZE, SP2: SP2, POTSM: POTSM, recol: recol, tweak: tweak, FUA: FUA, FUB: FUB, FUS: FUS, FUD: FUD, FLA: FLA, FLB: FLB, FLC: FLC, FLIMP: FLIMP, FUCH_SPROUT: FUCH_SPROUT, FUCH_BUD: FUCH_BUD, FUCH_BLOOM: FUCH_BLOOM, FUCH_FLOURISH: FUCH_FLOURISH, VF: VF, VT: VT, VB: VB, VPALE: VPALE, VF2: VF2, VT2: VT2, VB2: VB2, VLA: VLA, VLB: VLB, VLIMP: VLIMP, VIO_SPROUT: VIO_SPROUT, VIO_BUD: VIO_BUD, VIO_BLOOM: VIO_BLOOM, VIO_FLOURISH: VIO_FLOURISH, PEA: PEA, PEB: PEB, PEC: PEC, PEALILAC: PEALILAC, PEAWHITE: PEAWHITE, PEA2: PEA2, PEB2: PEB2, PEA3: PEA3, PEB3: PEB3, PEC2: PEC2, PLA: PLA, PLB: PLB, CURL: CURL, PLIMP: PLIMP, PEA_SPROUT: PEA_SPROUT, PEA_BUD: PEA_BUD, PEA_BLOOM: PEA_BLOOM, PEA_FLOURISH: PEA_FLOURISH, LEA: LEA, LEB: LEB, LED: LED, LEMON: LEMON, LEMON2: LEMON2, LGREEN: LGREEN, LBL: LBL, LBB: LBB, LELIMP: LELIMP, TRUNK: TRUNK, LCORE: LCORE, LEM_SPROUT: LEM_SPROUT, LEM_BUD: LEM_BUD, LEM_BLOOM: LEM_BLOOM, LEM_FLOURISH: LEM_FLOURISH, MOSSB: MOSSB, MOSS: MOSS, ROPES: ROPES, RINGARM: RINGARM, CUP: CUP, JUG: JUG, DOME: DOME, ZINC: ZINC, TUB: TUB, soils: soils, ROPEPOT: ROPEPOT, CONT: CONT, TRO_SPROUT: TRO_SPROUT, TRO_BUD: TRO_BUD, TRO_BLOOM: TRO_BLOOM, TRO_FLOURISH: TRO_FLOURISH, limp: limp, idle: idle, chain: chain, low: low, P1: P1, NOD: NOD, FL: FL, PHF: PHF, PHG: PHG, PCF: PCF, flut: flut, partsOf: partsOf, set5: set5, FWHITE: FWHITE, tint: tint, FPARTS: FPARTS, FUCHS: FUCHS, bells: bells, VLS: VLS, faces: faces, VIOS: VIOS, TROS: TROS, PEAS: PEAS, LEMS: LEMS, at: at, mv: mv, PEND: PEND, MOSS_S: MOSS_S, WICK_S: WICK_S, FUCH_MINI: FUCH_MINI, TRAIL_MINI: TRAIL_MINI, MINI: MINI, H: H, OY: OY, BENCH: BENCH, STEP: STEP, SH1: SH1, SH2: SH2, FLOOR: FLOOR, RAIL_Y: RAIL_Y, RAIL: RAIL, TRAILBUD: TRAILBUD, GH1: GH1, redraw: redraw, IDLE: IDLE, phase: phase, idleFrame: idleFrame, banded: banded, STILL: STILL, swingAt: swingAt, hung: hung, VISIT: VISIT, anchorCache: anchorCache, anchors: anchors, GAP: GAP, UPS: UPS, PARK: PARK, GOLD: GOLD, MORNING: MORNING, NEXT: NEXT, DAWN: DAWN, arcOf: arcOf, pour: pour, SPLASH: SPLASH, DRIPS: DRIPS, drips: drips, PUSH: PUSH, nightMap: nightMap, DUSK: DUSK, NIGHT: NIGHT, GROW: GROW, growOff: growOff, growthMoment: growthMoment, wallStudy: wallStudy, TIDY: TIDY, contSheet: contSheet, STG: STG, stageSheet: stageSheet };
  Object.assign(window.GH, { CACHES: [anchorCache], seatOf: seatOf, LIGHT: LIGHT, lightFor: lightFor, TURN: TURN, turnToGold: turnToGold, sceneBusy: sceneBusy, lightOf: lightOf, ramp: ramp, THINGS: THINGS, GLASS: GLASS, STREAK: STREAK, asMap: asMap,
    ORDER: ORDER, sceneWet: sceneWet, sceneEventLength: sceneEventLength, sceneGrowLength: sceneGrowLength, sceneSequence: sceneSequence, SCENE_TAIL: SCENE_TAIL, sceneHit: sceneHit });

  PX.direction({
    id: 'a',
    name: 'Glasshouse',
    oneLiner: 'A potting bench in a small glasshouse that fills, pot by pot, until the shelves are in flower.',
    pitch: 'The view is close enough to count the ruffles in a peony. Each week of showing up sets another pot on the bench or the shelves, so the semester reads as a collection with a history: the first peony keeps its place on the stand and everything else grows up around it. Nothing has to stand on the bench: baskets hang from the rail at different heights, a trough and a teacup sit on the shelves, sweet peas climb strings to the roof and a lemon tree fills the tub on the floor. The daily watering is a brass can that works along the bench and rises to the baskets, and the light through the glass turns gold when it is done.',
    fps: 12,
    chrome: { bg: '#14211f', ink: '#f3efe2', muted: '#a9b8ab', line: '#2e413c', card: '#1c2c29', accent: '#f097b6' },
    facts: [
      ['Camera', 'Straight-on shelf elevation, close'],
      ['Canvas', '320 × 180, whole-pixel scaling only'],
      ['Sprite size', 'Peony 46–58 px above a 16 px pot; small pots 12 px'],
      ['Containers', 'Nine kinds besides the clay and glazed pots'],
      ['Outline', 'Coloured, on the shaded side and undersides only'],
      ['Light', 'Follows the local clock: pale early, clear by day from the upper left, warm late in the afternoon, lavender in the evening, a moon at night. The lantern over the bench hangs there all day and is lit from evening. Gold once everything is caught up'],
      ['Palette', Object.keys(C).length + ' colours, eight short ramps'],
      ['Motion', '2 to 4 tick holds, at most two plants moving at a time, and nothing at all for more than half of the time'],
    ],
    palette: Object.keys(C).map(function (k) { return { name: ROLES[k][0], hex: C[k], role: ROLES[k][1] }; }),
    rules: [
      'Start from the black silhouette. At 1× the plant must be nameable from its architecture: which way the flowers face, where they sit on the stem, how the leaves leave the soil.',
      'Draw each flower head as its own small grid at two or three angles, then place the heads by hand on a drawn stem. Never repeat the same angle side by side.',
      'Light falls from the upper left. The lit side has no outline. The right side and undersides close with the darkest colour of that ramp: plum for pinks, deep blue-green for leaves, kiln red for clay.',
      'Move one ramp step at a time, and shift hue as you go: greens cool toward blue, pinks toward plum, white petals shade with pale lavender.',
      'Nothing beyond the glass is darker than Hedge mist, and nothing out there has an outline. That keeps every petal in front of it.',
      'Leaves spill over the pot rim, but some soil stays visible: it is where dry, moist and wet are told apart.',
      'Terracotta is the default pot. A glazed pot, the teacup, the jug and the cloche mark milestones, and only the first peony has the stand.',
      'The container belongs to the slot, not to the plant. Hanging slots take fuchsia or trailing glory, low containers take violas, strings take sweet pea and the tub takes the lemon.',
      'Hang no two baskets at the same height, and leave the glass on both sides of the first peony clear.',
      'Every planted pot waits for water, in one fixed order: from the right end of the bench round the room, the first peony last. Thirst is told by the pose first, bent stems and hanging leaves, and by pale soil second, so it reads without colour.',
      'Nothing gets worse while anyone is looking. A dry pot is simply how the scene is drawn for that level; only recovery and growth are animated.',
    ],
    framing: 'The garden shows one bay of the glasshouse: 33 authored positions across the bench, riser, four shelves, the roof rail, a post ring, the slatted floor and the tub. The other slots, up to about 120, belong to the bays on either side, reached by panning. The deck-screen strip is the glasshouse windowsill: the same small pots, the same can and the same light, holding the newest plantings. Clicking it steps back to the full bay.',
    motion: [
      { name: 'Peony nod', frames: '6 × 3 ticks', note: 'Each flower drops 1 px and holds 6 ticks. The next one starts 3 ticks later, so the nod runs from the top bud down in 18 ticks.' },
      { name: 'Daisy bob', frames: '5 × 3 ticks', note: 'One head drops 1 px and its neighbour answers 3 ticks later. Stem ends follow; the leaves stay put.' },
      { name: 'Lavender flick', frames: '8 × 2 ticks', note: 'Spikes jump 1 px right one after another, 4 ticks each, overlapping by 2.' },
      { name: 'Poppy flutter', frames: '10 × 2 ticks', note: 'The top rows of the petal rim shift 1 px left, then right. The dark centre does not move. A second flower joins on the third frame.' },
      { name: 'Vine tremble', frames: '7 × 2 ticks', note: 'Morning glory on its canes: leaves and flowers drop 1 px in turn. Sweet pea does the same sideways, flower by flower up the strings.' },
      { name: 'Fuchsia bells', frames: '10 × 2 ticks', note: 'One bell at a time moves 1 px left. Its skirt swings a further 1 px left for 2 ticks, then 1 px back to the right for 2.' },
      { name: 'Viola nod', frames: '9 × 3 ticks', note: 'Faces dip 1 px in turn, 6 ticks each, overlapping by 3. In the trough every second face takes part.' },
      { name: 'Lemon bob', frames: '6 × 3 ticks', note: 'A spray of leaves lifts 1 px, then one fruit drops 1 px, shifts 1 px right and returns. A second spray and fruit follow.' },
      { name: 'Basket swing', frames: '7 × 4 ticks', note: 'Three bands moved in whole pixels. The basket goes 1 px, the middle of the plant follows 4 ticks later and the tips 4 after that; then the same to the other side. While it is off centre the weave shows 1 px turned.' },
      { name: 'Idle timing', frames: '1440-tick cycle', note: 'Every watered plant plays its own motion once in two minutes, starting at a golden-ratio offset. A thirsty plant keeps still. In the watering loop the cycle is the loop.' },
      { name: 'Light shaft', frames: '8 × 90 ticks', note: 'The leading edge creeps 0, 1, 2, 3, 3, 2, 1, 0 px in a minute. Tones inside step one palette colour up; no blending.' },
      { name: 'Condensation', frames: '24 + 60 ticks', note: 'A bead holds for 24 ticks, then runs down the glass 2 px every 2 ticks. Two beads, half a loop apart.' },
      { name: 'Watering can, demo loop', frames: '3 drawn poses, 256 ticks', note: 'The scripted day at week 9. Seven stops along the bench, right to left with the first peony last, then the two baskets. Moves ease in and out: 3 to 9 ticks on the bench, 12 and 11 to the baskets, 13 back to rest. Half tilt 1 tick either side of each stop, full tilt 8 ticks (10 at the first peony and the baskets). It rises through the clear glass beside the first peony and passes behind the plants there, where nothing overlaps it.' },
      { name: 'Pour', frames: '3 + pour + 2 ticks', note: 'The arc grows from the spout to the soil in 3 ticks, runs with lights moving down it 2 px a tick, then falls away from the spout in 2. A 2-frame splash plays where it lands.' },
      { name: 'Basket drip', frames: '3 drops a basket', note: 'The life layer\'s drop, let go 18, 28 and 42 ticks after the water lands. It falls onto the leaves or the bench below. The basket swings for 36 ticks from the weight of the water.' },
      { name: 'Pot tag', frames: '2 poses', note: 'Every 480 ticks (once in the watering loop) it turns edge-on for 5 ticks, faces front for 7, turns edge-on for 7.' },
      { name: 'Drink, demo loop', frames: '2 + 3 + 2 + 4 ticks', note: 'Bench pots and the two baskets. The soil swaps from dry to wet (the moss basket shows none) and the plant holds its thirsty pose for 2 ticks, dips 1 px for 3, comes halfway up for 2, stands 1 px over rest height for 4, then settles. The two baskets come round in steps instead: 3 ticks part-way, 4 ticks nearly up with the glory half open, then open. The thirsty pose is its own drawing: heads lowered, leaves limp.' },
      { name: 'Settle', frames: 'about 21 ticks a pot, 147 at most', note: 'New water since the garden was last seen. The can lifts off, visits up to six pots (4 to 11 ticks to get there, a 5-tick pour), then goes home and parks. With more than six it visits four, and the rest get one big drop each behind it, 1 to 4 ticks apart. Pots near the right edge are watered from the left. If that was the last of the day, the light turns to gold.' },
      { name: 'Coming round', frames: '2 + 3 + 3 + 4 + 4 ticks', note: 'After its water: thirsty, half bent, nearly up, 1 px over its height, at rest. The soil is wet for 24 ticks and then moist. A basket takes 1 + 2 + 3 + 4 + 4 and swings for 36.' },
      { name: 'Growth on opening', frames: '16 ticks a pot', note: 'What changed since the last visit, in planting order. Old plant for 3 ticks, the new one a third of the way out of the pot for 3, two thirds for 3, 1 px too tall for 4, at rest. A seedling comes as a rolled leaf first; a new pot is set down from 4 px. Two sparkles. More than six: the earlier ones change one a tick first.' },
      { name: 'Pointer', frames: '3 + 3 ticks', note: 'The plant under it stands 1 px taller, leans 1 px, rests. A thirsty one shivers 1 px each way. A basket swings once, 12 ticks.' },
      { name: 'Growth moment', frames: '7 × 4 ticks, then a cut', note: 'Not part of the watering. Buds loosen, cup and open, 4 ticks a step, with five sparkles. It holds for about 5 seconds, cuts to 6 dark ticks with a filling line, and replays from the start.' },
      { name: 'Visitors and small events', frames: '2880-tick cycle', note: 'Bumblebee, butterfly, ladybird, bird, snail, a falling petal, dust, glint, drop and condensation come from the life layer, three a minute, one at a time. The plant being visited keeps still, and only watered plants are visited. Nothing new begins during a settle or a growth, and nothing appears half way through its visit afterwards. The yellow butterfly is only on the sill.' },
      { name: 'Golden hour', frames: '3 ticks, then gold', note: 'By day one warm step of 3 ticks, then gold, which stays for as long as the day is done. Only the watering loop goes on from there: 40 ticks of gold, then a 6-tick night of dusk, night, two fully dark, night, dusk, with the dry soil and thirsty poses put in while it is dark.' },
      { name: 'Light by the clock', frames: '1 swap', note: 'Early 5 to 8, day to 17, warm to 19, evening to 21, night to 5. A held picture each, changed in one swap. After dark nothing flies, and rain runs down the glass in the colours of the hour.' },
      { name: 'Caught up after dark', frames: '2 or 3 ticks a step', note: 'From evening: one amber step of 3 ticks, then gold. From night: the lamps come up for 2, amber for 2, then gold. Never through a daytime tone.' },
    ],
    panels: {
      hero: Object.assign({ draw: hero, caption: 'Week 9. The first peony is in full flower on its stand; the shelves are about half full and the baskets are in flower.' }, SIZE),
      watering: Object.assign({ draw: watering, caption: 'Dry soil and slack leaves, then the can works along the bench and rises to both baskets, which drip for a few seconds after. The can is set down and the light turns gold. The loop ends on the next morning, dry again.' }, SIZE),
      semester: [
        { label: 'Week 1', w: W, h: H, draw: function (g, f) { scene(g, f, { week: 1, life: 1 }); } },
        { label: 'Week 8', w: W, h: H, draw: function (g, f) { scene(g, f, { week: 8, life: 1 }); } },
        { label: 'Week 16', w: W, h: H, draw: function (g, f) { scene(g, f, { week: 16, life: 1 }); } },
      ],
      growth: { w: 224, h: 106, draw: growth },
      species: { w: 224, h: 104, draw: species },
      states: { w: 280, h: 96, draw: states },
      sill: { w: 352, h: 56, scale: 2, theme: 'light', draw: sill },
      extras: [{ label: 'A rough day', w: 180, h: 112, draw: rainDay, caption: 'Rain on the outside of the glass. The bench stays dry and warm.' },
        { label: 'The growth moment', w: 104, h: 116, draw: growthMoment, caption: 'Plays once: buds loosen, cup and open, then a dark beat before it replays.' },
        { label: 'Containers', w: 310, h: 203, scale: 2, draw: contSheet, caption: 'The container belongs to the slot, not to the plant.' },
        { label: 'Fuchsia', w: 312, h: 92, scale: 2, draw: stageSheet('fuchsia', 'moss', { hang: 22 }), caption: 'For baskets. Hangs its flowers under arching branches.' },
        { label: 'Viola', w: 192, h: 58, scale: 3, draw: stageSheet('vio', 'cup', { small: 1 }), caption: 'For cups, rings and the trough. Low, flat faces.' },
        { label: 'Viola trough', w: 342, h: 60, scale: 2, draw: stageSheet('trough', 'zinc', {}), caption: 'One drift in two colours.' },
        { label: 'Sweet pea', w: 252, h: 142, scale: 2, draw: stageSheet('pea', 'clay', { strings: 1 }), caption: 'The climber. The strings are up from the first day; it reaches the rail in week 14.' },
        { label: 'Lemon', w: 312, h: 124, scale: 2, draw: stageSheet('lemon', 'tub', {}), caption: 'The statement plant, a clipped standard in the floor tub.' },
        { label: 'Morning glory, trailing', w: 270, h: 92, scale: 2, draw: stageSheet('trail', 'rope', { hang: 20 }), caption: 'In the rope hanger.' },
        clockPanel('Evening', { hour: 20 }, '19:00 to 21:00. Lavender beyond the glass, the lamp just lit.'),
        clockPanel('Night', { hour: 23 }, '21:00 to 5:00. The lantern lit over the bench, the moon on the left, the garden outside gone dark.'),
        clockPanel('Evening, rain', { hour: 20, rain: true }, 'The same light, with streaks and standing drops on the glass.'),
        clockPanel('Night, rain', { hour: 23, rain: true }, 'Cloud over the moon. Only the glass that shows is wet.'),
        clockPanel('Gold', { hour: 23, watered: 1 }, 'Caught up, at any hour.'),
        clockPanel('Gold, from night', function (f) { const k = f % 72; return k < 24 ? { hour: 23 } : { light: turnToGold(LIGHT.NIGHT, k - 24) }; }, 'Lamps, amber, gold. A loop for looking at the swaps.'),
        levels(1), levels(9), levels(16),
        replay('Settle, short', { week: 4, hour: 12, event: { from: 0, to: 0.4 } }, 'Week 4: four pots newly watered, each one visited.'),
        replay('Settle, long', { week: 12, hour: 12, event: { from: 0.4, to: 1 } }, 'Week 12: seventeen pots. Four visits, the rest behind the can, then gold.'),
        replay('Settle at night, ending in gold', { week: 9, hour: 23, event: { from: 0.7, to: 1 } }, 'Week 9 by lantern.'),
        replay('Growth', { week: 9, hour: 12, grow: { from: 7 } }, 'Week 7 to week 9. The early changes go by quickly, the six latest one at a time.'),
        replay('Growth, then a settle', { week: 2, hour: 9, grow: { from: 1 }, event: { from: 0, to: 0.6 } }, 'Week 1 to week 2, then the new pots get their water.'),
      ],
    },
  });
})();
