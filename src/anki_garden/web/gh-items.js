/* Anki Flower Garden — decorations for the yard, trees to stand behind the house, and special pots.
 *
 * Load after gh-life.js and before gh-strip.js.
 *
 * GH.ITEMS   { id, name, kind }. kind: yard (a decoration), tree, or pot (a glaze, for GH.choose).
 * GH.YARD    the places for decorations and trees: { kind: 'yard' or 'tree', x, base, where }.
 * GH.decor   what stands there now, { place: id }; GH.choose sets it.
 * GH.yard(g, kind, week, late)   draws it. late: the lantern keeps its light when everything else goes dark.
 * GH.itemArt(id, week)           one of them as a list of [sprite, dx, dy], from the middle of its foot.
 *
 * They grow with the garden. A tree is a sapling, a young tree, a full crown, and then in blossom or fruit. A decoration
 * stands alone at first; then something comes up around it; then somebody moves in.
 *
 * shell.ITEMS and shell.YARD say the same, and a test compares them.
 */
(function () {
  'use strict';
  const GH = window.GH, C = GH.C, grid = GH.grid, spr = GH.spr;
  const ITEMS = [
    { id: 'gnome', name: 'Garden gnome', kind: 'yard' },
    { id: 'striped', name: 'Striped pot', kind: 'pot' },
    { id: 'apple', name: 'Apple tree', kind: 'tree' },
    { id: 'birdbath', name: 'Bird bath', kind: 'yard' },
    { id: 'dotted', name: 'Dotted pot', kind: 'pot' },
    { id: 'cherry', name: 'Cherry tree', kind: 'tree' },
    { id: 'lantern', name: 'Lantern', kind: 'yard' },
    { id: 'beehive', name: 'Beehive', kind: 'yard' },
    { id: 'teacup', name: 'Teacup', kind: 'pot' },
    { id: 'maple', name: 'Red maple', kind: 'tree' },
    { id: 'bench', name: 'Bench', kind: 'yard' },
    { id: 'pond', name: 'Little pond', kind: 'yard' },
    { id: 'pine', name: 'Pine tree', kind: 'tree' },
    { id: 'gilded', name: 'Gilded pot', kind: 'pot' },
  ];
  const YARD = [
    { kind: 'yard', x: -98, base: 87, where: 'on the grass, left' },
    { kind: 'yard', x: 16, base: 85, where: 'on the step' },
    { kind: 'yard', x: 95, base: 87, where: 'on the grass, right' },
    { kind: 'tree', x: -72, base: 46, where: 'behind the house, left' },
    { kind: 'tree', x: 73, base: 46, where: 'behind the house, right' },
  ];

  /* ================= decorations ================= */
  const ART = {
    gnome: grid(`
      .....o......
      ....oo2.....
      ....ooo.....
      ...oooo2....
      ...oooo22...
      ..oooooo2...
      ..1222221...
      ..44D44D3...
      ..W44334w...
      ..WWWWWWw...
      .bWWWWWWwb..
      bccWWWWwbba.
      bccbWWwbbba.
      4dccbwbbba3.
      .DDDyyDDDD..
      .uvuuuuu1...
      .uuu..uuu...
      .fgf..fgf...
      fggf..fggf..
    `),
    birdbath: grid(`
      .wwwwwwwwwwwwwwwwv.
      wv5577577755775555u
      .wwwwwwwwwwwwvvvvu.
      ..uwwwwwwwwvvvvuu..
      ....uuvvvvvuuuu....
      .......wwvu........
      .......wwvu........
      ......wwvvuu.......
      .......wwvu........
      .......wwvu........
      .......wwvu........
      .......wwvu........
      ......wwvvuu.......
      .....wwwvvvuu......
      ....uuuuuuuuuu.....
    `),
    lantern: grid(`
      ....c....
      ...cbb...
      ..ccbbb..
      .bbbbbbb.
      .bWyyyxb.
      .byWyyxb.
      .byyyyxb.
      .bbbbbbb.
      ...cba...
      ....ca...
      ....ca...
      ....ca...
      ....ca...
      ....ca...
      ....ca...
      ....ca...
      ....ca...
      ...ccba..
      ..ccbbba.
    `),
    beehive: grid(`
      ......yyxx......
      ....zyyyyxxg....
      ...gggggggggf...
      ..zyyyyyyyxxxg..
      ..zyyyyyyyyxxg..
      .ggggggggggggff.
      .zyyyyyyyyyyxxg.
      .zyyyyDDDyyyxxg.
      .ggggDDDDDggfff.
      zyyyyDDDDDyyxxxg
      zyyyyDDDDDyyxxxg
      ggggggggggggffff
      hhhhhhhhhhhhhggg
      .fg..........gf.
      .fg..........gf.
    `),
    bench: grid(`
      .hhhhhhhhhhhhhhhhhhhhhh.
      .gggggggggggggggggggggf.
      .DDgDDDDDDgDDDDDDDgDDDD.
      .hhhhhhhhhhhhhhhhhhhhhh.
      .gggggggggggggggggggggf.
      .fD..................fD.
      .fD..................fD.
      4444444444444444444444h4
      hhhhhhhhhhhhhhhhhhhhhhhg
      .DDDDDDDDDDDDDDDDDDDDDD.
      .gf..................gf.
      .gf..................gf.
      .gf..................gf.
    `),
    pond: grid(`
      .......wwvwwu..wwv........
      ...wwvvuuuuuuuuuuvwwu.....
      .wwvu5555577555555uuvvw...
      wwu556677555555dd5555uvwu.
      wv55677555555dddcd55555uvw
      vu5555dd55555ddcc5577555vu
      .vu55dddc5555555567755uvu.
      ..wvuu55555555555555uuvw..
      ....uuvvvuuvvvvuuvvvuu....
    `),
  };
  const sprites = {}; Object.keys(ART).forEach(function (k) { sprites[k] = spr(ART[k]); });
  // Light that the night leaves alone (see settleDark in gh-strip.js).
  const SHINES = [C.butter, C.paper].map(window.PX.u32), lit = Object.assign({}, sprites.lantern, { data: sprites.lantern.data.map(function (v) { return SHINES.indexOf(v) >= 0 ? (v & 0xfdffffff) >>> 0 : v; }) });
  /* What comes up around them, and who moves in. */
  const B = {};
  const more = function (name, art) { B[name] = spr(grid(art)); };
  more('toadstool', `
    ..ooo..
    .oWooo.
    ooooWo2
    oWoooo2
    ..zzh..
    ..zzh..
  `);
  more('daisies', `
    .W.......
    WyW...W..
    .W...WyW.
    .c.W..W..
    .cWyW.c..
    dc.W.dc.d
    .cdcdccd.
  `);
  more('pinks', `
    .s...r...
    sys.ryr..
    .s.s.r...
    .c.sys.c.
    dc..s.dcd
    .cdcdccd.
  `);
  more('ivy', `
    ..d.
    .dc.
    ..cb
    .dc.
    dcb.
    .cdc
    dccb
  `);
  more('bird', `
    ..ff...
    .fDff..
    yooffff
    .oofff.
    ..of.ff
    ..D....
  `);
  more('bee', `
    .WW..
    yDyDy
    .yDy.
  `);
  more('cushion', `
    .rrrrr.
    rsssssr
    rstssrq
    .qqqqq.
  `);
  more('reeds', `
    .f...f.
    .f.f.f.
    .f.f.c.
    cc.fcc.
    .c.c.c.
    .cdcdc.
  `);
  more('lily', `
    .t.t.
    tsyst
    .sss.
  `);
  const ROUND = { // for each stage what is added: [name, x, y of its foot]
    gnome: [[['toadstool', 9, 0]], [['daisies', -10, 0]]],
    birdbath: [[['ivy', -2, 0], ['daisies', 9, 0]], [['bird', 5, -14]]],
    lantern: [[['ivy', -1, 0]], [['pinks', 6, 0]]],
    beehive: [[['daisies', -11, 0]], [['bee', -9, -12], ['bee', 10, -9], ['bee', 5, -18]]],
    bench: [[['daisies', -13, 0]], [['cushion', 6, -5]]],
    pond: [[['reeds', -9, -5]], [['lily', 6, -3]]],
  };

  /* ================= trees =================
   * Each crown is a few clumps of leaves, lit from the upper left. Only what rises above the roof is ever seen, and each
   * stage rises higher: [x, y, r] from the middle of the foot. */
  const CROWNS = [
    [[0, -24, 3], [2, -27, 2]],
    [[-5, -24, 6], [6, -25, 6], [0, -30, 6]],
    [[-13, -24, 8], [13, -25, 8], [-7, -32, 8], [8, -33, 8], [0, -27, 8], [1, -36, 6]],
    [[-15, -24, 9], [15, -25, 9], [-9, -33, 9], [10, -34, 9], [0, -28, 9], [1, -38, 6]],
  ];
  const LEAVES = { apple: 'leaf1 leaf2 leaf3 leaf4', cherry: 'rose1 rose2 rose3 rose4', maple: 'terra1 terra2 poppy terra3', young: 'leaf2 leaf3 leaf4 leaf5' }, hash = window.PX.hash;
  const TW = 52, TH = 46, trees = {};
  function grow(id, stage) {
    const g = new window.PX.Surface(TW, TH), cx = TW >> 1, foot = TH - 1, wood = [C.wood1, C.wood2];
    if (id === 'pine') {
      const top = foot - [27, 33, 40, 44][stage], wide = [6, 12, 19, 24][stage], n = foot - 14 - top;
      g.rect(cx - 1, foot - 14, 3, 14, C.wood1);
      for (let y = 0; y < n; y++) { // tiers: each flares and is cut back again
        const tier = 7, w = Math.max(0, Math.round(wide * (y / n) * 0.72 + (y % tier) * wide / 42));
        for (let x = -w; x <= w; x++) { const low = y % tier > tier - 3, c = x > w * 0.45 || low && hash(x + 40, y) < 0.5 ? C.leaf1 : x < -w * 0.3 && !low ? C.leaf3 : C.leaf2; g.px(cx + x, top + y, c); }
      }
      if (stage > 2) [[-3, 12], [4, 17], [-7, 22], [1, 24], [8, 26], [0, 7]].forEach(function (p) { g.rect(cx + p[0], top + p[1], 2, 3, C.wood2); g.px(cx + p[0], top + p[1], C.wood3); });
    } else {
      const c = (stage < 2 && id === 'cherry' ? LEAVES.young : LEAVES[id]).split(' ').map(function (k) { return C[k]; });
      g.rect(cx - (stage > 1 ? 2 : 0), foot - 26, stage > 1 ? 4 : 2, 26, wood[0]); g.vline(cx - (stage > 1 ? 2 : 0), foot - 26, 26, wood[1]);
      CROWNS[stage].forEach(function (b, k) {
        const X = cx + b[0], Y = foot + b[1], r = b[2];
        for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
          const d = Math.hypot(x, y) + (hash(x + 30 * k, y + 60) - 0.5) * 1.8; if (d > r) continue;
          const light = (-x - 1.5 * y) / r + (hash((x >> 1) + 50, (y >> 1) + 9 * k) - 0.5) * 1.1; // leaves in twos
          g.px(X + x, Y + y, light > 1.15 ? c[3] : light > 0.1 ? c[2] : light > -0.95 ? c[1] : c[0]);
        }
      });
      if (stage > 2) [[-17, -27], [-11, -36], [-6, -28], [3, -39], [7, -31], [15, -35], [18, -26], [-1, -33], [11, -25], [-20, -22]].forEach(function (p, k) {
        const x = cx + p[0], y = foot + p[1];
        if (id === 'apple') { g.rect(x, y, 3, 3, C.poppy); g.px(x, y, C.terra4); g.px(x + 2, y + 2, C.terra1); g.px(x + 1, y - 1, C.wood1); }
        if (id === 'cherry') { g.px(x, y - 1, C.paper); g.px(x - 1, y, C.paper); g.px(x + 1, y, C.paper); g.px(x, y + 1, C.paper); g.px(x, y, C.butter); }
        if (id === 'maple' && k % 2) { g.px(x, y, C.butter); g.px(x + 1, y, C.ochre); g.px(x, y + 1, C.ochre); }
      });
    }
    return { w: TW, h: TH, data: g.d };
  }
  const isTree = function (id) { return ITEMS.some(function (i) { return i.id === id && i.kind === 'tree'; }); };
  function itemArt(id, week) {
    if (isTree(id)) {
      const stage = week >= 13 ? 3 : week >= 8 ? 2 : week >= 4 ? 1 : week >= 0.5 ? 0 : -1; if (stage < 0) return [];
      return [[trees[id + stage] || (trees[id + stage] = grow(id, stage)), 0, 0]];
    }
    if (!sprites[id]) return [];
    return [[sprites[id], 0, 0]].concat(ROUND[id].slice(0, week >= 11 ? 2 : week >= 5 ? 1 : 0).reduce(function (a, b) { return a.concat(b); }, []).map(function (p) { return [B[p[0]], p[1], p[2]]; }));
  }
  function yard(g, kind, week, late) {
    YARD.forEach(function (p, n) {
      if (p.kind === kind && GH.decor[n]) itemArt(GH.decor[n], week).forEach(function (q) { g.spr(late && q[0] === sprites.lantern ? lit : q[0], p.x + q[1], p.base + q[2], { anchor: 'bc' }); });
    });
  }

  /* ================= pots =================
   * The usual pots in two paints. What the second one covers has letters of its own. */
  const SECOND = { 1: 'A', 2: 'B', 3: 'C', 4: 'E' }, ramp = function (a, b) { const m = {}; a.split(' ').forEach(function (c, i) { m[i + 1] = C[c]; }); b.split(' ').forEach(function (c, i) { m[SECOND[i + 1]] = C[c]; }); return m; };
  const paint = function (g, where) { return g.map(function (r, y) { return r.replace(/[1-4]/g, function (c, x) { return where(x - (r.length >> 1), y, g.length) ? SECOND[c] : c; }); }); };
  const PAINTS = {
    striped: [ramp('wood2 wood3 cream paper', 'rose1 rose2 rose3 rose4'), function (x) { return ((x + 40) % 4) < 2; }],
    dotted: [ramp('leaf1 leaf2 glass1 glass2', 'wood3 cream paper paper'), function (x, y, h) { const r = y - (h > 13 ? 7 : 6); return r >= 0 && r % 2 === 0 && (x + 40 + (r % 4 ? 2 : 0)) % 4 === 0; }],
    gilded: [ramp('dark plum lav1 lav2', 'wood2 ochre butter cream'), function (x, y, h) { return y < (h > 13 ? 5 : 4) || y === h - 4; }],
  };
  const CUP = grid(`
    .....KMNMMMKMMMK.....
    ....WWWWWWWWWWWW6....
    ....WWWWWWWWWWw6.666.
    ....WWWWWWWWWWw6W..5.
    .....WWWsrWWWww6...5.
    .....WWrsqcWWww6..5..
    .....WWcqWWWWw6555...
    ......WWcWWWww6......
    .......WWWWWw6.......
    ........66666........
    ....WWWWWWWWWWWw65...
    ......6666666665.....
  `), BIGCUP = grid(`
    .......KMMMMMMMMMMMK.......
    ......KMNNMMMMMMKMMMK......
    .....WWWWWWWWWWWWWWWw6.....
    .....WWWWWWWWWWWWWwww6666..
    .....WWWWWWWWWWWWWwww6..65.
    .....WWWWsrWWWWWWWww66...5.
    ......WWrsrqWWsrWWww6...65.
    ......WWqrqcWrsqcWw66..65..
    ......WWWqcWWWqcWWw6.665...
    .......WWWcWWWWcWww666.....
    .......WWWWWWWWWWw66.......
    ........WWWWWWWWw66........
    .........WWWWWWw66.........
    ..........666666...........
    ....WWWWWWWWWWWWWWWWw65....
    ......6666666666666665.....
  `);
  const soils = function (g, ink) { return { moist: spr(g, ink), dry: spr(g, Object.assign({}, ink, GH.DRY)), wet: spr(g, Object.assign({}, ink, GH.WET)) }; };
  [[GH.POTB, GH.POT, BIGCUP], [GH.POTSM, GH.POTS, CUP]].forEach(function (k) {
    Object.keys(PAINTS).forEach(function (id) { k[0][id] = soils(paint(k[1], PAINTS[id][1]), PAINTS[id][0]); });
    k[0].teacup = soils(k[2], {});
  });

  Object.assign(GH, { ITEMS: ITEMS, YARD: YARD, decor: {}, yard: yard, itemArt: itemArt });
})();
