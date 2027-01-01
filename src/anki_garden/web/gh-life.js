(function () {
  'use strict';
  /* Anki Flower Garden, the life layer. Load after gh-base.js or gh-art.js. Adds GH.life.
   *
   * ==================== HOW TO USE IT ====================
   *
   * A "cue" is what the life layer wants on one tick: plain data, nothing drawn yet.
   *
   *   const now = GH.life.ambient(f, anchors, { mode: 'garden', light: 0 });  // or mode: 'strip'
   *   ...draw the glass...
   *   GH.life.paint(g, now, 'behind');       // things beyond or on the glass
   *   ...draw the plants, reading now.hold and now.nudges...
   *   GH.life.paint(g, now, 'front');        // creatures, falling water, the glint on the can
   *
   * now.hold    [plantId, ...]  keep these plants in their 'rest' frame this tick, so a flower stays under its visitor
   * now.nudges  [{ anchor, plant, dx, dy, part }]  move that flower or leaf by whole pixels this tick.
   *             If you cannot move one part of a plant, call GH.life.applyNudges(g, now.nudges) after drawing
   *             the plants and before 'front': it redraws the lower part of the flower, head or leaf in place, from the grids in gh-base.js.
   * now.names   what is playing, for debugging.
   *
   * draw(g, now) does behind, nudges and front in one go, for when the plants are already drawn (the catalogue does this).
   * ambient also takes window: { start, end, before, light }, in ticks, for the span of a settle or a growth: a visit that began before
   * start goes on to its end, with the anchors and the light of before; one that would begin from start up to end is left out for good.
   * And it takes skip: ['bird', ...] to leave a kind out, and light: the GH.scene light. In rain (3) there is no dust.
   * After dark (5 evening, 6 night, and the steps 7 and 8 out of them) only drops and beads play: no creatures, no dust, no glint.
   *
   * ANCHORS. Every list is optional; an effect with nowhere to play is skipped.
   *   bounds   { x0, y0, x1, y1 }            the picture; flyers enter and leave past x0 and x1
   *   flowers  [{ id, plant, sp, x, y, part, shy }]   x, y = middle of an open flower; sp = its species in GH.SET; shy: 1 if a peony is too near for the bee
   *   bees     the same list for the bee, when it is not to share the butterfly's. The bee calls on daisies only, and
   *                                        sits on top of the disc in full view. Never on a peony: its stripes on those petals read as a mouth
   *   rims     [{ id, plant, x0, x1, y, stem }]   y = the pot's lit rim row; stem = [[x, y], ...] upward, optional.
   *                                        Leave poppies out of rims and flowers: the ladybird and the butterfly are lost against them
   *   drips    [{ id, plant, x, y, y1, part }]    x, y = first empty pixel under a leaf tip or basket; y1 = row it lands on;
   *                                        soft: 1 if that is a leaf, which shows no wet mark
   *   beads    [{ x, y0, y1 }]               clear vertical lanes on the glass
   *   shaft    { x, w, y0, y1 }              left edge at y = 0; leans 3 px right every 4 rows, like GH.shaft
   *   can      { x, y }                      the same x, y you give GH.canAt, pose 0
   *   perches  [{ x, y }]                    x = middle, y = top row of a horizontal glazing bar, open glass above it
   *   snail    { x, y, reach }               x = left end, y = the row it crawls on. A resident: tucked in at the left end, and out for one walk every fourth minute
   *   petals   [{ id, plant, x, y, y1, floor }]   an open flower a petal may fall from; y1 = the bench, floor = the row it leaves the picture at
   *   way(flower, bee)                       optional: [[x, y] in, [x, y] out], the clearest line to that flower; for a bee, clear of the peonies. Without it flyers use the sides
   *
   *   GH.life.plantAnchors(id, x, base, species, stage, { small, pot, y1 }) measures a GH.potted plant for you:
   *     returns { flowers, rims, drips } to concat. species and stage index GH.SET (peony, poppy, daisy, glory, s...).
   *   GH.life.sceneAnchors(week) does the whole GH.scene, leaving out flowers hidden behind other plants.
   *     It reads GH.SLOTS and GH.CONT, in the scene's own coordinates: if GH.OY exists, draw inside g.push(0, GH.OY).
   *
   * SINGLE EFFECTS. Each is a pure function of ticks since it started and returns a cue with .dur and .done:
   *   bee(t, { from, stops: [flower, ...], to })     butterfly(t, { from, stops, to })
   *   ladybird(t, rim, bounds)    bird(t, perch, bounds, { light })    snail(t, spot)
   *   motes(t, shaft, { light })    glint(t, can)    drip(t, drip)    bead(t, lane, { light })
   * ONE-SHOTS. Never loop these; count t from the event and stop calling, or hold, at .done:
   *   petal(t, { x, y, y1, id, plant })   the last frame is the petal lying on the bench; now.lost is true once it is off
   *   unfurl(t, { x, y, flip })           the last frame is GH.LFB, so your own leaf can take over
   * RESPONSES. t = ticks since the pointer arrived; stop calling when it leaves:
   *   respond('plant', t, { flower })     .frame is a GH.SET frame name
   *   respond('can', t, { x, y })         .dy moves the can     respond('tag', t)   .tag is an S.tag index
   *
   * ==================== DENSITY BUDGET (GH.life.audit counts it) ====================
   *   One minute = 720 ticks. Every minute starts and ends on an empty stage.
   *   garden: 3 events a minute, one or two of them creatures; at least 40% of ticks have nothing playing (45 to 47% in most weeks).
   *   strip:  1 creature visit and 2 light or water events a minute; at least 55% of ticks have nothing playing.
   *   Never two at once, of any kind. The gap between any two is at least 24 ticks (2 s).
   *   The cast changes each minute: garden repeats after 4 minutes, strip after 3.
   *   If you use this layer, drop dropOnGlass and the old butterfly, or the count is wrong.
   */
  const GH = window.GH, C = GH.C, grid = GH.grid;
  const spr = function (art) { return GH.spr(grid(art)); };

  /* ================= sprites, all facing right ================= */
  const BEE = {
    up: spr(`
      ...ww.w.
      ..wWWWw.
      ...wWw..
      ..DyDyD.
      WDyDDyyD
      wDyDDyDD
      .DxDDxD.
      ..D..D..
    `),
    down: spr(`
      ........
      ........
      ........
      .wwwwyD.
      wWWWwyyD
      wwwDDyDD
      .DxDDxD.
      ..D..D..
    `),
    sit: spr(`
      ........
      ........
      ..www...
      .wWWwyD.
      WDwwDyyD
      wDyDDyDD
      .DxDDxD.
      .D.D.D..
    `),
  };
  /* small tortoiseshell. The body stays on the same row in all four flight frames; the wings swing round it */
  const BF = [
    spr(`
      .DDD.....
      .DooDD...
      .DoyooD..
      ..DooyoD.
      ..DxooooD
      ...DxooD.
      ....DDDDD
      .........
      .........
      .........
    `),
    spr(`
      .........
      .........
      .........
      DDDDDD...
      DoyoooDD.
      .DxooyoD.
      ...DDDDDD
      .........
      .........
      .........
    `),
    spr(`
      .........
      .........
      .........
      .........
      .........
      ....DDD..
      ..DoooDDD
      .DoyooD..
      .DxoyD...
      ..DDD....
    `),
  ];
  const BFSIT = [ // closed, half, flat open, all standing on the bottom row
    spr(`
      .DDD.....
      .DooDD...
      .DoyooD..
      ..DooyoD.
      ..DxooooD
      ...DxooD.
      ....DDDDD
    `),
    spr(`
      .........
      ..DD.....
      .DooD.DD.
      .DoyoDooD
      ..DooDyoD
      ..DxxDooD
      ....DDDD.
    `),
    spr(`
      .........
      DDD...DDD
      DooD.DooD
      DoyoDoyoD
      .DooDooD.
      .DxoDoxD.
      ..DD.DD..
    `),
  ];
  const LADY = {
    a: spr(`
      .3oo..
      3oDo1D
      oDoo1D
      .D.D..
    `),
    b: spr(`
      .3oo..
      3oDo1D
      oDoo1D
      D..D..
    `),
    ua: spr(`
      ...D...
      ..DDD..
      D3oDo1.
      .oooD1D
      DoDoo1.
      ..oo1..
    `),
    ub: spr(`
      ...D...
      ..DDD..
      .3oDo1D
      DoooD1.
      .oDoo1D
      ..oo1..
    `),
    open: spr(`
      .3o.o1.
      3oD.Do1
      .o.D.1.
      ..DDD..
      ...D...
    `),
    fly: spr(`
      3o.D.o1
      ooDDD11
      wwwDwww
      .w.D.w.
    `),
    fly2: spr(`
      3o.D.o1
      ooDDD11
      .wwDww.
      ..wDw..
    `),
  };
  const SNAIL = [ // tucked, stalks out, stretched one pixel longer, turning
    spr(`
      ..zzzh....
      .zzffzh...
      zzfzhfzh..
      zfzffhfh..
      zfzhhfhg..
      .zffffhgf.
      .ffffffff.
    `),
    spr(`
      ..zzzh..f.f
      .zzffzh.f.f
      zzfzhfzh.ff
      zfzffhfh.ff
      zfzhhfhgfff
      .zffffhgff.
      fffffffff..
    `),
    spr(`
      ..zzzh...f.f
      .zzffzh..f.f
      zzfzhfzh..ff
      zfzffhfh..ff
      zfzhhfhgffff
      .zffffhgfff.
      ffffffffff..
    `),
    spr(`
      ..zzzh..
      .zzffzh.
      zzfzhfzf
      zfzfffff
      zfzfzfzf
      .zfffff.
      ..fffff.
    `),
  ];
  const BIRD = { // a soft shape beyond the glass: Hedge mist, with Tree mist where the light reaches
    sit: spr(`
      .....666...
      ....66666..
      ....666666.
      ...76666...
      ..776666...
      .7766666...
      6677666....
      66.6666....
      6...66.....
      ....6.6....
    `),
    look: spr(`
      ....666....
      ...66666...
      ..666666...
      ...76666...
      ..776666...
      .7766666...
      6677666....
      66.6666....
      6...66.....
      ....6.6....
    `),
    flick: spr(`
      .....666...
      ....66666..
      6...666666.
      6676666....
      .6776666...
      .7766666...
      ..77666....
      ...6666....
      ....66.....
      ....6.6....
    `),
    crouch: spr(`
      ...........
      ...........
      ......666..
      .....66666.
      ...76666666
      ..7766666..
      .7776666...
      6677666....
      66.6666....
      .....66....
    `),
    up: spr(`
      ...66.........
      ...6666.......
      ....66666.....
      .....66666.66.
      6666666666666666
      .66677776666..
      .....7777.....
    `),
    down: spr(`
      ..............
      ..............
      ...........66..
      6..66666666666666
      .666677766666..
      ....6666777...
      ....66666.....
      ...6666.......
      ...66.........
    `),
  };
  const PETAL = [spr(`
    .3oo.
    3ooo1
    .oo1.
  `), spr(`
    3o...
    .oo1.
    ..o11
  `), spr(`
    3ooo1
    .111.
  `), spr(`
    ..3oo
    .oo1.
    11...
  `)];
  const PETAL_DOWN = spr(`
    .3oo.
    ooo11
  `);
  /** The poppy head after its left petal has gone: the seed head and the petal behind show. */
  const PH_OLD = grid(`
    ....33oo..ooo....
    ...3oooooooooo...
    ..3ooooooooooo1..
    .33oooooooooo1oo.
    33oo1ooooooo1oooo
    .3oo1o1DDD11ooo1.
    ..1111DyDyD1oooo1
    ....1pDDyDDpooo1.
    ...11DyDyDyD1o11.
    ..1333pDDDp33o1..
    ..3oooooooo331...
    ..33oooooooooo1..
    ...ooooo1oooo1...
    ....1oo11o111....
  `);
  const UNF = [spr(`
    ..........
    ..........
    ..........
    ..........
    ..........
    ..........
    ..........
    .....e....
    .....eb...
    .....db...
  `), spr(`
    ..........
    ..........
    ..........
    .....e....
    ....ed....
    ....edb...
    ....edb...
    .....db...
    .....cb...
    .....cb...
  `), spr(`
    ...e......
    ...ed.....
    ...edb....
    ...eddb...
    ...eddb...
    ....edb...
    ....edb...
    ....cdb...
    .....cb...
    .....cb...
  `), spr(`
    ..ee......
    ..edd.....
    ..eddb....
    ..ecddb...
    ..ecddb...
    ...ecdb...
    ...ccdb...
    ....cdb...
    ....ccb...
    .....cb...
  `), spr(`
    .eed......
    .eddd.....
    .edddc....
    .cedddc...
    ..cdedc...
    ..ccdecb..
    ...cdecb..
    ...ccdcb..
    ....cdcb..
    .....ccb..
  `), GH.spr(GH.LFB)];
  const POINTER = spr(`
    D....
    DD...
    DWD..
    DWWD.
    DWWWD
    DWDDD
    DD...
  `);

  /* ================= cues and paint ================= */
  // Glass colours per light. 5 to 8 are null on purpose: those pictures are drawn in day colours and darkened by the
  // scene's own last pass, water included, so a cue must be painted before that pass and in day colours.
  const LIGHTS = [null, GH.MIDLIGHT, GH.GOLDEN, GH.RAIN, GH.ROSY, null, null, null, null];
  const DAYTIME = ['bee', 'butterfly', 'ladybird', 'bird', 'motes', 'glint', 'snail', 'petal'];
  function cue(dur, t) { return { dur: dur, done: t >= dur, behind: [], front: [], nudges: [], hold: [], names: [] }; }
  /** op: { sp, x, y, flip, y0, y1, glass, light } a sprite, optionally clipped to rows y0..y1 or kept on open glass;
   *  { px: [[x, y, colour]...], glass } pixels; { lift: [[x, y]...], map } swap a colour where it already is. */
  function paint(g, q, layer) {
    q[layer].forEach(function (o) {
      let glass = null;
      const m = LIGHTS[o.light || 0] || {};
      if (o.glass) glass = [C.glass2, C.glass3, C.glass4].map(function (c) { return m[c] || c; }).concat(o.light === 3 ? [C.glass1] : []);
      const ok = function (x, y) { return !glass || glass.indexOf(g.get(x, y)) >= 0; };
      if (o.sp) {
        const sp = o.sp;
        for (let y = 0; y < sp.h; y++) {
          if (o.y0 !== undefined && o.y + y < o.y0 || o.y1 !== undefined && o.y + y > o.y1) continue;
          const row = sp.rows[y];
          for (let x = 0; x < sp.w; x++) {
            const ch = row[o.flip ? sp.w - 1 - x : x];
            if (!ch || ch === '.' || !ok(o.x + x, o.y + y)) continue;
            const c = sp.legend[ch]; g.px(o.x + x, o.y + y, m[c] || c);
          }
        }
      }
      if (o.px) o.px.forEach(function (p) { if (ok(p[0], p[1])) g.px(p[0], p[1], m[p[2]] || p[2]); });
      if (o.lift) o.lift.forEach(function (p) { const c = o.map[g.get(p[0], p[1])]; if (c) g.px(p[0], p[1], c); });
    });
  }
  function draw(g, q) { paint(g, q, 'behind'); applyNudges(g, q.nudges); paint(g, q, 'front'); }
  /** For callers that cannot move one part of a plant: redraw the part's lower rows, moved. The top stays put, so a flower stays on its stem. */
  function applyNudges(g, list) {
    list.forEach(function (n) {
      const p = n.part; if (!p || !(n.dx || n.dy)) return;
      const keep = p.keep === undefined ? 4 : p.keep;
      p.grid.forEach(function (row, y) {
        if (y < keep) return;
        for (let x = 0; x < row.length; x++) {
          if (p.cols && (x < p.cols[0] || x > p.cols[1])) continue;
          let ch = row[p.flip ? row.length - 1 - x : x]; if (ch === '.') continue;
          if (p.dark && GH.DARKER[ch]) ch = GH.DARKER[ch];
          g.px(p.x + x + (n.dx || 0), p.y + y + (n.dy || 0), GH.L[ch]);
        }
      });
    });
  }
  function merge(into, q) { ['behind', 'front', 'nudges', 'hold', 'names'].forEach(function (k) { into[k] = into[k].concat(q[k]); }); return into; }

  /* ================= tracks: a flight worked out once, tick by tick, in whole pixels ================= */
  const tracks = {};
  function track(name, args, build) {
    const key = name + JSON.stringify(args, function (k, v) { return k === 'part' ? undefined : v; });
    if (!tracks[key]) { tracks[key] = []; build(tracks[key]); }
    return tracks[key];
  }
  const near = function (a, b, p) { return Math.round(a + (b - a) * p); };

  /* ---- bumblebee ---- */
  const BOB = [0, -1, -2, -2, -1, 0, 1, 1];           // one step a tick: the droning up and down
  const HOVER = [[0, 0], [0, -1], [1, -1], [1, 0], [0, 0], [-1, 0], [-1, -1], [0, -1]]; // 2 ticks a step, a small flat eight
  function beeLeg(T, a, b, arc) { // 3 px a tick, 2 for the last 24 px, 1 for the last 8
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) || 1, flip = b[0] < a[0];
    for (let s = 0; s < n;) {
      const left = n - s, p = s / n, i = T.length;
      T.push({ x: near(a[0], b[0], p), y: near(a[1], b[1], p) - Math.round(4 * p * (1 - p) * (arc || 0)) + (left < 6 ? 0 : BOB[i % 8]), k: i & 1 ? 'down' : 'up', flip: flip });
      s += left <= 8 ? 1 : left <= 24 ? 2 : 3;
    }
  }
  function beeHover(T, x, y, n, flip) { for (let i = 0; i < n; i++) { const h = HOVER[(i >> 1) % 8]; T.push({ x: x + h[0], y: y + h[1], k: T.length & 1 ? 'down' : 'up', flip: flip }); } }
  function beeTrack(r) {
    return track('bee', r, function (T) {
      let at = r.from;
      r.stops.forEach(function (s) {
        const flip = s.x < at[0], X = s.x - 4, Y = s.y - 9, wait = [X + (flip ? 4 : -4), Y - 5]; // feet on the top of the disc: lower, its wings are lost on white petals
        beeLeg(T, at, wait, 6); beeHover(T, wait[0], wait[1], 12, flip);
        const first = T.length;
        for (let k = 4; k > 0; k--) T.push({ x: near(X, wait[0], k / 5), y: near(Y, wait[1], k / 5), k: k & 1 ? 'down' : 'up', flip: flip });
        for (let i = 0; i < 34; i++) T.push({ x: X + [0, 0, 1, 1, 0, -1, -1][Math.floor(i / 5)], y: Y + (i < 3 ? 1 : 0), k: 'sit', flip: flip, n: i < 3 ? 1 : 0 });
        at = [X, Y - 2];
        for (let i = first; i < T.length; i++) { T[i].id = s.id; T[i].s = s; }
      });
      beeHover(T, at[0], at[1], 6, r.to[0] < at[0]);
      beeLeg(T, at, r.to, Math.min(14, Math.abs(r.to[0] - at[0]) >> 2)); // a short way out has no room to climb
    });
  }
  function flyer(T, t, name, art) {
    const q = cue(T.length, t), p = T[t];
    if (!p) return q;
    q.names.push(name);
    q.front.push({ sp: art[p.k], x: p.x, y: p.y, flip: p.flip });
    if (p.s) { q.hold.push(p.s.plant); if (p.n) q.nudges.push({ anchor: p.id, plant: p.s.plant, dx: 0, dy: 1, part: p.s.part }); }
    return q;
  }
  function bee(t, route) { return flyer(beeTrack(route), t, 'bee', BEE); }

  /* ---- butterfly ---- */
  // one wingbeat: [frame, height] a tick. Two quick beats lift it, then it holds its wings up and sinks
  const BEAT = [[2, -1], [1, -2], [0, -2], [1, -3], [2, -4], [1, -5], [0, -5], [0, -4], [0, -3], [0, -2], [1, -1], [1, 0]];
  function flutter(T, a, b, wander) {
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) || 1, flip = b[0] < a[0], first = T.length; // every flight opens on the first beat, so it lifts off and never hops off
    for (let s = 0; s < n;) {
      const left = n - s, p = s / n, w = BEAT[(T.length - first) % 12];
      const room = Math.max(0, (left - 8) >> 1), drift = Math.max(-room, Math.min(room, [0, 2, 4, 5, 4, 2, 0, -2, -3, -2][Math.floor(s / 8) % 10] * (wander || 0))); // it comes back to the line as it arrives, never all at once
      T.push({ x: near(a[0], b[0], p), y: near(a[1], b[1], p) + Math.max(w[1], Math.min(0, 8 - left)) + drift, k: w[0], flip: flip });
      s += w[0] === 0 ? 1 : left > 30 ? 3 : 2; // it moves on the beat and hangs in the glide
    }
  }
  const BFALL = BF.concat(BFSIT);
  function butterfly(t, r) {
    return flyer(track('butterfly', r, function (T) {
      let at = r.from;
      r.stops.forEach(function (s) {
        const land = [s.x - 4, s.y - 10], flip = land[0] < at[0]; // flight body row is 6, resting body row is 6
        flutter(T, at, land, 1);
        const first = T.length;
        for (let i = 0; i < 4; i++) T.push({ x: land[0], y: land[1] + i, k: i & 1 ? 1 : 0, flip: flip });
        // closed, half, open, half: slow, and never the same length twice
        [[3, 10], [4, 2], [5, 9], [4, 2], [3, 14], [4, 2], [5, 16], [4, 2], [3, 6]].forEach(function (h) { for (let i = 0; i < h[1]; i++) T.push({ x: land[0], y: land[1] + 4, k: h[0], flip: flip, n: T.length - first < 7 ? 1 : 0 }); });
        for (let i = first; i < T.length; i++) { T[i].s = s; T[i].id = s.id; }
        at = [land[0], land[1] + 2];
      });
      flutter(T, at, r.to, 1);
    }), t, 'butterfly', BFALL);
  }

  /* ---- ladybird: out from behind the pot, along the rim, up the stem, and off ---- */
  function ladybird(t, rim, bounds) {
    const T = track('lady', [rim, bounds], function (T) {
      const y = rim.y - 4, push = function (o, n) { for (let i = 0; i < n; i++) T.push(Object.assign({}, o)); };
      const st = rim.stem, stop = st ? st[0][0] - 3 : rim.x0 + 2;
      push({ x: rim.x1 - 5, y: y + 3, k: 'a', flip: 1, y1: rim.y - 1 }, 2); push({ x: rim.x1 - 5, y: y + 2, k: 'b', flip: 1, y1: rim.y - 1 }, 2); push({ x: rim.x1 - 5, y: y + 1, k: 'a', flip: 1, y1: rim.y - 1 }, 2);
      for (let x = rim.x1 - 5, i = 0; x > stop; x--, i++) push({ x: x, y: y, k: i & 1 ? 'b' : 'a', flip: 1 }, i % 5 === 4 ? 7 : 3); // four steps, then a stop to think
      let x = stop, Y = y;
      if (st) {
        push({ x: x, y: y, k: 'a', flip: 1 }, 4);
        const top = st[st.length - 1][1], climb = [];
        for (let k = 0; k < st.length - 1; k++) for (let yy = st[k][1]; yy > st[k + 1][1]; yy--) climb.push([near(st[k][0], st[k + 1][0], (st[k][1] - yy) / (st[k][1] - st[k + 1][1])), yy]);
        climb.forEach(function (c, i) { if (c[1] > rim.y - 1 || c[1] < top) return; x = c[0] - 2; Y = c[1] - 5; push({ x: x, y: Y, k: i & 1 ? 'ub' : 'ua', hold: 1 }, i % 7 === 6 ? 5 : 2); });
        push({ x: x, y: Y, k: 'ua', hold: 1 }, 6);
      } else push({ x: x, y: y, k: 'a', flip: 1 }, 8);
      push({ x: x, y: Y, k: 'open', hold: 1 }, 5);                         // wing cases up
      const right = bounds.x1 - x < x - bounds.x0, d = right ? 1 : -1;     // off by the nearer side, climbing
      for (let i = 0, X = x; X > bounds.x0 - 9 && X < bounds.x1 + 9; i++) { T.push({ x: X, y: Y - (i < 24 ? i : 24 + ((i - 24) >> 2)) + (i & 2 ? 1 : 0), k: i & 1 ? 'fly' : 'fly2' }); X += d * (i < 4 ? 0 : i < 10 ? 1 : 3); }
    });
    const q = cue(T.length, t), p = T[t]; if (!p) return q;
    q.names.push('ladybird'); q.front.push({ sp: LADY[p.k], x: p.x, y: p.y, flip: p.flip, y1: p.y1 }); if (p.hold) q.hold.push(rim.plant);
    return q;
  }

  /* ---- snail: a resident. 292 ticks out and back over 8 px, 12 ticks a pixel, asleep in between ---- */
  function snail(t, a) {
    const n = a.reach || 8, step = 12, go = n * step, turn = 10, nap = 40, half = go + turn + nap, dur = half * 2;
    const k = ((t % dur) + dur) % dur, back = k >= half, u = k % half, q = cue(dur, 0);
    const at = Math.min(n, Math.floor(u / step)), x = back ? a.x + n - at : a.x + at;
    let sp = SNAIL[1], shift = 0;
    if (u < go) { if (u % step >= 6) { sp = SNAIL[2]; shift = back ? -1 : 0; } }      // the foot reaches, then the shell catches up
    else if (u < go + nap) sp = u < go + 4 || u >= go + nap - 4 ? SNAIL[1] : SNAIL[0];
    else sp = SNAIL[3];
    const w = sp.w; q.front.push({ sp: sp, x: back ? x + 11 - w + (sp === SNAIL[2] ? 0 : shift) : x, y: a.y - 6, flip: back });
    return q;
  }
  /** Tucked in at the left end of its walk: where the garden's snail is whenever it is not out. */
  function snailHome(a) { const q = cue(1, 0); q.front.push({ sp: SNAIL[0], x: a.x, y: a.y - 6, flip: false }); return q; }
  /** One walk out and back, as an event of the show. */
  const WALK = 298; // six more than the loop: it looks out once before it tucks in
  function snailWalk(t, a) { const q = snail(Math.max(0, t), a); q.dur = WALK; q.done = t >= WALK; if (!q.done) q.names.push('snail'); return q; }

  /* ---- bird, outside. Straight in, three wingbeats to stop, looks about, goes ---- */
  function bird(t, a, bounds, o) {
    const T = track('bird', [a, bounds], function (T) {
      const X = a.x - 5, Y = a.y - 9, left = a.x - bounds.x0 < bounds.x1 - a.x, s = left ? -1 : 1, start = left ? bounds.x0 - 16 : bounds.x1 + 2;
      const n = Math.ceil(Math.abs(X - start) / 4);
      for (let i = 0; i < n; i++) T.push({ x: start + -s * i * 4, y: Y - 2 - Math.round((n - i) * 0.35), k: (i >> 1) % 3 ? 'down' : 'up', flip: !left });
      [[-1, 'up'], [-1, 'down'], [0, 'up'], [0, 'crouch'], [0, 'crouch']].forEach(function (k) { T.push({ x: X, y: Y + k[0], k: k[1], flip: !left }); });
      [['sit', 10], ['flick', 2], ['sit', 3], ['flick', 2], ['sit', 14], ['look', 12], ['sit', 9], ['crouch', 2]].forEach(function (k) { for (let i = 0; i < k[1]; i++) T.push({ x: X, y: Y, k: k[0], flip: !left }); });
      for (let i = 0, y = Y - 2; y > bounds.y0 - 12 && i < 60; i++) { T.push({ x: X - s * (i < 3 ? i : i * 3 - 6), y: y, k: i < 8 ? (i & 1 ? 'down' : 'up') : (i >> 1) % 3 ? 'down' : 'up', flip: !left }); y -= i < 8 ? 2 : 1; }
    });
    const q = cue(T.length, t), p = T[t]; if (!p) return q;
    q.names.push('bird'); q.behind.push({ sp: BIRD[p.k], x: p.x, y: p.y, flip: p.flip, glass: 1, light: o && o.light });
    return q;
  }

  /* ---- dust in the light shaft ---- */
  function motes(t, a, o) {
    const day = o && o.mode === 'garden' && (o.light || 0) !== 2, lit = o && o.light === 2 ? C.paper : day ? C.butter : C.gold, core = day ? C.ochre : C.butter, dur = 96, q = cue(dur, t); if (t >= dur) return q;
    const px = [];
    for (let i = 0; i < 6; i++) {
      const u = t - i * 6; if (u < 0 || u >= 66) continue;
      const v = u >> 2, h = a.y1 - a.y0; // a new pixel every 4 ticks: 1 down, or sideways, never faster
      const y = a.y0 + Math.floor(h * (0.12 + 0.6 * PX.hash(i, 11))) + v - (v >> 2);
      const k = 4 + Math.floor((a.w - 8) * PX.hash(i, 23)) + [0, 0, 1, 1, 2, 1, 1, 0][(v + i * 3) & 7];
      if (u < 4 || u >= 62 || (u + i * 5) % 28 < 3) { if (u % 2) continue; } // flickers as it enters, leaves and turns
      const x = a.x + ((y * 3) >> 2) + k;
      px.push([x, y, lit]); if ((i & 1) && (u >> 3) % 3 === 0) px.push([x, y, core], [x + 1, y, lit]); else if (day) px.push([x, y + 1, lit]);
    }
    q.names.push('motes'); q.front.push({ px: px });
    return q;
  }

  /* ---- a glint that runs up the spout, over the body, round the handle, and ends in a sparkle ---- */
  const CANPX = (function () {
    const spout = [], body = [], handle = [];
    GH.CAN.forEach(function (r, y) { for (let x = 0; x < r.length; x++) if (r[x] !== '.') (x < 11 && y > 1 ? spout : x < 22 && y > 5 ? body : handle).push([x, y]); });
    return { spout: spout, body: body, handle: handle };
  })();
  const SHINE = {}; SHINE[C.ochre] = C.cream; SHINE[C.butter] = C.paper; SHINE[C.cream] = C.paper; SHINE[C.terra1] = C.ochre;
  const SHEEN = {}; SHEEN[C.ochre] = C.butter; SHEEN[C.butter] = C.cream;
  function glint(t, a) {
    const dur = 34, q = cue(dur, t); if (t >= dur) return q;
    const X = a.x, Y = a.y - 16, core = [], edge = [];
    const pick = function (list, f, k) { list.forEach(function (p) { const d = f(p) - k; if (d === 0) core.push([X + p[0], Y + p[1]]); else if (d === -1 || d === 1) edge.push([X + p[0], Y + p[1]]); }); };
    pick(CANPX.spout, function (p) { return p[0]; }, t);
    pick(CANPX.body, function (p) { return p[0] + ((16 - p[1]) >> 1); }, t + 2);
    if (t > 14) pick(CANPX.handle, function (p) { return 12 - p[1] + 15; }, t);
    if (core.length) q.front.push({ lift: core, map: SHINE }); if (edge.length) q.front.push({ lift: edge, map: SHEEN });
    if (t >= 26) q.front.push({ sp: GH.SPARK[(t - 26) >> 1], x: X + 18 - (GH.SPARK[(t - 26) >> 1].w >> 1), y: Y - (GH.SPARK[(t - 26) >> 1].h >> 1) });
    q.names.push('glint'); return q;
  }

  /* ---- a drop gathers on a leaf tip, falls, splashes, and leaves a wet mark that dries ---- */
  const FALL = [1, 1, 2, 3, 4, 5, 6, 7];
  const ys = function (y, y1) { const o = []; let i = 0; while (y < y1 - 2) { o.push(y); y += FALL[Math.min(7, i++)]; } return o; };
  function drip(t, a) {
    const F = ys(a.y + 2, a.y1), H = 34, land = H + F.length, dur = land + (a.soft ? 6 : 38), q = cue(dur, t); if (t >= dur) return q;
    const W = C.paper, B = C.glass1, D = C.lav2, x = a.x, y = a.y + (t >= 12 && t < H ? 1 : 0), px = []; // hangs from the bowed tip
    if (t < 10) px.push([x, y, B]);
    else if (t < 20) px.push([x, y, W], [x, y + 1, B]);
    else if (t < H - 3) px.push([x, y, B], [x - 1, y + 1, B], [x, y + 1, W], [x + 1, y + 1, B], [x - 1, y + 2, B], [x, y + 2, B], [x + 1, y + 2, D]);
    else if (t < H) px.push([x, y, B], [x, y + 1, B], [x - 1, y + 2, B], [x, y + 2, W], [x + 1, y + 2, B], [x - 1, y + 3, B], [x, y + 3, B], [x + 1, y + 3, D]);
    else if (t < land) { const v = F[t - H]; px.push([x, v - 1, B], [x, v, B], [x, v + 1, W], [x + 1, v + 1, B], [x, v + 2, B], [x + 1, v + 2, D]); }
    else {
      const s = t - land, z = a.y1;
      if (s < 2) px.push([x - 1, z - 1, W], [x, z - 1, B], [x + 1, z - 1, W], [x, z - 2, W]);
      else if (s < 4) px.push([x - 3, z - 3, W], [x - 2, z - 1, B], [x + 2, z - 1, B], [x + 3, z - 3, W], [x, z - 4, W]);
      else if (s < 6) px.push([x - 4, z - 2, W], [x + 4, z - 2, W], [x, z - 2, B]);
      const m = s < 16 ? 2 : s < 28 ? 1 : 0;
      if (!a.soft) for (let k = -m; k <= m + 1; k++) px.push([x + k, z, C.wood1]);
    }
    q.names.push('drip'); q.front.push({ px: px });
    if (t >= 12 && t < H) { q.nudges.push({ anchor: a.id, plant: a.plant, dx: 0, dy: 1, part: a.part }); }
    if (t < H && a.plant !== undefined) q.hold.push(a.plant);
    return q;
  }

  /* ---- a bead on the inside of the glass: gathers, runs, sticks, takes in a second bead, runs on ---- */
  function bead(t, a, o) {
    const R = track('bead', a, function (T) {
      let y = a.y0, x = a.x; const mid = a.y0 + Math.floor((a.y1 - a.y0) * 0.45);
      for (let i = 0; i < 26; i++) T.push([x, y, i < 12 ? 0 : 1]);
      for (; y < mid; y++) { T.push([x, y, 2]); if (y % 3 === 0) T.push([x, y, 2]); }
      for (let i = 0; i < 14; i++) T.push([x, y, 1]);
      x++; y++;
      for (let i = 0; i < 5; i++) T.push([x, y, 3]);
      while (y < a.y1 - 2) { T.push([x, y, 3]); y += 2; }
      for (let i = 0; i < 12; i++) T.push([x, y, 4]);
    });
    const q = cue(R.length, t), p = R[t]; if (!p) return q;
    const x = p[0], y = p[1], k = p[2], day = o && o.mode === 'garden' && !((o.light || 0) > 1 && o.light !== 4), W = C.paper, B = day ? C.lav2 : C.glass1, S = day ? C.glass1 : W, px = [], mid = a.y0 + Math.floor((a.y1 - a.y0) * 0.45);
    if (y <= mid) px.push([a.x + 1, mid + 2, S]); if (day && y <= mid) px.push([a.x + 1, mid + 1, W]);                                   // the second bead, waiting
    if (k === 0) px.push([x, y, S]);
    else if (k === 1) px.push([x, y, W], [x, y + 1, B]);
    else if (k === 2) px.push([x, y - 1, W], [x, y, W], [x, y + 1, B]);
    else if (k === 3) px.push([x, y - 1, W], [x, y, W], [x + 1, y, B], [x, y + 1, B], [x + 1, y + 1, B]);
    const dry = 26 - Math.max(0, t - (R.length - 12)) * 2;
    for (let s = a.y0; s < y - 4; s++) if (y - s < dry && PX.hash(s >> 1, a.x) < 0.42) px.push([s < mid ? a.x : a.x + 1, s, S]);  // what it leaves behind dries from the top
    if (day && k > 1 && k < 4) px.push([x - 1, y, S], [x - 1, y + 1, S]); // a shaded rim, or it is white on white
    q.names.push('bead'); q.behind.push({ px: px, glass: 1, light: o && o.light });
    return q;
  }

  /* ================= one-shots ================= */
  // [frame, dx, dy] held 2 ticks: slides one way, tips over, slides back
  const TUMBLE = [[0, -1, 1], [0, -2, 1], [1, -2, 2], [1, -1, 1], [2, 0, 1], [3, 1, 2], [3, 2, 2], [0, 2, 1], [0, 1, 1], [2, 0, 1]];
  function petal(t, a) {
    const T = track('petal', [a.x, a.y, a.y1], function (T) {
      let x = a.x, y = a.y;
      [[0, 0], [0, 1], [-1, 1]].forEach(function (d) { for (let i = 0; i < 3; i++) T.push([0, x + d[0], y + d[1]]); }); x -= 1; y += 1; // works loose
      for (let i = 0; y < a.y1 - 3; i++) { const k = TUMBLE[i % 10]; x += k[1]; y = Math.min(a.y1 - 3, y + k[2]); T.push([k[0], x, y], [k[0], x, y]); }
      T.push([2, x, a.y1 - 1], [2, x, a.y1 - 1], [2, x - 1, a.y1 - 1], [4, x - 1, a.y1 - 1]);
    });
    const q = cue(T.length, t), p = T[Math.min(t, T.length - 1)];
    q.lost = t >= 0; q.front.push({ sp: p[0] === 4 ? PETAL_DOWN : PETAL[p[0]], x: p[1] - 2, y: p[2] });
    if (t >= 9 && t < 12) q.nudges.push({ anchor: a.id, plant: a.plant, dx: 0, dy: -1, part: a.part });
    return q;
  }
  /** A petal works loose from an open poppy, comes down on the bench, lies there, then slides off the front edge and falls out of the picture.
   *  The flower keeps the rest of its petals, so this one may come round again. a: { x, y, y1, floor } */
  function petalOff(t, a) {
    const n = petal(0, a).dur, rest = 40, T = track('petalOff', [a.x, a.y, a.y1, a.floor], function (T) {
      const p = petal(n, a).front[0]; let x = p.x + 2, y = p.y; [0, -1, -1, -2].forEach(function (d) { T.push([4, x + d, y], [4, x + d, y]); }); x -= 2;
      for (let i = 0; y < a.floor + 4; i++) { const k = TUMBLE[(i + 2) % 10]; x += k[1]; y += k[2] + (i > 2 ? 1 : 0); T.push([k[0], x, y], [k[0], x, y]); }
    });
    const q = cue(n + rest + T.length, t); if (q.done) return q; q.names.push('petal');
    if (t < n + rest) { q.front = petal(t, a).front; if (t < 12 && a.plant !== undefined) q.hold.push(a.plant); return q; }
    const p = T[t - n - rest]; q.front.push({ sp: p[0] === 4 ? PETAL_DOWN : PETAL[p[0]], x: p[1] - 2, y: p[2] }); return q;
  }
  const UNFT = [[0, 8], [1, 8], [2, 10], [3, 7], [4, 5], [5, 1]];
  function unfurl(t, a) {
    const q = cue(39, t), sp = PX.seq(Math.max(0, t), UNFT.map(function (u) { return [UNF[u[0]], u[1]]; }), false);
    q.front.push({ sp: sp, x: a.x - (a.flip ? sp.w - 6 : 5), y: a.y - sp.h + 1, flip: a.flip });
    return q;
  }

  /* ================= responses ================= */
  function respond(kind, t, a) {
    const q = cue(kind === 'can' ? 14 : 10, t);
    if (kind === 'plant') {
      q.frame = t < 0 ? 'rest' : t < 3 ? 'up' : t < 6 ? 's1' : 'rest';
      const s = a && a.flower;
      if (s && t >= 2 && t < 10) { const sp = GH.SPARK[(t - 2) >> 1]; q.front.push({ sp: sp, x: s.x + 4 - (sp.w >> 1), y: s.y - 5 - (sp.h >> 1) }); }
    } else if (kind === 'can') {
      q.dy = t >= 1 && t < 7 ? -1 : 0;
      if (t >= 4 && t < 14) { const v = t < 8 ? 0 : ys(0, 13)[t - 8]; if (v !== undefined) q.front.push({ px: [[a.x, a.y - 11 + v, C.glass1], [a.x, a.y - 10 + v, t < 8 ? C.glass1 : C.paper]] }); }
    } else if (kind === 'tag') { q.tag = t >= 1 && t < 3 || t >= 6 && t < 8 ? 1 : 0; q.dy = t >= 3 && t < 6 ? -1 : 0; }
    return q;
  }

  /* ================= measuring plants ================= */
  // [grid column, grid row, part, part x, part y, flags] in each plant's own grid
  const HEADS = {
    poppy3: [[13, 7, 'PH', 5, 0]], poppy4: [[34, 13, 'PH', 26, 6], [15, 7, 'PH', 7, 0]],
    daisy3: [[7, 11, 'DH', 2, 6], [19, 5, 'DH', 14, 0], [26, 18, 'DT', 21, 14]],
    daisy4: [[9, 14, 'DH', 4, 9], [32, 13, 'DH', 27, 8], [21, 5, 'DH', 16, 0]],
    glory3: [[18, 17, 'GF', 13, 13], [16, 31, 'GF', 11, 27]],
    sdaisy3: [[7, 10, 'DH', 2, 5], [17, 6, 'DT', 12, 2]], spoppy3: [[11, 7, 'PH', 3, 0]],
  };
  HEADS.glory4 = [[24, 21, 'GF', 19, 17], [14, 6, 'GF', 9, 2]]; HEADS.sdaisy4 = [[7, 13, 'DH', 2, 8], [15, 5, 'DH', 10, 0]]; HEADS.spoppy4 = [[12, 7, 'PH', 4, 0]];
  const DIM = { peony3: 'PEONY_BLOOM', peony4: 'PEONY_FLOURISH', speony3: 'PEONY_SMALL', speony4: 'PEONY_SBEST', poppy3: 'POPPY_BLOOM', poppy4: 'POPPY_FLOURISH', daisy3: 'DAISY_BLOOM', daisy4: 'DAISY_FLOURISH', glory3: 'GLORY_BLOOM', glory4: 'GLORY_BEST', sdaisy3: 'DAISY_SMALL', sdaisy4: 'DAISY_SBEST', spoppy3: 'POPPY_SMALL', spoppy4: 'POPPY_SBEST' };
  const STEMS = { poppy3: [[17, 44], [16, 28], [13, 14]], poppy4: [[21, 54], [19, 32], [15, 14]], daisy3: [[16, 36], [17, 22], [19, 11]], daisy4: [[20, 44], [21, 22], [21, 11]], spoppy3: [[13, 28], [12, 14]], sdaisy3: [[13, 24], [16, 11]] };
  STEMS.spoppy4 = [[15, 32], [12, 14]]; STEMS.sdaisy4 = [[15, 28], [15, 11]];
  const TIPS = { peony3: [[2, 35, 'PNL', 2, 29]], peony4: [[5, 46, 'PNL', 5, 40], [37, 46, 'PNL', 23, 40, 1]] }; // leaf tips a drop hangs from
  /** [height of the container, rows from its top to the soil line] for a pot glaze or a GH.CONT name. */
  function potOf(name, small) { const k = GH.CONT && GH.CONT[name]; return k && k.spr ? [k.spr.moist.h, k.seat === undefined ? 3 : k.seat, k.spr.moist.w] : [small ? 12 : 16, 3, small ? 13 : 19]; }
  function plantAnchors(id, x, base, species, stage, o) {
    o = o || {};
    const key = species + stage, pot = potOf(o.pot, o.small), ph = pot[0], out = { flowers: [], rims: [], drips: [] }, G = GH[DIM[key]];
    const rim = { id: id + ':rim', plant: id, x0: x - (o.small ? 6 : 8), x1: x + (o.small ? 5 : 7), y: base - ph + 1 + 2 };
    if (G) {
      const X = x - ((G[0].length + 6) >> 1) + 3, Y = base - ph + pot[1] + 1 - G.length;
      (HEADS[key] || []).forEach(function (h, i) { out.flowers.push({ id: id + ':f' + i, plant: id, sp: species, x: X + h[0], y: Y + h[1], part: { grid: GH[h[2]], x: X + h[3], y: Y + h[4], keep: 0 } }); });
      if (STEMS[key]) rim.stem = STEMS[key].map(function (p) { return [X + p[0], Y + p[1]]; });
      (TIPS[key] || []).forEach(function (h, i) { out.drips.push({ id: id + ':t' + i, plant: id, x: X + h[0], y: Y + h[1], y1: o.y1 === undefined ? base : o.y1, part: { grid: GH[h[2]], x: X + h[3], y: Y + h[4], keep: 4, flip: h[5], cols: h[5] ? [10, 14] : [0, 4] } }); });
    }
    out.rims.push(rim);
    return out;
  }
  const sceneCache = {}; GH.CACHES.push(sceneCache);
  /** Anchors for GH.scene at a week. Flowers and rims that another plant covers are left out. */
  function sceneAnchors(week) {
    if (sceneCache[week]) return sceneCache[week];
    const w = GH.W, h = GH.SIZE.h, top = GH.OY || 0, own = new Int16Array(w * h).fill(-1), A = { bounds: { x0: 0, y0: -top, x1: w, y1: h - top }, flowers: [], rims: [], drips: [] };
    const who = function (x, y) { y += top; return x >= 0 && x < w && y >= 0 && y < h ? own[y * w + x] : -1; };
    const stamp = function (sp, x, y, i) { for (let yy = 0; yy < sp.h; yy++) for (let xx = 0; xx < sp.w; xx++) if (!sp.data || sp.data[yy * sp.w + xx]) { const X = x + xx, Y = y + yy + top; if (X >= 0 && Y >= 0 && X < w && Y < h) own[Y * w + X] = i; } };
    GH.SLOTS.forEach(function (s, i) {
      const st = GH.stageAt(week, s[3], s[6], s[7]), k = GH.CONT && GH.CONT[s[4]]; if (st < 0) return;
      if (s[2] === 'basket' || k && k.hang) {
        const trail = s[2] === 'basket' || s[2] === 'trail', T = trail ? GH.TRAILS[st < 2 ? 1 : st < 4 ? 2 : 3].rest : GH.SET[s[2]][st].rest;
        const tx = s[0] - (T.w >> 1), ty = k ? s[1] - GH.seatOf(s[2]) : 12; stamp(T, tx, ty, i);
        let low = null; for (let n = 0; n < T.data.length; n++) if (T.data[n]) low = [n % T.w, Math.floor(n / T.w)];
        A.drips.push({ id: i + ':drip', plant: i, x: tx + low[0], y: ty + low[1] + 1, y1: 129 });
        if (trail && st >= 2) { const m = st < 4 ? [15, 7, 10, 3] : [35, 18, 30, 14]; A.flowers.push({ id: i + ':f0', plant: i, x: tx + m[0], y: ty + m[1], part: { grid: GH.GF, x: tx + m[2], y: ty + m[3], keep: 0 } }); }
        return;
      }
      const set = GH.SET[s[2]][st].rest, p = potOf(s[4], s[5]);
      stamp({ w: p[2], h: p[0] }, s[0] - (p[2] >> 1), s[1] - p[0] + 1, i); stamp(set, s[0] - (set.w >> 1), s[1] - p[0] + p[1] + 1 - set.h, i);
      const q = plantAnchors(i, s[0], s[1], s[2], st, { small: s[5], pot: s[4], y1: s[1] });
      if (s[2] !== 'poppy' && s[2] !== 'spoppy') A.flowers = A.flowers.concat(q.flowers); // an orange butterfly vanishes on a poppy
      if (s[1] === 131 && s[2] !== 'poppy') A.rims = A.rims.concat(q.rims); A.drips = A.drips.concat(q.drips);
    });
    const clear = function (x, y, i) { const n = who(x, y); return n < 0 || n === i; };
    A.flowers = A.flowers.filter(function (q) { for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (!clear(q.x + dx, q.y + dy, q.plant)) return false; return q.x > 8 && q.x < w - 8; });
    const peony = GH.SLOTS.map(function (s) { return s[2] === 'peony' || s[2] === 'speony'; });
    A.flowers.forEach(function (q) { for (let y = q.y - 16; y <= q.y; y++) for (let x = q.x - 11; x <= q.x + 11; x++) if (peony[who(x, y)]) q.shy = true; }); // a bee landing here would brush a peony
    A.drips.forEach(function (d) { for (let y = d.y + 6; y < d.y1; y++) if (who(d.x, y) >= 0) { d.y1 = y; d.soft = 1; break; } }); // lands on the first thing below it, leaf or bench
    A.drips = A.drips.filter(function (d) { return d.y1 - d.y >= 14 && clear(d.x, d.y - 1, d.plant); });
    A.rims = A.rims.filter(function (r) { return r.stem && who(r.x1 - 1, r.y) === r.plant && r.stem.every(function (p) { return clear(p[0], p[1], r.plant); }); });
    A.beads = [72, 93, 131, 160].map(function (x) { return { x: x, y0: 36, y1: 98 }; }).filter(function (b) { for (let y = b.y0; y < b.y1; y++) if (who(b.x, y) >= 0) return false; return true; });
    A.shaft = { x: week < 8 ? 146 : 88, w: 20, y0: 32, y1: 64 }; /* from week 8 the riser fills the right shaft: the dust goes to the edge of the left one */ A.can = { x: 243, y: 131 }; A.perches = [{ x: 109, y: 27 }, { x: 126, y: 27 }]; // clear of the lantern
    if (week >= 3) A.snail = { x: 134, y: 131, reach: 8 }; // on the bench, right of the first peony, once there is something to eat
    A.petals = []; GH.SLOTS.forEach(function (s, i) { const st = GH.stageAt(week, s[3], s[6], s[7]); if (s[2] === 'poppy' && s[1] === 131 && st >= 3) A.petals.push({ id: i + ':petal', plant: i, x: s[0] - 13, y: s[1] - (st > 3 ? 40 : 52), y1: 131, floor: h - top }); });
    /** How much of the plants a flyer would cross between a point on the edge and a flower. */
    const crowd = function (p, q, bee) { // the bee keeps clear of the peonies in the air as well
      const n = Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)); let c = 0;
      for (let k = 0; k < n - 12; k += 2) { const x = Math.round(p.x + (q.x - p.x) * k / n), y = Math.round(p.y + (q.y - p.y) * k / n); for (let d = -4; d <= 4; d += 2) { if (who(x + 4, y + 3 + d) >= 0) c++; } if (bee) for (let d = -16; d <= 8; d += 2) if (peony[who(x + 4, y + d)]) c += 100; }
      return c;
    };
    const ways = {};
    /** Where a flyer comes in to this flower and where it leaves: the clearest line from either side at any height, or from above. [in, out] */
    A.way = function (q, bee) {
      const key = q.id + (bee ? ':bee' : ''); if (ways[key]) return ways[key];
      const L = [], b = A.bounds, add = function (x, y, extra) { const p = { x: x, y: y }; L.push([crowd(p, q, bee) + extra + Math.hypot(x - q.x, y - q.y) * 0.04, p]); };
      for (let y = b.y0 + 8; y < 78; y += 6) { add(b.x0 - 12, y, 0); add(b.x1 + 4, y, 0); }
      for (let x = Math.max(8, q.x - 72); x < Math.min(b.x1 - 8, q.x + 73); x += 12) if (Math.abs(x - q.x) > 20) add(x, b.y0 - 12, 5);
      L.sort(function (m, n) { return m[0] - n[0]; }); const best = L[0], out = L.find(function (m) { return Math.hypot(m[1].x - best[1].x, m[1].y - best[1].y) > 24 && m[0] < best[0] + 14; }) || best;
      return (ways[key] = [[best[1].x, best[1].y], [out[1].x, out[1].y]]);
    };
    return (sceneCache[week] = A);
  }

  /* ================= the director ================= */
  const MIN = 720;
  const SHOW = {
    garden: [
      [[36, 'glint'], [140, 'butterfly'], [440, 'drip']],
      [[36, 'bead'], [200, 'bee'], [440, 'petal']],
      [[36, 'motes'], [180, 'bird'], [410, 'snail']],
      [[36, 'drip'], [180, 'ladybird'], [500, 'bead']],
    ],
    strip: [
      [[60, 'glint'], [240, 'butterfly'], [560, 'drip']],
      [[60, 'bead'], [240, 'bee'], [560, 'glint']],
      [[60, 'motes'], [240, 'ladybird'], [560, 'drip']],
    ],
  };
  const NEXT = { butterfly: 'bee', bee: 'butterfly', ladybird: 'butterfly', bird: 'ladybird', drip: 'bead', bead: 'motes', motes: 'glint', glint: 'bead', petal: 'glint', snail: 'drip' };
  function pickOf(list, m, salt) { return list[Math.floor(PX.hash(m, salt, 7) * list.length)]; }
  function castOne(kind, m, A, t, o) {
    const b = A.bounds, side = PX.hash(m, 3) < 0.5, L = [b.x0 - 12, near(b.y0, b.y1, 0.3)], R = [b.x1 + 4, near(b.y0, b.y1, 0.36)];
    const fl = function (list) { return (list || []).filter(function (q) { return q.y - b.y0 > 11; }); };
    let s;
    switch (kind) {
      case 'snail': return A.snail ? snailWalk(t, A.snail) : null;
      case 'petal': return A.petals && A.petals.length ? petalOff(t, pickOf(A.petals, m, 9)) : null;
      case 'bee': s = fl(A.bees || A.flowers).filter(function (q) { return (q.sp === 'daisy' || q.sp === 'sdaisy') && !q.shy; }); if (!s.length) return null; s = pickOf(s, m, 1); if (A.way) { const w = A.way(s, true); return bee(t, { from: w[0], stops: [s], to: w[1] }); } return bee(t, s.x - b.x0 < b.x1 - s.x ? { from: L, stops: [s], to: [L[0], L[1] - (side ? 8 : 0)] } : { from: R, stops: [s], to: [R[0], R[1] - (side ? 8 : 0)] });
      case 'butterfly': s = fl(A.flowers); if (!s.length) return null; s = pickOf(s, m, 2); if (A.way) { const w = A.way(s); return butterfly(t, { from: w[0], stops: [s], to: w[1] }); } return butterfly(t, { from: s.x - b.x0 < b.x1 - s.x ? L : R, stops: [s], to: s.x - b.x0 < b.x1 - s.x ? [L[0], b.y0 - 10 + (L[1] >> 1)] : [R[0], b.y0 - 10 + (R[1] >> 1)] });
      case 'ladybird': return A.rims && A.rims.length ? ladybird(t, pickOf(A.rims, m, 4), b) : null;
      case 'bird': return A.perches && A.perches.length ? bird(t, pickOf(A.perches, m, 5), b, o) : null;
      case 'drip': return A.drips && A.drips.length ? drip(t, pickOf(A.drips, m, 6)) : null;
      case 'bead': return A.beads && A.beads.length ? bead(t, pickOf(A.beads, m, 8), o) : null;
      case 'motes': return A.shaft ? motes(t, A.shaft, o) : null;
      case 'glint': return A.can ? glint(t, A.can) : null;
    }
    return null;
  }
  function ambient(f, A, o) {
    o = o || {};
    const show = SHOW[o.mode || 'garden'], loop = MIN * show.length, k = ((f % loop) + loop) % loop, m = Math.floor(k / MIN), u = k % MIN, q = cue(loop, 0);
    let out = false; // the snail: at home, or on its walk
    show[m].forEach(function (e) {
      const t = u - e[0]; if (t < 0) return;
      const at = f - t, W = o.window, early = W && at < W.start; // at = the tick it began
      if (W && !early && at < W.end) return;
      const from = early ? W.before : A, light = early ? W.light : o.light;
      let kind = e[1], c = null; // no place for it here: ask the next one in line
      for (let i = 0; i < 4 && !c; i++) { if (!(o.skip && o.skip.indexOf(kind) >= 0 || light > 4 && DAYTIME.indexOf(kind) >= 0 || light === 3 && kind === 'motes')) c = castOne(kind, m, from, t, o); if (!c) kind = NEXT[kind]; } // no sun, no dust
      if (c && !c.done) { merge(q, c); if (c.names[0] === 'snail') out = true; }
    });
    if (A.snail && !out) merge(q, snailHome(A.snail));
    return q;
  }
  /** Counts a whole loop. { loop, most, still (share of empty ticks), gap (shortest rest), events: [[name, start, end]] } */
  function audit(A, o) {
    const loop = MIN * SHOW[(o && o.mode) || 'garden'].length, ev = []; let most = 0, still = 0, cur = null;
    for (let f = 0; f < loop; f++) {
      const n = ambient(f, A, o).names; most = Math.max(most, n.length); if (!n.length) still++;
      if ((n[0] || null) !== (cur && cur[0])) { if (cur) cur[2] = f - 1; cur = n[0] ? [n[0], f, f] : null; if (cur) ev.push(cur); }
    }
    let gap = loop; ev.forEach(function (e, i) { gap = Math.min(gap, i ? e[1] - ev[i - 1][2] - 1 : e[1] + loop - ev[ev.length - 1][2] - 1); });
    return { loop: loop, most: most, still: +(still / loop).toFixed(3), gap: gap, events: ev };
  }

  GH.life = {
    ambient: ambient, paint: paint, applyNudges: applyNudges, draw: draw, audit: audit, plantAnchors: plantAnchors, sceneAnchors: sceneAnchors,
    bee: bee, butterfly: butterfly, ladybird: ladybird, snail: snail, snailWalk: snailWalk, petalOff: petalOff, bird: bird, motes: motes, glint: glint, drip: drip, bead: bead, petal: petal, unfurl: unfurl, respond: respond,
    MIN: MIN, SHOW: SHOW, SPR: { BEE: BEE, BF: BF, BFSIT: BFSIT, LADY: LADY, SNAIL: SNAIL, BIRD: BIRD, PETAL: PETAL, PETAL_DOWN: PETAL_DOWN, UNF: UNF, POINTER: POINTER }, PH_OLD: PH_OLD,
  };

  /* ================= the catalogue: 96 × 92 lengths of bench ================= */
  const PW = 96, PH = 92, B = 82, BOX = { x0: 0, y0: 0, x1: PW, y1: PH };
  const bench = function (g) { GH.study(g, B, [-1, 30, 64]); };
  const looped = function (f, n) { return ((f % n) + n) % n; };
  const one = function (id, x, sp, st, o) { return plantAnchors(id, x, B, sp, st, o); };
  const rest = function (q, id, f, n) { return q.hold.indexOf(id) >= 0 ? 'rest' : GH.swayFrame(0, f + 22, n); }; // sways just before the loop closes, with nobody on it
  const peoA = one('peo', 46, 'peony', 3), daiA = one('dai', 60, 'daisy', 3), popA = one('pop', 52, 'poppy', 3), ladA = one('lad', 44, 'daisy', 3);
  const PANELS = [
    { key: 'sprites', label: 'Cast', caption: 'Every creature frame, on glass.', draw: function (g) {
      g.rect(0, 0, PW, PH, C.glass4);
      ['up', 'down', 'sit'].forEach(function (k, i) { g.spr(BEE[k], 2 + i * 11, 2); });
      BF.forEach(function (s, i) { g.spr(s, 2 + i * 12, 13); }); BFSIT.forEach(function (s, i) { g.spr(s, 40 + i * 12, 15); });
      ['a', 'b', 'ua', 'ub', 'open', 'fly', 'fly2'].forEach(function (k, i) { g.spr(LADY[k], 2 + i * 10, 27); });
      SNAIL.forEach(function (s, i) { g.spr(s, 2 + i * 14, 36); });
      ['sit', 'look', 'flick', 'crouch', 'up', 'down'].forEach(function (k, i) { g.spr(BIRD[k], 2 + i * 14, 47); });
      PETAL.concat([PETAL_DOWN]).forEach(function (s, i) { g.spr(s, 2 + i * 8, 60); }); UNF.forEach(function (s, i) { g.spr(s, 2 + i * 12, 68); }); g.spr(GH.spr(PH_OLD), 74, 68); g.spr(POINTER, 60, 60);
    } },
    { key: 'bee', label: 'Bumblebee', caption: 'In on a droning bob, a hover, a rest on the disc, and away.', draw: function (g, f) {
      const q = bee(looped(f, 156), { from: [PW + 4, 20], stops: [daiA.flowers[1]], to: [-12, 14] });
      bench(g); GH.potted(g, 60, B, GH.SET.daisy[3], rest(q, 'dai', f, 156)); draw(g, q);
    } },
    { key: 'butterfly', label: 'Butterfly', caption: 'Two quick beats and a glide. It lands, then opens and closes slowly.', draw: function (g, f) {
      const q = butterfly(looped(f, 168), { from: [-12, 26], stops: [daiA.flowers[1]], to: [PW + 4, 6] });
      bench(g); GH.potted(g, 60, B, GH.SET.daisy[3], rest(q, 'dai', f, 168)); draw(g, q);
    } },
    { key: 'ladybird', label: 'Ladybird', caption: 'Out from behind the rim, up the stem, wing cases open, gone.', draw: function (g, f) {
      const q = ladybird(looped(f, 168), ladA.rims[0], BOX);
      bench(g); GH.potted(g, 44, B, GH.SET.daisy[3], rest(q, 'lad', f, 168), { pot: 'cream' }); draw(g, q);
    } },
    { key: 'snail', label: 'Snail', caption: 'One pixel a second. The foot reaches, the shell follows.', draw: function (g, f) {
      bench(g); GH.potted(g, 24, B, GH.SET.daisy[2], GH.swayFrame(2, f, 292)); GH.potted(g, 74, B, GH.SET.lav[2], GH.swayFrame(5, f, 292), { pot: 'teal' });
      draw(g, snail(f, { x: 40, y: B + 1, reach: 8 }));
    } },
    { key: 'bird', label: 'Bird', caption: 'Outside the glass, never darker than Hedge mist.', draw: function (g, f) {
      const q = bird(looped(f, 144), { x: 46, y: 50 }, BOX);
      g.rect(0, 0, PW, PH, C.glass4); g.ellipse(8, 52, 20, 14, C.glass3); g.ellipse(88, 54, 18, 16, C.glass3); g.rect(0, 53, PW, 40, C.glass3); g.ellipse(20, 88, 22, 14, C.glass2); g.ellipse(70, 92, 26, 14, C.glass2);
      paint(g, q, 'behind');
      [-1, 30, 64].forEach(function (x) { GH.bar(g, x, 0, PH, 3); }); g.rect(0, 50, PW, 3, C.paper); g.hline(0, 53, PW, C.glass1);
    } },
    { key: 'motes', label: 'Dust in the light', caption: 'Six motes, only inside the shaft.', draw: function (g, f) {
      bench(g); GH.potted(g, 62, B, GH.SET.lav[3], GH.swayFrame(3, f, 132)); draw(g, motes(looped(f, 132), { x: -20, w: 26, y0: 6, y1: 70 }));
    } },
    { key: 'glint', label: 'Brass glint', caption: 'Up the spout, over the body, round the handle.', draw: function (g, f) {
      bench(g); GH.potted(g, 22, B, GH.SET.daisy[2], GH.swayFrame(3, f, 72)); GH.canAt(g, 50, B, 0); draw(g, glint(looped(f, 72), { x: 50, y: B }));
    } },
    { key: 'drip', label: 'A drop', caption: 'The leaf bows under it and springs back when it goes.', draw: function (g, f) {
      const a = peoA.drips[0], q = drip(looped(f, 120), a);
      bench(g); GH.potted(g, 46, B, GH.SET.peony[3], 'rest'); draw(g, q);
    } },
    { key: 'bead', label: 'Condensation', caption: 'Runs, sticks, takes in a second bead, runs on.', draw: function (g, f) {
      const q = bead(looped(f, 168), { x: 48, y0: 8, y1: 68 });
      bench(g); paint(g, q, 'behind'); GH.potted(g, 16, B, GH.SET.daisy[2], GH.swayFrame(3, f, 168));
    } },
    { key: 'petal', label: 'An old poppy (once)', caption: 'One petal comes away and stays where it lands. The replay is a cut.', draw: function (g, f) {
      const t = looped(f, 144) - 24, fl = popA.flowers[0], q = petal(Math.max(0, t), { x: fl.x - 7, y: fl.y - 2, y1: B + 1, id: fl.id, plant: 'pop' });
      bench(g); GH.potted(g, 52, B, GH.SET.poppy[3], 'rest');
      if (t >= 0) { const o = new PX.Surface(PW, PH); GH.study(o, B, [-1, 30, 64]); GH.potted(o, 52, B, OLD, 'rest'); g.d.set(o.d); draw(g, q); }
    } },
    { key: 'unfurl', label: 'A new leaf (once)', caption: 'A rolled spear, then it lets go. The replay is a cut.', draw: function (g, f) {
      const t = looped(f, 96) - 18;
      bench(g); GH.potted(g, 48, B, GH.SET.peony[1], 'rest'); if (t >= 0) draw(g, unfurl(t, { x: 48, y: B - 17 }));
    } },
    { key: 'respond', label: 'Under the pointer', caption: 'Plant, tag and can each answer once, then keep still.', draw: function (g, f) {
      const k = looped(f, 144), w = Math.floor(k / 48), t = k % 48 - 10, on = function (i) { return w === i ? t : -1; };
      const fl = one('d', 26, 'daisy', 3).flowers[1], a = respond('plant', on(0), { flower: fl }), b = respond('tag', on(1)), c = respond('can', on(2), { x: 64, y: B });
      bench(g); GH.potted(g, 26, B, GH.SET.daisy[3], a.frame); GH.potted(g, 52, B, null, 'rest', { pot: 'teal' }); GH.potted(g, 52, B, GH.SET.peony[1], 'rest', { pot: 'teal' });
      g.spr(GH.S.tag[b.tag || 0], 56, B - 9 + (b.dy || 0)); GH.canAt(g, 64, B + (c.dy || 0), 0); [a, b, c].forEach(function (q) { paint(g, q, 'front'); });
      const P = [[34, 38], [59, 77], [78, 74]][w]; g.spr(POINTER, P[0], P[1]);
    } },
    { key: 'director', label: 'The director', caption: 'Three events a minute, one or two of them creatures. One thing at a time.', w: GH.W, h: GH.SIZE.h, draw: function (g, f) {
      const q = ambient(f, sceneAnchors(12), { mode: 'garden' });
      GH.scene(g, f, { week: 12 }); g.push(0, GH.OY || 0); draw(g, q); g.pop();
    } },
  ];
  const OLD = (function () { // the bloom drawing with the old head in place of the new one
    const it = GH.POPPY_BLOOM.map(function (r) { return r.split(''); });
    GH.PH.forEach(function (r, y) { for (let x = 0; x < r.length; x++) if (r[x] !== '.') it[y][5 + x] = PH_OLD[y][x] || '.'; });
    return GH.frames(it.map(function (r) { return r.join(''); }));
  })();

  const extras = PANELS.map(function (p) { return { key: p.key, label: p.label, caption: p.caption, w: p.w || PW, h: p.h || PH, draw: p.draw }; });
  const panels = { extras: extras };
  extras.forEach(function (p, i) { panels['extras' + i] = p; panels[p.key] = p; }); // so ?panel= and ?filmstrip= take a number or a name

  const MOTION = [
    ['After dark', 'evening and night', 'No bee, butterfly, ladybird or bird, no dust and no glint. Drops and condensation still play.'],
    ['Bumblebee, flying', '2 × 1 tick', 'Wings up, wings swept back, every tick, body never changing. 3 px a tick; 2 px for the last 24 px, 1 px for the last 8. Height adds 0, -1, -2, -2, -1, 0, 1, 1, one step a tick.'],
    ['Bumblebee, hover', '8 × 2 ticks', 'A flat figure of eight one pixel wide, for 12 ticks before it commits and 6 ticks when it comes out.'],
    ['Bumblebee on a daisy', '4 + 34 ticks', 'Seen from the side, whole, its feet on the top of the yellow disc and its wings clear of the petals. The flower dips 1 px for 3 ticks as it lands, and the bee shuffles 1 px to either side while it feeds. It never calls on a peony: its stripes on those petals read as a mouth.'],
    ['Butterfly, flying', '3 frames, 12-tick phrase', 'Every flight opens on the first beat. Down, level, up, level, down, level at 1 tick each, rising 5 px, then wings held up for 4 ticks and a level 2 while it sinks back. 2 to 3 px a tick on the beat, 1 px in the glide. The line of flight also wanders by up to 5 px, and is back on its line for the last 8.'],
    ['Butterfly, resting', '3 frames', 'Closed 10, half 2, open 9, half 2, closed 14, half 2, open 16, half 2, closed 6. The holds are never equal.'],
    ['Ladybird', '2 × 3 ticks', 'Legs alternate, 1 px every 3 ticks, with a 7-tick stop every fifth step. Up a stem 1 px every 2 ticks, a 5-tick stop every seventh. Wing cases open for 5 ticks, then it climbs away at 1 px, then 3 px a tick.'],
    ['Snail', '2 × 6 ticks', 'The head and foot reach 1 px, 6 ticks later the shell follows. 8 px, 40 ticks tucked in, a 10-tick turn seen end on, and back. In the garden it is tucked in beside the first peony and goes for one walk of 298 ticks every four minutes.'],
    ['Bird outside', '6 poses', 'Wings down 4 ticks, up 2, at 4 px a tick, falling 1 px in 3. Two beats on the spot, a 2-tick crouch, then it sits: a tail flick of 2 ticks twice, one 12-tick look back. Hedge mist only, hidden by every glazing bar.'],
    ['Dust', '6 motes × 66 ticks', 'Each moves 1 px every 4 ticks, mostly down, sideways by 1 px. Starts are 6 ticks apart. Blinks on alternate ticks for 3 ticks every 28, as it turns.'],
    ['Brass glint', '34 × 1 tick', 'A one-pixel band moves 1 px a tick down the spout and across the body on a slant, two ramp steps up at its centre and one at each edge, then both ends of the handle, and a 4-frame sparkle at the top, 2 ticks a frame.'],
    ['A drop', '10 + 10 + 11 + 3, fall, 6, 32 ticks', 'One pixel, two, then a fat drop, then a neck. The leaf bows 1 px from tick 12 and lets go with the drop. Falls 1, 1, 2, 3, 4, 5, 6, 7 px a tick. Splash 3 frames × 2 ticks. The wet mark is 6 px, then 4, then 2, and gone.'],
    ['Condensation', '108 ticks at 60 px', 'Gathers for 26 ticks, runs 1 px every 1 to 2 ticks, sticks for 14, sidesteps 1 px into a second bead and runs on at 2 px a tick. The trail dries from the top.'],
    ['Old petal', '4 frames × 2 ticks', 'In the garden it lies on the bench for 40 ticks, slides over the front edge and falls out of the picture. Works loose for 9 ticks. Then flat, tipped, edge on, tipped the other way, sliding 2 px left as it tips and 2 px back, 1 to 2 px down each time. Lies flat where it lands.'],
    ['New leaf, once', '8, 8, 10, 7, 5 ticks, then still', 'The garden borrows two of its frames when a seed becomes a seedling. A rolled spear rises for three frames and is held longest just before it opens. Dark edge right, lit edge left, all the way through.'],
    ['Pointer on a plant', '3 + 3 ticks', 'Stands 1 px taller, leans 1 px, rests. One sparkle beside the flower from tick 2. Nothing more until the pointer comes back.'],
    ['Pointer on the tag', '1 + 2 + 3 + 2 ticks', 'Edge on, front and 1 px up, edge on, front.'],
    ['Pointer on the can', '6 ticks up, one drop', 'Lifts 1 px for 6 ticks. A drop hangs at the spout, and falls as the can is set down.'],
  ].map(function (m) { return { name: m[0], frames: m[1], note: m[2] }; });

  PX.direction({
    id: 'life', name: 'Life', fps: 12, oneLiner: 'Small living things and small physical events, over the plants.',
    palette: Object.keys(C).map(function (k) { return { name: GH.ROLES[k][0], hex: C[k], role: GH.ROLES[k][1] }; }),
    motion: MOTION, panels: panels,
  });
})();
