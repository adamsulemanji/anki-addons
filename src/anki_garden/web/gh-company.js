/* Anki Flower Garden — company on the windowsill: a snail that walks along as the deck gets done, a small moment at each quarter of
 * the way, and plants that answer when they are touched.
 *
 * Load after gh-planted.js and gh-life.js, before gh-sill.js, which draws the shelf and asks here. Everything is a function of the tick
 * and of these fields of the state; garden.js keeps them. x is counted from the middle of the shelf.
 *   far    0..1, how much of the deck (or of the day) is done; none: no snail
 *   walk   { from, to, since }    the snail is on its way from one `far` to another
 *   treat  { n: 1 | 2 | 3, since }    a quarter, half, or three quarters were reached
 *   near   { x, since }           where the pointer is, and since when it has been still
 *   pokes  [{ i, n, since }]      pots that were clicked; i: SNAIL for the snail. n: the how manieth click
 *
 * Nothing here is gold or cream, and nothing needs an answer. With `still` the snail stands where it is, and that is all.
 */
(function () {
  'use strict';
  const GH = window.GH,
    PX = window.PX,
    C = GH.C,
    A = GH.life.SPR;
  const M = 168,
    BASE = 40, // as in gh-sill.js
    SNAIL = -7;
  const ease = function (p) {
    return p * p * (3 - 2 * p);
  };

  /* ================= the snail =================
   * Three ticks for a pixel, but never more than six seconds on the way. */
  const START = -154,
    END = 127,
    SLOW = 3,
    MOST = 72,
    TUCKED = 30;
  const xAt = function (far) {
    return Math.round(START + (END - START) * Math.max(0, Math.min(1, far)));
  };
  /** How far the snail is at this tick, as `far` counts. */
  function farAt(f, st) {
    const w = st.still ? null : st.walk;
    if (!w) return st.far;
    const long = Math.max(1, Math.min(MOST, Math.abs(xAt(w.to) - xAt(w.from)) * SLOW)),
      p = Math.max(0, Math.min(1, (f - w.since) / long));
    return w.from + (w.to - w.from) * p;
  }
  const hasSnail = function (st) {
    return typeof st.far === 'number';
  };
  const poked = function (f, st, i, long) {
    // ticks since the last click on it, or -1
    let u = -1;
    if (!st.still)
      (st.pokes || []).forEach(function (p) {
        const t = f - p.since;
        if (p.i === i && t >= 0 && t < long) u = u < 0 ? t : Math.min(u, t);
      });
    return u;
  };
  function snail(g, f, st) {
    if (!hasSnail(st)) return;
    const x = xAt(farAt(f, st)),
      goes = xAt(farAt(f + 8, st)) !== x || xAt(farAt(f - 1, st)) !== x,
      hides = poked(f, st, SNAIL, TUCKED) >= 0;
    g.spr(A.SNAIL[hides ? 0 : goes && (f >> 2) & 1 ? 2 : 1], x, BASE + 3, { anchor: 'bc' });
  }

  /* ================= plants that lean =================
   * The rows of a plant are moved sideways, the top ones most: whole pixels, as everywhere. */
  const bent = new WeakMap();
  function lean(sp, k) {
    if (!k) return sp;
    if (!bent.has(sp)) bent.set(sp, {});
    const had = bent.get(sp);
    if (had[k]) return had[k];
    const w = sp.w + 4,
      data = new Uint32Array(w * sp.h);
    for (let y = 0; y < sp.h; y++) {
      const up = 1 - y / sp.h,
        by = up > 0.55 ? k : up > 0.25 ? Math.trunc(k / 2) : 0;
      for (let x = 0; x < sp.w; x++) data[y * w + x + 2 + by] = sp.data[y * sp.w + x];
    }
    return (had[k] = { w: w, h: sp.h, data: data });
  }
  const WOBBLE = [1, 2, 2, 1, -1, -2, -2, -1, 1, 1, 1, 0, -1, -1, 0],
    GUST = [1, 1, 2, 2, 2, 1, 1],
    REST = 36; // a pointer that lies still is no longer interesting
  /** How many pixels the top of this plant is to one side: -2 to 2. */
  function leans(q, f, st) {
    if (st.still || q.sp === 'bare') return 0;
    const u = poked(f, st, q.i, WOBBLE.length);
    if (u >= 0) return WOBBLE[u];
    const t = treatAt(f, st);
    if (t && t.kind === 'breeze') {
      const k = Math.floor((-M - 20 + t.u * 9 - q.x) / 9);
      if (k >= 0 && k < GUST.length) return GUST[k];
    }
    if (!st.near || f - st.near.since >= REST) return 0;
    const d = st.near.x - q.x,
      a = Math.abs(d);
    return a < 5 || a > 42 ? 0 : Math.sign(d) * (a < 20 ? 2 : 1);
  }

  /* ================= touched =================
   * Two petals come down, and every fourth time a butterfly was sitting there. */
  const POKE = 30;
  const NOT_PETALS = new Set(
      Object.keys(C)
        .filter(function (k) {
          return /^(leaf|dark|ink|wood|terra|glass|soil|paper|cream|gold)/.test(k);
        })
        .map(function (k) {
          return PX.u32(C[k]);
        }),
    ),
    tints = new WeakMap();
  /** The colour there is most of in the flowers of a plant, or a leaf's: that one shows on a white page too. */
  function tint(sp) {
    if (tints.has(sp)) return tints.get(sp);
    const n = new Map();
    let best = PX.u32(C.leaf4);
    sp.data.forEach(function (c) {
      if (!c || NOT_PETALS.has(c)) return;
      n.set(c, (n.get(c) || 0) + 1);
      if (n.get(c) > (n.get(best) || 0)) best = c;
    });
    tints.set(sp, best);
    return best;
  }
  const plot = function (g, x, y, c) {
    x += g.ox;
    y += g.oy;
    if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.d[y * g.w + x] = c;
  };
  const FALLS = [[[0, 0], [1, 0], [2, 1]], [[1, 0], [0, 1], [1, 1]], [[1, 0], [1, 1], [0, 2]], [[0, 0], [0, 1], [1, 1]]];
  function loose(g, c, x, y, turn) {
    FALLS[turn & 3].forEach(function (p) {
      plot(g, x + p[0], y + p[1], c);
    });
  }
  /** set: the drawings of this plant; foot: the row it stands on. */
  function touched(g, q, set, foot, f, st, dark) {
    if (st.still || q.sp === 'bare') return;
    (st.pokes || []).forEach(function (p) {
      const u = f - p.since;
      if (p.i !== q.i || u < 0 || u >= POKE) return;
      const top = foot - set.rest.h,
        c = tint(set.rest);
      [[-10, 2], [11, 5], [-13, 10]].forEach(function (s, k) {
        const y = top + 3 + Math.floor((u - s[1]) * 1.2);
        if (u >= s[1] && y < BASE - 1) loose(g, c, q.x + s[0] + Math.round(2 * Math.sin(u / 3 + k * 2)), y, u >> 2);
      });
      if (p.n % 4 || dark || st.season === 'winter') return;
      const t = u / POKE,
        way = q.x > 0 ? -1 : 1;
      g.spr(A.BF[[0, 1, 2, 1][(u >> 1) & 3]], Math.round(q.x + way * (6 + 80 * t)), Math.round(14 + 3 * Math.sin(u * 0.5) - (t > 0.7 ? (t - 0.7) * 60 : 0)), {
        anchor: 'bc',
        flipX: way > 0,
      });
    });
  }

  /* ================= a small moment at each quarter ================= */
  const LONG = 54;
  const DAY = [null, 'bee', 'robin', 'breeze'],
    COLD = [null, 'robin', 'breeze', 'robin'],
    NIGHT = [null, 'fireflies', 'moth', 'breeze'];
  function treatAt(f, st) {
    const t = st.still ? null : st.treat,
      u = t ? f - t.since : -1;
    if (u < 0 || u >= LONG) return null;
    const light = GH.lightFor(st.hour, st.watered >= 1, st.season);
    return { u: u, kind: (light === 5 || light === 6 ? NIGHT : st.season === 'winter' ? COLD : DAY)[t.n] };
  }
  const INK = { D: C.dark, b: C.wood2, B: C.wood1, r: C.poppy, t: C.terra2, w: C.terra4, y: C.ochre };
  const bird = function (art) {
    return GH.spr(art, INK);
  };
  const ROBIN = {
    sit: bird([
      '......bbb..', '.....bbbDb.', '.....bbrrry', '....bbrrrr.', '..bbbbrrrr.', '.bBBBbwrr..', 'BBBBbbwww..', 'B....www...', '......D.D..',
    ]),
    look: bird([
      '.....bbb...', '....bDbbb..', '...yrrrbb..', '....rrrrb..', '..bbrrrrb..', '.bBBbrrrw..', 'BBBBbbwww..', 'B....www...', '......D.D..',
    ]),
    up: bird(['..BB.......', '..BBB..bbb.', '...BBBbbDb.', 'BBbbbbbrrry', '.Bbbbwrrr..', '....wwww...']),
    down: bird(['.......bbb.', 'B.....bbDb.', 'BBbbbbbrrry', '.bBBBbrrr..', '..BBBwww...', '...BB......']),
  };
  /** The highest flower and its top: [x, y], or null. */
  function highest(L) {
    let best = null;
    L.forEach(function (q) {
      if (q.st < 2 || q.sp === 'bare') return;
      const y = BASE - GH.POTSM[q.pot].wet.h + 3 - (GH.SET[q.sp] || GH.SET.sdaisy)[q.st].rest.h;
      if (!best || y + Math.abs(q.x) / 20 < best[1] + Math.abs(best[0]) / 20) best = [q.x, y];
    });
    return best;
  }
  const between = function (a, b, p) {
    return [Math.round(a[0] + (b[0] - a[0]) * p), Math.round(a[1] + (b[1] - a[1]) * p)];
  };
  const PLAY = {
    bee: function (g, u, L) {
      const top = highest(L) || [0, 24],
        seat = [top[0], Math.max(9, top[1] + 2)],
        from = [-M - 6, 12],
        to = [M + 6, 8],
        sits = u >= 20 && u < 34,
        at = u < 20 ? between(from, seat, ease(u / 20)) : sits ? seat : between(seat, to, ease((u - 34) / 20));
      g.spr(sits ? A.BEE.sit : u & 1 ? A.BEE.down : A.BEE.up, at[0], at[1] + (sits ? 0 : [0, -1, -2, -1][u & 3]), { anchor: 'bc' });
    },
    robin: function (g, u, L, can) {
      const seat = [can.x + 5, can.y - 13], // on the can, where nothing is behind it. Should that go out, the robin goes along
        off = [M + 10, 4];
      if (u < 8 || u >= 46) {
        const p = u < 8 ? 1 - u / 8 : (u - 45) / 9,
          at = between(seat, off, p);
        g.spr(u & 1 ? ROBIN.down : ROBIN.up, at[0], at[1] - 2, { anchor: 'bc', flipX: u < 8 });
        return;
      }
      const hop = u === 26 || u === 27 ? 2 : 0;
      g.spr(u > 16 && u < 26 ? ROBIN.look : ROBIN.sit, seat[0], seat[1] - hop, { anchor: 'bc', flipX: true });
    },
    breeze: function (g, u, L) {
      for (let k = 0; k < 9; k++) {
        const t = u - k * 2;
        if (t < 0 || !L.length) continue;
        const q = L[(k * 5) % L.length],
          c = tint((GH.SET[q.sp] || GH.SET.sdaisy)[q.st].rest);
        loose(g, c, -M + 4 + t * 9, 4 + ((k * 7) % 27) + Math.round(3 * Math.sin(t / 4 + k)) + (t >> 2), t >> 1);
      }
    },
    fireflies: function (g, u) {
      const fade = u < 6 || u > 46;
      for (let k = 0; k < 7; k++) {
        const x = -126 + k * 42 + Math.round(6 * Math.sin(u / 9 + k * 2)),
          y = 26 - (u >> 2) + ((k * 7) % 11) + Math.round(2 * Math.sin(u / 5 + k));
        if ((u + k * 9) % 24 > 17) continue;
        if (!fade)
          [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
            g.px(x + d[0], y + d[1], C.ochre);
          });
        g.px(x, y, C.butter);
      }
    },
    moth: function (g, u) {
      const top = [134, 12], // above the can, where nothing is behind it
        r = 16 + (u < 12 ? (12 - u) * 12 : u > 42 ? (u - 42) * 12 : 0),
        x = top[0] + Math.round(r * Math.cos(u / 6)),
        y = Math.max(3, Math.round(top[1] + 2 + 6 * Math.sin(u / 4)));
      (u & 2
        ? [[0, 0], [0, 1], [-1, 0], [1, 0], [-2, -1], [2, -1], [-1, -1], [1, -1]]
        : [[0, 0], [0, 1], [-1, 0], [1, 0], [-2, 0], [2, 0], [-2, 1], [2, 1]]
      ).forEach(function (p, k) {
        g.px(x + p[0], y + p[1], k < 2 ? C.wood1 : k < 4 ? C.wood3 : C.lav1);
      });
    },
  };
  const LIT = ['fireflies', 'moth'];
  /** can: where the can is. after: false before the picture is darkened for the night, true when it has been. */
  function treat(g, f, st, L, can, after) {
    const t = treatAt(f, st);
    if (t && LIT.indexOf(t.kind) >= 0 === after) PLAY[t.kind](g, t.u, L, can);
  }

  /* ================= for garden.js ================= */
  /** What is under a point: the place of a pot, SNAIL, or -1. */
  function hit(L, f, st, x, y) {
    if (hasSnail(st) && y > BASE - 7 && Math.abs(x - xAt(farAt(f, st))) < 8) return SNAIL;
    let best = -1,
      near = 13;
    L.forEach(function (q) {
      if (Math.abs(q.x - x) < near) {
        near = Math.abs(q.x - x);
        best = q.i;
      }
    });
    return best;
  }
  /** Does the picture of the next tick differ because of anything here? */
  function busy(f, st) {
    if (st.still) return false;
    const on = function (since, long) {
      const u = f - since;
      return u >= -1 && u <= long;
    };
    return (
      !!(st.treat && on(st.treat.since, LONG)) ||
      !!(st.walk && on(st.walk.since - 8, MOST + 16)) ||
      !!(st.near && f + 1 - st.near.since === REST) ||
      (st.pokes || []).some(function (p) {
        return on(p.since, POKE);
      })
    );
  }

  GH.company = {
    SNAIL: SNAIL, LONG: LONG, POKE: POKE, TUCKED: TUCKED, snail: snail, farAt: farAt, lean: lean, leans: leans, touched: touched,
    treat: treat, treatAt: treatAt, hit: hit, busy: busy,
  };
})();
