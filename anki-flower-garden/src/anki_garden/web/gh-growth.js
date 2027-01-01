/* Anki Flower Garden — how a plant gets on: how grown it is, how well it is, and how it moves. */
(function () {
  'use strict';
  const PX = window.PX;
  const { C, grid, spr } = window.GH;

  /* ================= a plant that has gone without =================
   * Missed days add up to a thirst (state.py), and a day of study takes QUENCH of it away again, from the first answer on. One
   * missed day shows nothing but a grey sky. Then plants wilt, from the far end of the watering order, and in the end they
   * wither: brown and sunk. They are never gone: the same plant gets up again, and the last one standing only wilts. */
  const QUENCH = 3,
    AILING = { from: 1, most: 10 };
  const thirstLeft = function (thirst, watered) {
    return Math.max(0, (thirst || 0) - QUENCH * (watered > 0 ? watered : 0));
  };
  /** How many of n plants are poorly: { ill: wilted or worse, dead: withered }. */
  function ailing(n, thirst) {
    const x = Math.max(0, Math.min(1, (thirst - AILING.from) / (AILING.most - AILING.from)));
    return {
      ill: Math.min(n, x > 0 ? Math.max(thirst >= 2 ? 1 : 0, Math.round(n * Math.min(1, x * 1.8))) : 0),
      dead: Math.min(Math.max(0, n - 1), Math.round(n * Math.max(0, (x - 0.25) / 0.75))),
    };
  }
  /** 0 well, 1 wilted, 2 withered: the plant at place `ord` of n in the watering order. */
  function healthOf(ord, n, thirst) {
    if (!(thirst > AILING.from)) return 0;
    const a = ailing(n, thirst),
      k = n - 1 - ord;
    return k < a.dead ? 2 : k < a.ill ? 1 : 0;
  }
  const fadeMap = function (text) {
    const m = new Map();
    text.split(' ').forEach(function (p) {
      const q = p.split('>');
      m.set(PX.u32(C[q[0]]), PX.u32(C[q[1]]));
    });
    return m;
  };
  const AILS = [
    null,
    fadeMap(
      'leaf5>butter leaf4>ochre leaf3>leaf4 leaf2>leaf3 leaf1>leaf2 rose4>lav3 rose3>rose2 rose2>rose1 lav3>lav2 lav2>lav1 lav1>plum poppy>terra2 butter>ochre paper>cream cream>terra4',
    ),
    fadeMap(
      'leaf5>wood3 leaf4>wood3 leaf3>wood2 leaf2>wood1 leaf1>wood1 rose4>terra3 rose3>terra2 rose2>terra1 rose1>terra1 plum>dark lav3>wood3 lav2>wood2 lav1>wood1 poppy>terra1 butter>wood2 ochre>wood2 paper>terra4 cream>wood3 gold>wood3',
    ),
  ];
  const ailed = [null, new WeakMap(), new WeakMap()];
  /** A sprite in poor health. sink: a withered one that stands loses a few rows of stem, and its head comes down. */
  function ail(sp, k, sink) {
    if (!k || !sp) return sp;
    let o = ailed[k].get(sp);
    if (o) return o;
    const m = AILS[k];
    let data = sp.data.map(function (v) {
      const c = m.get(v);
      return c === undefined ? v : c;
    });
    if (k === 2 && sink && sp.h > 14) {
      const out = new data.constructor(data.length),
        gone = [0.5, 0.62, 0.74, 0.86].map(function (p) {
          return Math.round(sp.h * p);
        });
      let to = sp.h - 1;
      for (let y = sp.h - 1; y >= 0; y--) {
        if (gone.indexOf(y) >= 0) continue;
        out.set(data.subarray(y * sp.w, (y + 1) * sp.w), to * sp.w);
        to--;
      }
      data = out;
    }
    o = { w: sp.w, h: sp.h, data: data };
    ailed[k].set(sp, o);
    return o;
  }
  const SPARK = [
    grid('...\n.W.\n...'),
    grid('.W.\nWyW\n.W.'),
    grid('..W..\n.....\nW.y.W\n.....\n..W..'),
    grid('W...W\n.....\n.....\n.....\nW...W'),
  ].map(function (x) {
    return spr(x);
  });
  const STAGE_AGES = [0, 0.3, 1, 2, 4.5]; // weeks after planting: planted, sprout, bud, bloom, flourish
  function stageOf(age) {
    let st = -1;
    while (st < 4 && age >= STAGE_AGES[st + 1]) st++;
    return st;
  }
  /** How grown a plant is: its own clock, no further than `most`, and not flourishing before the week authored for it. */
  function stageAt(week, planted, most, flourishes) {
    const st = Math.min(most || 4, stageOf(week - planted));
    return st === 4 && flourishes !== undefined && week < flourishes ? 3 : st;
  }
  const LOOP = 240,
    IDLE = 480;
  const phase = function (i, loop) {
    return Math.floor(((i * 0.618) % 1) * loop);
  };
  /** Which sway frame a plant holds: a 4-frame cycle inside a short window, still the rest of the time. */
  function swayFrame(i, f, loop, n) {
    loop = loop || LOOP;
    const t = (((f + phase(i, loop)) % loop) + loop) % loop; // golden-ratio phases keep neighbours apart
    if (t >= 16) return 'rest';
    return PX.seq(t, [['s1', 4], ['s2', 4], ['s1', 4], ['rest', 4]]);
  }
  /** The plant's own idle if it has one, the plain sway if it does not. */
  function idleFrame(set, i, f, loop) {
    loop = loop || IDLE;
    if (!set || !set.idle) return swayFrame(i, f, loop);
    const t = (((f + phase(i, loop)) % loop) + loop) % loop;
    return t < set.idleLen ? PX.seq(t, set.idle) : 'rest';
  }

  Object.assign(window.GH, { thirstLeft, ailing, healthOf, AILS, ail, SPARK, stageAt, IDLE, phase, swayFrame, idleFrame });
})();
