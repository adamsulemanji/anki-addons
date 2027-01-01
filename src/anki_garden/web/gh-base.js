/* Anki Flower Garden — what every drawing is made with: the palette, and the tools for hand-drawn grids.
 *
 * Load after px.js. This file makes window.GH; each art file after it adds its own names (Object.assign at its end) and may
 * use those of the files before it. web_pages.py has the order.
 *
 * A part of a plant is a grid of letters, one for each pixel; L says which colour a letter is. compose() places parts and
 * stems on a larger grid, and remembers how, so that a pose can be the same plant with one part moved.
 *
 * GH.SET[name] is a plant: its five stages from seed to full flower. Each stage has the frames of one drawing:
 *   rest, s1, s2     standing, and two steps of a sway
 *   slack, dip, half, up   thirsty, and the way back up when it is watered
 *   i0, i1 ...       its own small movement, in the order and for the ticks that `idle` says
 */
(function () {
  'use strict';
  const PX = window.PX;
  const C = {
    dark: '#4c2b3b', terra1: '#96434a', terra2: '#c26a50', terra3: '#df9268', terra4: '#f4c193',
    leaf1: '#1f434d', leaf2: '#2f6a5b', leaf3: '#518f5e', leaf4: '#86b46c', leaf5: '#c3d88f',
    plum: '#5b2c62', rose1: '#a23c7a', rose2: '#d66299', rose3: '#f097b6', rose4: '#fdd3da',
    lav1: '#7768b8', lav2: '#a595dc', lav3: '#d2c7f2',
    ochre: '#d68a3a', butter: '#f3c552', cream: '#fcebad',
    glass1: '#93c0b6', glass2: '#b4d7c9', glass3: '#d1e9dc', glass4: '#eaf6ec',
    wood1: '#7c5449', wood2: '#a97b5a', wood3: '#d3a679',
    paper: '#fffaf0', poppy: '#e6563f', gold: '#f8d998',
  };
  const L = {
    D: C.dark, 1: C.terra1, 2: C.terra2, 3: C.terra3, 4: C.terra4,
    a: C.leaf1, b: C.leaf2, c: C.leaf3, d: C.leaf4, e: C.leaf5,
    p: C.plum, q: C.rose1, r: C.rose2, s: C.rose3, t: C.rose4,
    u: C.lav1, v: C.lav2, w: C.lav3, x: C.ochre, y: C.butter, z: C.cream,
    5: C.glass1, 6: C.glass2, 7: C.glass3, 8: C.glass4, f: C.wood1, g: C.wood2, h: C.wood3,
    W: C.paper, o: C.poppy, G: C.gold,
    M: C.wood1, N: C.wood2, K: C.dark, // soil: base, crumb light, crumb dark (swapped for dry / wet)
  };
  const DRY = { M: C.wood3, N: C.terra4, K: C.wood1 };
  const WET = { M: C.dark, N: C.wood1, K: C.dark };
  function grid(art) {
    const r = art.split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    const w = Math.max.apply(null, r.map(function (s) { return s.length; }));
    return r.map(function (s) { return s + '.'.repeat(w - s.length); });
  }
  const DARKER = { e: 'd', d: 'c', c: 'b', b: 'a', t: 's', s: 'r', r: 'q', q: 'p' };
  /** items: [part, x, y, flags]; f = mirror, k = one ramp step darker. ['stem', [[x,y]..], width] draws a stem. */
  function compose(w, h, items) {
    const o = []; for (let y = 0; y < h; y++) o.push(new Array(w).fill('.'));
    const put = function (x, y, ch) { if (x >= 0 && y >= 0 && x < w && y < h) o[y][x] = ch; };
    items.forEach(function (it) {
      if (it[0] === 'stem') {
        const P = it[1], sw = it[2] || 2;
        for (let i = 0; i < P.length - 1; i++) {
          const n = Math.max(Math.abs(P[i + 1][0] - P[i][0]), Math.abs(P[i + 1][1] - P[i][1])) || 1;
          for (let k = 0; k <= n; k++) {
            const x = Math.round(P[i][0] + (P[i + 1][0] - P[i][0]) * k / n), y = Math.round(P[i][1] + (P[i + 1][1] - P[i][1]) * k / n);
            const c = it[3] || 'db';
            put(x, y, c[0]); if (sw > 1) put(x + 1, y, c[1]); if (sw > 2) put(x + 2, y, c[2] || c[1]);
          }
        }
        return;
      }
      const g = it[0], fl = it[3] || '';
      g.forEach(function (row, y) {
        for (let x = 0; x < row.length; x++) {
          let ch = row[fl.indexOf('f') >= 0 ? row.length - 1 - x : x];
          if (ch === '.') continue;
          if (fl.indexOf('k') >= 0 && DARKER[ch]) ch = DARKER[ch];
          put(it[1] + x, it[2] + y, ch);
        }
      });
    });
    const out = o.map(function (r) { return r.join(''); });
    out.src = { w: w, h: h, items: items }; // kept so a frame can redraw the plant with one part moved
    return out;
  }
  const spr = function (g, over) { return PX.sprite(g.join('\n'), over ? Object.assign({}, L, over) : L); };
  /** Shift whole rows: bands = [[lastRow, dx], ...] from the top. The pixel way to sway. */
  function bend(g, bands) {
    const pad = 3;
    return g.map(function (row, y) {
      let dx = 0; for (let i = 0; i < bands.length; i++) if (y <= bands[i][0]) { dx = bands[i][1]; break; }
      return '.'.repeat(pad + dx) + row + '.'.repeat(pad - dx);
    });
  }
  const SPROUT = grid(`
    ..ee.......cc..
    .eddd....ccdcc.
    .edddc..cddccb.
    ..eddcc.cdccb..
    ...cddcdcdcb...
    .....cddcb.....
    ......db.......
    ......db.......
    ......db.......
    ......cb.......
  `);
  const SPROUT2 = grid(`
    .....e.....
    ....edc....
    ....edcb...
    .ee.edcb...
    eddcedb.cc.
    .cddcdbcdcb
    ...ccdccb..
    .....db....
    .....db....
    .....cb....
  `);
  const MOUND = grid(`
    ....NNM....
    ..NNMMMMK..
    .NMMMKMMMK.
  `);
  const MARKER = grid(`
    WWWW6
    WrrW6
    WWWW6
    WccW6
    .WW6.
    ..h..
    ..g..
    ..g..
  `);
  function cut(g, row, n) { return n > 0 ? g.slice(0, row).concat(g.slice(row + n)) : g.slice(0, row).concat([g[row]], g.slice(row)); }
  function frames(g, slackG) {
    const h = g.length, a = Math.round(h * 0.34), b = Math.round(h * 0.16), m = Math.round(h * 0.62);
    const sl = slackG || cut(g, m, 1);
    const set = {};
    const both = function (name, gr, over) { set[name] = spr(gr, over); };
    both('rest', bend(g, [])); both('s1', bend(g, [[a, 1]])); both('s2', bend(g, [[b, 2], [a, 1]]));
    both('slack', bend(sl, [[Math.round(b * 0.8), -2], [a, -1]]));
    both('dip', bend(cut(sl, m - 3, 1), [[b, -2], [a, -1]]));
    both('up', bend(cut(g, m, -1), []));
    return set;
  }
  const PLANTED = frames(compose(17, 10, [[MOUND, 3, 7], [MARKER, 11, 1]]));
  const SP1 = frames(SPROUT), SP2 = frames(SPROUT2);
  const SEED_S = frames(compose(11, 6, [[grid('.NNMM.\nNMMMMK'), 2, 4], [MARKER.slice(0, 7), 6, 0]]));
  const SPROUT_S = grid(`
    ...............
    ....dd...cc....
    ..eddddcdccc...
    .eddcccdcbccb..
    eddc..dcb..ccb.
    edc...db....cb.
    .c....db....b..
    ......db.......
    ......cb.......
  `);
  /** Give a plant its own thirsty drawing. dip = the slack pose 1px lower; half = the way back up. */
  function thirsty(set, restG, slackG, lean) {
    const h = slackG.length, hold = lean || [];
    set.slack = spr(bend(slackG, hold)); set.dip = spr(bend(cut(slackG, Math.round(h * 0.66), 1), hold)); set.half = spr(bend(cut(restG, Math.round(h * 0.6), 1), []));
  }
  /** Swap characters in a grid: a second flower colour from the same drawing. */
  function recol(g, m) { return g.map(function (r) { return r.replace(/./g, function (c) { return m[c] || c; }); }); }
  /** Redraw a composed plant with a few of its parts moved or replaced: {index: [dx, dy, otherGrid?]}. */
  function tweak(G, ch) {
    const s = G.src;
    return compose(s.w, s.h, s.items.map(function (it, k) {
      const c = ch[k]; if (!c || it[0] === 'stem') return c && it[0] === 'stem' ? ['stem', it[1].map(function (p, i) { return i === it[1].length - 1 ? [p[0] + c[0], p[1] + c[1]] : p; }), it[2], it[3]] : it;
      return [c[2] || it[0], it[1] + c[0], it[2] + c[1], it[3]];
    }));
  }
  /** Hang a plant's own parts lower: leaves swap for their limp drawing, flowers and stem ends drop. */
  function limp(G, swaps, drop) {
    const s = G.src;
    return compose(s.w, s.h, s.items.map(function (it) {
      if (it[0] === 'stem') return ['stem', it[1].map(function (p, i) { return i ? [p[0], p[1] + Math.min(drop, i * drop)] : p; }), it[2], it[3]];
      for (let i = 0; i < swaps.length; i++) if (swaps[i][0] === it[0]) return [swaps[i][1], it[1], it[2] + (swaps[i][2] || 0), it[3]];
      return [it[0], it[1], it[2] + drop, it[3]];
    }));
  }
  /** Idle frames: steps = [[{part: [dx, dy, grid?]}, ticks], ...] redrawn from the plant's own parts. */
  function idle(set, G, steps) {
    set.idle = steps.map(function (st, n) { const k = 'i' + n; set[k] = spr(bend(tweak(G, st[0]), [])); return [k, st[1]]; });
    set.idleLen = set.idle.reduce(function (a, b) { return a + b[1]; }, 0);
    return set;
  }
  /** One part after another makes the same small move, the next starting before the last has finished. */
  function chain(parts, move, ticks) {
    const out = [];
    for (let i = 0; i <= parts.length; i++) { const c = {}; if (i < parts.length) c[parts[i]] = move; if (i > 0) c[parts[i - 1]] = move; out.push([c, ticks]); }
    return out;
  }
  const low = function (g, from, dx) { return g.map(function (r, y) { return y < from ? '.' + r + '.' : dx < 0 ? r + '..' : '..' + r; }); }; // lower rows lag 1px behind the top
  const NOD = [0, 1]; // a heavy flower dips 1px
  // lavender: spikes flick sideways one at a time, left to right
  const FL = [1, 0];
  const partsOf = function (G, g) { const r = []; G.src.items.forEach(function (it, k) { if (it[0] === g) r.push(k); }); return r; };
  const set5 = function (a) { return a.map(function (g) { return frames(g); }); };
  const tint = function (G, parts, m) { return compose(G.src.w, G.src.h, G.src.items.map(function (it) { return parts.indexOf(it[0]) >= 0 ? [recol(it[0], m), it[1], it[2], it[3]] : it; })); };
  const SET = {};

  window.GH = {
    C, L, DRY, WET, grid, DARKER, compose, spr, bend, frames, recol, limp, thirsty, idle, chain, low, NOD, FL, set5, tint,
    partsOf, SPROUT, SPROUT_S, MOUND, MARKER, PLANTED, SP1, SP2, SEED_S, SET, CACHES: [],
  };
})();
