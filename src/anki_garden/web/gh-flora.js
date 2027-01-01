/* Anki Flower Garden — more plants: tulips, sunflowers, roses, hydrangeas, orchids, cacti and succulents, a fern, strawberries and a bonsai.
 *
 * Load after gh-art.js and before gh-strip.js. It adds to GH.SET, for each plant in a large and in a small size (the name with
 * an s before it), the five stages that every plant has: seed, sprout, in bud, in flower, at its best. GH.FLORA is their part
 * of GH.PLANTS, in gh-plants.js. The poses, and how they wilt, are made from these drawings as for the others (GH.frames).
 *
 * A plant is drawn by a few strokes on a grid of letters, from the middle of its foot: x to the right, y up.
 */
(function () {
  'use strict';
  const GH = window.GH, grid = GH.grid, hash = window.PX.hash;

  /* ================= a grid to draw on ================= */
  function sheet(w, h, draw) {
    const o = []; for (let y = 0; y < h; y++) o.push(new Array(w).fill('.'));
    const mid = w >> 1, px = function (x, y, c) { x = Math.round(x) + mid; y = h - 1 - Math.round(y); if (c !== '.' && x >= 0 && y >= 0 && x < w && y < h) o[y][x] = c; };
    draw({
      px: px,
      /** A curved stroke through three points; c: its colours from left to right. */
      stem: function (a, b, d, c) {
        const n = 2 * (Math.abs(a[0] - d[0]) + Math.abs(a[1] - d[1]) + 2);
        for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, x = u * u * a[0] + 2 * u * t * b[0] + t * t * d[0], y = u * u * a[1] + 2 * u * t * b[1] + t * t * d[1]; for (let k = 0; k < c.length; k++) px(Math.round(x) + k, y, c[k]); }
      },
      /** A part, by the middle of its lowest row. */
      put: function (g, x, y, flip) { g.forEach(function (r, j) { for (let i = 0; i < r.length; i++) px(x - (r.length >> 1) + i, y + g.length - 1 - j, r[flip ? r.length - 1 - i : i]); }); },
      /** A ball of small things, lit from the upper left. c: four letters, dark to light. */
      ball: function (x, y, r, c, seed, flat) {
        for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
          const d = Math.hypot(i, j * (flat || 1)) + (hash(i + 31 * seed, j + 77) - 0.5) * 1.2; if (d > r) continue;
          const l = (-i + 1.4 * j) / r + (hash((i >> 1) + 40, (j >> 1) + 9 * seed) - 0.5) * 1.3; px(x + i, y + j, l > 1 ? c[3] : l > 0.1 ? c[2] : l > -0.9 ? c[1] : c[0]);
        }
      },
    });
    return o.map(function (r) { return r.join(''); });
  }

  /* ================= parts ================= */
  const TULIP = grid(`
    .s..t..r.
    .ss.s.rr.
    tsssssrrq
    tsssssrrq
    tssssrrrq
    tssssrrrq
    .sssrrrq.
    ..srrrq..
  `), TULIPS = grid(`
    .s.t.r.
    tsssrrq
    tsssrrq
    tssrrrq
    .ssrrq.
    ..srq..
  `), TULIPB = grid(`
    ..s..
    .tsr.
    .tsr.
    .csrb
    .ccbb
    ..cb.
  `);
  const ROSE = grid(`
    ..oo3o2..
    .o3oo221.
    oo2112oo1
    o21oo12o1
    oo2o21o21
    .oo221o1.
    ..o2oo1..
  `), ROSES = grid(`
    .o3o2.
    o2112o
    oo1o21
    o22o11
    .oo21.
  `), ROSEB = grid(`
    .o.
    3o1
    coa
    .c.
  `);
  const LEAF = grid(`
    .dd..
    edddc
    .ddcb
  `);
  const ORCHID = grid(`
    ..ss...
    .tsss..
    ssstsss
    tssqsrs
    .srqrs.
    ..yxy..
  `), ORCHIDB = grid(`
    .s.
    tsr
    .r.
  `);
  const BERRY = grid(`
    .cdc.
    oo3o1
    o3oo1
    .oo1.
    ..1..
  `), BERRYS = grid(`
    cdc
    o31
    .1.
  `), STAR = grid(`
    .W.
    WyW
    .W.
  `);
  /** A flower head with rays round a dark middle. */
  function sun(s, x, y, r, c) {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      const d = Math.hypot(i, j), a = Math.atan2(j, i);
      if (d <= c) s.px(x + i, y + j, d > c - 1 ? 'f' : (i + j) & 1 ? 'D' : 'f');
      else if (d <= r + 0.2 && d <= r - 1.6 + 1.9 * Math.abs(Math.cos(a * 4 + 0.4))) s.px(x + i, y + j, d < c + 1 ? 'x' : i - j > r * 0.8 ? 'x' : -i + j > r ? 'z' : 'y');
    }
    if (c > 2) s.px(x - 1, y + 1, 'g');
  }
  const blade = function (s, x, y, lean) { s.stem([x, 0], [x + lean * 0.3, y * 0.7], [x + lean, y], lean < 0 ? 'dc' : 'cb'); };

  /* ================= the plants: [small, large], and for each the stages in bud, in flower and at its best =================
   * k: 0, 1, 2 for the stage; b: large. */
  const DRAW = {
    tulip: function (s, k, b) {
      const h = b ? [24, 34, 38][k] : [13, 18, 20][k], head = k ? b ? TULIP : TULIPS : TULIPB, n = b ? [[0, h], [-10, h - 9], [10, h - 6], [-4, h - 15]] : [[0, h], [-7, h - 6], [7, h - 4]];
      (b ? [[-5, 20, -10], [5, 22, 9], [-2, 15, -4], [2, 16, 5]] : [[-3, 11, -6], [3, 12, 6], [0, 9, -2]]).forEach(function (q) { blade(s, q[0], q[1] * (k ? 1 : 0.7), q[2]); });
      n.slice(0, k === 2 ? 4 : k === 1 ? 3 : 2).forEach(function (q) { s.stem([0, 0], [q[0] * 0.3, q[1] * 0.6], q, b ? 'db' : 'c'); s.put(head, q[0], q[1]); });
    },
    sunflower: function (s, k, b) {
      const h = b ? [24, 36, 42][k] : [13, 19, 21][k], r = b ? [3, 7, 8][k] : [2, 5, 6][k];
      const one = function (x, y, R) { s.stem([0, 0], [x * 0.1, y * 0.6], [x, y], b ? 'db' : 'c'); if (k) sun(s, x, y, R, Math.round(R * 0.48)); else { s.ball(x, y, R, 'bcdd', 3); s.px(x, y + R, 'y'); s.px(x - 1, y + R - 1, 'y'); } };
      if (k === 2) { one(b ? -13 : -7, b ? 25 : 11, b ? 5 : 4); if (b) one(13, 21, 5); }
      one(0, h, r);
      (b ? [[-1, 8, -9, 11], [1, 12, 10, 15], [-1, 17, -9, 20], [1, 5, 7, 6]] : [[0, 4, -6, 6], [0, 6, 6, 8]]).forEach(function (q) { s.stem([q[0], q[1]], [q[2] * 0.6, q[3] + 2], [q[2], q[3] - 1], 'd'); s.stem([q[0], q[1] - 1], [q[2] * 0.6, q[3] + 1], [q[2], q[3] - 2], 'c'); s.stem([q[0], q[1] - 2], [q[2] * 0.6, q[3] - 1], [q[2], q[3] - 2], 'b'); });
    },
    rose: function (s, k, b) {
      const head = k ? b ? ROSE : ROSES : ROSEB, n = b ? [[0, [20, 28, 32][k]], [-12, [13, 20, 22][k]], [12, [15, 22, 24][k]], [-6, 12], [8, 11]] : [[0, [11, 16, 18][k]], [-7, [7, 10, 12][k]], [7, [8, 11, 13][k]], [1, 7]];
      const on = n.slice(0, k === 2 ? 5 : 3);
      on.forEach(function (q) { s.stem([0, 0], [q[0] * 0.5, q[1] * 0.5], q, b ? 'cb' : 'c'); });
      (b ? [[-8, 5], [7, 4], [-3, 9], [4, 12], [-9, 11], [10, 10], [0, 3], [-4, 17], [5, 18]] : [[-5, 2], [4, 2], [-3, 6], [3, 7], [0, 0]]).forEach(function (q, i) { s.put(LEAF, q[0], q[1], i & 1); });
      on.forEach(function (q) { s.put(head, q[0], q[1]); });
    },
    hydrangea: function (s, k, b) {
      const n = b ? [[0, [13, 24, 29][k], 9], [-13, [9, 15, 17][k], 7], [13, [9, 16, 19][k], 7]] : [[-6, [6, 10, 11][k], 5], [6, [7, 11, 13][k], 5], [0, [9, 15, 18][k], 5]];
      n.forEach(function (q) { s.stem([0, 0], [q[0] * 0.4, q[1] * 0.6], [q[0], q[1]], 'cb'); });
      (b ? [[-12, 3], [10, 3], [-6, 6], [6, 7], [0, 2], [-16, 7], [16, 7], [0, 12]] : [[-7, 2], [6, 2], [-3, 4], [3, 5], [0, 0]]).forEach(function (q, i) { s.put(LEAF, q[0], q[1], i & 1); });
      n.forEach(function (q, i) { const r = Math.round(q[2] * [0.5, 0.85, 1][k]); s.ball(q[0], q[1], r, k ? 'uvvw' : 'cdde', i + 2); if (k) for (let j = 0; j < r; j++) { const a = j * 2.4, d = r * Math.sqrt(j / r) * 0.8; s.px(q[0] + d * Math.cos(a), q[1] + d * Math.sin(a), 'W'); } });
    },
    orchid: function (s, k, b) {
      (b ? [[-12, 6], [12, 7], [-7, 9], [8, 3]] : [[-7, 4], [7, 4], [-4, 6]]).forEach(function (q) { [0, 1, 2].forEach(function (d) { s.stem([0, d], [q[0] * 0.5, q[1] + 2 + d], [q[0], q[1] - 2 + d], 'bcd'[d]); }); });
      const arch = function (side, h, w, n) {
        s.stem([side, 0], [side * 0.5 - side * 2, h * 1.25], [side * w, h * 0.72], 'c');
        for (let i = 0; i < n; i++) { const t = 0.62 + 0.38 * (n > 1 ? i / (n - 1) : 1), u = 1 - t, x = u * u * side + 2 * u * t * (-1.5 * side) + t * t * side * w, y = 2 * u * t * h * 1.25 + t * t * h * 0.72; s.put(k ? ORCHID : ORCHIDB, x, y - 4, side < 0); }
      };
      if (b) { arch(1, [26, 38, 44][k], 14, k ? 4 : 3); if (k === 2) arch(-1, 34, 13, 3); } else { arch(1, [15, 22, 25][k], 9, k ? 3 : 2); if (k === 2) arch(-1, 16, 8, 2); }
    },
    cactus: function (s, k, b) {
      const limb = function (x, y, w, h) { for (let j = 0; j < h; j++) { const e = j > h - 3 ? h - j === 1 ? 2 : 1 : 0; for (let i = -w + e; i <= w - e; i++) { const rib = ((i + w) % 3) === 1; s.px(x + i, y + j, i > w - 2 ? 'b' : rib ? 'b' : i < -w / 3 ? 'd' : 'c'); if (rib && j % 3 === 1 && i < w - 1) s.px(x + i, y + j, 'z'); } } };
      const H = b ? [18, 28, 33][k] : [10, 15, 18][k], W = b ? 5 : 3, flower = function (x, y) { s.put(b ? ['.t.s.', 'tsysr', '.srq.'] : ['t.s', 'syr', '.q.'], x, y); };
      if (k) { const a = b ? 11 : 6, w = b ? 3 : 1; for (let i = W; i <= a; i++) { s.px(i, H * 0.35, 'b'); s.px(i, H * 0.35 + 1, 'c'); if (b) s.px(i, H * 0.35 + 2, 'd'); } limb(a, H * 0.35, w, Math.round(H * 0.4)); if (k === 2) { for (let i = W; i <= a; i++) { s.px(-i, H * 0.5, 'b'); s.px(-i, H * 0.5 + 1, 'c'); } limb(-a, Math.round(H * 0.5), w, Math.round(H * 0.3)); flower(-a, Math.round(H * 0.8)); flower(a, Math.round(H * 0.75)); } }
      limb(0, 0, W, H); if (k) flower(0, H - 1);
    },
    fern: function (s, k, b) {
      const R = b ? [12, 19, 22][k] : [7, 11, 13][k], H = b ? [18, 30, 36][k] : [11, 18, 21][k], n = k ? 9 : 5;
      for (let m = 0; m < n; m++) {
        const o = [0, n - 1, 1, n - 2, 2, n - 3, 3, n - 4, 4][n === 9 ? m : m], a = (o / (n - 1) - 0.5) * 2, ex = a * R, ey = H * (1 - 0.72 * Math.abs(a)), cx = a * R * 0.35, cy = ey + H * 0.28 * (Math.abs(a) > 0.1 ? 1 : 0), N = Math.round(ey + Math.abs(ex));
        for (let i = 0; i <= N; i++) { const t = i / N, u = 1 - t, x = 2 * u * t * cx + t * t * ex, y = 2 * u * t * cy + t * t * ey, len = Math.round((b ? 3 : 2) * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.8))); s.px(x, y, 'b'); if (i % 2 && t > 0.15) for (let d = 1; d <= len; d++) { s.px(x - d, y + (d > 1 ? 1 : 0) + 1, m & 1 ? 'd' : 'e'); s.px(x + d, y - (d > 1 ? 1 : 0), m & 1 ? 'c' : 'd'); } }
      }
    },
    strawberry: function (s, k, b) {
      const n = b ? [[-12, 7, 6], [12, 7, 6], [-6, 13, 7], [7, 14, 7], [0, 8, 8], [0, 20, 6]] : [[-7, 4, 4], [7, 4, 4], [-3, 8, 4], [4, 9, 4], [0, 4, 4]], g = [0.7, 0.9, 1][k];
      n.forEach(function (q, i) { s.stem([0, 0], [q[0] * 0.4, q[1] * g], [q[0] * g, q[1] * g], 'b'); s.ball(Math.round(q[0] * g), Math.round(q[1] * g), Math.round(q[2] * g), 'bcde', i + 5); });
      const f = b ? [[-9, 15], [8, 21], [1, 25], [15, 11]] : [[-6, 8], [5, 11], [0, 12]], r = b ? [[-14, 1], [-5, 4], [5, 6], [13, 2], [-9, 9], [9, 12], [0, 14]] : [[-8, 0], [-2, 2], [5, 2], [1, 7], [-6, 5]];
      f.slice(0, k ? 4 : 2).forEach(function (q) { s.put(STAR, Math.round(q[0] * g), Math.round(q[1] * g)); }); if (k) r.slice(0, k === 2 ? 7 : 3).forEach(function (q) { s.put(b ? BERRY : BERRYS, q[0], q[1]); });
    },
    bonsai: function (s, k, b) {
      const z = (b ? 1 : 0.56) * [0.66, 0.9, 1][k], at = function (p) { return [p[0] * z, p[1] * z]; };
      const wood = function (p, q, r, w) { for (let i = 0; i < w; i++) s.stem([at(p)[0] + i, at(p)[1]], [at(q)[0] + i, at(q)[1]], [at(r)[0] + (i >> 1), at(r)[1]], i === 0 ? 'g' : i === w - 1 ? 'D' : 'f'); };
      wood([-2, 0], [-10, 14], [4, 22], b ? 5 : 3); wood([1, 16], [8, 24], [-4, 34], b ? 3 : 2); wood([-3, 13], [-10, 16], [-15, 19], 2); wood([4, 20], [10, 21], [15, 24], 2);
      [[-15, 21, 8], [15, 26, 8], [-3, 36, 10], [3, 30, 6]].forEach(function (q, i) { const r = Math.round(q[2] * z); s.ball(Math.round(q[0] * z), Math.round(q[1] * z), r, 'abcd', i + 11, 1.7); });
      if (k === 2) (b ? [[-18, 22], [-12, 24], [13, 28], [18, 25], [-7, 39], [0, 41], [4, 36], [-2, 35]] : [[-9, 12], [8, 15], [-4, 21], [1, 22], [3, 18]]).forEach(function (q) { s.px(q[0], q[1], 't'); s.px(q[0] + 1, q[1], 's'); s.px(q[0], q[1] - 1, 's'); });
    },
    echeveria: function (s, k, b) { // a low rosette of fat pointed leaves, the ones in front over the ones behind
      const r = b ? [12, 17, 20][k] : [7, 10, 11][k];
      if (k === 2) (b ? [[-7, 33], [9, 29]] : [[4, 20]]).forEach(function (q) { s.stem([0, 2], [q[0] * 0.3, q[1] * 0.8], q, b ? 'sr' : 's'); [[0, 1], [-3, -1], [3, -3]].forEach(function (o) { s.px(q[0] + o[0], q[1] + o[1], 'o'); s.px(q[0] + o[0] + 1, q[1] + o[1], 'o'); s.px(q[0] + o[0], q[1] + o[1] - 1, 'y'); s.px(q[0] + o[0] + 1, q[1] + o[1] - 1, '2'); }); });
      [[90, 0.86], [62, 0.92], [118, 0.92], [38, 1], [142, 1], [12, 1.05], [168, 1.05], [76, 0.68], [104, 0.68], [48, 0.7], [132, 0.7], [20, 0.68], [160, 0.68], [90, 0.46], [58, 0.42], [122, 0.42]].slice(0, b ? 16 : 14).forEach(function (q) {
        const a = q[0] * Math.PI / 180, ux = Math.cos(a), uy = Math.sin(a), long = r * q[1], wide = r * (b ? 0.2 : 0.24);
        for (let y = -2; y <= r + 3; y++) for (let x = -r - 3; x <= r + 3; x++) {
          const l = (x * ux + y * uy) / long, v = x * uy - y * ux, w = Math.abs(v); if (l < 0 || l > 1) continue;
          const most = wide * (l < 0.6 ? 0.5 + 0.5 * l / 0.6 : 1 - Math.pow((l - 0.6) / 0.4, 1.7)) + 0.3; if (w > most) continue;
          s.px(x, y + 2, l > 0.88 ? 's' : w > most - 1 && v > 0 ? 'b' : w > most - 1 ? 'e' : l < 0.35 ? 'c' : 'd');
        }
      });
    },
    aloe: function (s, k, b) {
      const z = [0.62, 0.85, 1][k] * (b ? 1 : 0.55), L = [[-20, 13], [20, 14], [-17, 21], [17, 22], [-10, 28], [11, 29], [-3, 32], [4, 24], [-7, 17], [8, 15]];
      if (k === 2) (b ? [[0, 47], [9, 41]] : [[1, 27]]).forEach(function (q) { s.stem([0, 0], [0, q[1] * 0.6], q, 'b'); for (let j = 0; j < (b ? 11 : 7); j++) { const w = j < 2 ? 0 : b && j > 4 ? 2 : 1; for (let i = -w; i <= w; i++) s.px(q[0] + i, q[1] - j, i < 0 ? '3' : (i + j) % 3 ? 'o' : 'y'); } });
      L.forEach(function (q, m) {
        const X = q[0] * z, Y = q[1] * z, n = Math.round(Math.hypot(X, Y) * 1.6), fat = b ? 2.6 : 1.5;
        for (let i = 0; i <= n; i++) { const t = i / n, x = X * (0.35 * t + 0.65 * t * t), y = Y * (1.25 * t - 0.25 * t * t), w = fat * (1 - t * t); for (let e = -w; e <= w; e += 0.5) s.px(x + e, y, e > w * 0.35 ? 'b' : e < -w * 0.45 ? 'd' : m % 2 ? 'c' : 'd'); if (i % 4 === 2 && t < 0.85) s.px(x + (m & 1 ? 0 : 1), y, 'e'); }
      });
    },
    jade: function (s, k, b) { // a stout little trunk, and fat leaves in pairs
      const z = [0.68, 0.88, 1][k] * (b ? 1 : 0.56), P = [[-12, 15], [12, 16], [-6, 24], [7, 25], [-14, 23], [14, 25], [0, 31]], oval = function (x, y, w, h) {
        for (let j = -h; j <= h; j++) for (let i = -w; i <= w; i++) { const d = Math.hypot(i / (w + 0.3), j / (h + 0.3)); if (d <= 1) s.px(x + i, y + j, d > 0.72 && i - j > 0 ? 'b' : i - j < -w * 0.5 ? 'e' : 'd'); }
      };
      for (let y = 0; y < 14 * z; y++) for (let x = -3; x <= 2; x++) if (b || x > -2 && x < 2) s.px(x, y, x < 0 ? 'g' : 'f');
      P.slice(0, 4).forEach(function (q) { s.stem([q[0] < 0 ? -1 : 1, 6 * z], [q[0] * 0.4 * z, q[1] * 0.5 * z], [q[0] * z, q[1] * z], b ? 'gf' : 'g'); });
      P.forEach(function (q) { const X = Math.round(q[0] * z), Y = Math.round(q[1] * z), w = b ? 4 : 2, h = b ? 2 : 1; oval(X - w, Y, w, h); oval(X + w, Y, w, h); oval(X, Y + h + 1, w - 1, h + (b ? 1 : 0)); s.px(X - 2 * w, Y, 's'); s.px(X + 2 * w, Y, 's'); s.px(X, Y + 2 * h + 2, 's'); });
      if (k === 2) P.slice(2).forEach(function (q) { s.put(STAR, Math.round(q[0] * z), Math.round(q[1] * z) + (b ? 5 : 2)); });
    },
    zebra: function (s, k, b) { // upright points with white bands
      const z = [0.62, 0.85, 1][k] * (b ? 1 : 0.6), L = [[-15, 14], [15, 15], [-11, 21], [12, 21], [-5, 25], [6, 26], [0, 28], [-8, 11], [8, 10], [0, 15]];
      if (k === 2) { const h = b ? 42 : 25; s.stem([0, 0], [-3, h * 0.6], [b ? 6 : 3, h], 'c'); for (let j = 0; j < 4; j++) { s.px((b ? 6 : 3) - j + (j & 1 ? 2 : 0), h - j * 2, 'W'); s.px((b ? 6 : 3) - j + (j & 1 ? 1 : 1), h - j * 2 - 1, 's'); } }
      L.forEach(function (q) {
        const X = q[0] * z, Y = q[1] * z, n = Math.round(Math.hypot(X, Y) * 1.5), fat = b ? 2.8 : 1.6;
        for (let i = 0; i <= n; i++) { const t = i / n, x = X * (0.3 * t + 0.7 * t * t), y = Y * t, w = fat * (1 - t); for (let e = -w; e <= w; e += 0.5) s.px(x + e, y, Math.round(y) % 3 === 1 && t > 0.12 && Math.abs(e) < w ? 'W' : e < 0 ? 'c' : 'a'); s.px(x - w - 0.5, y, 'b'); }
      });
    },
    snakeplant: function (s, k, b) { // swords with a yellow edge
      const z = [0.6, 0.85, 1][k] * (b ? 1 : 0.55), L = [[-5, -9, 33], [6, 9, 35], [-9, -15, 23], [10, 15, 24], [0, 1, 42], [-3, -4, 27], [4, 4, 20]].slice(0, [4, 6, 7][k]);
      L.forEach(function (q) { const H = Math.round(q[2] * z), fat = b ? 3 : 2; for (let y = 0; y <= H; y++) { const t = y / H, x = q[0] * z + (q[1] - q[0]) * z * t * t + Math.sin(t * 5 + q[0]) * (b ? 0.9 : 0.4), w = Math.round(fat * Math.min(1, (1 - t) * 3.2)); for (let e = -w; e <= w; e++) s.px(x + e, y, w && Math.abs(e) === w ? e < 0 ? 'y' : 'x' : (y + (e & 1)) % 5 < 2 ? 'a' : e < 0 ? 'd' : 'c'); } });
      if (k === 2) (b ? [[13, 20], [15, 25], [13, 29]] : [[8, 11], [9, 14]]).forEach(function (q) { s.stem([6, 0], [12, 8], q, 'c'); s.put(STAR, q[0], q[1]); });
    },
    barrel: function (s, k, b) {
      const r = b ? [9, 13, 15][k] : [5, 7, 8][k];
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y * 1.08); if (d > r) continue; const u = Math.asin(Math.max(-1, Math.min(1, x / Math.sqrt(Math.max(1, r * r - y * y))))) * (b ? 3.2 : 2.3), f = Math.abs(u - Math.round(u)); s.px(x, y + r - 1, f < 0.17 ? (y + r) % 3 === 0 ? 'z' : 'y' : f > 0.4 ? 'a' : x - y < -r * 0.4 ? 'd' : x > r * 0.5 ? 'b' : 'c'); }
      const top = 2 * r - 2; if (k) (k === 2 ? b ? [-7, -3, 1, 5] : [-4, 0, 3] : [-1, 2]).forEach(function (x, i) { s.put(b ? ['x.y.x', '.yzy.', '.xyx.'] : ['yzy', '.x.'], x, top - (Math.abs(x) > 4 ? 2 : 0) + (i & 1)); });
    },
    pricklypear: function (s, k, b) { // flat pads, one on another
      const z = b ? 1 : 0.55, pads = [[0, 9, 8, 10], [-10, 23, 7, 8], [9, 25, 7, 9], [-15, 36, 5, 6], [2, 37, 6, 7], [17, 37, 5, 6]].slice(0, [2, 3, 6][k]);
      pads.forEach(function (p, i) { const X = Math.round(p[0] * z), Y = Math.round(p[1] * z), w = p[2] * z, h = p[3] * z; for (let y = -Math.ceil(h); y <= h; y++) for (let x = -Math.ceil(w); x <= w; x++) { const d = Math.hypot(x / w, y / h); if (d > 1.05) continue; s.px(X + x, Y + y, d > 0.84 && x - y > 0 ? 'b' : x - y < -w * 0.5 ? 'e' : 'd'); if (((x + 20) % 4 === 0) && ((y + 20 + (x & 4 ? 2 : 0)) % 4 === 0) && d < 0.85) s.px(X + x, Y + y, 'W'); } });
      if (k) pads.slice(k === 2 ? 3 : 1).forEach(function (p) { s.put(b ? ['t.s.t', 'tsysr', '.srq.', '..q..'] : ['tst', 'sqr'], Math.round(p[0] * z), Math.round((p[1] + p[3]) * z)); });
    },
    mooncactus: function (s, k, b) { // a red ball grafted on a green stem
      const h = b ? [12, 17, 20][k] : [7, 9, 11][k], w = b ? 4 : 2, r = b ? [6, 9, 11][k] : [4, 5, 6][k];
      for (let y = 0; y < h; y++) for (let x = -w; x <= w; x++) { const rib = Math.abs(x) === w || x === 0; s.px(x, y, rib && y % 3 === 1 ? 'z' : x === w ? 'a' : x === 0 ? 'b' : x < 0 ? 'd' : 'c'); }
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { if (Math.hypot(x, y * 1.12) > r) continue; const u = x / Math.sqrt(Math.max(1, r * r - y * y)) * (b ? 2.6 : 1.8), f = Math.abs(u - Math.round(u)); s.px(x, h + r - 2 + y, f < 0.16 ? (y + r) % 3 ? '3' : 'z' : f > 0.4 ? '2' : x - y < -r * 0.5 ? '4' : x > r * 0.5 ? '2' : 'o'); }
      if (k === 2) (b ? [[-8, 1], [9, 0]] : [[5, 0]]).forEach(function (q) { s.ball(q[0], q[1] + 3, b ? 4 : 2, '2oo4', 3); }); if (k === 2) s.put(STAR, 1, h + 2 * r - 4);
    },
  };
  const DRY = 'cactus echeveria aloe jade zebra snakeplant barrel pricklypear mooncactus'.split(' '); // what comes up as a ball, not as a shoot
  Object.keys(DRAW).forEach(function (id) {
    [0, 1].forEach(function (b) {
      const base = GH.SET[b ? 'daisy' : 'sdaisy'], own = id === 'bonsai' || DRY.indexOf(id) >= 0;
      GH.SET[(b ? '' : 's') + id] = [base[0], own ? GH.frames(sheet(11, 9, function (s) { if (id !== 'bonsai') { s.ball(0, 3, 3, 'bccd', 4); s.px(-1, 4, 'z'); s.px(1, 3, 'z'); } else { s.stem([0, 0], [-2, 3], [1, 6], 'g'); s.ball(1, 6, 2, 'bccd', 6); } })) : base[1]]
        .concat([0, 1, 2].map(function (k) { const set = GH.frames(sheet(b ? 51 : 29, b ? 54 : 31, function (s) { DRAW[id](s, k, b); })); set.dry = set.slack; return set; }));
    });
  });

  /* Nothing at all, in every pose: what grows in a pot that is to stay empty. */
  const clear = GH.spr(['.']), nothing = {}; ['rest', 's1', 's2', 'slack', 'dip', 'half', 'up', 'dry'].forEach(function (k) { nothing[k] = clear; });
  GH.SET.bare = [nothing, nothing, nothing, nothing, nothing];
  /* String of pearls, for a basket: strands of beads that hang over the rim. Its name begins as those of the other trailers do. */
  const PEARL = 13; GH.SET.trailpearls = [GH.SET.trail[0], GH.frames(sheet(11, 9, function (s) { s.ball(0, 3, 3, 'bcde', 4); }))].concat([0, 1, 2].map(function (k) {
    const n = [14, 22, 29][k]; return GH.frames(sheet(2 * PEARL + 1, n + 3, function (s) {
      const top = n + 2; s.ball(0, top - 1, 6, 'bcde', 9, 2.2);
      [-9, -6, -3, 0, 3, 6, 9].forEach(function (x, i) { const long = Math.round(n * [0.55, 0.9, 0.7, 1, 0.75, 0.95, 0.6][i]); for (let y = 1; y < long; y++) { const X = x + (y > long * 0.5 && i % 2 ? 1 : 0), c = (y + i) % 3; if (!c) s.px(X, top - y, 'b'); else { s.px(X, top - y, c === 1 ? 'e' : 'd'); s.px(X + 1, top - y, c === 1 ? 'd' : 'c'); } } });
      if (k === 2) [[-9, 9], [-3, 14], [3, 8], [6, 19], [0, 23]].forEach(function (q) { s.px(q[0] - 1, top - q[1], 'W'); s.px(q[0], top - q[1] - 1, 'W'); s.px(q[0], top - q[1], 's'); });
    }));
  }));
  const GOLD = 'lav3>cream lav2>butter lav1>ochre plum>terra2', REDS = 'terra3>rose4 poppy>rose3 terra2>rose2 terra1>rose1', PALE = 'rose4>paper rose3>paper rose2>lav3 rose1>lav2';
  GH.FLORA = [
    { id: 'tulip', name: 'Tulip', kind: 'pot', big: 'tulip', small: 'stulip' },
    { id: 'yellow-tulip', name: 'Yellow tulip', kind: 'pot', big: 'tulip', small: 'stulip', dye: 'rose4>cream rose3>butter rose2>ochre rose1>terra2' },
    { id: 'purple-tulip', name: 'Purple tulip', kind: 'pot', big: 'tulip', small: 'stulip', dye: 'rose4>lav3 rose3>lav2 rose2>lav1 rose1>plum' },
    { id: 'sunflower', name: 'Sunflower', kind: 'pot', big: 'sunflower', small: 'ssunflower' },
    { id: 'rose', name: 'Rose', kind: 'pot', big: 'rose', small: 'srose' },
    { id: 'pink-rose', name: 'Pink rose', kind: 'pot', big: 'rose', small: 'srose', dye: REDS },
    { id: 'white-rose', name: 'White rose', kind: 'pot', big: 'rose', small: 'srose', dye: 'terra3>paper poppy>paper terra2>lav3 terra1>lav2' },
    { id: 'hydrangea', name: 'Hydrangea', kind: 'pot', big: 'hydrangea', small: 'shydrangea' },
    { id: 'pink-hydrangea', name: 'Pink hydrangea', kind: 'pot', big: 'hydrangea', small: 'shydrangea', dye: 'lav3>rose4 lav2>rose3 lav1>rose2' },
    { id: 'orchid', name: 'Orchid', kind: 'pot', big: 'orchid', small: 'sorchid' },
    { id: 'white-orchid', name: 'White orchid', kind: 'pot', big: 'orchid', small: 'sorchid', dye: PALE },
    { id: 'cactus', name: 'Cactus', kind: 'pot', big: 'cactus', small: 'scactus' },
    { id: 'barrel-cactus', name: 'Barrel cactus', kind: 'pot', big: 'barrel', small: 'sbarrel' },
    { id: 'prickly-pear', name: 'Prickly pear', kind: 'pot', big: 'pricklypear', small: 'spricklypear' },
    { id: 'moon-cactus', name: 'Moon cactus', kind: 'pot', big: 'mooncactus', small: 'smooncactus' },
    { id: 'golden-moon-cactus', name: 'Golden moon cactus', kind: 'pot', big: 'mooncactus', small: 'smooncactus', dye: 'poppy>butter terra4>cream terra3>cream terra2>ochre' },
    { id: 'echeveria', name: 'Echeveria', kind: 'pot', big: 'echeveria', small: 'secheveria' },
    { id: 'pink-echeveria', name: 'Pink echeveria', kind: 'pot', big: 'echeveria', small: 'secheveria', dye: 'leaf5>rose4 leaf4>rose3 leaf3>rose2 leaf2>rose1 rose3>paper' },
    { id: 'aloe', name: 'Aloe', kind: 'pot', big: 'aloe', small: 'saloe' },
    { id: 'jade', name: 'Jade plant', kind: 'pot', big: 'jade', small: 'sjade' },
    { id: 'zebra-plant', name: 'Zebra plant', kind: 'pot', big: 'zebra', small: 'szebra' },
    { id: 'snake-plant', name: 'Snake plant', kind: 'pot', big: 'snakeplant', small: 'ssnakeplant' },
    { id: 'fern', name: 'Fern', kind: 'pot', big: 'fern', small: 'sfern' },
    { id: 'strawberry', name: 'Strawberry', kind: 'pot', big: 'strawberry', small: 'sstrawberry' },
    { id: 'bonsai', name: 'Bonsai', kind: 'pot', big: 'bonsai', small: 'sbonsai' },
    { id: 'string-of-pearls', name: 'String of pearls', kind: 'hang', big: 'trailpearls' },
    { id: 'golden-glory', name: 'Golden glory', kind: 'hang', big: 'trail', dye: GOLD },
    { id: 'golden-climbing-glory', name: 'Golden climbing glory', kind: 'climb', big: 'glory', dye: GOLD },
    { id: 'golden-viola-box', name: 'Golden viola box', kind: 'box', big: 'trough', dye: GOLD },
    { id: 'empty-pot', name: 'Empty pot', kind: 'pot', big: 'bare', small: 'bare' },
    { id: 'empty-basket', name: 'Empty basket', kind: 'hang', big: 'bare' },
    { id: 'empty-box', name: 'Empty box', kind: 'box', big: 'bare' },
  ];
})();
