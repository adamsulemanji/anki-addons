/* Anki Flower Garden — the deck-screen strip: a little glasshouse standing on Anki's page.
 *
 * Load after gh-items.js. It works without gh-life.js, and then has no creatures.
 *
 * GH.strip = { w, h, height, draw(g, f, state), state(overrides), anchors(state), busy(f, state), wet(week, watered), EVENT, HOVER }
 *   g      PX.Surface, any width, GH.strip.h tall. Art pixels: show at 2x. The house is 264 wide and centred;
 *          pixels it does not use stay empty so the page shows through. Narrower surfaces crop the ends.
 *   f      integer 12 fps tick
 *   state  plain object; the picture is a pure function of (f, state):
 *     week     0..16  semester week: what has been planted and how grown it is. 0 is day one: two pots, and the rest waiting
 *     watered  0..1   how much of today is done. Pots go from dry to wet in a fixed order:
 *                     outside, left wing, doorway, right wing with what stands outside it, and last the window box
 *     hour     0..24   local time, fractions welcome. It picks the light through GH.lightFor. Missing: noon
 *     rain     true: rain in front of the house, in the hour's own light
 *     overcast true: grey glass by day, with no rain. Yesterday was missed and today is not half watered yet. Rain wins
 *     light    'auto' (the clock; gold once watered is 1) | 'morning' | 'day' | 'afternoon' | 'evening' | 'night' | 'gold'
 *                     'rain' is the old spelling of auto with rain: true
 *     event    null | { from, to, since }  "the student just came back from reviewing". { wateredFrom, wateredTo, sinceTick } works too.
 *                     Plays once over EVENT ticks, then the picture is the plain state with watered = to.
 *                     since null: not started, the picture before it.
 *     hover    null | tick the pointer arrived;  left: null | tick it went away again
 *     still    true: a resting picture. No event, no creatures, no sway; rain stands still
 *     life     true: creatures and small light events from GH.life, if loaded
 *     theme    'light' | 'dark'. The art is the same on both.
 */
