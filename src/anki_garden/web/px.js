/* Anki Flower Garden — PX: the pixel surface everything is drawn on.
 *
 * A Surface is a w×h buffer written one opaque pixel at a time and shown at a whole-number
 * scale with smoothing off. No anti-aliasing, no alpha blending, no sub-pixel position and
 * no rotation, by design. This file is the only drawing dependency of the art files
 * (gh-*.js); it runs unchanged in Anki and in the mockup pages.
 */
(function () {
  'use strict';
  const PX = (window.PX = {});
  const Q = new URLSearchParams(location.search);
  PX.query = Q;

  /* ---------- colour ---------- */
  const u32cache = new Map();
  function u32(hex) {
    let v = u32cache.get(hex);
    if (v !== undefined) return v;
    let h = hex.charAt(0) === '#' ? hex.slice(1) : hex;
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h, 16);
    const r = (n >> 16) & 255,
      g = (n >> 8) & 255,
      b = n & 255;
    v = ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0;
    u32cache.set(hex, v);
    return v;
  }
  function hexOf(v) {
    const r = v & 255,
      g = (v >> 8) & 255,
      b = (v >> 16) & 255;
    return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
  }
  PX.u32 = u32;
  PX.hexOf = hexOf;

  /* ---------- deterministic randomness ---------- */
  PX.rng = function (seed) {
    let a = seed >>> 0 || 1;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  /** Stable 0..1 hash of up to three integers — per-plant phase offsets, seeded picks. */
  PX.hash = function (a, b, c) {
    let h =
      (Math.imul((a | 0) + 374761393, 668265263) ^
        Math.imul((b | 0) + 1274126177, 2246822519) ^
        Math.imul((c | 0) + 3266489917, 3266489917)) >>>
      0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  /* ---------- sprites ----------
   * PX.sprite(art, legend): art is a multi-line string, one character per pixel.
   * '.' and ' ' are transparent; every other character must be in the legend
   * ({ char: '#hex' }). Common indentation and blank first/last lines are trimmed.
   */
  PX.sprite = function (art, legend) {
    let rows = art.replace(/\t/g, '  ').split('\n');
    while (rows.length && !rows[0].trim()) rows.shift();
    while (rows.length && !rows[rows.length - 1].trim()) rows.pop();
    const indent = Math.min.apply(
      null,
      rows
        .filter(function (r) {
          return r.trim();
        })
        .map(function (r) {
          return r.match(/^ */)[0].length;
        }),
    );
    rows = rows.map(function (r) {
      return r.slice(indent).replace(/\s+$/, '');
    });
    const w = Math.max.apply(
      null,
      rows.map(function (r) {
        return r.length;
      }),
    );
    const h = rows.length;
    const data = new Uint32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < rows[y].length; x++) {
        const ch = rows[y][x];
        if (ch === '.' || ch === ' ') continue;
        const col = legend[ch];
        if (col === undefined)
          throw new Error('PX.sprite: character "' + ch + '" is not in the legend (row ' + y + ', col ' + x + ')');
        if (col === null) continue;
        data[y * w + x] = u32(col);
      }
    }
    return { w: w, h: h, data: data, rows: rows, legend: legend };
  };
  /** Same drawing, different legend entries — palette swaps (species tints, wilt, wet soil, night). */
  PX.recolor = function (sprite, overrides) {
    const legend = Object.assign({}, sprite.legend, overrides);
    return PX.sprite(sprite.rows.join('\n'), legend);
  };
  /** Frame chosen by a hold list: PX.seq(f, [[spriteA, 6], [spriteB, 2]]) loops A for 6 frames, B for 2. */
  PX.seq = function (f, steps, loop) {
    let total = 0;
    for (let i = 0; i < steps.length; i++) total += steps[i][1];
    let k = loop === false ? Math.min(f, total - 1) : ((f % total) + total) % total;
    for (let i = 0; i < steps.length; i++) {
      if (k < steps[i][1]) return steps[i][0];
      k -= steps[i][1];
    }
    return steps[steps.length - 1][0];
  };

  /* ---------- 3×5 pixel font (caps, digits, a little punctuation) ---------- */
  const FONT = {
    A: '010101111101101',
    B: '110101110101110',
    C: '011100100100011',
    D: '110101101101110',
    E: '111100110100111',
    F: '111100110100100',
    G: '011100101101011',
    H: '101101111101101',
    I: '111010010010111',
    J: '001001001101010',
    K: '101101110101101',
    L: '100100100100111',
    M: '101111111101101',
    N: '110101101101101',
    O: '010101101101010',
    P: '110101110100100',
    Q: '010101101111011',
    R: '110101110101101',
    S: '011100010001110',
    T: '111010010010010',
    U: '101101101101111',
    V: '101101101101010',
    W: '101101111111101',
    X: '101101010101101',
    Y: '101101010010010',
    Z: '111001010100111',
    0: '111101101101111',
    1: '010110010010111',
    2: '110001010100111',
    3: '110001010001110',
    4: '101101111001001',
    5: '111100110001110',
    6: '011100111101111',
    7: '111001010010010',
    8: '111101111101111',
    9: '111101111001110',
    '.': '000000000000010',
    ',': '000000000010100',
    '-': '000000111000000',
    ':': '000010000010000',
    '!': '010010010000010',
    "'": '010010000000000',
    '/': '001001010100100',
    '+': '000010111010000',
  };

  /* ---------- surface ---------- */
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

  function Surface(w, h) {
    this.w = w;
    this.h = h;
    this.img = new ImageData(w, h);
    this.d = new Uint32Array(this.img.data.buffer);
    this.ox = 0;
    this.oy = 0;
    this._stack = [];
  }
  const S = Surface.prototype;
  /** Fill everything with one colour (or transparent when c is omitted). */
  S.clear = function (c) {
    this.d.fill(c ? u32(c) : 0);
    return this;
  };
  /** Offset every following draw call; pop() restores. */
  S.push = function (dx, dy) {
    this._stack.push(this.ox, this.oy);
    this.ox += dx | 0;
    this.oy += dy | 0;
    return this;
  };
  S.pop = function () {
    this.oy = this._stack.pop();
    this.ox = this._stack.pop();
    return this;
  };
  S.px = function (x, y, c) {
    x = (x + this.ox) | 0;
    y = (y + this.oy) | 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h || !c) return this;
    this.d[y * this.w + x] = u32(c);
    return this;
  };
  /** Colour at a pixel as '#rrggbb', or null when empty/out of bounds. */
  S.get = function (x, y) {
    x = (x + this.ox) | 0;
    y = (y + this.oy) | 0;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    const v = this.d[y * this.w + x];
    return v ? hexOf(v) : null;
  };
  S.rect = function (x, y, w, h, c) {
    x = (x + this.ox) | 0;
    y = (y + this.oy) | 0;
    w |= 0;
    h |= 0;
    const x0 = Math.max(0, x),
      y0 = Math.max(0, y),
      x1 = Math.min(this.w, x + w),
      y1 = Math.min(this.h, y + h);
    if (x1 <= x0 || y1 <= y0) return this;
    const v = u32(c);
    for (let yy = y0; yy < y1; yy++) this.d.fill(v, yy * this.w + x0, yy * this.w + x1);
    return this;
  };
  S.hline = function (x, y, len, c) {
    return this.rect(x, y, len, 1, c);
  };
  S.vline = function (x, y, len, c) {
    return this.rect(x, y, 1, len, c);
  };
  /** Bresenham line, 1px. */
  S.line = function (x0, y0, x1, y1, c) {
    x0 |= 0;
    y0 |= 0;
    x1 |= 0;
    y1 |= 0;
    const dx = Math.abs(x1 - x0),
      dy = -Math.abs(y1 - y0),
      sx = x0 < x1 ? 1 : -1,
      sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      this.px(x0, y0, c);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) {
        err += dy;
        x0 += sx;
      }
      if (e2 <= dx) {
        err += dx;
        y0 += sy;
      }
    }
    return this;
  };
  /** Filled (default) or outlined ellipse centred on (cx, cy). */
  S.ellipse = function (cx, cy, rx, ry, c, outlineOnly) {
    cx |= 0;
    cy |= 0;
    if (rx <= 0 || ry <= 0) return this.px(cx, cy, c);
    for (let y = -ry; y <= ry; y++) {
      const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry + 0.0001))));
      if (outlineOnly) {
        const prev = Math.round(rx * Math.sqrt(Math.max(0, 1 - ((Math.abs(y) + 1) * (Math.abs(y) + 1)) / (ry * ry + 0.0001))));
        const inner = Math.abs(y) === ry ? -1 : Math.min(span - 1, prev);
        for (let x = -span; x <= span; x++) if (Math.abs(x) > inner) this.px(cx + x, cy + y, c);
      } else {
        this.rect(cx - span, cy + y, span * 2 + 1, 1, c);
      }
    }
    return this;
  };
  /** Ordered (Bayer 4×4) dither of colour c over a rectangle; level 0..1 is coverage. */
  S.dither = function (x, y, w, h, c, level) {
    const t = Math.round(level * 16);
    for (let yy = 0; yy < h; yy++)
      for (let xx = 0; xx < w; xx++) {
        const ax = x + xx + this.ox,
          ay = y + yy + this.oy;
        if (BAYER[(ay & 3) * 4 + (ax & 3)] < t) this.px(x + xx, y + yy, c);
      }
    return this;
  };
  /** Vertical banded gradient through a list of colours, dithered at each band edge. */
  S.gradient = function (x, y, w, h, colors, ditherRows) {
    const n = colors.length;
    if (n === 1) return this.rect(x, y, w, h, colors[0]);
    const band = h / n,
      dr = ditherRows === undefined ? Math.max(2, Math.floor(band / 2)) : ditherRows;
    for (let i = 0; i < n; i++) {
      const y0 = Math.round(y + i * band),
        y1 = Math.round(y + (i + 1) * band);
      this.rect(x, y0, w, y1 - y0, colors[i]);
      if (i > 0 && dr > 0) {
        for (let k = 0; k < dr; k++) {
          this.dither(x, y0 - 1 - k, w, 1, colors[i], 0.5 * (1 - k / dr));
          this.dither(x, y0 + k, w, 1, colors[i - 1], 0.5 * (1 - (k + 1) / dr));
        }
      }
    }
    return this;
  };
  /**
   * Draw a sprite. opts.anchor: 'tl' (default) puts its top-left at (x, y); 'bc' puts its
   * bottom-centre there (plants stand on their base). opts.flipX mirrors it.
   * opts.map: { '#from': '#to' } swaps colours on the way out (cheap one-off palette swap).
   */
  S.spr = function (sp, x, y, opts) {
    opts = opts || {};
    x |= 0;
    y |= 0;
    if (opts.anchor === 'bc') {
      x -= sp.w >> 1;
      y -= sp.h - 1;
    } else if (opts.anchor === 'c') {
      x -= sp.w >> 1;
      y -= sp.h >> 1;
    }
    let map = null;
    if (opts.map) {
      map = new Map();
      for (const k in opts.map) map.set(u32(k), u32(opts.map[k]));
    }
    const bx = x + this.ox,
      by = y + this.oy;
    for (let sy = 0; sy < sp.h; sy++) {
      const dy = by + sy;
      if (dy < 0 || dy >= this.h) continue;
      for (let sx = 0; sx < sp.w; sx++) {
        let v = sp.data[sy * sp.w + (opts.flipX ? sp.w - 1 - sx : sx)];
        if (!v) continue;
        const dx = bx + sx;
        if (dx < 0 || dx >= this.w) continue;
        if (map && map.has(v)) v = map.get(v);
        this.d[dy * this.w + dx] = v;
      }
    }
    return this;
  };
  /** Swap colours already on the surface inside a rectangle: { '#from': '#to' }. */
  S.remap = function (x, y, w, h, mapObj) {
    const map = new Map();
    for (const k in mapObj) map.set(u32(k), u32(mapObj[k]));
    x = (x + this.ox) | 0;
    y = (y + this.oy) | 0;
    const x0 = Math.max(0, x),
      y0 = Math.max(0, y),
      x1 = Math.min(this.w, x + w),
      y1 = Math.min(this.h, y + h);
    for (let yy = y0; yy < y1; yy++)
      for (let xx = x0; xx < x1; xx++) {
        const i = yy * this.w + xx,
          v = map.get(this.d[i]);
        if (v !== undefined) this.d[i] = v;
      }
    return this;
  };
  /** 3×5 caps text; returns the x after the last glyph. Unknown characters are spaces. */
  S.text = function (str, x, y, c) {
    str = String(str).toUpperCase();
    for (let i = 0; i < str.length; i++) {
      const g = FONT[str[i]];
      if (g) for (let k = 0; k < 15; k++) if (g[k] === '1') this.px(x + (k % 3), y + ((k / 3) | 0), c);
      x += 4;
    }
    return x;
  };
  PX.textWidth = function (str) {
    return String(str).length * 4 - 1;
  };
  PX.Surface = Surface;

  /* ---------- registry: art files describe their panels here; only the dev board reads it ---------- */
  PX.dirs = [];
  PX.direction = function (def) {
    PX.dirs.push(def);
  };
})();
