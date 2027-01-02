/* Anki Flower Garden — the light and the seasons: which light an hour has, what it does to the colours, and the garden
 * beyond the glass. The hours are in catalog.js.
 */
(function () {
  'use strict';
  const PX = window.PX;
  const { C } = window.GH;

  const GOLDEN = {};
  GOLDEN[C.glass4] = C.cream;
  GOLDEN[C.glass3] = C.gold;
  GOLDEN[C.glass2] = C.terra4;
  GOLDEN[C.glass1] = C.wood3;
  const ROSY = {};
  ROSY[C.glass4] = C.rose4;
  ROSY[C.glass3] = C.lav3;
  ROSY[C.glass2] = C.glass3; // early morning: a pink sky, the far garden still lavender, mist close by
  const MIDLIGHT = {};
  MIDLIGHT[C.glass3] = C.terra4;
  MIDLIGHT[C.glass2] = C.terra3;
  MIDLIGHT[C.glass1] = C.wood3; // late afternoon: peach, never the cream and gold of caught up
  const RAIN = {};
  RAIN[C.glass4] = C.glass3;
  RAIN[C.glass3] = C.glass2;
  RAIN[C.glass2] = C.glass1;
  RAIN[C.paper] = C.glass4;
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
    const s = SEASONS[name];
    if (!s) return;
    const near = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const c = g.get(x, y);
        near[y * w + x] = c === C.glass2 ? 2 : c === C.glass3 ? 1 : 0;
      }
    for (let x = 0; x < w; x++) {
      let top = h;
      for (let y = 0; y < h; y++)
        if (near[y * w + x] === 2) {
          top = y;
          break;
        }
      for (let y = 0; y < h; y++) {
        const k = near[y * w + x];
        if (!k) continue;
        if (k === 1) {
          g.px(x, y, C[s.far]);
          continue;
        }
        const d = y - top,
          clump = PX.hash(x >> 1, y >> 1, 31); // clumps of 2 x 2, thinning out downwards
        g.px(x, y, d < 9 && clump < s.much * (1 - d / 12) ? C[d < 4 && clump < s.much / 3 ? s.speck : s.top] : C[s.near]);
      }
    }
    if (name === 'winter')
      for (let n = 0; n < w / 22; n++) {
        // bare trees against the snow
        const x = Math.round(8 + n * 22 + PX.hash(n, 3) * 9),
          y = Math.round(h * (0.5 + PX.hash(n, 4) * 0.08)),
          e = Math.round(h * 0.86);
        g.vline(x, y, e - y, C.lav2);
        [[-5, 2, 9], [5, 4, 12], [-4, 10, 15], [4, 13, 18]].forEach(function (b) {
          g.line(x + b[0], y + b[1] - 3, x, y + b[2], C.lav2);
        });
      }
  }
  /** Where the flakes are: one of two sizes, drifting a pixel to and fro. fall: how high the sky is. */
  function flakes(f, w, fall, n, put) {
    for (let i = 0; i < n; i++) {
      const sp = 2 + (i & 1),
        y = (Math.floor(PX.hash(i, 5) * fall) + Math.floor(f / sp)) % fall,
        x = Math.floor(((i + PX.hash(i, 3)) * w) / n) + [0, 1, 1, 0][((y >> 2) + i) & 3];
      put(x, y, i % 3 === 0);
    }
  }
  function garden(g, w, h, season) {
    // the soft garden beyond the glass
    mistGarden(g, w, h);
    if (season) seasoned(g, w, h, season);
  }
  function mistGarden(g, w, h) {
    g.rect(0, 0, w, h, C.glass4);
    g.gradient(0, 0, w, Math.round(h * 0.5), [C.glass4, C.glass4], 0);
    [
      [-6, 62, 30], [30, 50, 18], [58, 66, 22], [92, 74, 20], [128, 78, 22], [160, 70, 18], [188, 58, 22], [222, 48, 24],
      [262, 58, 26], [292, 60, 24], [330, 66, 26],
    ].forEach(function (b) {
      g.ellipse(b[0], (b[1] * h) / 118, b[2], b[2] - 3, C.glass3);
    });
    g.rect(0, Math.round(h * 0.62), w, h, C.glass3);
    [
      [10, 100, 20], [40, 96, 13], [70, 104, 18], [104, 100, 14], [150, 106, 20], [178, 98, 13], [206, 102, 18],
      [246, 96, 20], [276, 102, 16], [310, 98, 18], [344, 102, 16],
    ].forEach(function (b) {
      g.ellipse(b[0], (b[1] * h) / 118, b[2], b[2] - 5, C.glass2);
    });
    g.rect(0, Math.round(h * 0.84), w, h, C.glass2);
  }
  /** A light shaft: everything inside it steps one tone up, with a dithered pixel or two at each edge. */
  function shaft(g, x, wd, y0, y1) {
    const up = {};
    up[C.glass2] = C.glass3;
    up[C.glass3] = C.glass4;
    up[C.lav3] = C.glass4;
    for (let y = y0; y < y1; y++)
      for (let k = 0; k < wd; k++) {
        const xx = x + ((y * 3) >> 2) + k,
          edge = Math.min(k, wd - 1 - k);
        if (edge < 3 && ((xx + y) & 1) === 0) continue;
        if (edge < 1 && y & 1) continue;
        const c = up[g.get(xx, y)];
        if (c) g.px(xx, y, c);
      }
  }
  // The rain day's glass, over the overcast one: another step down, so white rain shows on it. The nearest trees go to lavender, past the end of the glass ramp.
  const WETTER = {};
  WETTER[C.glass3] = C.glass2;
  WETTER[C.glass2] = C.glass1;
  WETTER[C.glass1] = C.lav2;
  const RAINING = {};
  Object.keys(RAIN).forEach(function (k) {
    RAINING[k] = WETTER[RAIN[k]] || RAIN[k];
  });
  RAINING[C.glass1] = C.lav2; // both at once, from the day's colours
  /** Rain cloud over glass in RAINING: a low bank, one tone down, its underside in scallops [x, y, r]. Only the sky takes it. */
  function cloud(g, puffs) {
    puffs.forEach(function (q) {
      for (let y = -12; y < q[1] + q[2]; y++)
        for (let x = q[0] - q[2]; x <= q[0] + q[2]; x++) {
          const v = Math.max(0, y - q[1]),
            u = x - q[0];
          if (u * u + v * v * 2 < q[2] * q[2] && g.get(x, y) === C.glass2) g.px(x, y, C.glass1);
        }
    });
  }
  const LIGHT = { DAY: 0, WARM: 1, GOLD: 2, RAINDAY: 3, EARLY: 4, EVENING: 5, NIGHT: 6 };
  /** When early, day, warm, evening and night begin. The hours are in catalog.js. */
  const SUN = window.CATALOG.sun;
  /** The light at a local hour (0..24, fractions welcome). Caught up is gold, whatever the hour. Without a season, spring's hours. */
  function lightFor(hour, caughtUp, season) {
    if (caughtUp) return LIGHT.GOLD;
    const h = typeof hour === 'number' && isFinite(hour) ? ((hour % 24) + 24) % 24 : 12;
    const s = SUN[season] || SUN.spring;
    return h < s[0]
      ? LIGHT.NIGHT
      : h < s[1]
        ? LIGHT.EARLY
        : h < s[2]
          ? LIGHT.DAY
          : h < s[3]
            ? LIGHT.WARM
            : h < s[4]
              ? LIGHT.EVENING
              : LIGHT.NIGHT;
  }
  /** An hour by the sun outside, as the hour of the same light in the season's own table. sun: when each light begins there. */
  function bySun(hour, sun, season) {
    if (!sun || sun.length !== 5) return hour;
    const table = SUN[season] || SUN.spring,
      h = hour < sun[0] ? hour + 24 : hour;
    let k = 4;
    while (k > 0 && h < sun[k]) k--;
    const end = function (a) {
      return k < 4 ? a[k + 1] : a[0] + 24;
    };
    return (table[k] + (Math.max(0, h - sun[k]) / (end(sun) - sun[k])) * (end(table) - table[k])) % 24;
  }
  /* The turn to gold passes through in-between lights, never a daytime one after dark: [light, ticks].
   * 7 (the lamps coming up) and 8 (nearly gold) exist only for this; lightFor never returns them. */
  const TURN = {
    5: [[8, 3]],
    6: [[7, 2], [8, 2]],
  };
  /** The light t ticks into the turn from light `from`; 2 once it is over. */
  function turnToGold(from, t) {
    if (from === 2) return 2;
    const S = TURN[from] || [[1, 3]];
    let k = t;
    if (k < 0) return from;
    for (let i = 0; i < S.length; i++) {
      if (k < S[i][1]) return S[i][0];
      k -= S[i][1];
    }
    return 2;
  }
  const ramp = function (rows) {
    const m = {};
    rows.forEach(function (q) {
      const a = q[0].split(' '),
        b = q[1].split(' ');
      a.forEach(function (k, i) {
        m[C[k]] = C[b[i]];
      });
    });
    return m;
  };
  const THINGS = {
    5: [
      // evening: the lamp is lit, but daylight has not all gone, so nothing drops more than one step
      ramp([['wood3 wood2', 'wood3 wood2']]),
      ramp([
        ['paper lav1', 'glass4 plum'], ['glass4 glass3', 'glass3 glass2'], ['leaf5', 'leaf4'],
        ['terra4 terra3', 'terra3 terra3'], ['wood3', 'wood2'], ['cream gold', 'gold gold'],
      ]),
      ramp([
        ['paper lav1', 'glass4 plum'], ['glass4 glass3', 'glass3 glass2'],
        ['leaf5 leaf4 leaf3 leaf2 leaf1', 'leaf4 leaf3 leaf2 leaf1 leaf1'],
        ['terra4 terra3 terra2 terra1', 'terra3 terra2 terra1 dark'], ['wood3 wood2', 'wood2 wood1'],
        ['cream gold butter ochre', 'gold wood3 ochre terra2'], ['rose4 rose3 rose2 rose1', 'rose3 rose2 rose1 plum'],
      ]),
    ],
    6: [
      ramp([['wood3 wood2', 'wood3 wood2']]),
      ramp([
        ['paper', 'glass4'], ['glass4 glass3 glass2 glass1', 'glass3 glass2 glass1 lav1'],
        ['leaf5 leaf4 leaf3 leaf2 leaf1', 'leaf4 leaf3 leaf2 leaf1 leaf1'],
        ['terra4 terra3 terra2 terra1', 'terra3 terra2 terra1 dark'], ['wood3 wood2 wood1', 'wood2 wood1 dark'],
        ['cream gold butter ochre', 'gold wood3 ochre terra2'], ['rose4 rose3 rose2 rose1', 'rose3 rose2 rose1 plum'],
      ]),
      ramp([
        ['paper', 'lav3'], ['lav3 lav2 lav1', 'lav2 lav2 lav1'], ['glass4 glass3 glass2 glass1', 'lav3 lav3 lav2 lav1'],
        ['leaf5 leaf4 leaf3 leaf2 leaf1', 'leaf3 leaf3 leaf2 leaf1 leaf1'],
        ['terra4 terra3 terra2 terra1', 'terra2 terra1 terra1 dark'], ['wood3 wood2 wood1', 'wood1 wood1 dark'],
        ['cream gold butter ochre', 'wood3 wood3 ochre terra1'], ['rose4 rose3 rose2 rose1', 'rose3 rose2 rose1 plum'],
      ]),
    ],
  };
  THINGS[7] = [THINGS[6][0], THINGS[5][1], THINGS[5][2]];
  THINGS[8] = [THINGS[6][0], THINGS[6][0], THINGS[5][1]];
  const asMap = function (m) {
    const o = new Map();
    Object.keys(m).forEach(function (k) {
      o.set(PX.u32(k), PX.u32(m[k]));
    });
    return o;
  };

  Object.assign(window.GH, {
    GOLDEN,
    ROSY,
    MIDLIGHT,
    RAIN,
    flakes,
    garden,
    shaft,
    RAINING,
    cloud,
    lightFor,
    bySun,
    turnToGold,
    THINGS,
    asMap,
    SEASONS: Object.keys(SEASONS),
  });
})();
