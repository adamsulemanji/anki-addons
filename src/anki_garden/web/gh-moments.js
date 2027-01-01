/* Anki Flower Garden — what happens around the glasshouse now and then, what hangs in it at each season, and its finish.
 *
 * Load after gh-strip.js, which asks for these while it draws; gh-sill.js uses the finish too. Without this file both are as before.
 *
 * GH.moments = {
 *   at(f, c)            the rare moment of tick f: { kind, u, len } or null. c: { light, season, rain, roof } (roof: something stands there)
 *   behind(g, f, c)     what is farther away than the house: a rainbow, geese. g with 0 at the middle of the door
 *   inside(g, f, c)     the garland of the season, under the glass of the arch. The same
 *   front(g, f, c, u)   night life, visitors and the finish, drawn last, in the colours they end up with. u: ticks since the finish, or -1
 *   party(g, f, o)      petals and butterflies: { u, x0, x1, h, petals, flyers }
 *   passing(f, c, u)    is somebody on the move, so that the page should not fall asleep now?
 *   busy(f, c, u)       does any of it look different on the next tick?
 *   DONE, PARTY         how long the finish takes on the strip and on the sill }
 *
 * Everything is a function of the tick, as in the rest of the art: nothing is remembered, and a page that is built again goes on
 * where the last one was. Nothing here is gold or cream but the finish itself: those mean caught up. None of it can be missed
 * in a way that matters, and no moment asks for study at an hour.
 */
