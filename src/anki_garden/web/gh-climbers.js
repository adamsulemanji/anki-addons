/* Anki Flower Garden — what climbs and hangs: morning glory and fuchsia, and small ones for the baskets. */
(function () {
  'use strict';
  const {
    MARKER, MOUND, PLANTED, SET, SP1, chain, compose, frames, grid, idle, limp, low, recol, set5, spr, thirsty, tint,
  } = window.GH;

  /* ================= morning glory ================= */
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
  SET.glory = [PLANTED, SP1, frames(GLORY_BUD), frames(GLORY_BLOOM), frames(GLORY_BEST)];
  const TRAILS = [null, frames(TRAIL1), frames(TRAIL2), frames(TRAIL3)];
  // morning glory on its canes: leaves tremble up the vine
  idle(SET.glory[3], GLORY_BLOOM, chain([7, 6, 9, 8, 10, 11], [0, 1], 2)); idle(SET.glory[4], GLORY_BEST, chain([7, 6, 9, 8, 10, 11], [0, 1], 2));
  thirsty(TRAILS[1], TRAIL1, limp(TRAIL1, [], 2)); thirsty(TRAILS[2], TRAIL2, limp(TRAIL2, [[HL, HL, 2], [GF, GB, 5], [GS, GB, 4]], 2)); thirsty(TRAILS[3], TRAIL3, limp(TRAIL3, [[HL, HL, 2], [GF, GB, 5], [GS, GB, 4]], 2));
  const TRAILBUD = limp(TRAIL2, [[GF, GB, 5], [GS, GB, 4]], 0); // the bloom-stage vine before its flowers open
  SET.trail = [frames(compose(13, 9, [[MOUND, 1, 6], [MARKER, 8, 0]])), TRAILS[1], frames(TRAILBUD), TRAILS[2], TRAILS[3]];
  thirsty(SET.trail[2], TRAILBUD, limp(TRAILBUD, [[HL, HL, 2]], 2));

  /* ================= fuchsia ================= */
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
  /* fuchsia, and the white one for the wicker basket */
  const FWHITE = { t: 'W', s: 'W', r: 't', q: 's', u: 'r', v: 's', p: 'q' };
  const FPARTS = [FUA, FUB, FUS, FUD];
  const FUCHS = [compose(17, 9, [[MOUND, 3, 6], [MARKER, 10, 0]]), FUCH_SPROUT, FUCH_BUD, FUCH_BLOOM, FUCH_FLOURISH];
  const bells = function (G) { // skirts swing under their stalks, one flower at a time
    const st = [];
    G.src.items.forEach(function (it, k) { if (it[0] === FUA || it[0] === FUB || it[0] === FUS) st.push([k, it[0]]); });
    const steps = [];
    st.forEach(function (q) { const a = {}, b = {}; a[q[0]] = [-1, 0, low(q[1], 5, -1)]; b[q[0]] = [-1, 0, low(q[1], 5, 1)]; steps.push([a, 2], [b, 2]); });
    return steps;
  };
  SET.fuchsia = set5(FUCHS);
  SET.fuchsiaw = set5(FUCHS.map(function (G) { return tint(G, FPARTS, FWHITE); }));
  [2, 3, 4].forEach(function (n) {
    const LS = [[FLA, FLIMP, 1], [FLB, FLIMP, 1], [FLC, FLIMP, 1]], G = FUCHS[n], Lm = limp(G, LS, 2);
    thirsty(SET.fuchsia[n], G, Lm); thirsty(SET.fuchsiaw[n], tint(G, FPARTS, FWHITE), tint(Lm, FPARTS, FWHITE));
    if (n > 2) { idle(SET.fuchsia[n], G, bells(G)); const w = bells(G).map(function (s) { const o = {}; for (const k in s[0]) o[k] = [s[0][k][0], s[0][k][1], recol(s[0][k][2], FWHITE)]; return [o, s[1]]; }); idle(SET.fuchsiaw[n], tint(G, FPARTS, FWHITE), w); }
  });

  /* ================= small planted baskets ================= */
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

  Object.assign(window.GH, {
    GF, GS, GB, HL, HM, GLORY_BLOOM, GLORY_BEST, TRAILS, FUA, FUB, FUS, FUD, FLA, FLB, FLC, FLIMP, MINI,
  });
})();
