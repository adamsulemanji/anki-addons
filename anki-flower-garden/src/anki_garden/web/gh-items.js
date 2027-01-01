/* Anki Flower Garden — decorations for the yard, trees to stand behind the house, and special pots.
 *
 * Load after gh-life.js and before gh-strip.js.
 *
 * GH.ITEMS   { id, name, kind }. kind: yard (a decoration), tree, or pot (a glaze, for GH.choose).
 * GH.YARD    the places for decorations and trees: { kind: 'yard' or 'tree', x, base, where, roof }. On the grass, where there
 *            is no roof under it, a plant in a pot is as good as a decoration. New ones go to the end: they are saved by number.
 * GH.decor   what stands there now, { place: id }; GH.choose sets it.
 * GH.yard(g, kind, week, late, bad, season)   draws it. late: the lantern keeps its light when everything else goes dark.
 * GH.itemArt(id, week, season)   one of them as a list of [sprite, dx, dy], from the middle of its foot.
 *
 * They grow with the garden. A tree is a sapling, a young tree, a full crown, and then in blossom or fruit. A decoration
 * stands alone at first; then something comes up around it; then somebody moves in.
 *
 * GH.THEMES  what goes together, for "Surprise me".
 *
 * shell.ITEMS, shell.YARD and shell.THEMES say the same, and a test compares them.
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
    { id: 'cat', name: 'Sleepy cat', kind: 'yard' },
    { id: 'windmill', name: 'Windmill', kind: 'yard' },
    { id: 'mailbox', name: 'Mailbox', kind: 'yard' },
    { id: 'barrow', name: 'Wheelbarrow', kind: 'yard' },
    { id: 'scarecrow', name: 'Scarecrow', kind: 'yard' },
    { id: 'fairyhouse', name: 'Fairy house', kind: 'yard' },
    { id: 'lemon', name: 'Lemon tree', kind: 'tree' },
    { id: 'ginkgo', name: 'Ginkgo', kind: 'tree' },
    { id: 'willow', name: 'Willow', kind: 'tree' },
    { id: 'palm', name: 'Palm tree', kind: 'tree' },
    { id: 'seasonal', name: 'Season surprise', kind: 'yard' },
    { id: 'fourseasons', name: 'Four-season tree', kind: 'tree' },
    { id: 'checked', name: 'Checked pot', kind: 'pot' },
    { id: 'starry', name: 'Starry pot', kind: 'pot' },
    { id: 'mossy', name: 'Mossy pot', kind: 'pot' },
  ];
  const YARD = [
    { kind: 'yard', x: -98, base: 87, where: 'on the grass, left' },
    { kind: 'yard', x: 16, base: 85, where: 'on the step' },
    { kind: 'yard', x: 95, base: 87, where: 'on the grass, right' },
    { kind: 'tree', x: -72, base: 46, where: 'behind the house, left' },
    { kind: 'tree', x: 73, base: 46, where: 'behind the house, right' },
    { kind: 'yard', x: -57, base: 87, where: 'on the grass by the door, left' },
    { kind: 'yard', x: 74, base: 87, where: 'on the grass by the door, right' },
    { kind: 'yard', x: -62, base: 27, roof: 1, where: 'on the roof, left' },
    { kind: 'yard', x: 62, base: 27, roof: 1, where: 'on the roof, right' },
    { kind: 'tree', x: -107, base: 86, where: 'beside the house, left' },
    { kind: 'tree', x: 107, base: 86, where: 'beside the house, right' },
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
  Object.assign(ART, {
    cat: grid(`
      ..x...x.........
      ..xy.xy.........
      ..xyyyy..xxx....
      ..yDyDy.xyyyxx..
      ..WWsWyyyxyyyxx.
      ...WWyyyxyyxyyx.
      ...WyyyyyyyyyyxD
      ..WWWyyyyyyyyyxx
      ..WW.xxxxxxyyyxx
      .....yyyyyyyyxx.
    `),
    windmill: grid(`
      .W.......W..
      .Ww.....Ww..
      ..Ww...Ww...
      ...Ww.Ww....
      ....WfW.....
      ....fxf.....
      ....WfWo....
      ...Ww2Ww2...
      ..Ww3oo2Ww..
      .Ww.3332.Ww.
      .W.44332..W.
      ...4yy32....
      ...4yy32....
      ..443332....
      ..4433322...
      ..44ff322...
      ..44ff322...
      .444ff3322..
    `),
    mailbox: grid(`
      .........oo
      ..vvvvvv.oo
      .wvvvvvvuo.
      wvvvvvvvuo.
      wvuuuvvvuu.
      wuWWWuvvuu.
      wuWoWuvvuu.
      wvuuuvvvuu.
      .uuuuuuuu..
      ....gf.....
      ....gf.....
      ....gf.....
      ....gf.....
      ....gf.....
      ....gf.....
      ...hgff....
    `),
    barrow: grid(`
      ......s..t.v......
      ...t.sysdtyv.y....
      ..tyt.sc.tcvyxy...
      ...tcdcdcdcdcyc...
      .4KMNMMKMMNMMKMM..
      .43333333333332...
      ..4333333333322gg.
      ..43333333332.gg..
      ...433333322gg....
      ..DD.22222gg......
      .DhgD.gg.gf.......
      .DghD.gf.gf.......
      ..DD...gf.gf......
    `),
    scarecrow: grid(`
      .....gg.....
      ....gggf....
      ..gggggggf..
      ....zzyy....
      ....zDyD....
      ....zzoy....
      .....yy.....
      y.oooooo2..y
      yzouuoou22zy
      y.ouuoou2..y
      ..oooooo2...
      ..oouuo22...
      ..vvvvuu....
      ..vvuvuu....
      ..vv.vuu....
      ..yy.yy.....
      ....gf......
      ....gf......
      ....gf......
    `),
    fairyhouse: grid(`
      .....oooo.....
      ...ooWWooo2...
      ..oooWWoooo2..
      .oWWoooooWW22.
      .oWWooWooWW22.
      oooooooooooo22
      oooWooooWoo222
      .zzzzzzzzzhh..
      ..zz5z.fgfh...
      ..z757zfggh...
      ..zz5zzfygh...
      ..zzzzzfggh...
      .dzzzzhfggh.d.
      dcdcdzhfggcdcd
    `),
  });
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
  more('yarn', `
    .rr.
    rsrr
    rrsq
    .qq.
  `);
  more('letter', `
    WWWWW
    WwWwW
    WWoWW
  `);
  more('crow', `
    ..DD...
    .pWDD..
    yDDDDD.
    ..DDDDD
    ..y.y..
  `);
  const ROUND = { // for each stage what is added: [name, x, y of its foot]
    gnome: [[['toadstool', 9, 0]], [['daisies', -10, 0]]],
    birdbath: [[['ivy', -2, 0], ['daisies', 9, 0]], [['bird', 5, -14]]],
    lantern: [[['ivy', -1, 0]], [['pinks', 6, 0]]],
    beehive: [[['daisies', -11, 0]], [['bee', -9, -12], ['bee', 10, -9], ['bee', 5, -18]]],
    bench: [[['daisies', -13, 0]], [['cushion', 6, -5]]],
    pond: [[['reeds', -9, -5]], [['lily', 6, -3]]],
    cat: [[['daisies', -11, 0]], [['yarn', 11, 0]]],
    windmill: [[['pinks', 8, 0]], [['bird', -8, 0]]],
    mailbox: [[['ivy', 1, 0], ['pinks', -6, 0]], [['letter', 7, -1]]],
    barrow: [[['daisies', 10, 0]], [['bee', -7, -15], ['bee', 6, -17]]],
    scarecrow: [[['daisies', -7, 0]], [['crow', 7, -12]]],
    fairyhouse: [[['toadstool', 11, 0]], [['pinks', -10, 0], ['bee', 9, -12]]],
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
  const TALL = [ // narrow, like a flame
    [[0, -23, 3], [0, -27, 2]],
    [[0, -24, 6], [0, -31, 4]],
    [[-4, -23, 7], [4, -23, 7], [0, -30, 7], [0, -37, 4]],
    [[-5, -23, 9], [5, -23, 9], [-1, -31, 9], [1, -37, 6], [0, -41, 3]],
  ];
  const LEAVES = { apple: 'leaf1 leaf2 leaf3 leaf4', cherry: 'rose1 rose2 rose3 rose4', maple: 'terra1 terra2 poppy terra3', lemon: 'leaf1 leaf2 leaf3 leaf4', ginkgo: 'wood2 ochre butter cream', young: 'leaf2 leaf3 leaf4 leaf5' }, hash = window.PX.hash;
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
    } else if (id === 'palm') {
      const h = [20, 26, 32, 36][stage], top = foot - h, n = [5, 7, 7, 8][stage], R = [8, 14, 19, 23][stage], lean = function (y) { return Math.round(4 * Math.pow(y / h, 2)); };
      for (let y = 0; y <= h; y++) { const x = cx - 3 + lean(y), w = stage > 1 ? 4 : 2; g.hline(x, foot - y, w, y % 4 ? C.wood2 : C.wood1); g.px(x, foot - y, C.wood3); }
      for (let k = 0; k < n; k++) { // fronds, each an arc with leaflets hanging from it
        const a = Math.PI * (0.02 + 0.96 * k / (n - 1)), dx = Math.cos(a) * R, up = Math.sin(a) * R * 0.5;
        for (let i = 0; i <= 2 * R; i++) { const t = i / (2 * R), x = Math.round(cx + 2 + dx * t), y = Math.round(top - up * 2 * t + (up * 1.3 + R * 0.5) * t * t), len = Math.round((1 - Math.abs(t - 0.45)) * R * 0.28); for (let d = 0; d <= len; d++) if (d < 2 || (x + d) % 2) g.px(x, y + d, d === 0 ? C.leaf4 : d < len / 2 + 1 ? C.leaf3 : C.leaf2); }
      }
      if (stage > 2) [[0, 2], [4, 1], [2, 4]].forEach(function (p) { g.rect(cx + p[0], top + p[1], 3, 3, C.wood1); g.px(cx + p[0], top + p[1], C.wood3); });
    } else if (id === 'willow') {
      const w = [5, 11, 17, 21][stage], top = foot - [27, 33, 39, 43][stage];
      g.rect(cx - 2, foot - 26, 4, 26, C.wood1); g.vline(cx - 2, foot - 26, 26, C.wood2);
      for (let x = -w; x <= w; x++) { // a dome of strands that hang
        const y0 = top + Math.round((1 - Math.sqrt(Math.max(0, 1 - x * x / ((w + 1) * (w + 1))))) * w * 0.9 + hash(x + 50, 3) * 2), y1 = foot - 12 + Math.round(hash(x + 90, 5) * 9);
        for (let y = y0; y < y1; y++) { const s = hash(x + 50, (y + x * 3) >> 2), lit = (-x / w) + (y0 + 6 - y) / 9 + (s - 0.5) * 1.5; if (y > foot - 18 && x % 3 === 0) continue; g.px(cx + x, y, lit > 0.7 ? C.leaf5 : lit > -0.5 ? C.leaf4 : lit > -2 ? C.leaf3 : C.leaf2); }
      }
      if (stage > 2) [[-15, 20], [-9, 10], [-3, 16], [4, 8], [9, 18], [15, 14], [1, 23]].forEach(function (p) { g.px(cx + p[0], top + p[1], C.butter); g.px(cx + p[0], top + p[1] + 1, C.cream); });
    } else {
      const c = (stage < 2 && id === 'cherry' ? LEAVES.young : LEAVES[id]).split(' ').map(function (k) { return C[k]; });
      g.rect(cx - (stage > 1 ? 2 : 0), foot - 26, stage > 1 ? 4 : 2, 26, wood[0]); g.vline(cx - (stage > 1 ? 2 : 0), foot - 26, 26, wood[1]);
      (id === 'ginkgo' ? TALL : CROWNS)[stage].forEach(function (b, k) {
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
        if (id === 'lemon') { g.rect(x, y, 3, 2, C.butter); g.px(x, y, C.cream); g.px(x + 3, y + 1, C.ochre); g.px(x + 1, y - 1, C.leaf1); }
        if (id === 'cherry') { g.px(x, y - 1, C.paper); g.px(x - 1, y, C.paper); g.px(x + 1, y, C.paper); g.px(x, y + 1, C.paper); g.px(x, y, C.butter); }
        if (id === 'maple' && k % 2) { g.px(x, y, C.butter); g.px(x + 1, y, C.ochre); g.px(x, y + 1, C.ochre); }
      });
    }
    return { w: TW, h: TH, data: g.d };
  }
  /* What changes with the season: one thing for the yard, and a tree. */
  const SEASONAL = {
    spring: [grid(`
      ....ggggg....
      ..gg.....gg..
      .g.........g.
      .g..ss.vv..g.
      .g.sssyvwv.g.
      gcyystswvvzcg
      hghghghghghgf
      ghghghghghghf
      .hghghghghgf.
      .ghghghghghf.
      ..fffffffff..
    `), [['daisies', -11, 0]], [['egg', 10, 0], ['eggb', 14, 0]]],
    summer: [grid(`
      .....ooWWoo.....
      ...oooWWWWooo...
      ..WoooWWWWoooW..
      .WWoooWWWWoooWW.
      .WW.oo.WW.oo.WW.
      .......gf.......
      .......gf.......
      .......gf.......
      ...ccc.gf.......
      ..dooocgf.hhhhh.
      .dooDoocf.gfgfg.
      .cdooocbf.hgfgf.
      WoWocccoWoWoWoWo
      oWoWoWoWoWoWoWoW
    `), [['pinks', -12, 0]], [['bee', 8, -11]]],
    autumn: [grid(`
      ......fb..........
      ......gcc.........
      ...gyyggyyg.......
      ..yzyxyyxyyx......
      .yzyyxyyxyyyx.....
      gyzyxyyyyxyyxf.f..
      gyzyxyyyyxyyxf.gc.
      gyyyxyyyyxyyxgzyxf
      gyDyxyDyyxyygzyxyx
      gyyyDyyDyxyygyyxyx
      .yyyxDDyyxyxgyyxyx
      ..xyyxyyxyxxfxyxxf
      ...fxxffxxf..ffff.
    `), [['toadstool', -12, 0]], [['crow', 7, -7]]],
    winter: [grid(`
      ....DDDD....
      ....DDDD....
      ....oooo....
      ..DDDDDDDD..
      ...WWWWww...
      ...WDWDww...
      ...WW3www...
      ...WWWWww...
      ..ooooooo2..
      ..WWWoo2ww..
      f.WWWWowww.f
      .fWWDWowwwf.
      .WWWWWWwwwv.
      .WWWDWWwwwv.
      .WWWWWWwwwv.
      ..WWWWwwwv..
    `), [['bird', -9, 0]], [['present', 10, 0]]],
  };
  more('egg', `
    .s.
    sss
    WWW
    rss
    .r.
  `);
  more('eggb', `
    .w.
    wwv
    yyy
    vvu
    .u.
  `);
  more('present', `
    .y.y..
    ..y...
    ccycbb
    ccycbb
    yyyyyx
    ccycbb
    ccycbb
  `);
  const AS = { spring: 'cherry', summer: 'apple', autumn: 'maple', winter: 'pine' }, seasonOf = function (s) { return AS[s] ? s : 'spring'; };
  Object.keys(SEASONAL).forEach(function (k) { SEASONAL[k][0] = spr(SEASONAL[k][0]); });
  /** Snow on whatever has nothing above it. */
  function snowy(t) {
    const d = t.data.slice(), P = window.PX.u32(C.paper), L3 = window.PX.u32(C.lav3);
    for (let x = 0; x < t.w; x++) for (let y = 0, run = 0; y < t.h - 6; y++) { const at = y * t.w + x; if (!t.data[at]) { run = 0; continue; } if (run < 3 && (y < 1 || hash(x + 9, y >> 2) < 0.85)) d[at] = run < 2 ? P : L3; run++; if (run > 6 && hash(x >> 2, y >> 1) < 0.3) run = 0; }
    return { w: t.w, h: t.h, data: d };
  }
  const isTree = function (id) { return ITEMS.some(function (i) { return i.id === id && i.kind === 'tree'; }); };
  function itemArt(id, week, season) {
    const now = seasonOf(season);
    if (isTree(id)) {
      const stage = week >= 13 ? 3 : week >= 8 ? 2 : week >= 4 ? 1 : week >= 0.5 ? 0 : -1; if (stage < 0) return [];
      const kind = id === 'fourseasons' ? AS[now] : id, white = kind !== id && now === 'winter', key = kind + stage + (white ? 'w' : '');
      if (!trees[key]) trees[key] = white ? snowy(grow(kind, stage)) : grow(kind, stage);
      return [[trees[key], 0, 0]];
    }
    const main = id === 'seasonal' ? SEASONAL[now][0] : sprites[id]; if (!main) return [];
    return [[main, 0, 0]].concat((id === 'seasonal' ? SEASONAL[now].slice(1) : ROUND[id]).slice(0, week >= 11 ? 2 : week >= 5 ? 1 : 0).reduce(function (a, b) { return a.concat(b); }, []).map(function (p) { return [B[p[0]], p[1], p[2]]; }));
  }
  /** How far the plant in this place of the yard is; -1 before it comes up. What is no plant is there from the start. */
  const upTo = function (n, week) { return !GH.decor[n] ? -1 : !GH.yardSet || !GH.yardSet(GH.decor[n]) ? 0 : GH.young ? GH.youngAt(week, 2 + n, 4) : GH.stageAt(week, 1 + n * 0.7, 4); };
  /** bad: how poorly most of the garden is. A plant in a pot can stand on the grass too, in the pot that GH.yardPots has for it. */
  function yard(g, kind, week, late, bad, season) {
    YARD.forEach(function (p, n) {
      if (p.kind !== kind || !GH.decor[n]) return;
      const set = GH.yardSet && GH.yardSet(GH.decor[n]);
      if (set) {
        const st = upTo(n, week); if (st < 0) return;
        const pot = GH.POTSM[GH.yardPots[n] || 'clay'][bad ? 'dry' : 'moist']; g.spr(pot, p.x, p.base, { anchor: 'bc' });
        if (set !== GH.SET.bare) g.spr(GH.ail(set[st].rest, bad || 0, true), p.x, p.base - pot.h + 3, { anchor: 'bc' });
      } else itemArt(GH.decor[n], week, season).forEach(function (q) { g.spr(late && q[0] === sprites.lantern ? lit : q[0], p.x + q[1], p.base + q[2], { anchor: 'bc' }); });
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
  Object.assign(PAINTS, {
    checked: [ramp('wood2 wood3 cream paper', 'leaf1 leaf2 leaf3 leaf4'), function (x, y) { return (((x + 40) >> 1) + (y >> 1)) % 2 === 0; }],
    starry: [ramp('dark leaf1 plum lav1', 'ochre butter butter cream'), function (x, y, h) { const r = y - (h > 13 ? 6 : 5); return r >= 0 && (r % 4 === 0 && (x + 40) % 6 === 1 || r % 4 === 2 && (x + 40) % 6 === 4); }],
    mossy: [ramp('leaf1 glass1 glass2 glass3', 'leaf1 leaf2 leaf3 leaf4'), function (x, y, h) { return y < 2 || y < (h > 13 ? 11 : 8) * hash(x + 60, 7) || y > h - 3 && hash(x + 60, 9) > 0.5; }],
  });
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

  const THEMES = [
    {"name": "A pink garden", "pot": ["peony", "pink-poppy", "pink-daisy", "pink-lavender", "pink-viola", "pink-rose", "pink-hydrangea", "tulip", "orchid"], "hang": ["fuchsia", "pink-glory"], "climb": ["pink-climbing-glory"], "box": ["pink-viola-box"], "glazes": ["cream", "lilac", "striped", "teacup"], "yard": ["bench", "birdbath", "mailbox", "cat", "seasonal"], "tree": ["cherry", "apple"], "paints": ["rose", "white"]},
    {"name": "A cottage garden", "pot": ["daisy", "poppy", "lavender", "rose", "viola", "hydrangea", "peony"], "hang": ["fuchsia", "morning-glory"], "climb": ["climbing-glory"], "box": ["viola-box"], "glazes": ["clay", "cream", "dotted"], "yard": ["bench", "birdbath", "mailbox", "barrow", "gnome", "seasonal"], "tree": ["apple", "fourseasons", "cherry"], "paints": ["green", "white"]},
    {"name": "A desert garden", "pot": ["cactus", "barrel-cactus", "prickly-pear", "moon-cactus", "golden-moon-cactus", "echeveria", "aloe", "zebra-plant", "snake-plant", "jade"], "hang": ["string-of-pearls", "golden-glory"], "climb": ["golden-climbing-glory"], "box": ["golden-viola-box"], "glazes": ["clay", "cream", "gilded"], "yard": ["windmill", "lantern", "cat", "barrow"], "tree": ["palm", "lemon"], "paints": ["wood", "white"]},
    {"name": "A Japanese garden", "pot": ["bonsai", "orchid", "white-orchid", "fern", "peony", "white-peony"], "hang": ["morning-glory", "white-fuchsia"], "climb": ["climbing-glory"], "box": ["viola-box"], "glazes": ["teal", "starry", "clay"], "yard": ["pond", "lantern", "bench", "birdbath"], "tree": ["cherry", "maple", "ginkgo"], "paints": ["wood", "plum"]},
    {"name": "A fairy garden", "pot": ["fern", "viola", "purple-tulip", "hydrangea", "strawberry", "lavender"], "hang": ["morning-glory", "fuchsia"], "climb": ["climbing-glory"], "box": ["viola-box"], "glazes": ["mossy", "starry", "teal"], "yard": ["fairyhouse", "gnome", "lantern", "cat", "pond"], "tree": ["pine", "willow", "maple"], "paints": ["plum", "green", "lilac"]},
    {"name": "A sunny garden", "pot": ["sunflower", "yellow-tulip", "yellow-poppy", "black-eyed-susan", "daisy"], "hang": ["golden-glory"], "climb": ["golden-climbing-glory"], "box": ["golden-viola-box"], "glazes": ["cream", "gilded", "clay"], "yard": ["beehive", "windmill", "scarecrow", "cat", "seasonal"], "tree": ["lemon", "ginkgo", "fourseasons"], "paints": ["white", "green"]},
    {"name": "A moonlight garden", "pot": ["white-peony", "white-rose", "white-orchid", "daisy", "lavender", "purple-tulip"], "hang": ["white-fuchsia"], "climb": ["climbing-glory"], "box": ["viola-box"], "glazes": ["lilac", "starry", "teacup", "cream"], "yard": ["lantern", "birdbath", "pond", "cat"], "tree": ["willow", "pine"], "paints": ["lilac", "white", "plum"]},
    {"name": "A kitchen garden", "pot": ["strawberry", "sunflower", "lavender", "daisy", "poppy"], "hang": ["fuchsia", "golden-glory"], "climb": ["golden-climbing-glory"], "box": ["golden-viola-box"], "glazes": ["clay", "checked", "dotted"], "yard": ["scarecrow", "barrow", "beehive", "windmill", "mailbox"], "tree": ["apple", "lemon"], "paints": ["wood", "green"]}
  ];
  Object.assign(GH, { ITEMS: ITEMS, THEMES: THEMES, YARD: YARD, decor: {}, yardPots: {}, yard: yard, upTo: upTo, itemArt: itemArt });
})();