(function () {
  'use strict';
  const GH = window.GH,
    C = GH.C,
    SET = GH.SET,
    S = GH.S;
  const W = 264,
    H = 88,
    M = 132,
    EVENT = 48,
    HOVER = 6;
  const DEF = {
    watered: 0,
    light: 'auto',
    hour: 12,
    rain: false,
    still: false,
    week: 9,
    theme: 'light',
    event: null,
    hover: null,
    left: null,
    life: true,
    season: null,
    thirst: 0,
  };
  const state = function (o) {
    return Object.assign({}, DEF, o);
  };
  const POTSM = GH.POTSM,
    CONT = GH.CONT;
  const MAPS = [null, GH.MIDLIGHT, GH.GOLDEN, GH.RAIN, GH.ROSY],
    IDLE = 480,
    SWAY = 240; // ticks between two turns of the baskets and the climber, and of every other plant

  /* ================= the building =================
   * Everything is measured from the middle of the door. A central arch, two wings with a hipped
   * glass roof, a low brick wall. Iron is painted green; glazing bars are white. */
  const HX = 48,
    SPR = 39,
    APEX = 6,
    FLOOR = 81; // arch: half width, spring line, top, threshold
  const RIDGE = 28,
    RX = 91,
    EAVE = 43,
    EX = 106,
    OUT = 103,
    SILL = 68,
    FOOT = 83; // wings
  const P = C.paper,
    SH = C.glass1;
  /** The paint on the iron: [lit, in shade]. At night each goes down as the house's own colours do, or stays. */
  const PAINTS = {};
  Object.keys(window.CATALOG.paints).forEach(function (k) {
    PAINTS[k] = window.CATALOG.paints[k].map(function (c) {
      return C[c];
    });
  });
  let I1 = C.leaf2,
    I2 = C.leaf3,
    painted = 'green';
  GH.painted = 'green';
  const inArch = function (dx, y, i) {
    const a = HX - i,
      b = SPR - APEX - i,
      u = dx + 0.5;
    return y < FLOOR && (y >= SPR ? Math.abs(u) < a : (u * u) / (a * a) + ((y - SPR) * (y - SPR)) / (b * b) < 1);
  };
  const hip = function (y) {
    return RX + Math.round(((y - RIDGE) * (EX - RX)) / (EAVE - RIDGE));
  };
  const inWing = function (dx, y) {
    const k = Math.abs(dx + 0.5);
    return k > HX - 20 && (y >= RIDGE && y < EAVE ? k < hip(y) : y >= EAVE && y < SILL && k < OUT);
  };

  const cache = {};
  function baked(key, fn) {
    if (!cache[key]) {
      const s = new PX.Surface(W, H);
      s.push(M, 0);
      fn(s);
      s.pop();
      cache[key] = s;
    }
    return cache[key];
  }
  /** Paints the house. What was drawn in the old colour is drawn again when it is next needed. */
  function paintHouse(name) {
    name = name || 'green';
    if (name === painted) return;
    painted = GH.painted = name;
    I2 = PAINTS[name][0];
    I1 = PAINTS[name][1];
    Object.keys(cache).forEach(function (k) {
      if (/^(shell|front|frame|doors|lantern)/.test(k)) delete cache[k];
    });
  }
  function bar(b, x, y0, y1) {
    b.vline(x, y0, y1 - y0, P);
    b.vline(x + 1, y0, y1 - y0, SH);
  }
  /** What is seen through the panes with nothing planted: the mist garden, the far bench, the floor, the white bars. */
  function roomBack(b, map, late, season) {
    b.push(-M, 0);
    GH.garden(b, W, 84, late ? null : season);
    b.pop();
    if (late) {
      for (let x = -M; x < M; x++)
        for (let y = 0, t = 0; y < 84; y++) {
          const c = b.get(x, y);
          if (c !== C.glass4) t = 1;
          else if (t) b.px(x, y, C.glass3);
        }
    } // after dark: no shafts, and no holes in the trees
    else {
      GH.shaft(b, -98, 18, 0, 70);
      GH.shaft(b, -34, 24, 0, 66);
      GH.shaft(b, 52, 20, 0, 70);
    }
    // the far wall, seen through the open door: thinner bars, no lit side
    b.vline(-7, 26, 34, SH);
    b.vline(6, 26, 34, SH);
    b.hline(-19, 42, 38, SH);
    // fanlight: bars spread from the middle of the transom
    [[-41, 16], [-24, 4], [23, 4], [40, 16]].forEach(function (p) {
      b.line(p[0] < 0 ? -3 : 3, 24, p[0], p[1], P);
      b.line(p[0] < 0 ? -2 : 4, 24, p[0] + 1, p[1], SH);
    });
    [-34, 33].forEach(function (x) {
      bar(b, x, 26, 62);
    });
    b.hline(-HX, 44, 28, P);
    b.hline(-HX, 45, 28, SH);
    b.hline(20, 44, 28, P);
    b.hline(20, 45, 28, SH);
    // wings: bars run straight down the wall and lean in towards the ridge above the eave
    [60, 74, 88].forEach(function (x) {
      [-1, 1].forEach(function (s) {
        const X = s < 0 ? -x - 2 : x;
        bar(b, X, EAVE, SILL);
        const t = X + Math.round(((s < 0 ? 5 : -5) * (x - 46)) / 42);
        b.line(t, RIDGE, X, EAVE, P);
        b.line(t + 1, RIDGE, X + 1, EAVE, SH);
      });
    });
    b.hline(-OUT, 57, OUT - HX, P);
    b.hline(-OUT, 58, OUT - HX, SH);
    b.hline(HX, 57, OUT - HX, P);
    b.hline(HX, 58, OUT - HX, SH);
    if (map) b.remap(-M, 0, W, H, map);
    // the far bench and the tiled floor of the middle room
    b.rect(-HX, 71, HX * 2, 11, C.terra4);
    b.hline(-HX, 71, HX * 2, C.wood3);
    b.hline(-HX, 74, HX * 2, C.wood3);
    b.hline(-HX, 78, HX * 2, C.wood3);
    for (let i = -7; i <= 7; i++) {
      b.line(i * 7, 71, i * 10, 82, C.wood3);
    }
    b.rect(-HX, 60, HX * 2, 1, C.terra4);
    b.rect(-HX, 61, HX * 2, 2, C.wood3);
    b.hline(-HX, 63, HX * 2, C.wood2);
    [-44, -22, 20, 43].forEach(function (x) {
      b.vline(x, 64, 8, C.wood3);
    });
  }
  /** Brick, step and iron: the parts in front of the glass. Lit from the upper left. */
  function shell(b) {
    [-1, 1].forEach(function (s) {
      const x0 = s < 0 ? -OUT : HX,
        w = OUT - HX;
      b.rect(x0, SILL + 2, w, FOOT - SILL - 2, C.terra2);
      b.hline(x0, SILL + 2, w, C.terra1);
      for (let r = 0; r < 4; r++) {
        b.hline(x0, SILL + 5 + r * 3, w, C.terra3);
        for (let k = 3 + (r & 1) * 4; k < w - 1; k += 8) b.vline(x0 + k, SILL + 3 + r * 3, 2, C.terra3);
      }
      [[4, 0], [28, 0], [16, 1], [40, 1], [12, 2], [36, 2]].forEach(function (q) {
        b.hline(x0 + q[0] + (q[1] & 1 ? 4 : 0), SILL + 4 + q[1] * 3, 5, C.terra1);
      }); // a few bricks burnt darker
      b.vline(x0, SILL + 2, FOOT - SILL - 2, s < 0 ? C.terra3 : C.terra1);
      if (s > 0) b.vline(x0 + w - 1, SILL + 2, FOOT - SILL - 2, C.terra1);
      b.hline(x0, FOOT, w, C.dark);
      // sill
      b.hline(x0 - (s < 0 ? 2 : 0), SILL, w + 2, P);
      b.hline(x0 - (s < 0 ? 2 : 0), SILL + 1, w + 2, I1);
      // corner post, eave gutter, hip, ridge
      const X = s < 0 ? -OUT : OUT - 2;
      b.vline(X, EAVE + 2, SILL - EAVE - 2, s < 0 ? I2 : P);
      b.vline(X + 1, EAVE + 2, SILL - EAVE - 2, s < 0 ? P : I1);
      const ex = s < 0 ? -EX - 1 : HX - 2;
      b.hline(ex, EAVE, EX - HX + 3, I2);
      b.hline(ex, EAVE + 1, EX - HX + 3, I1);
      for (let y = RIDGE; y < EAVE; y++) {
        const k = hip(y);
        if (s < 0) {
          b.px(-k, y, I2);
          b.px(-k + 1, y, I1);
          b.px(-k + 2, y, P);
        } else {
          b.px(k - 1, y, I1);
          b.px(k - 2, y, I2);
          b.px(k - 3, y, P);
        }
      }
      const rx = s < 0 ? -RX - 1 : 40,
        rw = RX - 39;
      b.hline(rx, RIDGE - 1, rw, I2);
      b.hline(rx, RIDGE, rw, I1);
      b.hline(rx + (s < 0 ? 2 : 0), RIDGE + 1, rw - 2, P);
      for (let x = 46; x < RX - 4; x += 4) {
        const q = s < 0 ? -x - 1 : x;
        b.px(q, RIDGE - 2, I1);
        b.px(q, RIDGE - 3, I2);
      } // cresting
      const f = s < 0 ? -RX : RX - 1;
      b.vline(f, RIDGE - 6, 5, I1);
      b.px(f, RIDGE - 7, C.butter);
      b.hline(f - 1, RIDGE - 4, 3, I2);
    });
  }
  function archFrame(b) {
    for (let y = 0; y < FLOOR; y++)
      for (let dx = -HX; dx < HX; dx++) {
        if (!inArch(dx, y, 0)) continue;
        const r = !inArch(dx, y, 1) ? 0 : !inArch(dx, y, 2) ? 1 : !inArch(dx, y, 3) ? 2 : !inArch(dx, y, 4) ? 3 : 4;
        if (r < 4) b.px(dx, y, [dx < 0 ? I2 : I1, dx < 0 ? I1 : I2, P, SH][r]);
      }
  }
  function doorFrame(b) {
    // jambs and transom; the fanlight sits above
    [-21, 19].forEach(function (x) {
      b.vline(x, 25, FLOOR - 25, P);
      b.vline(x + 1, 25, FLOOR - 25, I1);
    });
    b.hline(-42, 24, 84, P);
    b.hline(-43, 25, 86, I1);
    [-1, 1].forEach(function (s) {
      // low panels either side of the door
      const x = s < 0 ? -44 : 21;
      b.hline(x, 71, 23, P);
      b.rect(x, 72, 23, 9, I2);
      b.hline(x, 72, 23, I1);
      b.rect(x + 3, 74, 17, 5, I1);
      b.rect(x + 4, 75, 16, 4, I2);
    });
  }
  /** A door leaf standing open, seen nearly edge on. n: how many pixels of it face us. */
  function doors(b, n, map) {
    const tint = function (c) {
      return (map && map[c]) || c;
    };
    [-1, 1].forEach(function (s) {
      const hinge = s < 0 ? -22 : 21;
      for (let k = 0; k < n; k++) {
        const x = hinge + s * k,
          dy = k >> 1,
          edge = k === 0 || k === n - 1;
        for (let y = 27 + (dy >> 1); y < FLOOR + dy; y++) {
          const rail = y < 29 + (dy >> 1) || y === 48 || y > FLOOR + dy - 2,
            panel = y > 66;
          if (edge || rail) b.px(x, y, edge && k ? I1 : P);
          else b.px(x, y, panel ? I2 : tint(y < 40 ? C.glass4 : C.glass3));
        }
      }
      b.px(hinge + s * (n - 2), 55, C.butter);
    });
  }
  function front(b) {
    archFrame(b);
    // ridge finial: a brass ball on an iron stem
    b.rect(-2, 5, 4, 2, I1);
    b.hline(-4, 6, 8, I1);
    b.rect(-1, 1, 2, 5, I1);
    b.vline(-1, 1, 5, I2);
    b.rect(-1, 0, 2, 2, C.butter);
    b.px(0, 1, C.ochre);
    b.hline(-3, 3, 6, I1);
    b.px(-3, 2, I2);
    b.px(2, 2, I1);
  }
  function step(b, lit) {
    b.rect(-54, FLOOR, 108, 2, lit ? C.cream : C.terra4);
    b.rect(-54, FLOOR + 2, 108, 2, lit ? C.terra4 : C.wood3);
    b.hline(-54, FLOOR + 4, 108, C.wood1);
    b.vline(53, FLOOR, 4, C.wood2);
    [-30, 4, 34].forEach(function (x) {
      b.vline(x, FLOOR + 2, 2, C.wood2);
    });
    if (lit) {
      b.rect(-20, FLOOR, 40, 1, P);
      b.rect(-26, FLOOR + 2, 50, 1, C.gold);
    }
  }
  function lantern(b, on) {
    // on the wall between arch and wing
    const x = 51,
      y = 47;
    b.hline(x - 3, y, 5, I1);
    b.px(x + 1, y + 1, I1);
    b.hline(x, y + 2, 3, I1);
    b.rect(x - 1, y + 3, 5, 5, I1);
    b.rect(x, y + 3, 3, 4, on ? C.butter : C.glass3);
    b.vline(x, y + 3, 4, on ? P : C.glass4);
    if (on) b.px(x + 1, y + 5, P);
    b.hline(x, y + 8, 3, I1);
  }

  /* ================= small far-off pots for the shelf and the back bench: pale, no outlines ================= */
  const ML = {
    p: C.terra4,
    q: C.terra3,
    w: P,
    c: C.cream,
    g: C.leaf4,
    h: C.leaf5,
    d: C.leaf3,
    r: C.rose3,
    s: C.rose4,
    v: C.lav2,
    u: C.lav3,
    y: C.butter,
    o: C.terra3,
    t: C.glass1,
    T: C.glass2,
  };
  const MINI = {
    fern: ['..h.g..', 'h.gh.g.', '.ghdgg.', 'g.gdg.g', '.ppppq.', '..ppq..', '..ppq..'],
    tulip: ['..r....', '.rsr.r.', '.rrr.rs', '..g..g.', '.hgh.g.', '..gdg..', '.TTTTt.', '..TTt..', '..TTt..'],
    laven: ['.v...u.', '.u.v.v.', '.v.u.v.', '..gvg..', '.hgdgg.', '.ccccy.', '..ccy..', '..ccy..'],
    daisy: ['.ww....', 'wyyw.w.', '.ww.wyw', '..g..w.', '.hgdg..', '.ppppq.', '..ppq..', '..ppq..'],
    ivy: ['.hg.gh.', 'hggdggh', '.uuuuv.', 'g.uuv.g', 'h.uuv.h', 'g.....g'],
    seed: ['...h...', '..hg...', '...d...', '.ppppq.', '..ppq..', '..ppq..'],
  };
  const POTTED = 'pqtTcyuv'; // the letters that can be a pot, which does not wither
  function mini(b, name, x, base, bad) {
    const G = MINI[name],
      m = GH.AILS[bad];
    G.forEach(function (r, y) {
      for (let i = 0; i < r.length; i++)
        if (r[i] !== '.') {
          const c = PX.u32(ML[r[i]]),
            pot = y >= G.length - 3 && POTTED.indexOf(r[i]) >= 0;
          b.px(x - 3 + i, base - G.length + 1 + y, m && !pot && m.has(c) ? PX.hexOf(m.get(c)) : ML[r[i]]);
        }
    });
  }
  // [x, base, what, week it appears]
  const SHELF = [
    [-96, 53, 'laven', 3.5], [-86, 53, 'seed', 4], [-77, 53, 'tulip', 6], [-67, 53, 'fern', 16], [-41, 59, 'fern', 2],
    [-27, 59, 'daisy', 5], [-15, 59, 'laven', 8], [15, 59, 'tulip', 7], [26, 59, 'ivy', 12], [39, 59, 'daisy', 14],
    [57, 67, 'fern', 5],
  ];

  /* ================= what is planted, where and when =================
   * [x, base, species, week, container, layer, most grown it gets here, small?, week it flourishes]
   * Layers: w wing bench, a arch floor, d doorway, h hanging in the porch, b window box, o outside on step or grass.
   * A pot is planted in its own place and stays there: nothing moves, and nothing starts again. */
  const BN = SILL - 1;
  const SLOTS = [
    [-8, FLOOR + 1, 'peony', 0, 'teal', 'd', 3, 0], [-33, 79, 'slav', 0, 'clay', 'a', 4, 1, 6],
    [-82, BN, 'sdaisy', 1, 'cream', 'w', 4, 1, 8], [66, BN, 'slav', 2.4, 'clay', 'w', 4, 1, 10.5],
    [-29, 22, 'trail', 0.8, 'rope', 'h', 3, 0], [78, 78, 'trough', 3.4, 'zinc', 'b', 3, 0],
    [-97, BN, 'vio', 3.8, 'teal', 'w', 3, 1], [-63, BN, 'slav', 5.2, 'clay', 'w', 4, 1, 13],
    [117, 85, 'spoppy', 6, 'clay', 'o', 4, 1, 15.5], [32, 30, 'fuchsia', 4.5, 'wicker', 'h', 3, 0],
    [90, BN, 'sdaisy', 7.5, 'lilac', 'w', 3, 1], [-78, 86, 'vio', 9, 'cream', 'o', 3, 1],
    [-117, 86, 'sdaisy', 10.5, 'clay', 'o', 3, 1], [55, 86, 'vio', 12.2, 'clay', 'o', 3, 1],
    [36, 84, 'vio', 14.2, 'lilac', 'o', 2, 1],
  ];
  const CAN = [-50, 84];
  const ZONE = { o: 0, w: 1, a: 2, d: 2, h: 2, b: 4 };
  /** The porch is 28 px between the open door and the wall: a fuchsia cut to fit it, from the big one's own flowers and leaves. */
  const FUCH = (function () {
    const A = GH.FUA,
      B = GH.FUB,
      D = GH.FUD,
      a = GH.FLA,
      b = GH.FLB,
      c = GH.FLC,
      LS = [[a, GH.FLIMP, 1], [b, GH.FLIMP, 1], [c, GH.FLIMP, 1]];
    const top = [
      [b, 7, 13], [b, 19, 14, 'fk'], [c, 1, 9], [c, 26, 10, 'fk'], [a, 3, 5], [a, 21, 5, 'fk'], [a, 7, 9], [a, 16, 10, 'k'],
      [a, 7, 2], [a, 17, 2, 'f'], [b, 13, 0],
    ];
    const arms = [
      [
        'stem',
        [[14, 14], [9, 6], [4, 10], [3, 18]],
        1,
        'r',
      ],
      [
        'stem',
        [[16, 14], [22, 6], [27, 10], [28, 18]],
        1,
        'q',
      ],
      [
        'stem',
        [[15, 14], [14, 22]],
        1,
        'c',
      ],
    ];
    const BUD = GH.compose(
        31,
        40,
        arms.concat(
          [[D, 2, 17], [D, 27, 18], [D, 13, 21], [D, 8, 18], [D, 21, 17]],
          top,
        ),
      ),
      BLOOM = GH.compose(
        31,
        40,
        arms.concat(
          [[A, 0, 17], [B, 23, 18], [A, 11, 22], [D, 9, 17], [D, 20, 18]],
          top,
        ),
      );
    const out = [BUD, BLOOM].map(function (G) {
        const o = GH.frames(G);
        GH.thirsty(o, G, GH.limp(G, LS, 2));
        return o;
      }),
      steps = [];
    BLOOM.src.items.forEach(function (it, k) {
      if (it[0] === A || it[0] === B)
        [-1, 1].forEach(function (d) {
          const o = {};
          o[k] = [-1, 0, GH.low(it[0], 5, d)];
          steps.push([o, 2]);
        });
    }); // skirts swing one after another
    GH.idle(out[1], BLOOM, steps);
    return [SET.fuchsia[0], SET.fuchsia[1], out[0], out[1], out[1]];
  })();
  const setOf = function (sp, st) {
    if (sp === 'fuchsia') return FUCH[st];
    if (sp === 'fuchsiaw' && FUCH && GH.dye) return GH.dye(FUCH[st], PALE);
    const s = SET[sp] || SET[{ vio: 'sdaisy', trough: 'sdaisy' }[sp]];
    return s ? s[st] : GH.TRAILS[st < 2 ? 1 : st < 4 ? 2 : 3];
  };
  const PALE = 'rose4>paper rose3>paper rose2>rose4 rose1>rose3 lav1>rose3 lav2>rose4 lav3>paper plum>rose1'; // the white fuchsia, for the porch
  const plans = {};
  GH.CACHES.push(plans);
  /** The planting at a week: what stands where, how grown, and its place in the watering order. */
  const stageIn = function (s, week) {
    return s[9] ? GH.youngAt(week, s[9], s[6]) : GH.stageAt(week, s[3], s[6], s[8]);
  };
  function plan(week) {
    if (plans[week]) return plans[week];
    const L = [];
    SLOTS.forEach(function (s, i) {
      if (s[3] > week) return;
      L.push({
        i: i,
        x: s[0],
        base: s[1],
        sp: s[2],
        st: stageIn(s, week),
        was: function (before) {
          return s[3] > before ? null : stageIn(s, before);
        },
        pot: s[4],
        layer: s[5],
        small: s[7],
      });
    });
    const zone = function (q) {
      return (q.layer === 'w' || q.layer === 'o') && q.x > 0 ? 3 : ZONE[q.layer];
    };
    L.slice()
      .sort(function (a, b) {
        return zone(a) - zone(b) || a.x - b.x;
      })
      .forEach(function (q, k) {
        q.ord = k;
      });
    return (plans[week] = L);
  }
  const wetCount = function (w, n) {
    return n < 1 ? 0 : w >= 1 ? n : w <= 0 ? 0 : Math.min(n - 1, Math.max(1, Math.round(w * n)));
  };

  /* ================= day one: a house ready to begin =================
   * What is waiting gives way to what is planted: the stack of pots is one shorter with every pot used, and each thing
   * stands where a plant will. Not in the plan: it is never watered. */
  const HOLLOW = { M: C.dark, N: C.wood1, K: C.dark },
    pile = [
      GH.spr(GH.POTS, HOLLOW),
      GH.spr(
        GH.POTS.map(function (r, y) {
          return y < 2 ? r.replace(/./g, '.') : r;
        }),
      ),
    ];
  function stack(g, x, base, n) {
    for (let k = n - 1; k >= 0; k--) g.spr(pile[k < n - 1 ? 1 : 0], x - 6, base - 11 - k * 3);
  } // each sits in the one below: only its rim shows
  function props(g, where, week, L) {
    const has = function (id) {
      return L.some(function (q) {
        return q.i === id;
      });
    };
    if (where === 'w') {
      const n = 5 - L.length + 1;
      if (!has(7) && n > 0) stack(g, -62, BN, Math.min(5, n));
      if (!has(2)) {
        g.spr(S.crate, -98, BN - 9);
      }
      if (!has(3)) {
        g.spr(S.packet, 60, BN - 9);
        g.spr(S.packet2 || S.packet, 71, BN - 9);
      }
      return;
    }
    if (week < 3.5 && S.sack && !GH.young) g.spr(S.sack, -90, 69);
    if (GH.hung)
      [4, 9].forEach(function (id) {
        if (!has(id)) {
          const s = SLOTS[id];
          GH.hung(g, s[0], s[1], s[4], null, 'rest', [0, 0, 0], { top: hook(s[0]) });
        }
      });
  }

  /* ================= the climber on the left corner ================= */
  const V = {};
  ['HL', 'HM', 'GF', 'GS', 'GB'].forEach(function (k) {
    V[k] = GH.spr(GH[k]);
  });
  // [x, y, leaf, flower or '', flower dx, dy], from the root up: along the corner post, up the hip, over the ridge
  const VINE = [
    [-111, 79, 'HL'], [-106, 74, 'HM'], [-112, 70, 'HL'], [-107, 65, 'HM', 'GS', -4, -2], [-113, 61, 'HL'], [-107, 57, 'HL'],
    [-112, 52, 'HM', 'GF', -6, -4], [-106, 49, 'HL'], [-113, 45, 'HL'], [-107, 41, 'HM', 'GS', -5, -5], [-103, 37, 'HL'],
    [-99, 32, 'HM', 'GF', -9, -5], [-94, 29, 'HL'], [-89, 25, 'HL', 'GS', 1, -4], [-82, 27, 'HM'],
    [-76, 25, 'HL', 'GF', -2, -7], [-69, 27, 'HM'], [-63, 25, 'HL', 'GB', 4, -3],
  ];
  const ROUTE = [[-108, 84], [-109, 62], [-108, 44], [-93, 29], [-60, 28]];
  const shiver = function (f) {
    return ((f + 90) % IDLE) >> 1;
  };
  function vine(g, f, week, slack, still, pot, bad) {
    if (GH.young) week = Math.max(week, 3.9); // three leaves to begin with
    // pot: something stands before its foot, and the two lowest flowers are over
    const n = Math.min(VINE.length, Math.floor((week - 1.5) * 1.32));
    if (n < 1 || GH.vine === null) return;
    const top = VINE[n - 1]; // stem as far as the last leaf
    for (let i = 0; i < ROUTE.length - 1; i++) {
      const a = ROUTE[i],
        b = ROUTE[i + 1],
        up = i < 2;
      if (up ? top[1] > a[1] : top[0] < a[0]) break;
      const k = Math.max(0, Math.min(1, up ? (a[1] - top[1] - 3) / (a[1] - b[1]) : (top[0] + 3 - a[0]) / (b[0] - a[0])));
      const x = Math.round(a[0] + (b[0] - a[0]) * k),
        y = Math.round(a[1] + (b[1] - a[1]) * k);
      g.line(a[0], a[1], x, y, C.leaf2);
    }
    const leaf = function (k) {
        return GH.ail(GH.vineDye && k[0] === 'G' ? GH.dye(V[k], GH.vineDye) : V[k], bad);
      },
      t = still || bad ? -9 : shiver(f); // a shiver that climbs one leaf every 2 ticks
    for (let i = 0; i < n; i++) {
      const v = VINE[i],
        d = !slack && (t === i || t === i + 1) ? 1 : 0;
      g.spr(leaf(v[2]), v[0] - 3, v[1] - 3 + d + (slack && i % 2 ? 1 : 0));
    }
    for (let i = 0; i < n; i++) {
      const v = VINE[i],
        age = n - i;
      if (v[3] && age > 2 && !(pot && i < 7))
        g.spr(leaf(age < 5 || ((slack || bad) && v[3] === 'GF') ? 'GS' : v[3]), v[0] + v[4], v[1] + v[5]);
    }
  }

  /* ================= plants ================= */
  const PERK = [
      ['slack', 2],
      ['dip', 3],
      ['half', 2],
      ['up', 4],
    ],
    PLEN = 11;
  const swing = function (i, f) {
    return GH.swingAt ? GH.swingAt(i, f, IDLE) : null;
  };
  /* ================= small signs of life, shared with the sill =================
   * A plant that has reached its next stage perks up in a few sparks of its own colour, and now and then an open flower lets a
   * petal go. Neither is gold or cream: those mean caught up. */
  const GREENS = new Set(
      Object.keys(C)
        .filter(function (k) {
          return /^(leaf|dark|ink|wood|terra|glass|soil)/.test(k);
        })
        .map(function (k) {
          return PX.u32(C[k]);
        }),
    ),
    petals = new WeakMap();
  /** The topmost pixel of a drawing that is flower and not leaf: { c, x, y }, x from the middle and y from the foot. */
  function petalOf(sp) {
    if (petals.has(sp)) return petals.get(sp);
    let got = null;
    for (let i = 0; i < sp.data.length && !got; i++)
      if (sp.data[i] && !GREENS.has(sp.data[i]))
        got = { c: sp.data[i], x: (i % sp.w) - (sp.w >> 1), y: Math.floor(i / sp.w) - sp.h };
    petals.set(sp, got);
    return got;
  }
  const GREW = 18,
    dot = function (g, x, y, c) {
      x += g.ox;
      y += g.oy;
      if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.d[y * g.w + x] = c;
    };
  const grewAt = function (q, f, st) {
    // ticks since this plant reached its stage, or -1
    const e = st.still ? null : st.grew,
      u = e ? f - e.since : -1;
    if (u < 0 || u >= GREW) return -1;
    if (q.sp === 'bare') return -1;
    const old = (
      q.was ||
      function () {
        return null;
      }
    )(e.from);
    return old === null || old < q.st ? u : -1;
  };
  function sparks(g, x, y, sp, u) {
    // three, one after another, each a dot, a cross and a dot
    const p = petalOf(sp),
      c = p ? p.c : PX.u32(C.leaf4 || C.leaf3);
    [[-7, 3, 3], [6, 0, 6], [0, -3, 10]].forEach(function (s) {
      const k = u - s[2],
        X = x + s[0],
        Y = y - sp.h + s[1];
      if (k < 0 || k >= 8) return;
      dot(g, X, Y, c);
      if (k > 1 && k < 6) {
        dot(g, X - 1, Y, c);
        dot(g, X + 1, Y, c);
        dot(g, X, Y - 1, c);
        dot(g, X, Y + 1, c);
      }
    });
  }
  const DROP = 216,
    FALL = 28,
    DRIFT = [0, 1, 1, 2, 1, 1, 0]; // a petal every 18 seconds
  function petal(g, f, now) {
    const n = Math.floor(f / DROP),
      u = f - n * DROP;
    if (u >= FALL || now.still || now.on || now.rain) return false;
    const L = now.L.filter(function (q) {
      return (q.layer === 'd' || q.layer === 'o') && q.st >= 3 && !now.bad(q) && now.wetAt(q) >= PLEN;
    });
    if (!L.length) return false;
    if (!g) return true;
    const q = L[Math.floor(PX.hash(n, 11) * L.length)],
      sp = setOf(q.sp, q.st).rest,
      p = petalOf(sp);
    if (!p) return true;
    const pot = (q.small ? POTSM : GH.POTB)[q.pot].wet.h,
      y0 = q.base - pot + 3 + p.y,
      side = n & 1 ? 1 : -1;
    const x = q.x + p.x + side * (DRIFT[(u >> 2) % DRIFT.length] + (u >> 3)),
      y = Math.min(q.base, y0 + Math.round(((q.base - y0) * u) / (FALL - 4)));
    dot(g, x, y, p.c);
    if (u & 4) dot(g, x + 1, y, p.c);
    else dot(g, x, y - 1, p.c); // it turns as it falls
    return true;
  }
  const PUSH = [[1, 0, 0], [1, 1, 0], [0, 1, 1], [-1, 0, 1], [0, -1, 0], [0, 0, 0]];
  function frameOf(q, f, now) {
    if (now.bad(q)) return 'slack';
    if (now.hold.indexOf(q.i) >= 0) return 'rest';
    if (now.still) return now.wetAt(q) < 0 ? 'slack' : 'rest';
    const w = now.wetAt(q); // ticks since this pot was watered; negative: still dry
    if (w < 0) return 'slack';
    if (w < PLEN) return PX.seq(w, PERK);
    const u = now.grew(q);
    if (u >= 0 && u < PLEN) return PX.seq(u, PERK);
    const set = setOf(q.sp, q.st);
    return GH.idleFrame ? GH.idleFrame(set, q.i, f, SWAY) : GH.swayFrame(q.i, f, SWAY);
  }
  function stand(g, q, f, now) {
    const set = setOf(q.sp, q.st),
      fr = GH.ail(set[frameOf(q, f, now)] || set.rest, now.bad(q), q.layer !== 'h'),
      wet = now.wetAt(q) >= 0,
      soil = wet ? 'wet' : 'dry';
    if (q.layer === 'h') return hang(g, q, fr, soil, f, now);
    if (q.layer === 'b') return box(g, q, fr, soil, now.bad(q));
    const pots = q.small ? POTSM : GH.POTB,
      pot = pots[q.pot][soil];
    if (q.layer !== 'w' && q.layer !== 'o') g.hline(q.x - (q.small ? 4 : 6), q.base, q.small ? 13 : 19, C.wood1);
    g.spr(pot, q.x, q.base, { anchor: 'bc' });
    g.spr(fr, q.x, q.base - pot.h + 3, { anchor: 'bc' });
    const u = now.grew(q);
    if (u >= 0) sparks(g, q.x, q.base - pot.h + 3, set.rest, u);
  }
  /** Only the flowers of a pot on the bench, for when the can passes: the top rows of the drawing, where stand() put them. */
  const tops = new Map();
  function heads(g, q, f, now) {
    if (q.st < 2) return;
    const set = setOf(q.sp, q.st),
      sp = GH.ail(set[frameOf(q, f, now)] || set.rest, now.bad(q), true),
      n = q.sp === 'vio' ? sp.h - 5 : 17;
    if (!tops.has(sp)) tops.set(sp, { w: sp.w, h: n, data: sp.data.slice(0, n * sp.w) });
    g.spr(tops.get(sp), q.x, q.base - 12 + 3 - (sp.h - n), { anchor: 'bc' });
  }
  function hang(g, q, fr, soil, f, now) {
    const w = now.wetAt(q),
      still = now.still || now.hold.indexOf(q.i) >= 0 || now.bad(q) > 0,
      d = still ? null : w >= 0 && w < 12 ? PUSH[w >> 1] : swing(q.i, f),
      top = hook(q.x);
    if (GH.hung && CONT[q.pot]) {
      GH.hung(g, q.x, q.base, q.pot, { rest: fr }, 'rest', d || [0, 0, 0], { top: top, soil: soil, seat: GH.seatOf(q.sp) });
      return;
    }
    g.vline(q.x, top, Math.max(1, q.base - top - 4), C.wood1);
    g.spr(LOW, q.x - 11, q.base - 6);
    g.spr(fr, q.x - (fr.w >> 1), q.base - 2);
  }
  function hook(x) {
    let y = 8;
    while (!inArch(x, y, 3)) y++;
    return y;
  } // the iron it hangs from
  const LOW = GH.spr(GH.BASKET.slice(4));
  function box(g, q, fr, soil, bad) {
    // the window box on the right wing, with its spill
    [q.x - 18, q.x + 16].forEach(function (x) {
      g.vline(x, q.base, 6, I1);
      g.vline(x + 1, q.base, 6, I2);
    });
    if (CONT.zinc) {
      const pot = CONT.zinc.spr[soil];
      g.spr(fr, q.x, q.base - pot.h + CONT.zinc.seat, { anchor: 'bc' });
      g.spr(pot, q.x, q.base, { anchor: 'bc' });
    } else {
      [-17, 0, 17].forEach(function (d) {
        g.spr(fr, q.x + d, q.base - 7, { anchor: 'bc' });
      });
      g.rect(q.x - 25, q.base - 9, 50, 9, C.glass1);
      g.hline(q.x - 25, q.base - 9, 50, C.glass4);
      g.hline(q.x - 25, q.base, 50, I1);
      g.vline(q.x + 24, q.base - 8, 8, I1);
    }
    if (q.st < 2 || q.sp === 'bare') return;
    const n = q.st - 1,
      drop = soil === 'dry' ? 1 : 0; // ivy over the front edge, longer as the box fills
    [[-24, 3], [-19, 2], [2, 2], [18, 3], [23, 2]].forEach(function (s, k) {
      for (let y = 0; y < Math.min(s[1], n); y++)
        g.spr(GH.ail(V[(k + y) & 1 ? 'HL' : 'HM'], bad), q.x + s[0] - 3 + (y & 1), q.base - 11 + y * 4 + drop);
    });
    if (n > 2) {
      g.spr(GH.ail(V.GS, bad), q.x - 28, q.base - 8 + drop);
      g.spr(GH.ail(V.GB, bad), q.x + 19, q.base - 1 + drop);
    }
  }

  /* ================= the student just came back: the can goes out, waters what was earned, goes home ================= */
  const TIP =
    GH.TIP2 ||
    (function () {
      const g = GH.CANS[2];
      for (let x = 0; x < g[0].length; x++) for (let y = 0; y < g.length; y++) if (g[y][x] !== '.') return [x, y + 1];
    })();
  const trips = {},
    DOOR = -1,
    GROUND = 82;
  /** Where the can stands to water a pot. side: 1 it stands to the right and pours left, -1 the other way round.
   *  see: how well the can shows from there. 3 in the open, 2 among the pots of the left wing, 1 half behind the lavender or in the
   *  right wing, 0 behind the window box: it goes where it is seen, and to a second pot only if it is seen there too. */
  function stance(q) {
    const L = q.layer,
      right = L === 'w' ? q.x < 88 : L === 'o' ? q.x < 50 : L === 'd';
    return {
      side: right ? 1 : -1,
      x: L === 'b' ? q.x - 16 : q.x,
      lay: L === 'w' ? 'r' : 'm',
      see: L === 'w' ? (q.x < -70 ? 2 : 1) : L === 'o' && q.x > 50 ? 0 : 3,
    };
  }
  function trip(plan, a, b, key) {
    if (trips[key]) return trips[key];
    const got = plan
      .filter(function (q) {
        return q.ord >= a && q.ord < b;
      })
      .sort(function (p, q) {
        return p.ord - q.ord;
      });
    const can = got.filter(function (q) {
        return q.layer !== 'h';
      }),
      best = can.reduce(function (m, q) {
        return Math.max(m, stance(q).see);
      }, 0);
    let ok = can.filter(function (q) {
      return stance(q).see === best;
    });
    if (ok.length < 2 && best === 3)
      ok = can.filter(function (q) {
        return stance(q).see > 1;
      });
    const stops = ok.length > 1 ? [ok[0], ok[ok.length - 1]] : ok,
      T = [],
      hit = [];
    let x = CAN[0],
      y = CAN[1],
      lay = 'm',
      flip = false;
    const at = function (o) {
      T.push(Object.assign({ x: x, y: y, pose: 0, lay: lay, flip: flip }, o));
    };
    const walk = function (X, Y, n, low) {
      // whole pixels at one speed, 2 px up while it travels; out of doors it is carried low and lifted only at the end
      const x0 = x,
        y0 = y;
      for (let k = 1; k <= n; k++) {
        const e = k / n;
        x = Math.round(x0 + (X - x0) * e);
        y = (low ? low - Math.max(0, low - y0 - 6 * k, low - Y - 6 * (n - k)) : Math.round(y0 + (Y - y0) * e)) - (k < n ? 2 : 0);
        at();
      }
    };
    const go = function (X, Y, n, L, fl) {
      if (L === lay) {
        flip = fl;
        walk(X, Y, n, L === 'm' ? GROUND : 0);
        return;
      }
      const d = Math.abs(x - DOOR),
        k = Math.max(2, Math.min(n - 2, Math.round((n * (d + 10)) / (d + Math.abs(X - DOOR) + 20)))); // to the door, through it, on
      walk(DOOR, 68, k, lay === 'm' ? GROUND : 0);
      lay = L;
      flip = fl;
      walk(X, Y, n - k, L === 'm' ? GROUND : 0);
    };
    // 21 or 13 ticks go on lifting, tipping and pouring; the rest of the walk is shared out by distance
    const xs = [CAN[0]].concat(
        stops.map(function (q) {
          const s = stance(q);
          return s.x + 11 * s.side;
        }),
        [CAN[0]],
      ),
      far = [],
      legs = [];
    let sum = 0;
    const inn = [0].concat(
      stops.map(function (q) {
        return q.layer === 'w' ? 1 : 0;
      }),
      [0],
    );
    for (let k = 1; k < xs.length; k++) {
      far.push(
        25 + (inn[k] === inn[k - 1] ? Math.abs(xs[k] - xs[k - 1]) : 20 + Math.abs(xs[k] - DOOR) + Math.abs(xs[k - 1] - DOOR)),
      );
      sum += far[k - 1];
    }
    far.forEach(function (d) {
      legs.push(Math.max(4, Math.min(14, Math.floor((d / sum) * (EVENT - 10 - 8 * stops.length)))));
    });
    const most = EVENT - 10 - 8 * stops.length; // home by tick 43: a short leg rounded up is paid for by the longest
    while (
      legs.reduce(function (n, l) {
        return n + l;
      }, 0) > most
    )
      legs[legs.indexOf(Math.max.apply(null, legs))]--;
    at();
    at();
    y -= 2;
    at();
    y -= 2;
    at();
    stops.forEach(function (q, k) {
      const s = stance(q),
        ph = q.layer === 'b' ? 11 : q.small ? 12 : 16,
        sx = s.x,
        sy = q.base - ph + 2,
        fl = s.side < 0,
        L = s.lay; // into the wings through the door; everything else from in front of the house
      const cw = S.can[2].w,
        X = fl ? sx - 11 - (cw - 1 - TIP[0]) + 4 : sx + 11 - TIP[0] + 4,
        Y = sy - 9 - TIP[1] + 22;
      go(X, Y, legs[k], L, fl);
      at({ pose: 1 });
      const t0 = T.length;
      hit.push([q.ord, t0 + 3]);
      for (let i = 0; i < 6; i++) at({ pose: 2, pour: i < 5 ? 1 : 2, sx: sx, sy: sy, t0: t0 });
      at({ pose: 1 });
    });
    if (stops.length) go(CAN[0], CAN[1] - 2, legs[stops.length], 'm', false);
    x = CAN[0];
    y = CAN[1];
    flip = false;
    at();
    const wet = {}; // every pot earned has its own tick, in order: between the two the can visits, then one after another
    got.forEach(function (q) {
      if (!hit.length) {
        wet[q.i] = 6 + 3 * (q.ord - a);
        return;
      }
      const p = hit[0],
        r = hit[hit.length - 1];
      wet[q.i] =
        q.ord <= p[0]
          ? p[1] + (q.ord < p[0] ? 2 : 0)
          : q.ord >= r[0]
            ? Math.max(r[1], Math.min(37, r[1] + 2 * (q.ord - r[0])))
            : p[1] + Math.round(((r[1] - p[1]) * (q.ord - p[0])) / (r[0] - p[0]));
    });
    return (trips[key] = { T: T, wet: wet, gold: Math.min(T.length, EVENT - 5) });
  }
  function drawCan(g, c, t) {
    const sp = S.can[c.pose];
    g.spr(sp, c.x - 4, c.y - 22, { flipX: c.flip });
  }
  function drawWater(g, c, t) {
    if (!c || !c.pour) return;
    const sp = S.can[c.pose];
    const s = c.flip ? -1 : 1,
      x = c.x - 4 + (c.flip ? sp.w - 1 - TIP[0] : TIP[0]),
      y = c.y - 22 + TIP[1],
      dx = Math.abs(x - c.sx),
      dy = Math.max(1, c.sy - y),
      k = t - c.t0;
    let px = 0;
    const Q = [];
    for (let v = 0; v <= dy; v++) {
      const u = Math.round(dx * Math.sqrt(v / dy));
      for (let w = Math.min(px + 1, u); w <= u; w++) Q.push([-w * s, v]);
      if (u === px && v) Q.push([-u * s, v]);
      px = u;
    }
    const from = c.pour === 2 ? Q.length >> 1 : 0,
      to = Math.min(Q.length, Math.ceil((Q.length * (k + 1)) / 3));
    for (let i = from; i < to; i++) {
      const a = x + Q[i][0],
        b = y + Q[i][1],
        lit = (((i - t * 2) % 5) + 5) % 5;
      g.px(a, b, lit < 3 ? P : C.glass4);
      g.px(a, b + 1, C.glass1);
      if (i > Q.length / 2) g.px(a + s, b + 1, C.glass1);
    }
    if (to === Q.length)
      (t & 1
        ? [
            [-5, -1],
            [4, -2],
          ]
        : [
            [-3, -3],
            [5, 0],
          ]
      ).forEach(function (q) {
        g.px(c.sx + q[0], c.sy + q[1], P);
        g.px(c.sx + q[0], c.sy + q[1] + 1, C.glass1);
      });
  }

  /* ================= what is true at this tick ================= */
  const NAMES = { morning: 4, day: 0, afternoon: 1, evening: 5, night: 6, gold: 2 };
  const eventOf = function (st) {
    // either spelling
    const e = st.event;
    if (!e || st.still) return null;
    const pick = function (a, b) {
      return e[a] !== undefined ? e[a] : e[b] === undefined ? null : e[b];
    };
    return {
      wateredFrom: pick('wateredFrom', 'from'),
      wateredTo: pick('wateredTo', 'to'),
      sinceTick: pick('sinceTick', 'since'),
    };
  };
  function resolve(f, st) {
    const L = plan(st.week),
      n = L.length,
      ev = eventOf(st),
      t = ev ? (ev.sinceTick === null ? -1 : f - ev.sinceTick) : -1,
      on = ev && t < EVENT,
      wet = !!st.rain || st.light === 'rain';
    const now = { L: L, t: t, on: !!on, hold: [], can: null, trip: null, still: !!st.still };
    const auto = function (w) {
      const l = NAMES[st.light] === undefined ? GH.lightFor(st.hour, w >= 1, st.season) : NAMES[st.light];
      return (wet || st.overcast) && (l < 2 || l === 4) ? 3 : l;
    };
    if (ev) {
      const a = wetCount(ev.wateredFrom, n),
        b = wetCount(ev.wateredTo, n),
        T = trip(L, a, b, [st.week, a, b].join()),
        tt = Math.max(0, t);
      now.trip = T;
      now.done = t >= EVENT;
      now.wetAt = function (q) {
        return q.ord < a ? 999 : q.ord >= b ? -1 : now.done ? 999 : t < T.wet[q.i] ? -1 : t - T.wet[q.i];
      };
      const l0 = auto(ev.wateredFrom),
        l1 = auto(ev.wateredTo);
      now.light = t < T.gold ? l0 : l1 === 2 ? GH.turnToGold(l0, t - T.gold) : l1;
      now.can = on ? T.T[Math.min(tt, T.T.length - 1)] : null;
      now.watered = t < T.gold ? ev.wateredFrom : ev.wateredTo;
    } else {
      const b = wetCount(st.watered, n);
      now.wetAt = function (q) {
        return q.ord < b ? 999 : -1;
      };
      now.light = auto(st.watered);
      now.watered = st.watered;
    }
    now.rain = wet;
    now.around = {
      light: now.light,
      season: st.season,
      rain: now.rain,
      still: now.still || !st.life,
      roof: !!(GH.decor && GH.decor[8]),
    }; // for gh-moments.js
    now.party = GH.moments && st.life && ev && ev.wateredTo >= 1 && t >= EVENT && t < EVENT + GH.moments.DONE ? t - EVENT : -1;
    if (GH.moments && st.life && st.finish && !on && now.party < 0) {
      const u = f - st.finish.since;
      if (u >= 0 && u < GH.moments.DONE) now.party = u;
    } // or the deck that was studied // the day is done: petals once the can is home
    now.grew = function (q) {
      return now.on || now.wetAt(q) < 0 || now.bad(q) ? -1 : grewAt(q, f, st);
    };
    const left = GH.thirstLeft(st.thirst, now.watered),
      sick = GH.ailing(n, left);
    now.bad = function (q) {
      return q.st < 1 ? 0 : GH.healthOf(q.ord, n, left);
    };
    now.all = sick.dead > n / 2 ? 2 : sick.ill > n / 2 ? 1 : 0; // the climber and the far shelf go with the most of them
    // pointer: 0 none, 1 stirring, 2 open
    const h = st.hover === null || st.hover === undefined ? -1 : f - st.hover,
      l = st.left === null || st.left === undefined ? -1 : f - st.left;
    now.open = h < 0 ? 0 : l >= 0 ? (l < 2 ? 1 : 0) : h < 3 ? 1 : 2;
    now.hop = h >= 1 && h < 5 && l < 0 ? 1 : 0;
    now.cue = null;
    if (GH.life && st.life && !on && !now.rain && !st.still) {
      now.cue = ambient(
        ev ? f - ev.sinceTick - EVENT : f,
        sick.ill ? wellOnly(anchors(st), L, now) : anchors(st),
        now.light,
        !!GH.moments && GH.moments.onRoof(f, now.around),
      );
      now.hold = now.cue.hold;
    }
    return now;
  }

  function wellOnly(A, L, now) {
    // nobody visits a plant that is poorly
    const ok = function (a) {
      return L.some(function (q) {
        return q.i === a.plant && !now.bad(q);
      });
    };
    return Object.assign({}, A, { flowers: A.flowers.filter(ok), rims: A.rims.filter(ok), drips: A.drips.filter(ok) });
  }
  /** The life layer's own cast, except that once in three minutes a bird on the ridge takes the place of the second glint. */
  function ambient(f, A, light, taken) {
    const loop = GH.life.MIN * 3,
      u = (((f % loop) + loop) % loop) - GH.life.MIN - BIRD_AT;
    if (taken || light > 4 || u < 0 || u >= GH.life.MIN - BIRD_AT) return GH.life.ambient(f, A, { light: light });
    const q = GH.life.bird(u, A.perches[0], A.bounds, {});
    if (q.done) {
      q.behind = [];
      q.names = [];
    }
    q.bird = q.behind[0] || null;
    q.behind = [];
    return q;
  }
  const BIRD_AT = 560;
  function birdOut(g, o) {
    // this side of the glass, so it is drawn solid: a robin, its red on the side it faces
    const sit = o.sp.h > 8 && o.sp.w < 13;
    for (let y = 0; y < o.sp.h; y++) {
      const row = o.sp.rows[y];
      let end = row.length - 1;
      while (end > 0 && row[end] === '.') end--;
      for (let x = 0; x < row.length; x++) {
        if (row[x] === '.') continue;
        const red = sit && y > 1 && y < 6 && x > end - 3,
          leg = sit && y > 7;
        g.px(o.x + (o.flip ? row.length - 1 - x : x), o.y + y, red ? C.poppy : leg ? C.dark : row[x] === '7' ? C.wood2 : C.wood1);
      }
    }
  }

  /* ================= draw ================= */
  const PETAL = new Set(
    ['rose1', 'rose2', 'rose3', 'rose4', 'lav1', 'lav2', 'lav3', 'plum', 'poppy'].map(function (k) {
      return PX.u32(C[k]);
    }),
  );
  const TUFTS = [[-117, 87, 0], [-99, 87, 1], [-56, 87, 0], [60, 87, 1], [73, 87, 0], [105, 87, 1], [111, 87, 0]];
  const TUFT = [S.tuft, S.tuft1 || S.tuft];
  /** Grass for the night and for the lamps coming up: one step up its ramp before the night takes it down, so its tips still show on a dark page. */
  const UP = {};
  ['leaf1', 'leaf2', 'leaf3', 'leaf4'].forEach(function (k, i) {
    UP[C[k]] = C['leaf' + (i + 2)];
  });
  const TUFTN = [GH.TUFT, GH.bend ? GH.bend(GH.TUFT, [[2, 1]]) : GH.TUFT].map(function (t) {
    const m = {};
    Object.keys(GH.L).forEach(function (k) {
      m[k] = UP[GH.L[k]] || GH.L[k];
    });
    return GH.spr(t, m);
  });
  /* ---- the season out of doors: on the grass, the step and the roof ---- */
  const TINT = {
      summer: { leaf2: 'leaf3', leaf3: 'leaf4', leaf4: 'leaf5' },
      autumn: { leaf2: 'wood2', leaf3: 'ochre', leaf4: 'terra4', leaf5: 'butter' },
      winter: { leaf3: 'glass1', leaf4: 'glass4', leaf5: 'paper' },
    },
    tufts = {};
  function tuft(season, dark) {
    const t = TINT[season];
    if (!t) return dark ? TUFTN : TUFT;
    return (
      tufts[season] ||
      (tufts[season] = [GH.TUFT, GH.bend ? GH.bend(GH.TUFT, [[2, 1]]) : GH.TUFT].map(function (u) {
        const m = {};
        Object.keys(GH.L).forEach(function (k) {
          const n = Object.keys(t).find(function (c) {
            return C[c] === GH.L[k];
          });
          m[k] = n ? C[t[n]] : GH.L[k];
        });
        return GH.spr(u, m);
      }))
    );
  }
  const LEAVES = [
    [-122, 87], [-104, 86], [-92, 87], [-70, 87], [-59, 85], [-44, 87], [-24, 84], [-13, 87], [19, 83], [28, 87], [47, 85],
    [64, 87], [84, 86], [99, 87], [109, 86], [123, 87],
  ];
  function ground(g, season) {
    if (season === 'autumn')
      LEAVES.forEach(function (p, i) {
        const c = [[C.terra3, C.terra2], [C.butter, C.ochre], [C.poppy, C.terra2]][i % 3];
        g.px(p[0], p[1], c[0]);
        g.px(p[0] + 1, p[1], c[1]);
        g.px(p[0] + (i & 1), p[1] - 1, c[0]);
      });
    if (season === 'spring')
      [[-119, 80], [-97, 82], [-58, 81], [62, 81], [75, 82], [106, 80]].forEach(function (p, i) {
        const c = i & 1 ? C.butter : C.rose4,
          e = i & 1 ? C.ochre : C.butter;
        g.px(p[0] - 1, p[1], c);
        g.px(p[0] + 1, p[1], c);
        g.px(p[0], p[1] - 1, c);
        g.px(p[0], p[1] + 1, c);
        g.px(p[0], p[1], e);
      });
    if (season === 'winter') {
      // banks against the wall, and a little on each end of the step
      for (let x = -124; x < 125; x++) {
        const k = Math.abs(x);
        if (k < 54) continue;
        const n = Math.round(1.6 + 1.4 * Math.sin(x / 7) + Math.sin(x / 2.9));
        if (n > 0) g.vline(x, H - n, n, C.paper);
        if (n > 1 && x % 5 === 0) g.px(x, H - 1, C.glass4);
      }
      [[-54, 13], [43, 11]].forEach(function (p) {
        g.hline(p[0], FLOOR - 1, p[1], C.paper);
        g.hline(p[0] + 2, FLOOR - 2, p[1] - 5, C.paper);
      });
    }
  }
  /** Snow on the roof: along both ridges, down the hips, over the arch and on the sills. */
  function snowed(g) {
    [-1, 1].forEach(function (s) {
      const at = function (k) {
        return s < 0 ? -k - 1 : k;
      };
      for (let k = 41; k < RX - 1; k++) {
        const n = k % 9 < 6 ? 3 : 2;
        for (let y = 0; y < n; y++) g.px(at(k), RIDGE - 1 - y, C.paper);
        if (k % 11 === 4) {
          g.px(at(k), RIDGE, C.paper);
          g.px(at(k), RIDGE + 1, C.glass4);
        }
      }
      for (let y = RIDGE; y < EAVE; y++) {
        g.px(at(hip(y) - 1), y, C.paper);
        g.px(at(hip(y)), y, y & 1 ? C.glass4 : C.paper);
      }
      for (let k = HX; k < EX + 1; k++) {
        g.px(at(k), EAVE, C.paper);
        if (k % 7 === 3) g.vline(at(k), EAVE + 2, 2 + (k % 3), C.glass4);
      } // icicles
      for (let k = HX + 1; k < OUT + 1; k++) {
        g.px(at(k), SILL, C.paper);
        if (k % 8 < 5) g.px(at(k), SILL - 1, C.paper);
      }
    });
    for (let dx = -43; dx < 43; dx++) {
      let y = 0;
      while (y < SPR && !inArch(dx, y, 0)) y++;
      if (Math.abs(dx) < 4) continue;
      const n = Math.abs(dx) < 30 ? 3 : 2;
      for (let k = 0; k < n; k++) g.px(dx, y + 1 - k, k === 0 && dx % 4 === 0 ? C.glass4 : C.paper);
    }
  }
  function snow(g, f, x0, c) {
    // before the house, as the rain is
    const big = c ? c[1] : C.paper;
    GH.flakes(f, 218, 96, 120, function (x, y, two) {
      const X = x0 + 24 + x;
      y -= 4;
      if (g.get(X, y)) g.px(X, y, big);
      if (two && g.get(X + 1, y)) g.px(X + 1, y, big);
      if (two && g.get(X, y + 1)) g.px(X, y + 1, big);
    });
  }
  const room = new PX.Surface(W, H);
  /* ---- evening and night ----
   * As in GH.scene: everything is drawn in day colours, the house itself tagged (alpha 254), and one last pass turns the
   * house by its own colours and the things in it down their ramps. There is no sky out here, only Anki's page, so the
   * building carries the hour. Two pools of light: the lantern by the door, and the doorway, which spills onto the step.
   */
  // the house by zone: [glass4, glass3, glass2, bars, their shade, iron lit, iron shade, brick: terra4 terra3 terra2 terra1, wood3 wood2 wood1, brass]
  const PARTS = [
    'glass4',
    'glass3',
    'glass2',
    'paper',
    'glass1',
    'leaf3',
    'leaf2',
    'terra4',
    'terra3',
    'terra2',
    'terra1',
    'wood3',
    'wood2',
    'wood1',
    'butter',
  ];
  const HOUSE = {
    5: [
      'terra4 terra4 terra3 paper wood2 leaf3 leaf2 terra4 terra3 terra2 terra1 wood3 wood2 wood1 butter',
      'lav3 lav1 plum rose4 lav1 leaf3 leaf2 terra3 terra3 terra2 terra1 wood2 wood1 wood1 butter',
      'lav3 lav1 plum rose4 lav1 leaf3 leaf2 terra3 terra2 terra1 dark wood2 wood1 dark ochre',
    ],
    6: [
      'wood3 wood3 wood2 gold wood2 leaf3 leaf2 terra4 terra3 terra2 terra1 wood3 wood2 wood1 butter',
      'wood1 wood1 dark wood3 wood1 leaf3 leaf2 terra3 terra2 terra1 dark wood2 wood1 dark ochre',
      'plum plum dark lav1 dark leaf3 leaf2 terra2 terra1 wood1 dark wood1 wood1 dark ochre',
    ],
    7: [
      'terra4 terra4 wood3 cream wood2 leaf3 leaf2 terra4 terra3 terra2 terra1 wood3 wood2 wood1 butter',
      'wood3 wood2 wood1 gold wood1 leaf3 leaf2 terra3 terra3 terra2 terra1 wood3 wood2 wood1 butter',
      'wood3 wood2 wood1 terra4 wood1 leaf3 leaf2 terra3 terra2 terra1 dark wood2 wood1 dark ochre',
    ],
    8: [
      'gold terra4 wood3 cream wood3 leaf3 leaf2 terra4 terra3 terra2 terra1 wood3 wood2 wood1 butter',
      'gold terra4 wood3 cream wood3 leaf3 leaf2 terra4 terra3 terra2 terra1 wood3 wood2 wood1 butter',
      'gold terra4 wood3 cream wood3 leaf3 leaf2 terra4 terra3 terra2 terra1 wood3 wood2 wood1 butter',
    ],
  };
  const houseMaps = {};
  Object.keys(HOUSE).forEach(function (l) {
    houseMaps[l] = HOUSE[l].map(function (r) {
      const m = new Map();
      r.split(' ').forEach(function (c, i) {
        m.set(PX.u32(C[PARTS[i]]), PX.u32(C[c]));
      });
      return m;
    });
  });
  const thingMaps = {};
  [5, 6, 7, 8].forEach(function (l) {
    thingMaps[l] = GH.THINGS[l].map(GH.asMap);
  });
  const zones = {};
  function zonesFor(light) {
    if (zones[light]) return zones[light];
    const k = { 5: 0.7, 6: 1, 7: 1.4, 8: 3 }[light],
      z = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = x + 0.5 - M,
          a = Math.hypot((dx - 52) / 26, (y - 52) / 24) / k,
          b = Math.hypot(dx / 27, (y - 62) / 34) / k,
          r = Math.min(a, b);
        z[y * W + x] = r < 1 ? 0 : r < 1.6 ? 1 : 2;
      }
    // glass is lit by the pane, never cut by a circle: the doorway, and the panes right beside the lantern
    const pane = new Uint8Array(W * H);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const dx = x - M;
        pane[y * W + x] =
          (dx >= -20 && dx < 20 && y > 25) || (dx >= 48 && dx < 61 && y > EAVE)
            ? 0
            : (dx >= -HX && dx < HX) || (dx >= 48 && dx < 75 && y > EAVE)
              ? 1
              : 2;
      }
    return (zones[light] = { thing: z, pane: pane });
  }
  /** A cached part of the house, tagged. own: colours that are light themselves and stay as drawn (253). */
  function housePart(key, fn, own) {
    if (cache[key]) return cache[key];
    const s = new PX.Surface(W, H);
    s.push(M, 0);
    fn(s);
    s.pop();
    const keep = (own || []).map(PX.u32);
    for (let i = 0; i < s.d.length; i++)
      if (s.d[i]) s.d[i] = (s.d[i] & (keep.indexOf(s.d[i]) >= 0 ? 0xfdffffff : 0xfeffffff)) >>> 0;
    return (cache[key] = s);
  }
  function settleDark(g, x0, light) {
    const z = zonesFor(light),
      hm = houseMaps[light],
      tm = thingMaps[light],
      glass = ['glass4', 'glass3', 'glass2', 'glass1', 'paper'].map(function (k) {
        return PX.u32(C[k]);
      });
    for (let y = 0; y < H; y++)
      for (let X = 0; X < g.w; X++) {
        const i = y * g.w + X,
          v = g.d[i];
        if (!v) continue;
        const x = X - x0,
          a = v >>> 24;
        if (a === 253) {
          g.d[i] = (v | 0xff000000) >>> 0;
          continue;
        }
        const full = (v | 0xff000000) >>> 0,
          n = x < 0 || x >= W ? 2 : (a === 254 && glass.indexOf(full) >= 0 ? z.pane : z.thing)[y * W + x],
          c = (a === 254 ? hm : tm)[n].get(full);
        g.d[i] = c === undefined ? full : c;
      }
  }
  function over(g, s, x0) {
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = s.d[y * W + x],
          X = x0 + x;
        if (v && X >= 0 && X < g.w) g.d[y * g.w + X] = v;
      }
  }
  function draw(g, f, st) {
    st = state(st);
    const now = resolve(f, st),
      L = now.L,
      cx = g.w >> 1,
      x0 = cx - M,
      warm = now.light === 2,
      late = now.light > 4,
      lit = warm || now.light === 8,
      wetDay = now.light === 3 && now.rain,
      map = wetDay ? GH.RAINING : MAPS[now.light]; // gold and cream on glass, doors and step mean caught up, and nothing else brings them
    room.ox = room.oy = 0;
    room._stack.length = 0;
    room.d.set(
      late
        ? housePart('room late', function (b) {
            roomBack(b, null, 1);
          }).d
        : baked('room' + now.light + (wetDay ? 'r' : '') + (st.season || ''), function (b) {
            roomBack(b, map, 0, st.season);
            if (wetDay) GH.cloud(b, CLOUD);
          }).d,
    );
    room.push(M, 0);
    if (now.open && now.light === 6) glow(room, now.open);
    if (st.week >= 3.5) {
      room.hline(-OUT, 54, OUT - 60, C.terra4);
      room.hline(-OUT, 55, OUT - 60, C.wood3);
    }
    SHELF.forEach(function (s, k) {
      if (s[3] <= st.week && (!GH.grown || (GH.grown[s[2]] === undefined ? k < SHELF.length * GH.full : GH.grown[s[2]])))
        mini(room, s[2], s[0], s[1], now.all);
    });
    room.rect(-OUT, SILL - 1, OUT - HX + 4, 1, C.wood3);
    room.rect(HX - 4, SILL - 1, OUT - HX + 4, 1, C.wood3);
    const layer = function (g, k) {
      L.forEach(function (q) {
        if (k.indexOf(q.layer) >= 0) stand(g, q, f, now);
      });
    };
    const indoors = function (id) {
      return L.some(function (q) {
        return q.i === id && 'wa'.indexOf(q.layer) >= 0;
      });
    };
    if (GH.moments) GH.moments.inside(room, f, now.around);
    if (now.cue) {
      room.pop();
      GH.life.paint(room, now.cue, 'behind');
      room.push(M, 0);
    } // beads run on the glass, behind the plants
    props(room, 'w', st.week, L);
    layer(room, 'w');
    if (now.can && now.can.lay === 'r') {
      drawCan(room, now.can);
      L.forEach(function (q) {
        if (q.layer === 'w') heads(room, q, f, now);
      });
    } // among the plants: before their leaves, behind their flowers
    layer(room, 'a');
    if (now.can && now.can.lay === 'r') drawWater(room, now.can, now.t);
    room.pop();
    if (now.cue)
      GH.life.applyNudges(
        room,
        now.cue.nudges.filter(function (n) {
          return indoors(n.plant);
        }),
      );
    if (GH.moments && !on(now)) {
      g.push(cx, 0);
      GH.moments.behind(g, f, now.around);
      g.pop();
    }
    if (GH.yard) {
      g.push(cx, 0);
      GH.yard(g, 'tree', st.week, false, now.all, st.season);
      g.pop();
    } // behind the house: only what rises above its roof is left
    // panes first, then brick and iron over them
    for (let y = 0; y < SILL; y++)
      for (let x = 0; x < W; x++) {
        const X = x0 + x;
        if (X >= 0 && X < g.w && inWing(x - M, y)) g.d[y * g.w + X] = room.d[y * W + x];
      }
    over(g, late ? housePart('shell late', shell) : baked('shell', shell), x0);
    for (let y = 0; y < FLOOR; y++)
      for (let x = M - HX; x < M + HX; x++) {
        const X = x0 + x;
        if (X >= 0 && X < g.w && inArch(x - M, y, 3)) g.d[y * g.w + X] = room.d[y * W + x];
      }
    if (late) {
      over(g, housePart('frame late', doorFrame), x0);
      over(g, housePart('front late', front), x0);
      over(
        g,
        housePart('doors late' + now.open, function (b) {
          doors(b, [6, 8, 11][now.open], null);
        }),
        x0,
      );
      over(
        g,
        housePart(
          'step late' + lit,
          function (b) {
            step(b, lit);
          },
          lit ? [C.cream, C.gold, C.paper] : [],
        ),
        x0,
      );
      over(
        g,
        housePart(
          'lantern late',
          function (b) {
            lantern(b, true);
          },
          [C.butter, C.paper],
        ),
        x0,
      );
      g.push(cx, 0);
    } else {
      g.push(cx, 0);
      doorFrame(g);
      g.pop();
      over(g, baked('front', front), x0);
      g.push(cx, 0);
      doors(g, [6, 8, 11][now.open], map);
      step(g, lit);
      lantern(g, lit || now.open === 2);
    }
    if (st.season === 'winter') snowed(g);
    vine(
      g,
      f,
      st.week,
      !L.some(function (q) {
        return now.wetAt(q) >= 0;
      }),
      now.still,
      L.some(function (q) {
        return q.i === 12;
      }),
      now.all,
    );
    props(g, 'o', st.week, L);
    if (now.can && now.can.lay === 'm') {
      // in front of the house, behind everything that flowers: a petal seen through the glass is put back over it
      const was = g.d.slice();
      drawCan(g, now.can);
      if (now.t > 1 && now.t < now.trip.T.length)
        for (let y = 30; y < SILL; y++)
          for (let x = 0; x < W; x++) {
            const X = x0 + x,
              i = y * g.w + X;
            if (X >= 0 && X < g.w && g.d[i] !== was[i] && PETAL.has(was[i]) && was[i] === room.d[y * W + x]) g.d[i] = was[i];
          }
    }
    layer(g, 'h');
    layer(g, 'b');
    layer(g, 'd');
    const taken = function (x) {
      return (GH.YARD || []).some(function (q, n) {
        return n > 4 && q.kind === 'yard' && !q.roof && GH.upTo(n, st.week) >= 0 && Math.abs(q.x - x) < 16;
      });
    };
    const grass = function (p) {
      if (!taken(p[0])) g.spr(tuft(st.season, now.light === 6 || now.light === 7)[p[2]], p[0], p[1], { anchor: 'bc' });
    };
    grass(TUFTS[4]);
    grass(TUFTS[1]);
    if (GH.yard) GH.yard(g, 'yard', st.week, late, now.all, st.season);
    layer(g, 'o');
    if (!now.can) GH.canAt(g, CAN[0], CAN[1] - now.hop, 0);
    TUFTS.forEach(function (p, k) {
      if (k !== 4 && k !== 1) grass(p);
    });
    ground(g, st.season);
    if (now.can && now.can.lay === 'm') drawWater(g, now.can, now.t);
    petal(g, f, now);
    g.pop();
    const fall = st.season === 'winter' ? snow : rain;
    if (now.rain && !late) fall(g, now.still ? 0 : f, x0);
    if (now.cue) {
      g.push(x0, 0);
      GH.life.applyNudges(
        g,
        now.cue.nudges.filter(function (n) {
          return !indoors(n.plant);
        }),
      );
      GH.life.paint(g, now.cue, 'front');
      if (now.cue.bird) birdOut(g, now.cue.bird);
      g.pop();
    }
    if (late) {
      settleDark(g, x0, now.light);
      if (now.rain) fall(g, now.still ? 0 : f, x0, now.light === 6 ? [C.lav2, C.lav3, C.lav1] : [C.glass4, P, C.lav3]);
    }
    if (GH.moments && !on(now)) {
      g.push(cx, 0);
      GH.moments.front(g, f, now.around, now.party);
      g.pop();
    }
  }
  const on = function (now) {
    return now.on;
  }; // the can is out: nobody else is
  /** The pointer at night: the doorway glass comes up to amber in two swaps. Never gold or cream: those mean caught up.
   *  By day and in the evening the pointer changes no light at all; the doors, the can and (by day) the lantern answer it. */
  const GLOW = [null, ['terra4', 'wood3', 'wood2'], ['terra4', 'terra4', 'wood3']];
  function glow(room, n) {
    const m = new Map();
    ['glass4', 'glass3', 'glass2'].forEach(function (k, i) {
      m.set((PX.u32(C[k]) & 0xfeffffff) >>> 0, (PX.u32(C[GLOW[n][i]]) & 0xfdffffff) >>> 0);
    });
    for (let y = 26; y < 60; y++)
      for (let x = M - 19; x < M + 19; x++) {
        const v = m.get(room.d[y * W + x]);
        if (v !== undefined) room.d[y * W + x] = v;
      }
  }
  const CLOUD = [
    [-98, 34, 9], [-80, 36, 11], [-60, 34, 11], [-38, 19, 12], [-17, 22, 13], [7, 19, 13], [29, 22, 12], [46, 19, 9],
    [60, 35, 11], [80, 34, 11], [98, 36, 9],
  ];
  function rain(g, f, x0, c) {
    // in front of the glass, and only in front of the house. c: tail, foot, splash
    c = c || [C.glass4, P, C.glass3];
    for (let i = 0; i < 84; i++) {
      // one to a column, so a still frame shows rain across the whole house
      const x = x0 + 24 + Math.floor(((i + PX.hash(i, 3)) * 218) / 84),
        y = ((Math.floor(PX.hash(i, 5) * 96) + f * 6) % 96) - 8;
      for (let k = 0; k < 7; k++) {
        const X = x - (k >> 1),
          Y = y + k;
        if (g.get(X, Y)) g.px(X, Y, k > 3 ? c[1] : c[0]);
      }
    }
    for (let i = 0; i < 12; i++) {
      // small splashes where it lands: ridge, eave, step
      const u = f + Math.floor(PX.hash(i, 9) * 14),
        t = u % 14,
        n = Math.floor(u / 14);
      if (t > 2) continue;
      const row = i % 3,
        x = x0 + M + Math.floor((PX.hash(i, n % 50) - 0.5) * (row === 2 ? 100 : 180)),
        y = [RIDGE - 2, EAVE - 1, FLOOR - 1][row];
      if (row < 2 && Math.abs(x - x0 - M) < HX) continue;
      if (t === 0) g.px(x, y, c[2]);
      else {
        g.px(x - t, y - 1, c[2]);
        g.px(x + t, y - 1, c[2]);
      }
    }
  }

  /* ================= anchors for the life layer, in strip pixels (0..264, 0..88) ================= */
  const anch = {};
  GH.CACHES.push(anch);
  function anchors(st) {
    const week = state(st).week;
    if (anch[week]) return anch[week];
    const A = {
      bounds: { x0: 0, y0: 0, x1: W, y1: H },
      flowers: [],
      rims: [],
      drips: [],
      beads: [],
      shaft: { x: 84, w: 24, y0: 12, y1: 58 },
      can: { x: M + CAN[0], y: CAN[1] },
      perches: [{ x: M + 68, y: RIDGE - 3 }],
      ridge: { x0: M - RX, x1: M + RX, y: RIDGE - 1 },
    };
    const own = new Int16Array(W * H).fill(-1),
      who = function (x, y) {
        return x >= 0 && y >= 0 && x < W && y < H ? own[y * W + x] : -1;
      };
    const stamp = function (sp, x, y, i) {
      for (let v = 0; v < sp.h; v++)
        for (let u = 0; u < sp.w; u++)
          if (sp.data[v * sp.w + u] && x + u >= 0 && x + u < W && y + v >= 0 && y + v < H) own[(y + v) * W + x + u] = i;
    };
    const L = plan(week);
    ['w', 'a', 'h', 'b', 'd', 'o'].forEach(function (k) {
      L.forEach(function (q) {
        if (q.layer !== k) return;
        const fr = setOf(q.sp, q.st).rest,
          X = M + q.x;
        if (k === 'h') {
          stamp(fr, X - (fr.w >> 1), q.base - GH.seatOf(q.sp), q.i);
          return;
        }
        const ph = q.small ? 12 : k === 'b' ? 11 : 16,
          pot = k === 'b' ? null : (q.small ? POTSM : GH.POTB)[q.pot].wet;
        if (pot) stamp(pot, X - (pot.w >> 1), q.base - pot.h + 1, q.i);
        stamp(fr, X - (fr.w >> 1), q.base - ph + 4 - fr.h, q.i);
        if (!GH.life || k === 'b') return;
        const a = GH.life.plantAnchors(q.i, X, q.base, q.sp, q.st, { small: q.small, pot: q.pot, y1: q.base });
        if (q.sp !== 'poppy' && q.sp !== 'spoppy') {
          A.flowers = A.flowers.concat(a.flowers);
          if (k !== 'w') A.rims = A.rims.concat(a.rims);
        } // orange wings vanish on a poppy
        A.drips = A.drips.concat(a.drips);
      });
    });
    const clear = function (x, y, i) {
      const n = who(x, y);
      return n < 0 || n === i;
    };
    A.flowers = A.flowers.filter(function (q) {
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (!clear(q.x + dx, q.y + dy, q.plant)) return false;
      return true;
    });
    A.rims = A.rims.filter(function (r) {
      return (
        r.stem &&
        r.stem.every(function (p) {
          return clear(p[0], p[1], r.plant);
        })
      );
    });
    A.drips = A.drips.filter(function (d) {
      d.soft = 1;
      return d.y1 - d.y >= 8 && clear(d.x, d.y - 1, d.plant);
    });
    A.beads = [M - 38, M + 9, M + 56, M + 82]
      .map(function (x) {
        return { x: x, y0: 32, y1: 58 };
      })
      .filter(function (b) {
        for (let y = b.y0; y < b.y1; y++) if (who(b.x, y) >= 0) return false;
        return true;
      });
    return (anch[week] = A);
  }

  /** False only when draw(f + 1) is the same picture as draw(f). True for the whole return beat; may say true for two equal pictures. */
  function busy(f, st) {
    st = state(st);
    const a = resolve(f, st),
      b = resolve(f + 1, st);
    if (a.on || b.on) return true;
    if (GH.moments && GH.moments.busy(f, a.around, a.party, b.around)) return true;
    if (st.still) return a.open !== b.open || a.hop !== b.hop;
    if (a.rain || a.light !== b.light || a.open !== b.open || a.hop !== b.hop) return true;
    if (a.cue && (a.cue.names.length || b.cue.names.length || a.cue.bird || b.cue.bird)) return true;
    const n = Math.floor((st.week - 1.5) * 1.32),
      s = shiver(f),
      e = shiver(f + 1);
    if (
      n > 0 &&
      s !== e &&
      Math.min(s, e) <= n &&
      a.L.some(function (q) {
        return a.wetAt(q) >= 0;
      })
    )
      return true;
    if (petal(null, f, a) || petal(null, f + 1, b)) return true;
    return a.L.some(function (q) {
      if (a.grew(q) >= 0 || b.grew(q) >= 0 || frameOf(q, f, a) !== frameOf(q, f + 1, b)) return true;
      if (q.layer !== 'h') return false;
      const w = a.wetAt(q);
      return (w >= 0 && w < 12) || String(swing(q.i, f)) !== String(swing(q.i, f + 1));
    });
  }
  GH.grewAt = grewAt;
  GH.sparks = sparks;
  /** Is somebody crossing the picture? */
  const passing = function (f, st) {
    const now = resolve(f, st);
    return !!GH.moments && !now.on && GH.moments.passing(f, now.around, now.party);
  };
  GH.strip = {
    passing: passing,
    isGlass: function (x, y) {
      return inWing(x, y) || (inArch(x, y, 3) && y < 62);
    },
    ambient: ambient,
    w: W,
    h: H,
    height: H,
    draw: draw,
    drawCan: drawCan,
    drawWater: drawWater,
    state: state,
    anchors: anchors,
    plan: plan,
    EVENT: EVENT,
    HOVER: HOVER,
    SLOTS: SLOTS,
    busy: busy,
    wet: function (week, watered) {
      return wetCount(watered, plan(week).length);
    },
  };

  GH.PAINTS = PAINTS;
  GH.paintHouse = paintHouse;
})();
