/* Anki Flower Garden — the first flowers: peony, daisy, poppy, lavender and viola, each drawn part by part.
 *
 * Each has its parts, then the plant at every stage, then how it droops and how it moves. A name with an s before it is the
 * small size of a plant. gh-flora.js has the plants that came later.
 */
(function () {
  'use strict';
  const {
    FL, MARKER, MOUND, NOD, PLANTED, SEED_S, SET, SP1, SP2, SPROUT, SPROUT_S, chain, compose, frames, grid, idle, limp,
    partsOf, recol, set5, thirsty,
  } = window.GH;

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
  SET.peony = [PLANTED, SP1, frames(PEONY_BUD), frames(PEONY_BLOOM), frames(PEONY_FLOURISH)];
  SET.speony = [SEED_S, SP1, frames(PEONY_SBUD), frames(PEONY_SMALL), frames(PEONY_SBEST)];
  const PEONIES = [[SET.peony[2], PEONY_BUD], [SET.peony[3], PEONY_BLOOM], [SET.speony[2], PEONY_SBUD], [SET.speony[3], PEONY_SMALL], [SET.speony[4], PEONY_SBEST], [SET.peony[4], PEONY_FLOURISH]];
  PEONIES.forEach(function (q) { thirsty(q[0], q[1], limp(q[1], [[PNL, PNL_S, 1], [PNM, PNM_S, 1]], 2)); });
  // peony: the flowers nod one after another, from the top down
  idle(SET.peony[4], PEONY_FLOURISH, chain([9, 12, 13, 11, 14], NOD, 3));
  idle(SET.peony[3], PEONY_BLOOM, chain([5, 7, 6], NOD, 3));
  idle(SET.speony[3], PEONY_SMALL, chain([2, 3], NOD, 3)); idle(SET.speony[4], PEONY_SBEST, chain([5, 7, 6], NOD, 3));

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
  SET.daisy = [PLANTED, SP1, frames(DAISY_BUD), frames(DAISY_BLOOM), frames(DAISY_FLOURISH)];
  SET.sdaisy = [SEED_S, SP1, frames(DAISY_BUD), frames(DAISY_SMALL), frames(DAISY_SBEST)];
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
  const DAISY_S = compose(33, 40, [
    ['stem', [[15, 36], [13, 26], [9, 18], [7, 17]], 1], ['stem', [[16, 36], [17, 20], [20, 9]], 1], ['stem', [[17, 36], [22, 26], [27, 20]], 1, 'c'], ['stem', [[15, 36], [10, 30], [5, 29]], 1, 'c'],
    [DLEAF_S, 8, 33], [DB, 2, 25], [DT, 1, 13], [DT, 22, 18], [DH, 15, 4],
  ]);
  thirsty(SET.daisy[1], SPROUT, SPROUT_S);
  thirsty(SET.daisy[3], DAISY_BLOOM, DAISY_S);
  // daisies: a head bobs down, the next answers
  idle(SET.daisy[3], DAISY_BLOOM, [[{ 8: [0, 1] }, 3], [{ 6: [0, 1] }, 3], [{ 6: [0, 1], 7: [0, 1] }, 3], [{ 7: [0, 1] }, 3]]);
  idle(SET.daisy[4], DAISY_FLOURISH, [[{ 14: [0, 1] }, 3], [{ 11: [0, 1] }, 3], [{ 11: [0, 1], 12: [0, 1] }, 3], [{ 12: [0, 1], 10: [0, 1] }, 3], [{ 10: [0, 1] }, 3]]);
  idle(SET.sdaisy[3], DAISY_SMALL, [[{ 3: [0, 1] }, 4], [{ 4: [0, 1] }, 4], [{ 5: [0, 1] }, 3]]);
  idle(SET.sdaisy[4], DAISY_SBEST, [[{ 9: [0, 1] }, 4], [{ 8: [0, 1] }, 4], [{ 7: [0, 1] }, 3]]);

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
  SET.poppy = [PLANTED, SP2, frames(POPPY_BUD), frames(POPPY_BLOOM), frames(POPPY_FLOURISH)];
  SET.spoppy = [SEED_S, SP2, frames(POPPY_BUD), frames(POPPY_SMALL), frames(POPPY_SBEST)];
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
  const POPPY_S = compose(45, 58, [
    ['stem', [[21, 54], [19, 34], [14, 17]], 1], ['stem', [[22, 54], [26, 36], [35, 20]], 1, 'c'], ['stem', [[21, 54], [12, 44], [7, 37]], 1, 'c'], ['stem', [[23, 54], [33, 48], [38, 40]], 1, 'c'], ['stem', [[22, 54], [24, 44], [22, 39]], 1],
    [PLEAF_S, 1, 48], [PLEAF_S, 24, 48, 'k'], [PLEAF_S, 12, 49],
    [PC, 0, 28], [PB, 33, 36], [PC, 15, 30], [PH, 27, 10], [PH, 5, 4],
  ]);
  thirsty(SET.poppy[4], POPPY_FLOURISH, POPPY_S);
  // poppies: the petal rim lifts and drops while the centre stays put
  const PHF = PH.map(function (r, y) { return y < 3 ? r.slice(1) + '.' : y > 11 ? '.' + r.slice(0, -1) : r; });
  const PHG = PH.map(function (r, y) { return y < 4 ? '.' + r.slice(0, -1) : r; });
  const PCF = PC.map(function (r, y) { return y < 3 ? '.' + r.slice(0, -1) : r; });
  const flut = function (a, b) { const A = {}, B = {}; A[a] = [0, 0, PHF]; B[a] = [0, 0, PHG]; const D = {}; D[b] = [0, 0, PCF]; const E = {}; E[a] = [0, 0, PHF]; E[b] = [0, 0, PCF]; return [[A, 2], [B, 2], [E, 2], [B, 2], [D, 2]]; };
  idle(SET.poppy[3], POPPY_BLOOM, flut(partsOf(POPPY_BLOOM, PH)[0], partsOf(POPPY_BLOOM, PC)[0]));
  idle(SET.poppy[4], POPPY_FLOURISH, flut(partsOf(POPPY_FLOURISH, PH)[1], partsOf(POPPY_FLOURISH, PC)[1]).concat(flut(partsOf(POPPY_FLOURISH, PH)[0], partsOf(POPPY_FLOURISH, PC)[0])));
  idle(SET.spoppy[3], POPPY_SMALL, flut(partsOf(POPPY_SMALL, PH)[0], partsOf(POPPY_SMALL, PB)[0]).slice(0, 2).concat([[{}, 2]], flut(partsOf(POPPY_SMALL, PH)[0], 99).slice(0, 2)));
  idle(SET.spoppy[4], POPPY_SBEST, flut(partsOf(POPPY_SBEST, PH)[0], partsOf(POPPY_SBEST, PC)[0]));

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
  SET.lav = [PLANTED, SP2, frames(LAV_BUD), frames(LAV_BLOOM), frames(LAV_FLOURISH)];
  SET.slav = [SEED_S, SP2, frames(LAV_BUD), frames(LAV_SMALL), frames(LAV_SBEST)];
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
  const LAV_S = compose(35, 42, [
    ['stem', [[16, 34], [8, 24], [2, 20]], 1, 'c'], ['stem', [[17, 34], [27, 25], [33, 22]], 1, 'c'], ['stem', [[17, 34], [28, 17]], 1, 'c'], ['stem', [[16, 34], [7, 17]], 1], ['stem', [[17, 34], [21, 13]], 1], ['stem', [[16, 34], [13, 14]], 1],
    [LS3, 32, 18], [LS3, 1, 16], [LS2, 27, 10], [LS2, 5, 10], [LS1, 11, 4], [LS1, 20, 3], [LS3, 24, 20], [LMOUND_S, 5, 30],
  ]);
  thirsty(SET.lav[3], LAV_BLOOM, LAV_S);
  idle(SET.lav[3], LAV_BLOOM, chain([7, 9, 10, 11, 8, 6], FL, 2));
  idle(SET.lav[4], LAV_FLOURISH, chain([9, 11, 13, 14, 12, 10, 8], FL, 2));
  idle(SET.slav[3], LAV_SMALL, chain([4, 5, 6, 7], FL, 2)); idle(SET.slav[4], LAV_SBEST, chain([6, 7, 8, 9, 10, 11], FL, 2));

  /* ================= viola ================= */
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
  /* violas, single and in the trough: faces nod */
  const VLS = [[VLA, VLIMP, 0], [VLB, VLIMP, -1]];
  const faces = function (G) { const r = []; G.src.items.forEach(function (it, k) { if ([VF, VT, VF2, VT2].indexOf(it[0]) >= 0) r.push(k); }); return r; };
  const VIOS = [compose(11, 6, [[grid('.NNMM.\nNMMMMK'), 2, 4], [MARKER.slice(0, 7), 6, 0]]), VIO_SPROUT, VIO_BUD, VIO_BLOOM, VIO_FLOURISH];
  const TROS = [compose(55, 8, [[MOUND, 1, 5], [MOUND, 14, 5], [MOUND, 27, 5], [MOUND, 40, 5], [MARKER.slice(0, 7), 24, 1]]), TRO_SPROUT, TRO_BUD, TRO_BLOOM, TRO_FLOURISH];
  SET.vio = set5(VIOS);
  SET.trough = set5(TROS);
  [1, 2, 3, 4].forEach(function (n) {
    thirsty(SET.vio[n], VIOS[n], limp(VIOS[n], VLS, 2)); thirsty(SET.trough[n], TROS[n], limp(TROS[n], VLS, 2));
    if (n > 2) { idle(SET.vio[n], VIOS[n], chain(faces(VIOS[n]), [0, 1], 3)); idle(SET.trough[n], TROS[n], chain(faces(TROS[n]).filter(function (k, i) { return i % 2 === 0; }), [0, 1], 3)); }
  });

  Object.assign(window.GH, {
    PNL, PEONY_BLOOM, PEONY_FLOURISH, PEONY_SMALL, PEONY_SBEST, DH, DT, DAISY_BLOOM, DAISY_FLOURISH, DAISY_SMALL,
    DAISY_SBEST, PH, POPPY_BLOOM, POPPY_FLOURISH, POPPY_SMALL, POPPY_SBEST,
  });
})();
