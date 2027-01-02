(function () {
  'use strict';
  /* Anki Flower Garden, the life layer: the small visitors of the glasshouse. Load after gh-climbers.js. Adds GH.life.
   *
   * A "cue" is what the life layer wants on one tick: plain data, nothing drawn yet.
   *
   *   const now = GH.life.ambient(f, anchors, { light });
   *   ...draw the glass...
   *   GH.life.paint(g, now, 'behind');       // things beyond or on the glass
   *   ...draw the plants, reading now.hold and now.nudges...
   *   GH.life.applyNudges(g, now.nudges);    // redraws the lower part of a flower, head or leaf where its visitor has pushed it
   *   GH.life.paint(g, now, 'front');        // creatures, falling water, the glint on the can
   *
   * now.hold    [plantId, ...]  keep these plants in their 'rest' frame this tick, so a flower stays under its visitor
   * now.nudges  [{ anchor, plant, dx, dy, part }]  move that flower or leaf by whole pixels this tick
   * now.names   what is playing
   *
   * In rain (light 3) there is no dust. After dark (5 evening, 6 night, and the steps 7 and 8 out of them) only drops and beads
   * play: no creatures, no dust, no glint.
   *
   * ANCHORS. Every list is optional; an effect with nowhere to play is skipped.
   *   bounds   { x0, y0, x1, y1 }            the picture; flyers enter and leave past x0 and x1
   *   flowers  [{ id, plant, sp, x, y, part }]    x, y = middle of an open flower; sp = its species in GH.SET. The bee calls on daisies only,
   *                                        and sits on top of the disc in full view. Never on a peony: its stripes on those petals read as a mouth
   *   rims     [{ id, plant, x0, x1, y, stem }]   y = the pot's lit rim row; stem = [[x, y], ...] upward, optional.
   *                                        Leave poppies out of rims and flowers: the ladybird and the butterfly are lost against them
   *   drips    [{ id, plant, x, y, y1, part }]    x, y = first empty pixel under a leaf tip or basket; y1 = row it lands on;
   *                                        soft: 1 if that is a leaf, which shows no wet mark
   *   beads    [{ x, y0, y1 }]               clear vertical lanes on the glass
   *   shaft    { x, w, y0, y1 }              left edge at y = 0; leans 3 px right every 4 rows, like GH.shaft
   *   can      { x, y }                      the same x, y you give GH.canAt, pose 0
   *
   * GH.life.plantAnchors(id, x, base, species, stage, { small, pot, y1 }) measures a GH.potted plant:
   *   returns { flowers, rims, drips } to concat. species and stage index GH.SET (peony, poppy, daisy, glory, s...).
   *
   * Each effect is a pure function of the ticks since it started and returns a cue with .dur and .done:
   *   bee(t, { from, stops: [flower, ...], to })     butterfly(t, { from, stops, to })     ladybird(t, rim, bounds)
   *   bird(t, perch, bounds, { light })              motes(t, shaft, { light })            glint(t, can)
   *   drip(t, drip)                                  bead(t, lane, { light })
   *
   * ==================== DENSITY BUDGET ====================
   *   One minute = 720 ticks. Every minute starts and ends on an empty stage.
   *   1 creature visit and 2 light or water events a minute; at least 55% of ticks have nothing playing.
   *   Never two at once, of any kind. The gap between any two is at least 24 ticks (2 s). The cast repeats after 3 minutes.
   */
  const GH = window.GH,
    C = GH.C,
    grid = GH.grid;
  const spr = function (art) {
    return GH.spr(grid(art));
  };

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
  const BFSIT = [
    // closed, half, flat open, all standing on the bottom row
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
  const SNAIL = [
    // tucked, stalks out, stretched one pixel longer, turning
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
  const BIRD = {
    // a soft shape beyond the glass: Hedge mist, with Tree mist where the light reaches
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
  /* ================= cues and paint ================= */
  // Glass colours per light. 5 to 8 are null on purpose: those pictures are drawn in day colours and darkened by the
  // scene's own last pass, water included, so a cue must be painted before that pass and in day colours.
  const LIGHTS = [null, GH.MIDLIGHT, GH.GOLDEN, GH.RAIN, GH.ROSY, null, null, null, null];
  const DAYTIME = ['bee', 'butterfly', 'ladybird', 'bird', 'motes', 'glint', 'snail', 'petal'];
  function cue(dur, t) {
    return { dur: dur, done: t >= dur, behind: [], front: [], nudges: [], hold: [], names: [] };
  }
  /** op: { sp, x, y, flip, y0, y1, glass, light } a sprite, optionally clipped to rows y0..y1 or kept on open glass;
   *  { px: [[x, y, colour]...], glass } pixels; { lift: [[x, y]...], map } swap a colour where it already is. */
  function paint(g, q, layer) {
    q[layer].forEach(function (o) {
      let glass = null;
      const m = LIGHTS[o.light || 0] || {};
      if (o.glass)
        glass = [C.glass2, C.glass3, C.glass4]
          .map(function (c) {
            return m[c] || c;
          })
          .concat(o.light === 3 ? [C.glass1] : []);
      const ok = function (x, y) {
        return !glass || glass.indexOf(g.get(x, y)) >= 0;
      };
      if (o.sp) {
        const sp = o.sp;
        for (let y = 0; y < sp.h; y++) {
          if ((o.y0 !== undefined && o.y + y < o.y0) || (o.y1 !== undefined && o.y + y > o.y1)) continue;
          const row = sp.rows[y];
          for (let x = 0; x < sp.w; x++) {
            const ch = row[o.flip ? sp.w - 1 - x : x];
            if (!ch || ch === '.' || !ok(o.x + x, o.y + y)) continue;
            const c = sp.legend[ch];
            g.px(o.x + x, o.y + y, m[c] || c);
          }
        }
      }
      if (o.px)
        o.px.forEach(function (p) {
          if (ok(p[0], p[1])) g.px(p[0], p[1], m[p[2]] || p[2]);
        });
      if (o.lift)
        o.lift.forEach(function (p) {
          const c = o.map[g.get(p[0], p[1])];
          if (c) g.px(p[0], p[1], c);
        });
    });
  }
  /** For callers that cannot move one part of a plant: redraw the part's lower rows, moved. The top stays put, so a flower stays on its stem. */
  function applyNudges(g, list) {
    list.forEach(function (n) {
      const p = n.part;
      if (!p || !(n.dx || n.dy)) return;
      const keep = p.keep === undefined ? 4 : p.keep;
      p.grid.forEach(function (row, y) {
        if (y < keep) return;
        for (let x = 0; x < row.length; x++) {
          if (p.cols && (x < p.cols[0] || x > p.cols[1])) continue;
          let ch = row[p.flip ? row.length - 1 - x : x];
          if (ch === '.') continue;
          if (p.dark && GH.DARKER[ch]) ch = GH.DARKER[ch];
          g.px(p.x + x + (n.dx || 0), p.y + y + (n.dy || 0), GH.L[ch]);
        }
      });
    });
  }
  function merge(into, q) {
    ['behind', 'front', 'nudges', 'hold', 'names'].forEach(function (k) {
      into[k] = into[k].concat(q[k]);
    });
    return into;
  }

  /* ================= tracks: a flight worked out once, tick by tick, in whole pixels ================= */
  const tracks = {};
  function track(name, args, build) {
    const key =
      name +
      JSON.stringify(args, function (k, v) {
        return k === 'part' ? undefined : v;
      });
    if (!tracks[key]) {
      tracks[key] = [];
      build(tracks[key]);
    }
    return tracks[key];
  }
  const near = function (a, b, p) {
    return Math.round(a + (b - a) * p);
  };

  /* ---- bumblebee ---- */
  const BOB = [0, -1, -2, -2, -1, 0, 1, 1]; // one step a tick: the droning up and down
  const HOVER = [[0, 0], [0, -1], [1, -1], [1, 0], [0, 0], [-1, 0], [-1, -1], [0, -1]]; // 2 ticks a step, a small flat eight
  function beeLeg(T, a, b, arc) {
    // 3 px a tick, 2 for the last 24 px, 1 for the last 8
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) || 1,
      flip = b[0] < a[0];
    for (let s = 0; s < n; ) {
      const left = n - s,
        p = s / n,
        i = T.length;
      T.push({
        x: near(a[0], b[0], p),
        y: near(a[1], b[1], p) - Math.round(4 * p * (1 - p) * (arc || 0)) + (left < 6 ? 0 : BOB[i % 8]),
        k: i & 1 ? 'down' : 'up',
        flip: flip,
      });
      s += left <= 8 ? 1 : left <= 24 ? 2 : 3;
    }
  }
  function beeHover(T, x, y, n, flip) {
    for (let i = 0; i < n; i++) {
      const h = HOVER[(i >> 1) % 8];
      T.push({ x: x + h[0], y: y + h[1], k: T.length & 1 ? 'down' : 'up', flip: flip });
    }
  }
  function beeTrack(r) {
    return track('bee', r, function (T) {
      let at = r.from;
      r.stops.forEach(function (s) {
        const flip = s.x < at[0],
          X = s.x - 4,
          Y = s.y - 9,
          wait = [X + (flip ? 4 : -4), Y - 5]; // feet on the top of the disc: lower, its wings are lost on white petals
        beeLeg(T, at, wait, 6);
        beeHover(T, wait[0], wait[1], 12, flip);
        const first = T.length;
        for (let k = 4; k > 0; k--)
          T.push({ x: near(X, wait[0], k / 5), y: near(Y, wait[1], k / 5), k: k & 1 ? 'down' : 'up', flip: flip });
        for (let i = 0; i < 34; i++)
          T.push({
            x: X + [0, 0, 1, 1, 0, -1, -1][Math.floor(i / 5)],
            y: Y + (i < 3 ? 1 : 0),
            k: 'sit',
            flip: flip,
            n: i < 3 ? 1 : 0,
          });
        at = [X, Y - 2];
        for (let i = first; i < T.length; i++) {
          T[i].id = s.id;
          T[i].s = s;
        }
      });
      beeHover(T, at[0], at[1], 6, r.to[0] < at[0]);
      beeLeg(T, at, r.to, Math.min(14, Math.abs(r.to[0] - at[0]) >> 2)); // a short way out has no room to climb
    });
  }
  function flyer(T, t, name, art) {
    const q = cue(T.length, t),
      p = T[t];
    if (!p) return q;
    q.names.push(name);
    q.front.push({ sp: art[p.k], x: p.x, y: p.y, flip: p.flip });
    if (p.s) {
      q.hold.push(p.s.plant);
      if (p.n) q.nudges.push({ anchor: p.id, plant: p.s.plant, dx: 0, dy: 1, part: p.s.part });
    }
    return q;
  }
  function bee(t, route) {
    return flyer(beeTrack(route), t, 'bee', BEE);
  }

  /* ---- butterfly ---- */
  // one wingbeat: [frame, height] a tick. Two quick beats lift it, then it holds its wings up and sinks
  const BEAT = [[2, -1], [1, -2], [0, -2], [1, -3], [2, -4], [1, -5], [0, -5], [0, -4], [0, -3], [0, -2], [1, -1], [1, 0]];
  function flutter(T, a, b, wander) {
    const n = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) || 1,
      flip = b[0] < a[0],
      first = T.length; // every flight opens on the first beat, so it lifts off and never hops off
    for (let s = 0; s < n; ) {
      const left = n - s,
        p = s / n,
        w = BEAT[(T.length - first) % 12];
      const room = Math.max(0, (left - 8) >> 1),
        drift = Math.max(-room, Math.min(room, [0, 2, 4, 5, 4, 2, 0, -2, -3, -2][Math.floor(s / 8) % 10] * (wander || 0))); // it comes back to the line as it arrives, never all at once
      T.push({
        x: near(a[0], b[0], p),
        y: near(a[1], b[1], p) + Math.max(w[1], Math.min(0, 8 - left)) + drift,
        k: w[0],
        flip: flip,
      });
      s += w[0] === 0 ? 1 : left > 30 ? 3 : 2; // it moves on the beat and hangs in the glide
    }
  }
  const BFALL = BF.concat(BFSIT);
  function butterfly(t, r) {
    return flyer(
      track('butterfly', r, function (T) {
        let at = r.from;
        r.stops.forEach(function (s) {
          const land = [s.x - 4, s.y - 10],
            flip = land[0] < at[0]; // flight body row is 6, resting body row is 6
          flutter(T, at, land, 1);
          const first = T.length;
          for (let i = 0; i < 4; i++) T.push({ x: land[0], y: land[1] + i, k: i & 1 ? 1 : 0, flip: flip });
          // closed, half, open, half: slow, and never the same length twice
          [[3, 10], [4, 2], [5, 9], [4, 2], [3, 14], [4, 2], [5, 16], [4, 2], [3, 6]].forEach(function (h) {
            for (let i = 0; i < h[1]; i++)
              T.push({ x: land[0], y: land[1] + 4, k: h[0], flip: flip, n: T.length - first < 7 ? 1 : 0 });
          });
          for (let i = first; i < T.length; i++) {
            T[i].s = s;
            T[i].id = s.id;
          }
          at = [land[0], land[1] + 2];
        });
        flutter(T, at, r.to, 1);
      }),
      t,
      'butterfly',
      BFALL,
    );
  }

  /* ---- ladybird: out from behind the pot, along the rim, up the stem, and off ---- */
  function ladybird(t, rim, bounds) {
    const T = track('lady', [rim, bounds], function (T) {
      const y = rim.y - 4,
        push = function (o, n) {
          for (let i = 0; i < n; i++) T.push(Object.assign({}, o));
        };
      const st = rim.stem,
        stop = st ? st[0][0] - 3 : rim.x0 + 2;
      push({ x: rim.x1 - 5, y: y + 3, k: 'a', flip: 1, y1: rim.y - 1 }, 2);
      push({ x: rim.x1 - 5, y: y + 2, k: 'b', flip: 1, y1: rim.y - 1 }, 2);
      push({ x: rim.x1 - 5, y: y + 1, k: 'a', flip: 1, y1: rim.y - 1 }, 2);
      for (let x = rim.x1 - 5, i = 0; x > stop; x--, i++)
        push({ x: x, y: y, k: i & 1 ? 'b' : 'a', flip: 1 }, i % 5 === 4 ? 7 : 3); // four steps, then a stop to think
      let x = stop,
        Y = y;
      if (st) {
        push({ x: x, y: y, k: 'a', flip: 1 }, 4);
        const top = st[st.length - 1][1],
          climb = [];
        for (let k = 0; k < st.length - 1; k++)
          for (let yy = st[k][1]; yy > st[k + 1][1]; yy--)
            climb.push([near(st[k][0], st[k + 1][0], (st[k][1] - yy) / (st[k][1] - st[k + 1][1])), yy]);
        climb.forEach(function (c, i) {
          if (c[1] > rim.y - 1 || c[1] < top) return;
          x = c[0] - 2;
          Y = c[1] - 5;
          push({ x: x, y: Y, k: i & 1 ? 'ub' : 'ua', hold: 1 }, i % 7 === 6 ? 5 : 2);
        });
        push({ x: x, y: Y, k: 'ua', hold: 1 }, 6);
      } else push({ x: x, y: y, k: 'a', flip: 1 }, 8);
      push({ x: x, y: Y, k: 'open', hold: 1 }, 5); // wing cases up
      const right = bounds.x1 - x < x - bounds.x0,
        d = right ? 1 : -1; // off by the nearer side, climbing
      for (let i = 0, X = x; X > bounds.x0 - 9 && X < bounds.x1 + 9; i++) {
        T.push({ x: X, y: Y - (i < 24 ? i : 24 + ((i - 24) >> 2)) + (i & 2 ? 1 : 0), k: i & 1 ? 'fly' : 'fly2' });
        X += d * (i < 4 ? 0 : i < 10 ? 1 : 3);
      }
    });
    const q = cue(T.length, t),
      p = T[t];
    if (!p) return q;
    q.names.push('ladybird');
    q.front.push({ sp: LADY[p.k], x: p.x, y: p.y, flip: p.flip, y1: p.y1 });
    if (p.hold) q.hold.push(rim.plant);
    return q;
  }

  /* ---- bird, outside. Straight in, three wingbeats to stop, looks about, goes ---- */
  function bird(t, a, bounds, o) {
    const T = track('bird', [a, bounds], function (T) {
      const X = a.x - 5,
        Y = a.y - 9,
        left = a.x - bounds.x0 < bounds.x1 - a.x,
        s = left ? -1 : 1,
        start = left ? bounds.x0 - 16 : bounds.x1 + 2;
      const n = Math.ceil(Math.abs(X - start) / 4);
      for (let i = 0; i < n; i++)
        T.push({ x: start + -s * i * 4, y: Y - 2 - Math.round((n - i) * 0.35), k: (i >> 1) % 3 ? 'down' : 'up', flip: !left });
      [[-1, 'up'], [-1, 'down'], [0, 'up'], [0, 'crouch'], [0, 'crouch']].forEach(function (k) {
        T.push({ x: X, y: Y + k[0], k: k[1], flip: !left });
      });
      [
        ['sit', 10], ['flick', 2], ['sit', 3], ['flick', 2], ['sit', 14], ['look', 12], ['sit', 9], ['crouch', 2],
      ].forEach(function (k) {
        for (let i = 0; i < k[1]; i++) T.push({ x: X, y: Y, k: k[0], flip: !left });
      });
      for (let i = 0, y = Y - 2; y > bounds.y0 - 12 && i < 60; i++) {
        T.push({
          x: X - s * (i < 3 ? i : i * 3 - 6),
          y: y,
          k: i < 8 ? (i & 1 ? 'down' : 'up') : (i >> 1) % 3 ? 'down' : 'up',
          flip: !left,
        });
        y -= i < 8 ? 2 : 1;
      }
    });
    const q = cue(T.length, t),
      p = T[t];
    if (!p) return q;
    q.names.push('bird');
    q.behind.push({ sp: BIRD[p.k], x: p.x, y: p.y, flip: p.flip, glass: 1, light: o && o.light });
    return q;
  }

  /* ---- dust in the light shaft ---- */
  function motes(t, a, o) {
    const lit = o.light === 2 ? C.paper : C.gold,
      core = C.butter,
      dur = 96,
      q = cue(dur, t);
    if (t >= dur) return q;
    const px = [];
    for (let i = 0; i < 6; i++) {
      const u = t - i * 6;
      if (u < 0 || u >= 66) continue;
      const v = u >> 2,
        h = a.y1 - a.y0; // a new pixel every 4 ticks: 1 down, or sideways, never faster
      const y = a.y0 + Math.floor(h * (0.12 + 0.6 * PX.hash(i, 11))) + v - (v >> 2);
      const k = 4 + Math.floor((a.w - 8) * PX.hash(i, 23)) + [0, 0, 1, 1, 2, 1, 1, 0][(v + i * 3) & 7];
      if (u < 4 || u >= 62 || (u + i * 5) % 28 < 3) {
        if (u % 2) continue;
      } // flickers as it enters, leaves and turns
      const x = a.x + ((y * 3) >> 2) + k;
      px.push([x, y, lit]);
      if (i & 1 && (u >> 3) % 3 === 0) px.push([x, y, core], [x + 1, y, lit]);
    }
    q.names.push('motes');
    q.front.push({ px: px });
    return q;
  }

  /* ---- a glint that runs up the spout, over the body, round the handle, and ends in a sparkle ---- */
  const CANPX = (function () {
    const spout = [],
      body = [],
      handle = [];
    GH.CAN.forEach(function (r, y) {
      for (let x = 0; x < r.length; x++)
        if (r[x] !== '.') (x < 11 && y > 1 ? spout : x < 22 && y > 5 ? body : handle).push([x, y]);
    });
    return { spout: spout, body: body, handle: handle };
  })();
  const SHINE = {};
  SHINE[C.ochre] = C.cream;
  SHINE[C.butter] = C.paper;
  SHINE[C.cream] = C.paper;
  SHINE[C.terra1] = C.ochre;
  const SHEEN = {};
  SHEEN[C.ochre] = C.butter;
  SHEEN[C.butter] = C.cream;
  function glint(t, a) {
    const dur = 34,
      q = cue(dur, t);
    if (t >= dur) return q;
    const X = a.x,
      Y = a.y - 16,
      core = [],
      edge = [];
    const pick = function (list, f, k) {
      list.forEach(function (p) {
        const d = f(p) - k;
        if (d === 0) core.push([X + p[0], Y + p[1]]);
        else if (d === -1 || d === 1) edge.push([X + p[0], Y + p[1]]);
      });
    };
    pick(
      CANPX.spout,
      function (p) {
        return p[0];
      },
      t,
    );
    pick(
      CANPX.body,
      function (p) {
        return p[0] + ((16 - p[1]) >> 1);
      },
      t + 2,
    );
    if (t > 14)
      pick(
        CANPX.handle,
        function (p) {
          return 12 - p[1] + 15;
        },
        t,
      );
    if (core.length) q.front.push({ lift: core, map: SHINE });
    if (edge.length) q.front.push({ lift: edge, map: SHEEN });
    if (t >= 26)
      q.front.push({
        sp: GH.SPARK[(t - 26) >> 1],
        x: X + 18 - (GH.SPARK[(t - 26) >> 1].w >> 1),
        y: Y - (GH.SPARK[(t - 26) >> 1].h >> 1),
      });
    q.names.push('glint');
    return q;
  }

  /* ---- a drop gathers on a leaf tip, falls, splashes, and leaves a wet mark that dries ---- */
  const FALL = [1, 1, 2, 3, 4, 5, 6, 7];
  const ys = function (y, y1) {
    const o = [];
    let i = 0;
    while (y < y1 - 2) {
      o.push(y);
      y += FALL[Math.min(7, i++)];
    }
    return o;
  };
  function drip(t, a) {
    const F = ys(a.y + 2, a.y1),
      H = 34,
      land = H + F.length,
      dur = land + (a.soft ? 6 : 38),
      q = cue(dur, t);
    if (t >= dur) return q;
    const W = C.paper,
      B = C.glass1,
      D = C.lav2,
      x = a.x,
      y = a.y + (t >= 12 && t < H ? 1 : 0),
      px = []; // hangs from the bowed tip
    if (t < 10) px.push([x, y, B]);
    else if (t < 20) px.push([x, y, W], [x, y + 1, B]);
    else if (t < H - 3)
      px.push(
        [x, y, B],
        [x - 1, y + 1, B],
        [x, y + 1, W],
        [x + 1, y + 1, B],
        [x - 1, y + 2, B],
        [x, y + 2, B],
        [x + 1, y + 2, D],
      );
    else if (t < H)
      px.push(
        [x, y, B],
        [x, y + 1, B],
        [x - 1, y + 2, B],
        [x, y + 2, W],
        [x + 1, y + 2, B],
        [x - 1, y + 3, B],
        [x, y + 3, B],
        [x + 1, y + 3, D],
      );
    else if (t < land) {
      const v = F[t - H];
      px.push([x, v - 1, B], [x, v, B], [x, v + 1, W], [x + 1, v + 1, B], [x, v + 2, B], [x + 1, v + 2, D]);
    } else {
      const s = t - land,
        z = a.y1;
      if (s < 2) px.push([x - 1, z - 1, W], [x, z - 1, B], [x + 1, z - 1, W], [x, z - 2, W]);
      else if (s < 4) px.push([x - 3, z - 3, W], [x - 2, z - 1, B], [x + 2, z - 1, B], [x + 3, z - 3, W], [x, z - 4, W]);
      else if (s < 6) px.push([x - 4, z - 2, W], [x + 4, z - 2, W], [x, z - 2, B]);
      const m = s < 16 ? 2 : s < 28 ? 1 : 0;
      if (!a.soft) for (let k = -m; k <= m + 1; k++) px.push([x + k, z, C.wood1]);
    }
    q.names.push('drip');
    q.front.push({ px: px });
    if (t >= 12 && t < H) {
      q.nudges.push({ anchor: a.id, plant: a.plant, dx: 0, dy: 1, part: a.part });
    }
    if (t < H && a.plant !== undefined) q.hold.push(a.plant);
    return q;
  }

  /* ---- a bead on the inside of the glass: gathers, runs, sticks, takes in a second bead, runs on ---- */
  function bead(t, a, o) {
    const R = track('bead', a, function (T) {
      let y = a.y0,
        x = a.x;
      const mid = a.y0 + Math.floor((a.y1 - a.y0) * 0.45);
      for (let i = 0; i < 26; i++) T.push([x, y, i < 12 ? 0 : 1]);
      for (; y < mid; y++) {
        T.push([x, y, 2]);
        if (y % 3 === 0) T.push([x, y, 2]);
      }
      for (let i = 0; i < 14; i++) T.push([x, y, 1]);
      x++;
      y++;
      for (let i = 0; i < 5; i++) T.push([x, y, 3]);
      while (y < a.y1 - 2) {
        T.push([x, y, 3]);
        y += 2;
      }
      for (let i = 0; i < 12; i++) T.push([x, y, 4]);
    });
    const q = cue(R.length, t),
      p = R[t];
    if (!p) return q;
    const x = p[0],
      y = p[1],
      k = p[2],
      W = C.paper,
      B = C.glass1,
      S = W,
      px = [],
      mid = a.y0 + Math.floor((a.y1 - a.y0) * 0.45);
    if (y <= mid) px.push([a.x + 1, mid + 2, S]); // the second bead, waiting
    if (k === 0) px.push([x, y, S]);
    else if (k === 1) px.push([x, y, W], [x, y + 1, B]);
    else if (k === 2) px.push([x, y - 1, W], [x, y, W], [x, y + 1, B]);
    else if (k === 3) px.push([x, y - 1, W], [x, y, W], [x + 1, y, B], [x, y + 1, B], [x + 1, y + 1, B]);
    const dry = 26 - Math.max(0, t - (R.length - 12)) * 2;
    for (let s = a.y0; s < y - 4; s++) if (y - s < dry && PX.hash(s >> 1, a.x) < 0.42) px.push([s < mid ? a.x : a.x + 1, s, S]); // what it leaves behind dries from the top
    q.names.push('bead');
    q.behind.push({ px: px, glass: 1, light: o && o.light });
    return q;
  }

  /* ================= measuring plants ================= */
  // [grid column, grid row, part, part x, part y, flags] in each plant's own grid
  const HEADS = {
    poppy3: [[13, 7, 'PH', 5, 0]],
    poppy4: [[34, 13, 'PH', 26, 6], [15, 7, 'PH', 7, 0]],
    daisy3: [[7, 11, 'DH', 2, 6], [19, 5, 'DH', 14, 0], [26, 18, 'DT', 21, 14]],
    daisy4: [[9, 14, 'DH', 4, 9], [32, 13, 'DH', 27, 8], [21, 5, 'DH', 16, 0]],
    glory3: [[18, 17, 'GF', 13, 13], [16, 31, 'GF', 11, 27]],
    sdaisy3: [[7, 10, 'DH', 2, 5], [17, 6, 'DT', 12, 2]],
    spoppy3: [[11, 7, 'PH', 3, 0]],
  };
  HEADS.glory4 = [[24, 21, 'GF', 19, 17], [14, 6, 'GF', 9, 2]];
  HEADS.sdaisy4 = [[7, 13, 'DH', 2, 8], [15, 5, 'DH', 10, 0]];
  HEADS.spoppy4 = [[12, 7, 'PH', 4, 0]];
  const DIM = {
    peony3: 'PEONY_BLOOM',
    peony4: 'PEONY_FLOURISH',
    speony3: 'PEONY_SMALL',
    speony4: 'PEONY_SBEST',
    poppy3: 'POPPY_BLOOM',
    poppy4: 'POPPY_FLOURISH',
    daisy3: 'DAISY_BLOOM',
    daisy4: 'DAISY_FLOURISH',
    glory3: 'GLORY_BLOOM',
    glory4: 'GLORY_BEST',
    sdaisy3: 'DAISY_SMALL',
    sdaisy4: 'DAISY_SBEST',
    spoppy3: 'POPPY_SMALL',
    spoppy4: 'POPPY_SBEST',
  };
  const STEMS = {
    poppy3: [[17, 44], [16, 28], [13, 14]],
    poppy4: [[21, 54], [19, 32], [15, 14]],
    daisy3: [[16, 36], [17, 22], [19, 11]],
    daisy4: [[20, 44], [21, 22], [21, 11]],
    spoppy3: [[13, 28], [12, 14]],
    sdaisy3: [[13, 24], [16, 11]],
  };
  STEMS.spoppy4 = [[15, 32], [12, 14]];
  STEMS.sdaisy4 = [[15, 28], [15, 11]];
  const TIPS = {
    peony3: [[2, 35, 'PNL', 2, 29]],
    peony4: [[5, 46, 'PNL', 5, 40], [37, 46, 'PNL', 23, 40, 1]],
  }; // leaf tips a drop hangs from
  /** [height of the container, rows from its top to the soil line] for a pot glaze or a GH.CONT name. */
  function potOf(name, small) {
    const k = GH.CONT && GH.CONT[name];
    return k && k.spr ? [k.spr.moist.h, k.seat === undefined ? 3 : k.seat, k.spr.moist.w] : [small ? 12 : 16, 3, small ? 13 : 19];
  }
  function plantAnchors(id, x, base, species, stage, o) {
    o = o || {};
    const key = species + stage,
      pot = potOf(o.pot, o.small),
      ph = pot[0],
      out = { flowers: [], rims: [], drips: [] },
      G = GH[DIM[key]];
    const rim = { id: id + ':rim', plant: id, x0: x - (o.small ? 6 : 8), x1: x + (o.small ? 5 : 7), y: base - ph + 1 + 2 };
    if (G) {
      const X = x - ((G[0].length + 6) >> 1) + 3,
        Y = base - ph + pot[1] + 1 - G.length;
      (HEADS[key] || []).forEach(function (h, i) {
        out.flowers.push({
          id: id + ':f' + i,
          plant: id,
          sp: species,
          x: X + h[0],
          y: Y + h[1],
          part: { grid: GH[h[2]], x: X + h[3], y: Y + h[4], keep: 0 },
        });
      });
      if (STEMS[key])
        rim.stem = STEMS[key].map(function (p) {
          return [X + p[0], Y + p[1]];
        });
      (TIPS[key] || []).forEach(function (h, i) {
        out.drips.push({
          id: id + ':t' + i,
          plant: id,
          x: X + h[0],
          y: Y + h[1],
          y1: o.y1 === undefined ? base : o.y1,
          part: { grid: GH[h[2]], x: X + h[3], y: Y + h[4], keep: 4, flip: h[5], cols: h[5] ? [10, 14] : [0, 4] },
        });
      });
    }
    out.rims.push(rim);
    return out;
  }
  /* ================= the director ================= */
  const MIN = 720;
  const SHOW = [
    [[60, 'glint'], [240, 'butterfly'], [560, 'drip']],
    [[60, 'bead'], [240, 'bee'], [560, 'glint']],
    [[60, 'motes'], [240, 'ladybird'], [560, 'drip']],
  ];
  const NEXT = {
    butterfly: 'bee',
    bee: 'butterfly',
    ladybird: 'butterfly',
    drip: 'bead',
    bead: 'motes',
    motes: 'glint',
    glint: 'bead',
  };
  function pickOf(list, m, salt) {
    return list[Math.floor(PX.hash(m, salt, 7) * list.length)];
  }
  function castOne(kind, m, A, t, o) {
    const b = A.bounds,
      side = PX.hash(m, 3) < 0.5,
      L = [b.x0 - 12, near(b.y0, b.y1, 0.3)],
      R = [b.x1 + 4, near(b.y0, b.y1, 0.36)];
    const fl = function (list) {
      return (list || []).filter(function (q) {
        return q.y - b.y0 > 11;
      });
    };
    let s;
    switch (kind) {
      case 'bee':
        s = fl(A.flowers).filter(function (q) {
          return q.sp === 'daisy' || q.sp === 'sdaisy';
        });
        if (!s.length) return null;
        s = pickOf(s, m, 1);
        return bee(
          t,
          s.x - b.x0 < b.x1 - s.x
            ? { from: L, stops: [s], to: [L[0], L[1] - (side ? 8 : 0)] }
            : { from: R, stops: [s], to: [R[0], R[1] - (side ? 8 : 0)] },
        );
      case 'butterfly':
        s = fl(A.flowers);
        if (!s.length) return null;
        s = pickOf(s, m, 2);
        return butterfly(t, {
          from: s.x - b.x0 < b.x1 - s.x ? L : R,
          stops: [s],
          to: s.x - b.x0 < b.x1 - s.x ? [L[0], b.y0 - 10 + (L[1] >> 1)] : [R[0], b.y0 - 10 + (R[1] >> 1)],
        });
      case 'ladybird':
        return A.rims && A.rims.length ? ladybird(t, pickOf(A.rims, m, 4), b) : null;
      case 'drip':
        return A.drips && A.drips.length ? drip(t, pickOf(A.drips, m, 6)) : null;
      case 'bead':
        return A.beads && A.beads.length ? bead(t, pickOf(A.beads, m, 8), o) : null;
      case 'motes':
        return A.shaft ? motes(t, A.shaft, o) : null;
      case 'glint':
        return A.can ? glint(t, A.can) : null;
    }
    return null;
  }
  function ambient(f, A, o) {
    o = o || {};
    const loop = MIN * SHOW.length,
      k = ((f % loop) + loop) % loop,
      m = Math.floor(k / MIN),
      u = k % MIN,
      q = cue(loop, 0);
    SHOW[m].forEach(function (e) {
      const t = u - e[0];
      if (t < 0) return;
      const light = o.light;
      let kind = e[1],
        c = null; // no place for it here: ask the next one in line
      for (let i = 0; i < 4 && !c; i++) {
        if (!((light > 4 && DAYTIME.indexOf(kind) >= 0) || (light === 3 && kind === 'motes'))) c = castOne(kind, m, A, t, o);
        if (!c) kind = NEXT[kind];
      } // no sun, no dust
      if (c && !c.done) merge(q, c);
    });
    return q;
  }
  GH.life = { ambient, bird, paint, applyNudges, plantAnchors, MIN, SPR: { BF, BFSIT, SNAIL, BEE } };
})();
