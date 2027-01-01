/* Anki Flower Garden — the deck-screen strip: a little glasshouse standing on Anki's page.
 *
 * gh-house.js, gh-planted.js and gh-can.js have its parts; here they come together, for one tick of one
 * state. It works without gh-life.js, and then has no creatures.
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
    POTSM = GH.POTSM;
  const {
    EAVE, EVENT, FLOOR, H, HOVER, HX, M, MAPS, OUT, P, PETAL, RIDGE, RX, SILL, TUFTS, W, baked, cache, doorFrame,
    doors, front, ground, inArch, inWing, lantern, roomBack, shell, snow, snowed, step, tuft,
  } = GH.house;
  const {
    CAN, SHELF, SLOTS, frameOf, grewAt, heads, mini, petal, plan, props, setOf, shiver, sparks, stand, swing, vine, wetCount,
  } = GH.planted;
  const { drawCan, drawWater, trip } = GH.visit;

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

})();