(function () {
  'use strict';
  const GH = window.GH,
    PX = window.PX,
    C = GH.C,
    grid = GH.grid,
    hash = PX.hash;
  const RIDGE = 28,
    ROOF = 79; // the ridge of the right wing, and where a visitor sits on it
  const spr = function (text, over) {
    return GH.spr(grid(text), over);
  };

  /* ================= the cast ================= */
  const CAT = [
    spr(`
    .3...3...........
    .33.33....333....
    33333333332233...
    313313323333223..
    33s33333333333333
    .3333332333333322
    ..22222222222332.
  `),
    spr(`
    .3...3....333....
    .33.33..3322333..
    33333333333322333
    31331332333333333
    33s33333333333322
    .3333332333333332
    ..2222222222233..
  `),
  ];
  const OWL = `
    g.......g
    ggg...ggg
    gWWgggWWg
    gWDWgWDWg
    ggWgxgWgg
    fghghghgf
    fhghghghf
    fghghghgf
    .fhghghf.
    .ffhghff.
    ..x...x..
  `;
  const OWLS = [
    spr(OWL),
    spr(OWL.replace('gWWgggWWg', 'ggggggggg').replace('gWDWgWDWg', 'gffgggffg')),
    spr(OWL.replace('gWDWgWDWg', 'gDWWgDWWg')),
  ]; // awake, a blink, a look aside
  const HOG = [
    spr(`
    .....gfgf....
    ...gfhgfhgf..
    ..fhgfhgfhgf.
    .hhfhgfhgfhgf
    hDhhgfhgfhgff
    Dhhhhfhgfhgf.
    ..h..h..h..h.
  `),
    spr(`
    .....gfgf....
    ...gfhgfhgf..
    ..fhgfhgfhgf.
    .hhfhgfhgfhgf
    hDhhgfhgfhgff
    Dhhhhfhgfhgf.
    .h..h..h..h..
  `),
  ];
  const HUM = [
    spr(`
    ......66...
    .....66....
    ..ccb6.....
    xxcDccb....
    ...oodccb..
    ....WWdccbb
    .......b..b
  `),
    spr(`
    ...........
    ...........
    ..ccb......
    xxcDccb....
    ...ood66b..
    ....WW66cbb
    ......6b..b
  `),
  ];
  const GOOSE = [
    [[-2, -1], [-1, 0], [0, 0], [1, 0], [2, -1]],
    [[-2, 1], [-1, 0], [0, 0], [1, 0], [2, 1]],
  ];
  const MOTH = [
    [[-1, -1], [1, -1], [0, 0]],
    [[-1, 0], [1, 0], [0, 0]],
  ];

  /* ================= when ================= */
  const EVERY = 1800; // one chance in two and a half minutes
  const LENGTH = { rainbow: 420, geese: 560, hummingbird: 170, cat: 1500, owl: 900, star: 22, hedgehog: 900 };
  /** What can come along. The pointer and the watering have no say in it. */
  function guests(c) {
    if (c.rain) return [];
    const day = c.light < 2 || c.light === 4,
      night = c.light === 5 || c.light === 6,
      s = c.season,
      out = [];
    if (day && s !== 'winter') out.push('rainbow');
    if (day && (s === 'autumn' || s === 'spring')) out.push('geese');
    if (day && s === 'summer') out.push('hummingbird');
    if (s !== 'winter' && !c.roof && !night) out.push('cat', 'cat');
    if (night && !c.roof) out.push('owl', 'owl');
    if (c.light === 6) out.push('star', 'star');
    if (night && s !== 'winter') out.push('hedgehog');
    return out;
  }
  function at(f, c) {
    if (c.still || c.light > 6) return null; // 7 and 8 are the turn to gold
    const n = Math.floor(f / EVERY);
    if (hash(n, 71) >= 0.5) return null;
    const list = guests(c);
    if (!list.length) return null;
    const kind = list[Math.floor(hash(n, 72) * list.length)],
      len = LENGTH[kind],
      u = f - n * EVERY - Math.floor(hash(n, 73) * (EVERY - len));
    return u >= 0 && u < len ? { kind: kind, u: u, len: len, n: n } : null;
  }

  /* ================= farther away than the house ================= */
  const BOW = ['rose3', 'terra4', 'butter', 'leaf4', 'glass1', 'lav2'],
    BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  function rainbow(g, u, len) {
    // comes and goes by dots, never by fading
    const much = Math.min(1, u / 60, (len - u) / 60) * 15;
    for (let x = -78; x < 78; x++)
      for (let k = 0; k < 6; k++) {
        const r = 88 - k,
          q = r * r - (x + 0.5) * (x + 0.5),
          y = Math.round(90 - Math.sqrt(Math.max(0, q)));
        if (q > 0 && y < 46 && BAYER[(y & 3) * 4 + (x & 3)] < much) {
          g.px(x, y, C[BOW[k]]);
          if (k === 5 || Math.abs(x) > 40) g.px(x, y + 1, C[BOW[Math.min(5, k + 1)]]);
        }
      }
  }
  function geese(g, u, n) {
    const way = n & 1 ? 1 : -1,
      x0 = -way * 150 + way * (u >> 1);
    for (let i = 0; i < 7; i++) {
      const row = (i + 1) >> 1,
        side = i & 1 ? -1 : 1,
        x = x0 - way * row * 7,
        y = 11 + side * row * 2;
      GOOSE[((u >> 2) + i) & 1].forEach(function (p) {
        g.px(x + p[0], y + p[1], C.lav1);
      });
    }
  }
  function behind(g, f, c) {
    const m = GH.moments.at(f, c);
    if (!m) return;
    if (m.kind === 'rainbow') rainbow(g, m.u, m.len);
    else if (m.kind === 'geese') geese(g, m.u, m.n);
  }

  /* ================= the season in the glasshouse =================
   * A garland under the fanlight and one in each wing: flags in spring, paper lanterns in summer, leaves in autumn, small lights in
   * winter. Lanterns and lights burn after dark. */
  const SWAGS = [[-37, 24, 0, 13, 4], [0, 13, 37, 24, 4], [-90, 32, -50, 32, 5], [50, 32, 90, 32, 5]];
  const own = function (c) {
    return (PX.u32(c) & 0xfdffffff) >>> 0;
  }; // burns: the pass for the dark leaves it alone
  function dot(g, x, y, v) {
    x += g.ox;
    y += g.oy;
    if (x >= 0 && y >= 0 && x < g.w && y < g.h) g.d[y * g.w + x] = v;
  }
  /** s: from x, y to x, y, and how far it hangs. n: how many things hang on those before it. Gives back the new count. */
  function swag(g, s, n, f, c) {
    const dark = c.light > 4,
      lit = function (k) {
        return dark ? own(C[k]) : PX.u32(C[k]);
      },
      turn = c.still ? 0 : Math.floor(f / 18);
    const w = s[2] - s[0],
      y = function (x) {
        const p = (x - s[0]) / w;
        return Math.round(s[1] + (s[3] - s[1]) * p + s[4] * 4 * p * (1 - p));
      };
    for (let x = s[0]; x <= s[2]; x++)
      g.px(x, y(x), c.season === 'autumn' ? C.leaf2 : c.season === 'winter' ? C.leaf3 : C.wood2);
    const step = { spring: 6, summer: 10, autumn: 4, winter: 5 }[c.season];
    for (let x = s[0] + (step >> 1); x < s[2]; x += step, n++) {
      const Y = y(x) + 1;
      if (c.season === 'spring') {
        const k = PX.u32(C[['rose3', 'butter', 'lav2', 'glass1'][n % 4]]);
        [[-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, 2]].forEach(function (p) {
          dot(g, x + p[0], Y + p[1], k);
        });
      } else if (c.season === 'summer') {
        const k = ['poppy', 'butter', 'rose3'][n % 3],
          e = { poppy: 'terra2', butter: 'ochre', rose3: 'rose2' }[k];
        for (let v = 0; v < 4; v++)
          for (let h = -1; h < 2; h++) if (v % 3 || h === 0) dot(g, x + h, Y + v, lit(h === 1 ? e : k));
        dot(g, x, Y + 1, lit(dark ? 'butter' : k));
      } else if (c.season === 'autumn') {
        const k = [['terra3', 'terra2'], ['butter', 'ochre'], ['poppy', 'terra2'], ['leaf4', 'leaf3']][n % 4];
        dot(g, x, Y, PX.u32(C[k[0]]));
        dot(g, x + 1, Y, PX.u32(C[k[1]]));
        dot(g, x, Y + 1, PX.u32(C[k[1]]));
        dot(g, x - 1, Y - 2, PX.u32(C[k[0]]));
      } else {
        const k = ['butter', 'poppy', 'glass1', 'rose3'][n % 4],
          on = !dark || (n + turn) % 3 > 0;
        dot(g, x, Y, on ? lit(k) : PX.u32(C.wood2));
        if (on) dot(g, x, Y + 1, lit(k));
      }
    }
    return n;
  }
  function inside(g, f, c) {
    if (!c.season || !GH.garland) return;
    SWAGS.reduce(function (n, s) {
      return swag(g, s, n, f, c);
    }, 0);
  }

  /* ================= after dark ================= */
  const FLIES = [[-92, 72], [-66, 46], [60, 40], [84, 74], [-20, 20], [100, 62], [-76, 76], [26, 22]];
  function fly(i, f) {
    // where it is, and how bright: 0 dark, 1, 2
    const t = f >> 1,
      a = i * 2.4,
      p = FLIES[i],
      span = 96 + i * 11,
      k = (f + i * 37) % span;
    return [
      p[0] + Math.round(10 * Math.sin(t / 47 + a) + 5 * Math.sin(t / 19 + a * 3)),
      p[1] + Math.round(6 * Math.sin(t / 31 + a * 2) + 2 * Math.sin(t / 13 + a)),
      k < 34 ? (k < 5 || k > 28 ? 1 : 2) : 0,
    ];
  }
  const flying = function (c) {
    return c.still || c.rain || c.season === 'winter' || (c.light !== 5 && c.light !== 6) ? 0 : c.light === 6 ? FLIES.length : 4;
  };
  /** Only before the house and its plants: on Anki's white page a spark would be a speck. */
  const upon = function (g, x, y, c) {
    const X = x + g.ox,
      Y = y + g.oy;
    if (X >= 0 && Y >= 0 && X < g.w && Y < g.h && g.d[Y * g.w + X]) g.px(x, y, c);
  };
  function fireflies(g, f, c) {
    for (let i = 0, n = flying(c); i < n; i++) {
      const p = fly(i, f);
      if (!p[2]) continue;
      if (p[2] > 1)
        [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
          upon(g, p[0] + d[0], p[1] + d[1], C.leaf5);
        });
      upon(g, p[0], p[1], C.butter);
    }
  }
  const MOTHS = 540,
    mothAt = function (f, c) {
      const u = f % MOTHS;
      return flying(c) && u < 200 ? u : -1;
    };
  function moth(g, u) {
    // round the lantern by the door, and off
    const k = Math.min(1, u / 30, (200 - u) / 30),
      r = 6 + (1 - k) * 34,
      a = u / 7,
      x = 53 + Math.round(r * Math.cos(a)),
      y = 53 + Math.round((4 + (1 - k) * 8) * Math.sin(a * 1.3));
    MOTH[(u >> 1) & 1].forEach(function (p, i) {
      upon(g, x + p[0], y + p[1], i < 2 ? C.lav3 : C.wood3);
    });
  }

  /* ================= visitors ================= */
  const ease = function (p) {
    p = Math.max(0, Math.min(1, p));
    return p * p * (3 - 2 * p);
  };
  const HOVERS = [
    [150, 20], [-32, 46], [-26, 38], [30, 47], [37, 40], [150, 8],
  ]; // in from the right, to the two baskets, and off
  function hummingbird(g, u) {
    const leg = 170 / 5,
      k = Math.min(4, Math.floor(u / leg)),
      p = ease((u - k * leg) / 12),
      a = HOVERS[k],
      b = HOVERS[k + 1],
      x = Math.round(a[0] + (b[0] - a[0]) * p),
      y = Math.round(a[1] + (b[1] - a[1]) * p) + (p === 1 && (u >> 3) & 1 ? 1 : 0);
    g.spr(HUM[u & 1], x, y, { anchor: 'bc', flipX: b[0] > a[0] });
  }
  /** A guest on the roof is there from one picture to the next by day; an owl comes down and goes up. */
  function owl(g, m) {
    const u = m.u,
      left = m.len - u,
      up = u < 14 ? 14 - u : left < 14 ? 14 - left : 0;
    g.spr(OWLS[up ? 0 : u % 90 < 3 ? 1 : u % 260 > 200 ? 2 : 0], ROOF + up * 3, RIDGE - 1 - up * 2, { anchor: 'bc' });
  }
  function cat(g, m) {
    // gets up on the roof from behind the ridge, and goes back down there
    const sp = CAT[(m.u >> 4) & 1],
      n = Math.min(sp.h, m.u >> 2, (m.len - m.u) >> 2);
    if (n > 0) g.spr(n < sp.h ? { w: sp.w, h: n, data: sp.data.slice(0, n * sp.w) } : sp, ROOF, RIDGE - 1, { anchor: 'bc' });
  }
  function hedgehog(g, m) {
    const way = m.n & 1 ? 1 : -1,
      stop = m.u % 150,
      go = Math.floor(m.u / 150) * 110 + Math.min(110, stop),
      x = -way * 142 + way * Math.floor(go * 0.43);
    g.spr(HOG[stop < 110 ? (m.u >> 2) & 1 : 0], x, 88, { anchor: 'bc', flipX: way > 0 });
  }
  const PANE = ['plum', 'dark', 'lav1', 'wood1', 'wood2', 'wood3'].map(function (k) {
    return PX.u32(C[k]);
  });
  function star(g, u) {
    // the glass shows it: there is no sky out here
    for (let k = 0; k < 9; k++) {
      const t = u - k / 3,
        x = Math.round(38 - t * 4),
        y = Math.round(10 + t * 0.7);
      if (t < 0 || y > 23 || (PANE.indexOf(g.get(x + g.ox, y + g.oy) >>> 0) < 0 && PANE.indexOf(raw(g, x, y)) < 0)) continue;
      g.px(x, y, k < 2 ? C.paper : k < 5 ? C.lav3 : C.lav2);
    }
  }
  const raw = function (g, x, y) {
    x += g.ox;
    y += g.oy;
    return x >= 0 && y >= 0 && x < g.w && y < g.h ? g.d[y * g.w + x] : 0;
  };

  /* ================= all done ================= */
  const DONE = 108,
    PARTY = 76,
    CONFETTI = ['rose3', 'lav2', 'rose4', 'poppy', 'butter', 'rose2', 'lav3'],
    EDGE = ['rose2', 'lav1', 'rose3', 'terra2', 'ochre', 'rose1', 'lav2'];
  function party(g, f, o) {
    const u = o.u,
      wide = o.x1 - o.x0;
    for (let i = 0; i < o.petals; i++) {
      const t = u - Math.floor(hash(i, 81) * o.dur * 0.42),
        y = Math.floor(((t * (1.2 + hash(i, 82) * 0.8) * o.h) / 88) * (o.h < 60 ? 1.4 : 1)) - 3;
      if (t < 0 || y >= o.h) continue;
      const x = o.x0 + Math.floor(((i + hash(i, 83)) * wide) / o.petals) + Math.round(4 * Math.sin(t / 7 + i)),
        c = C[CONFETTI[i % CONFETTI.length]],
        turn = ((t >> 2) + i) & 3;
      const e = C[EDGE[i % CONFETTI.length]];
      [
        [[0, 0], [1, 0], [2, 1]],
        [[1, 0], [0, 1], [1, 1]],
        [[1, 0], [1, 1], [0, 2]],
        [[0, 0], [0, 1], [1, 1]],
      ][turn].forEach(function (p, k) {
        g.px(x + p[0], y + p[1], k < 2 ? c : e);
      });
    }
    const A = GH.life && GH.life.SPR;
    if (!A) return;
    o.flyers.forEach(function (q, i) {
      // [from x, y, by way of x, y, to x, y, starts]
      const len = o.dur - q[6],
        p = (u - q[6]) / len;
      if (p < 0 || p >= 1) return;
      const e = 1 - p;
      const x = e * e * q[0] + 2 * e * p * q[2] + p * p * q[4],
        y = e * e * q[1] + 2 * e * p * q[3] + p * p * q[5] + 2 * Math.sin(u * 0.6 + i * 2),
        sp = A.BF[[0, 1, 2, 1][((u >> 1) + i) & 3]];
      g.spr(i % 3 && GH.dye ? GH.dye(sp, i % 3 === 1 ? BLUE : ROSE) : sp, Math.round(x), Math.round(y), {
        anchor: 'bc',
        flipX: q[4] > q[0],
      });
    });
  }
  const BLUE = 'ochre>lav2 butter>lav3 poppy>lav1 terra3>lav2 terra2>lav1',
    ROSE = 'ochre>rose3 butter>rose4 poppy>rose2 terra3>rose3 terra2>rose2';
  const FLYERS = [
    [-150, 60, -60, -30, 150, 20, 4], [150, 50, 40, -24, -150, 30, 14], [-30, 84, -90, 10, 60, -8, 22],
    [60, 80, 120, 20, -20, -8, 30], [0, 80, 50, 30, 150, 4, 40],
  ];
  const GLASS = ['gold', 'cream', 'terra4', 'butter', 'glass4', 'glass3', 'paper'].map(function (k) {
    return PX.u32(C[k]);
  });
  function shimmer(g, u) {
    // a light runs over the panes, once there and once back
    const s = GH.strip;
    if (u >= 60) return;
    const mid = -130 + (u < 30 ? u : 60 - u) * 10;
    for (let y = 6; y < 68; y++)
      for (let k = 0; k < 20; k++) {
        const x = mid + k - (y >> 1) + 20;
        if ((k > 12 && k < 16) || !(s.isGlass && s.isGlass(x, y))) continue;
        if (GLASS.indexOf(raw(g, x, y)) >= 0) g.px(x, y, C.paper);
      }
  }
  function twinkles(g, u) {
    // on the iron and the ridges
    for (let i = 0; i < 12; i++) {
      const t = u - 8 - i * 6;
      if (t < 0 || t >= 12) continue;
      const x = Math.round((hash(i, 91) - 0.5) * 196),
        y = Math.abs(x) < 46 ? 8 + Math.round(Math.abs(x) / 5) : 27 + Math.round(hash(i, 92) * 14);
      g.px(x, y, C.paper);
      if (t > 2 && t < 9)
        [[-1, 0], [1, 0], [0, -1], [0, 1]].forEach(function (d) {
          g.px(x + d[0], y + d[1], C.cream);
        });
      if (t > 4 && t < 7)
        [[-2, 0], [2, 0], [0, -2], [0, 2]].forEach(function (d) {
          g.px(x + d[0], y + d[1], C.paper);
        });
    }
  }

  const FRONT = {
    owl: owl,
    cat: cat,
    hedgehog: hedgehog,
    hummingbird: function (g, m) {
      hummingbird(g, m.u);
    },
    star: function (g, m) {
      star(g, m.u);
    },
  };
  function front(g, f, c, u) {
    if (u >= 0) {
      shimmer(g, u);
      twinkles(g, u);
      party(g, f, { u: u, dur: DONE, x0: -128, x1: 128, h: 88, petals: 64, flyers: FLYERS });
      return;
    }
    fireflies(g, f, c);
    const t = mothAt(f, c);
    if (t >= 0) moth(g, t);
    const m = GH.moments.at(f, c);
    if (m && FRONT[m.kind]) FRONT[m.kind](g, m);
  }
  /** Does somebody sit on the roof? Then the robin does not come. */
  const onRoof = function (f, c) {
    const m = GH.moments.at(f, c);
    return !!m && (m.kind === 'cat' || m.kind === 'owl');
  };

  const SITS = ['cat', 'owl', 'rainbow'];
  /** Is somebody on the move? Then the page does not stop here: they would hang in the air. Who sits may stay. */
  const passing = function (f, c, u) {
    const m = GH.moments.at(f, c);
    return u >= 0 || mothAt(f, c) >= 0 || (!!m && (SITS.indexOf(m.kind) < 0 || Math.min(m.u, m.len - m.u) < 60));
  };

  /** What a tick looks like, in a word. */
  function look(f, c, u) {
    if (u >= 0) return 'done' + u;
    if (c.still) return '';
    let s = '';
    for (let i = 0, n = flying(c); i < n; i++) {
      const p = fly(i, f);
      if (p[2]) s += p;
    }
    const t = mothAt(f, c);
    if (t >= 0) s += 'm' + t;
    if (c.season === 'winter' && c.light > 4) s += 'w' + (Math.floor(f / 18) % 3);
    const m = GH.moments.at(f, c);
    if (!m) return s;
    const e = Math.min(m.u, m.len - m.u);
    return (
      s +
      m.kind +
      (m.kind === 'cat'
        ? [Math.min(7, e >> 2), (m.u >> 4) & 1]
        : m.kind === 'owl'
          ? [Math.min(14, e), m.u % 90 < 3, m.u % 260 > 200]
          : m.kind === 'rainbow'
            ? Math.min(60, e)
            : m.kind === 'geese'
              ? m.u >> 1
              : m.u)
    );
  }
  const busy = function (f, c, u, next) {
    return look(f, c, u) !== look(f + 1, next || c, u >= 0 && u + 1 < DONE ? u + 1 : -1);
  };

  GH.moments = {
    at: at,
    behind: behind,
    inside: inside,
    swag: swag,
    front: front,
    party: party,
    busy: busy,
    passing: passing,
    onRoof: onRoof,
    guests: guests,
    DONE: DONE,
    PARTY: PARTY,
    EVERY: EVERY,
    LENGTH: LENGTH,
  };
})();
