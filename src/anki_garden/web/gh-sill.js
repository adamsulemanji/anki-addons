/* Anki Flower Garden — the windowsill: a low shelf of pots under the cards, while somebody studies.
 *
 * Load after gh-strip.js, whose can and water it borrows, and gh-company.js. The pots, plants and colours are the garden's own.
 *
 * GH.sill = { w, h, draw(g, f, state), busy(f, state), wet(week, watered), plan(week), EVENT, HOVER }, used like GH.strip.
 *   state: week, watered, hour, event, still, season (for the hours of its light), thirst. There is no weather. far, walk, treat,
 *   near and pokes are for the company it has: gh-company.js.
 *
 * The iron is in the colour of the house, the pots stand together in the middle when some places are empty, and one decoration of the
 * garden keeps the can company. Behind them is a little of the light outside. When all is done (state.finish: { since }) every plant
 * perks up once and a butterfly calls; then it is quiet again.
 *
 * It stands next to something that is being read, so it moves very little: each pot sways for a second or so about twice a
 * minute, one after another; a plant that has grown perks up in a few sparks; and the can comes out when an answer has earned another
 * pot its water. With `still` nothing moves at all.
 */
(function () {
  'use strict';
  const GH = window.GH,
    C = GH.C,
    S = GH.S,
    COMPANY = GH.company;
  const W = 336,
    H = 50,
    M = 168,
    EVENT = 48,
    BASE = 40;

  /* ================= what is planted, where and when =================
   * [x, species, week, pot, most grown it gets here, week it flourishes]. Every pot that stands in the glasshouse has its place
   * here, in the same order from left to right; gh-plants.js says which one each is, and keeps flower, pot and weeks the same.
   * Only small plants: the tallest leaves room for the can, and the shelf stays under the card. */
  const SLOTS = [];
  for (let k = 0; k < 12; k++) SLOTS.push([-150 + 24 * k, 'sdaisy', k, 'clay', 3, undefined]);
  const HOME = 142; // where the can stands, right of the last pot
  const plans = {},
    trips = {};
  GH.CACHES.push(plans, trips);
  /* What is too wide for the shelf, or is not for indoors, stays in the yard. */
  const INDOORS = [
      'gnome',
      'cat',
      'seasonal',
      'lantern',
      'mailbox',
      'fairyhouse',
      'birdbath',
      'windmill',
      'beehive',
      'barrow',
      'scarecrow',
    ],
    KEPT = 113;
  const friend = function () {
    const d = GH.decor || {};
    for (let k = 0; k < INDOORS.length; k++)
      if (
        Object.keys(d).some(function (n) {
          return d[n] === INDOORS[k];
        })
      )
        return INDOORS[k];
    return null;
  };
  /** Where the pots stand: together, in the middle if there is room, and left of the decoration and the can. It does not depend on the week, so a pot
   *  never moves while somebody studies. gh-plants.js calls it after each choice of flowers. */
  function settle() {
    const used = SLOTS.filter(function (s) {
        return s[2] < 99;
      }),
      n = used.length,
      last = friend() ? KEPT - 25 : 114,
      gap = n > 11 && last < 114 ? 22 : 24,
      span = gap * (n - 1),
      mid = Math.min(0, last - span / 2);
    used.forEach(function (s, k) {
      s[0] = Math.round(mid - span / 2 + k * gap);
    });
  }
  const stageIn = function (s, week) {
    return s[6] ? GH.youngAt(week, s[6], s[4]) : GH.stageAt(week, s[2], s[4], s[5]);
  };
  function plan(week) {
    if (plans[week]) return plans[week];
    const L = SLOTS.map(function (s, i) {
      return {
        i: i,
        x: s[0],
        sp: s[1],
        from: s[2],
        pot: s[3],
        st: stageIn(s, week),
        was: function (before) {
          return s[2] > before ? null : stageIn(s, before);
        },
      };
    }).filter(function (q) {
      return q.from <= week;
    });
    L.slice()
      .sort(function (a, b) {
        return b.x - a.x;
      })
      .forEach(function (q, k) {
        q.ord = k;
      }); // the can starts at its own end
    return (plans[week] = L);
  }
  const wetCount = function (w, n) {
    return n < 1 ? 0 : w >= 1 ? n : w <= 0 ? 0 : Math.min(n - 1, Math.max(1, Math.round(w * n)));
  };

  /* ================= the shelf ================= */
  // a board with a lip, on two iron brackets and an iron rail in the green of the glasshouse
  const IRON = ['aaaaaaaaa', 'bc.....cb', '.bc...cb.', '..bbbbb..'],
    scrolls = {};
  function shelf(g, gold) {
    const name = GH.painted || 'green',
      ink = name === 'green' ? [C.leaf3, C.leaf2] : GH.PAINTS[name],
      scroll = scrolls[name] || (scrolls[name] = GH.spr(IRON, { a: ink[1], b: ink[1], c: ink[0] }));
    const c = gold ? [C.cream, C.gold, C.wood3, C.wood2] : [C.terra4, C.wood3, C.wood2, C.wood1],
      a = -M + 3,
      w = W - 6;
    g.hline(a + 1, BASE + 1, w - 2, c[0]);
    g.rect(a, BASE + 2, w, 2, c[1]);
    g.hline(a + 1, BASE + 4, w - 2, c[3]);
    [[-151, 9], [-118, 14], [-71, 7], [-30, 12], [15, 8], [58, 13], [99, 9], [136, 11]].forEach(function (p, k) {
      g.hline(p[0], BASE + 2 + (k & 1), p[1], c[2]);
    }); // the grain
    [-84, 0, 84].forEach(function (x) {
      g.vline(x, BASE + 2, 2, c[2]);
    }); // four boards
    g.hline(a + 5, BASE + 5, w - 10, ink[0]);
    [-126, -42, 42, 126].forEach(function (x) {
      g.spr(scroll, x - 4, BASE + 6);
    });
    [a - 1, a + w - 2].forEach(function (x) {
      g.rect(x, BASE + 1, 3, 4, ink[1]);
      g.vline(x + 1, BASE, 4, ink[0]);
    }); // an iron cap on each end
  }

  /* ================= the can: out, a pour or two, home =================
   * Two stops at most, the first and the last of the pots that were earned. The others get theirs on the way between. */
  const REST = { x: HOME, y: BASE, pose: 0, flip: false };
  function trip(L, a, b, key) {
    if (trips[key]) return trips[key];
    const got = L.filter(function (q) {
      return q.ord >= a && q.ord < b;
    }).sort(function (p, q) {
      return p.ord - q.ord;
    });
    const stops = got.length > 1 ? [got[0], got[got.length - 1]] : got,
      T = [],
      hit = [],
      wet = {};
    let x = HOME,
      y = BASE;
    const at = function (o) {
      T.push(Object.assign({ x: x, y: y, pose: 0, flip: false }, o));
    };
    const walk = function (X, Y, n) {
      const x0 = x,
        y0 = y;
      for (let k = 1; k <= n; k++) {
        x = Math.round(x0 + ((X - x0) * k) / n);
        y = Math.round(y0 + ((Y - y0) * k) / n) - (k < n ? 1 : 0);
        at();
      }
    };
    // what the pours leave of the time is shared out by distance
    const xs = [HOME].concat(
        stops.map(function (q) {
          return q.x + 14;
        }),
        [HOME],
      ),
      far = xs.slice(1).map(function (v, k) {
        return 20 + Math.abs(v - xs[k]);
      });
    const room = EVENT - 7 - 8 * stops.length,
      sum = far.reduce(function (n, d) {
        return n + d;
      }, 0),
      legs = far.map(function (d) {
        return Math.max(3, Math.min(14, Math.floor((room * d) / sum)));
      });
    at();
    at();
    y -= 2;
    at();
    stops.forEach(function (q, k) {
      walk(q.x + 14, BASE - 16, legs[k]);
      at({ pose: 1 });
      const t0 = T.length;
      hit.push([q.ord, t0 + 3]);
      for (let i = 0; i < 6; i++) at({ pose: 2, pour: i < 5 ? 1 : 2, sx: q.x, sy: BASE - 10, t0: t0 });
      at({ pose: 1 });
    });
    if (stops.length) walk(HOME, BASE, legs[stops.length]);
    got.forEach(function (q) {
      const p = hit[0],
        r = hit[hit.length - 1];
      wet[q.i] = r[0] === p[0] ? p[1] : p[1] + Math.round(((r[1] - p[1]) * (q.ord - p[0])) / (r[0] - p[0]));
    });
    return (trips[key] = { T: T, wet: wet, gold: Math.min(T.length, EVENT - 3) });
  }

  /* ================= what is true at this tick ================= */
  const PERK = [
      ['slack', 2],
      ['dip', 3],
      ['half', 2],
      ['up', 4],
    ],
    PLEN = 11,
    SWAY = 360;
  function resolve(f, st) {
    const L = plan(st.week),
      n = L.length,
      ev = st.still ? null : st.event,
      t = ev ? f - ev.since : -1;
    if (!ev || t >= EVENT || t < 0) {
      const w = ev && t >= EVENT ? ev.to : ev ? ev.from : st.watered,
        b = wetCount(w, n);
      return {
        L: L,
        on: false,
        can: null,
        watered: w,
        since: function (q) {
          return q.ord < b ? 999 : -1;
        },
      };
    }
    const a = wetCount(ev.from, n),
      b = wetCount(ev.to, n),
      T = trip(L, a, b, [st.week, a, b].join());
    return {
      L: L,
      on: true,
      t: t,
      can: T.T[Math.min(t, T.T.length - 1)],
      watered: t < T.gold ? ev.from : ev.to,
      since: function (q) {
        return q.ord < a ? 999 : q.ord >= b || t < T.wet[q.i] ? -1 : t - T.wet[q.i];
      },
    };
  }
  const late = {};
  [5, 6].forEach(function (l) {
    late[l] = GH.asMap(GH.THINGS[l][1]);
  });

  /* ================= the light outside =================
   * A glow behind the pots that thins out upwards and to the sides: [near the shelf, above it], by the light, for a pale page and a dark one. */
  const GLOW = {
    light: {
      0: ['glass4', 'glass4'],
      1: ['cream', 'terra4'],
      2: ['cream', 'cream'],
      4: ['rose4', 'cream'],
      5: ['rose4', 'lav3'],
      6: ['lav3', 'lav3'],
    },
    dark: {
      0: ['leaf1', 'leaf1'],
      1: ['wood1', 'plum'],
      2: ['wood1', 'wood1'],
      4: ['plum', 'leaf1'],
      5: ['plum', 'plum'],
      6: ['dark', 'dark'],
    },
  };
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5],
    HIGH = 30;
  function glow(g, light, theme) {
    const c = (GLOW[theme === 'dark' ? 'dark' : 'light'][light] || GLOW.light[0]).map(function (k) {
      return PX.u32(C[k]);
    });
    for (let y = BASE - HIGH; y <= BASE; y++)
      for (let x = 8; x < W - 8; x++) {
        const i = y * g.w + x;
        if (y < 0 || g.d[i]) continue;
        const up = (BASE - y) / HIGH,
          side = Math.min(1, Math.min(x - 8, W - 9 - x) / 46),
          much = side * (1 - up * up) * 1.15,
          at = (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
        if (much > at) g.d[i] = c[up + (at - 0.5) * 0.5 > 0.5 ? 1 : 0];
      }
  }

  /* ================= all done =================
   * Ticks since the finish, or -1. The plants perk up one after another from the middle, and the butterfly rests on one of the tallest. */
  const FINISH = 76;
  const doneAt = function (f, st) {
    const u = st.finish && !st.still ? f - st.finish.since : -1;
    return u >= 0 && u < FINISH ? u : -1;
  };
  const perkAt = function (q, u) {
    const v = u < 0 || q.sp === 'bare' ? -1 : u - 4 - Math.round(Math.abs(q.x) / 12);
    return v >= 0 && v < 18 ? v : -1;
  };
  function visitor(g, L, u) {
    if (u < 8 || !GH.life) return;
    const A = GH.life.SPR,
      top = function (q) {
        const set = (GH.SET[q.sp] || GH.SET.sdaisy)[q.st];
        return BASE - GH.POTSM[q.pot].wet.h + 3 - set.rest.h;
      };
    const on = L.filter(function (q) {
      return q.st > 1 && q.sp !== 'bare';
    }).sort(function (a, b) {
      return top(a) + Math.abs(a.x) / 12 - top(b) - Math.abs(b.x) / 12;
    })[0];
    if (!on) return;
    const X = on.x,
      Y = Math.max(8, top(on) + 3),
      ease = function (p) {
        return p * p * (3 - 2 * p);
      },
      flap = [0, 1, 2, 1][(u >> 1) & 3];
    if (u < 30) {
      const p = ease((u - 8) / 22);
      g.spr(A.BF[flap], Math.round(M - 8 + (X - M + 8) * p), Math.round(6 + (Y - 6) * p - Math.sin(u * 0.7) * 2 * (1 - p)), {
        anchor: 'bc',
        flip: true,
      });
    } else if (u < 54) g.spr(A.BFSIT[[0, 1, 2, 1][((u - 30) >> 2) & 3]], X, Y, { anchor: 'bc', flip: true });
    else {
      const p = (u - 54) / 22;
      g.spr(A.BF[flap], Math.round(X + (-M + 4 - X) * ease(p)), Math.round(Y + (4 - Y) * p + Math.sin(u * 0.7) * 2), {
        anchor: 'bc',
        flip: true,
      });
    }
  }

  function draw(g, f, st) {
    const now = resolve(f, st),
      done = doneAt(f, st),
      light = GH.lightFor(st.hour, now.watered >= 1, st.season),
      left = GH.thirstLeft(st.thirst, now.watered);
    g.push(g.w >> 1, 0);
    shelf(g, light === 2);
    const next = SLOTS.find(function (s) {
      return s[2] > st.week && s[2] <= 16;
    }); // a packet of seeds waits where the next pot will stand
    if (next) g.spr(S.packet, next[0], BASE, { anchor: 'bc' });
    const pal = friend(),
      art = pal && GH.itemArt(pal, st.week, st.season)[0];
    if (art) g.spr(art[0], KEPT, BASE + 1, { anchor: 'bc' });
    now.L.forEach(function (q) {
      const t = now.since(q),
        set = (GH.SET[q.sp] || GH.SET.sdaisy)[q.st],
        pot = GH.POTSM[q.pot][t < 0 ? 'dry' : 'wet'];
      const bad = q.st < 1 ? 0 : GH.healthOf(q.ord, now.L.length, left);
      const u = t >= PLEN && !bad ? Math.max(GH.grewAt(q, f, st), perkAt(q, done)) : -1,
        now2 = u >= 0 && u < PLEN ? PX.seq(u, PERK) : st.still || u >= 0 ? 'rest' : GH.idleFrame(set, q.i, f, SWAY);
      const fr = bad ? GH.ail(set.slack, bad, true) : set[t < 0 ? 'slack' : t < PLEN ? PX.seq(t, PERK) : now2] || set.rest;
      g.spr(pot, q.x, BASE, { anchor: 'bc' });
      g.spr(COMPANY.lean(fr, COMPANY.leans(q, f, st)), q.x, BASE - pot.h + 3, { anchor: 'bc' });
      if (u >= 0) GH.sparks(g, q.x, BASE - pot.h + 3, set.rest, u);
      COMPANY.touched(g, q, set, BASE - pot.h + 3, f, st, light > 4);
    });
    COMPANY.snail(g, f, st);
    GH.strip.drawCan(g, now.can || REST);
    COMPANY.treat(g, f, st, now.L, now.can || REST, false);
    if (now.can) GH.strip.drawWater(g, now.can, now.t);
    visitor(g, now.L, done);
    if (done >= 0 && GH.moments)
      GH.moments.party(g, f, {
        u: done,
        dur: FINISH,
        x0: 8 - M,
        x1: W - M - 8,
        h: H,
        petals: 46,
        flyers: [[M, 30, 60, -12, -M, 14, 6], [-M, 34, -40, -8, M, 10, 18]],
      });
    g.pop();
    const map = late[light]; // after dark it goes down its ramps with the rest of the garden
    if (map)
      for (let i = 0; i < g.d.length; i++) {
        const c = map.get(g.d[i]);
        if (c !== undefined) g.d[i] = c;
      }
    g.push(g.w >> 1, 0);
    COMPANY.treat(g, f, st, now.L, now.can || REST, true);
    g.pop();
    glow(g, light, st.theme);
  }

  GH.sill = {
    w: W,
    h: H,
    draw: draw,
    plan: plan,
    EVENT: EVENT,
    HOVER: 0,
    FINISH: FINISH,
    SLOTS: SLOTS,
    settle: settle,
    friend: friend,
    busy: function (f, st) {
      const now = resolve(f, st);
      if (now.on || resolve(f + 1, st).on) return true;
      if (st.still) return false;
      if (COMPANY.busy(f, st)) return true;
      if (doneAt(f, st) >= 0 || doneAt(f + 1, st) >= 0) return true;
      return now.L.some(function (q) {
        if (now.since(q) < 0) return false;
        if (GH.grewAt(q, f, st) >= 0 || GH.grewAt(q, f + 1, st) >= 0) return true;
        const set = (GH.SET[q.sp] || GH.SET.sdaisy)[q.st];
        return GH.idleFrame(set, q.i, f, SWAY) !== GH.idleFrame(set, q.i, f + 1, SWAY);
      });
    },
    wet: function (week, watered) {
      return wetCount(watered, plan(week).length);
    },
  };
})();
