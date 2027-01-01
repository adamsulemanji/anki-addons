/* Anki Flower Garden — what grows in the glasshouse: which plant is in which place and from which week (SLOTS), how each is
 * drawn in its pot, the climber on the corner, the props of day one, and the petals and sparks around them.
 *
 * GH.planted is for gh-can.js and gh-strip.js.
 */
(function () {
  'use strict';
  const GH = window.GH,
    C = GH.C,
    SET = GH.SET,
    S = GH.S,
    POTSM = GH.POTSM,
    CONT = GH.CONT;
  const { FLOOR, IDLE, IRON, P, SILL, SWAY, inArch } = GH.house;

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
      g.vline(x, q.base, 6, IRON.shade);
      g.vline(x + 1, q.base, 6, IRON.lit);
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
      g.hline(q.x - 25, q.base, 50, IRON.shade);
      g.vline(q.x + 24, q.base - 8, 8, IRON.shade);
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

  GH.planted = {
    mini, SHELF, SLOTS, CAN, setOf, plan, wetCount, props, shiver, vine, swing, grewAt, sparks, petal, frameOf, stand, heads,
  };
})();
