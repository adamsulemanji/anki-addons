/* Anki Flower Garden — the glasshouse itself: its glass, iron, bricks and doors, the paint, and the ground it stands on.
 *
 * GH.house is for the other files of the strip. Everything is measured from the middle of the door.
 */
(function () {
  'use strict';
  const GH = window.GH,
    C = GH.C,
    S = GH.S;

  const W = 264,
    H = 88,
    M = 132,
    EVENT = 48,
    HOVER = 6;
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
  const IRON = { lit: C.leaf3, shade: C.leaf2 };
  let painted = (GH.painted = 'green');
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
    IRON.lit = PAINTS[name][0];
    IRON.shade = PAINTS[name][1];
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
      b.hline(x0 - (s < 0 ? 2 : 0), SILL + 1, w + 2, IRON.shade);
      // corner post, eave gutter, hip, ridge
      const X = s < 0 ? -OUT : OUT - 2;
      b.vline(X, EAVE + 2, SILL - EAVE - 2, s < 0 ? IRON.lit : P);
      b.vline(X + 1, EAVE + 2, SILL - EAVE - 2, s < 0 ? P : IRON.shade);
      const ex = s < 0 ? -EX - 1 : HX - 2;
      b.hline(ex, EAVE, EX - HX + 3, IRON.lit);
      b.hline(ex, EAVE + 1, EX - HX + 3, IRON.shade);
      for (let y = RIDGE; y < EAVE; y++) {
        const k = hip(y);
        if (s < 0) {
          b.px(-k, y, IRON.lit);
          b.px(-k + 1, y, IRON.shade);
          b.px(-k + 2, y, P);
        } else {
          b.px(k - 1, y, IRON.shade);
          b.px(k - 2, y, IRON.lit);
          b.px(k - 3, y, P);
        }
      }
      const rx = s < 0 ? -RX - 1 : 40,
        rw = RX - 39;
      b.hline(rx, RIDGE - 1, rw, IRON.lit);
      b.hline(rx, RIDGE, rw, IRON.shade);
      b.hline(rx + (s < 0 ? 2 : 0), RIDGE + 1, rw - 2, P);
      for (let x = 46; x < RX - 4; x += 4) {
        const q = s < 0 ? -x - 1 : x;
        b.px(q, RIDGE - 2, IRON.shade);
        b.px(q, RIDGE - 3, IRON.lit);
      } // cresting
      const f = s < 0 ? -RX : RX - 1;
      b.vline(f, RIDGE - 6, 5, IRON.shade);
      b.px(f, RIDGE - 7, C.butter);
      b.hline(f - 1, RIDGE - 4, 3, IRON.lit);
    });
  }
  function archFrame(b) {
    for (let y = 0; y < FLOOR; y++)
      for (let dx = -HX; dx < HX; dx++) {
        if (!inArch(dx, y, 0)) continue;
        const r = !inArch(dx, y, 1) ? 0 : !inArch(dx, y, 2) ? 1 : !inArch(dx, y, 3) ? 2 : !inArch(dx, y, 4) ? 3 : 4;
        if (r < 4) b.px(dx, y, [dx < 0 ? IRON.lit : IRON.shade, dx < 0 ? IRON.shade : IRON.lit, P, SH][r]);
      }
  }
  function doorFrame(b) {
    // jambs and transom; the fanlight sits above
    [-21, 19].forEach(function (x) {
      b.vline(x, 25, FLOOR - 25, P);
      b.vline(x + 1, 25, FLOOR - 25, IRON.shade);
    });
    b.hline(-42, 24, 84, P);
    b.hline(-43, 25, 86, IRON.shade);
    [-1, 1].forEach(function (s) {
      // low panels either side of the door
      const x = s < 0 ? -44 : 21;
      b.hline(x, 71, 23, P);
      b.rect(x, 72, 23, 9, IRON.lit);
      b.hline(x, 72, 23, IRON.shade);
      b.rect(x + 3, 74, 17, 5, IRON.shade);
      b.rect(x + 4, 75, 16, 4, IRON.lit);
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
          if (edge || rail) b.px(x, y, edge && k ? IRON.shade : P);
          else b.px(x, y, panel ? IRON.lit : tint(y < 40 ? C.glass4 : C.glass3));
        }
      }
      b.px(hinge + s * (n - 2), 55, C.butter);
    });
  }
  function front(b) {
    archFrame(b);
    // ridge finial: a brass ball on an iron stem
    b.rect(-2, 5, 4, 2, IRON.shade);
    b.hline(-4, 6, 8, IRON.shade);
    b.rect(-1, 1, 2, 5, IRON.shade);
    b.vline(-1, 1, 5, IRON.lit);
    b.rect(-1, 0, 2, 2, C.butter);
    b.px(0, 1, C.ochre);
    b.hline(-3, 3, 6, IRON.shade);
    b.px(-3, 2, IRON.lit);
    b.px(2, 2, IRON.shade);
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
    b.hline(x - 3, y, 5, IRON.shade);
    b.px(x + 1, y + 1, IRON.shade);
    b.hline(x, y + 2, 3, IRON.shade);
    b.rect(x - 1, y + 3, 5, 5, IRON.shade);
    b.rect(x, y + 3, 3, 4, on ? C.butter : C.glass3);
    b.vline(x, y + 3, 4, on ? P : C.glass4);
    if (on) b.px(x + 1, y + 5, P);
    b.hline(x, y + 8, 3, IRON.shade);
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

  GH.house = {
    W, H, M, EVENT, HOVER, MAPS, IDLE, SWAY, HX, FLOOR, RIDGE, RX, EAVE, OUT, SILL, P, PAINTS, IRON, inArch, inWing, cache,
    baked, paintHouse, roomBack, shell, doorFrame, doors, front, step, lantern, PETAL, TUFTS, tuft, ground, snowed, snow,
  };
  GH.PAINTS = PAINTS;
  GH.paintHouse = paintHouse;
})();
