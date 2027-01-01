/* Anki Flower Garden — which plants there are to choose from, and what grows in each place.
 *
 * Load after gh-art.js, gh-life.js, gh-strip.js and, where there is one, gh-sill.js.
 *
 * GH.PLANTS              what the flower shop has. kind: pot, hang, climb, box or tree.
 * GH.PLACES              the 33 places of the garden, in the order of GH.SLOTS: { kind, own, pot, where }.
 * GH.fits(id, n)         can this plant grow in place n?
 * GH.choose(spots, pots) spots: { place: plant or 'none' }, pots: { place: glaze }. What is not named is as it was composed, so
 *                        nothing at all is the usual garden, pixel for pixel. A place keeps its week and its turn with the can.
 *                        The strip and the sill show the same flowers (GH.MIRROR). Cheap if nothing changed.
 *
 * shell.PLANTS and shell.GLAZES have the same names, and a test compares them.
 */
(function () {
  'use strict';
  const GH = window.GH, PX = window.PX, C = GH.C;
  /* A colour that is not drawn but dyed: the finished pictures of a plant with some of their colours exchanged. */
  const WHITE = 'rose4>paper rose3>paper rose2>lav3 rose1>lav2 plum>lav1', PINK = 'lav3>rose4 lav2>rose3 lav1>rose2 plum>rose1';
  const PLANTS = [
    { id: 'peony', name: 'Peony', kind: 'pot', big: 'peony', small: 'speony' },
    { id: 'white-peony', name: 'White peony', kind: 'pot', big: 'peony', small: 'speony', dye: WHITE },
    { id: 'red-peony', name: 'Red peony', kind: 'pot', big: 'peony', small: 'speony', dye: 'rose4>terra3 rose3>poppy rose2>terra2 rose1>terra1' },
    { id: 'poppy', name: 'Poppy', kind: 'pot', big: 'poppy', small: 'spoppy' },
    { id: 'pink-poppy', name: 'Pink poppy', kind: 'pot', big: 'poppy', small: 'spoppy', dye: 'terra3>rose4 poppy>rose3 terra2>rose2 terra1>rose1' },
    { id: 'yellow-poppy', name: 'Yellow poppy', kind: 'pot', big: 'poppy', small: 'spoppy', dye: 'terra3>cream poppy>butter terra2>ochre terra1>wood2' },
    { id: 'daisy', name: 'Daisy', kind: 'pot', big: 'daisy', small: 'sdaisy' },
    { id: 'pink-daisy', name: 'Pink daisy', kind: 'pot', big: 'daisy', small: 'sdaisy', dye: 'paper>rose4 lav3>rose3 lav2>rose2' },
    { id: 'black-eyed-susan', name: 'Black-eyed Susan', kind: 'pot', big: 'daisy', small: 'sdaisy', dye: 'paper>butter lav3>ochre lav2>terra3 butter>wood2 ochre>wood1' },
    { id: 'lavender', name: 'Lavender', kind: 'pot', big: 'lav', small: 'slav' },
    { id: 'pink-lavender', name: 'Pink lavender', kind: 'pot', big: 'lav', small: 'slav', dye: PINK },
    { id: 'viola', name: 'Viola', kind: 'pot', small: 'vio' },
    { id: 'pink-viola', name: 'Pink viola', kind: 'pot', small: 'vio', dye: PINK },
    { id: 'fuchsia', name: 'Fuchsia', kind: 'hang', big: 'fuchsia' },
    { id: 'white-fuchsia', name: 'White fuchsia', kind: 'hang', big: 'fuchsiaw' },
    { id: 'morning-glory', name: 'Morning glory', kind: 'hang', big: 'trail' },
    { id: 'pink-glory', name: 'Pink glory', kind: 'hang', big: 'trail', dye: PINK },
    { id: 'sweet-pea', name: 'Sweet pea', kind: 'climb', big: 'pea' },
    { id: 'climbing-glory', name: 'Climbing glory', kind: 'climb', big: 'glory' },
    { id: 'pink-climbing-glory', name: 'Pink climbing glory', kind: 'climb', big: 'glory', dye: PINK },
    { id: 'viola-box', name: 'Viola box', kind: 'box', big: 'trough' },
    { id: 'pink-viola-box', name: 'Pink viola box', kind: 'box', big: 'trough', dye: PINK },
    { id: 'lemon', name: 'Lemon tree', kind: 'tree', big: 'lemon' },
    { id: 'orange', name: 'Orange tree', kind: 'tree', big: 'lemon', dye: 'butter>terra3 ochre>terra2 cream>terra4' },
  ];
  const GLAZES = ['clay', 'teal', 'lilac', 'cream'], NONE = 'none', NEVER = 99, byId = {}, has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
  PLANTS.forEach(function (p) { byId[p.id] = p; });

  /* ================= dyeing ================= */
  const inks = {}, dyed = new WeakMap();
  const inkOf = function (text) { return inks[text] || (inks[text] = new Map(text.split(' ').map(function (p) { const q = p.split('>'); return [PX.u32(C[q[0]]), PX.u32(C[q[1]])]; }))); };
  /** One sprite, or one stage of a plant with all its poses. */
  function dye(thing, text) {
    if (!thing || typeof thing !== 'object' || Array.isArray(thing)) return thing;
    let all = dyed.get(thing); if (!all) dyed.set(thing, all = {}); if (all[text]) return all[text];
    const ink = inkOf(text); let out;
    if (thing.data) out = Object.assign({}, thing, { data: thing.data.map(function (v) { const c = ink.get(v); return c === undefined ? v : c; }) });
    else { out = {}; Object.keys(thing).forEach(function (k) { out[k] = dye(thing[k], text); }); }
    return (all[text] = out);
  }
  /** The name in GH.SET of a plant at a size, made when it is first needed: by then every pose has been drawn. */
  function setName(p, size) {
    const from = p[size] || p.small || p.big; if (!p.dye) return from;
    const name = from + ':' + p.id; if (!GH.SET[name]) GH.SET[name] = GH.SET[from].map(function (stage) { return dye(stage, p.dye); });
    return name;
  }

  /* ================= the places ================= */
  const owner = {}; // a name in GH.SET: the plant it belongs to
  PLANTS.forEach(function (p) { if (!p.dye) [p.big, p.small].forEach(function (n) { if (n) owner[n] = p; }); });
  const KINDS = { pot: 'pot', hang: 'hanging basket', climb: 'climber', box: 'window box', tree: 'big tub' };
  const SHELF = function (s) { return s[1] < 50 ? 'top shelf' : s[1] < 75 ? 'lower shelf' : s[1] < 90 ? 'wall ring' : s[1] < 125 ? 'back of the bench' : s[1] < 140 ? 'front of the bench' : 'floor'; };
  const composed = GH.SLOTS.map(function (s) { return s.slice(); });
  const PLACES = composed.map(function (s) {
    const p = owner[s[2]], pot = GLAZES.indexOf(s[4]) >= 0 ? s[4] : null; // a cup or a basket is what it is
    return { kind: p.kind, own: p.id, pot: pot, small: !!s[5], x: s[0], base: s[1], where: p.kind === 'pot' || p.kind === 'climb' ? SHELF(s) : KINDS[p.kind] };
  });
  /** A climber's place has a large pot, so it also takes what grows in one. */
  const fits = function (id, n) { const p = byId[id], q = PLACES[n]; return !!p && !!q && (p.kind === q.kind || q.kind === 'climb' && p.kind === 'pot'); };

  /** Only what makes sense and differs from the usual garden. */
  function tidy(spots, pots) {
    const a = {}, b = {};
    PLACES.forEach(function (q, n) {
      const id = spots && has(spots, n) ? spots[n] : null, pot = pots && has(pots, n) ? pots[n] : null;
      if (id !== null && id !== q.own && (id === NONE || has(byId, id) && fits(id, n))) a[n] = id;
      if (q.pot && GLAZES.indexOf(pot) >= 0 && pot !== q.pot) b[n] = pot;
    });
    return { spots: a, pots: b };
  }
  const growsIn = function (spots) { return PLACES.map(function (q, n) { return spots[n] || q.own; }); };

  /* ================= the strip and the sill show the same flowers =================
   * Every pot there stands for one place of the garden: change that one and this one changes, its glaze too. Where the usual plant
   * was the same kind already the pair was picked by its week, so that the two grow together. A plant that the garden has and the
   * smaller view would miss takes a pot that is free there, or one of those that are double. */
  const MIRROR = {
    strip: [28, 29, 31, 8, 1, 3, 11, 22, 14, 0, 5, 13, 20, 30, 26],
    sill: [31, 29, 11, 30, 13, 26, 5, 14, 28],
  };
  /** of: the place each pot stands for. can(id, i): does the plant fit pot i? Returns an id or 'none' for each pot. */
  function mirror(of, grows, can) {
    const out = of.map(function (n) { return grows[n]; }), count = {}; out.forEach(function (id) { count[id] = (count[id] || 0) + 1; });
    grows.forEach(function (id) {
      if (id === NONE || count[id]) return; let best = -1;
      out.forEach(function (o, i) { if (can(id, i) && (o === NONE ? best < 0 || out[best] !== NONE : count[o] > 1 && (best < 0 || out[best] !== NONE && count[o] >= count[out[best]]))) best = i; });
      if (best < 0) return; count[out[best]]--; out[best] = id; count[id] = 1;
    });
    return out;
  }
  const views = [];
  const look = function (name, slots, col) { views.push({ of: MIRROR[name], slots: slots, was: slots.map(function (s) { return s.slice(); }), col: col }); };
  if (GH.strip) look('strip', GH.strip.SLOTS, { sp: 2, week: 3, pot: 4, most: 6, small: 7 });
  if (GH.sill && GH.sill.SLOTS) look('sill', GH.sill.SLOTS, { sp: 1, week: 2, pot: 3, most: 4 });
  function reflect(t, grows) {
    views.forEach(function (v) {
      const c = v.col, kind = function (i) { return owner[v.was[i][c.sp]].kind; };
      mirror(v.of, grows, function (id, i) { return byId[id].kind === kind(i); }).forEach(function (id, i) {
        const w = v.was[i], s = v.slots[i], pot = t.pots[v.of[i]]; s.length = w.length; w.forEach(function (x, k) { s[k] = x; });
        if (id === NONE) { s[c.week] = NEVER; return; }
        if (pot && GLAZES.indexOf(w[c.pot]) >= 0) s[c.pot] = pot;
        if (id !== owner[w[c.sp]].id) { s[c.sp] = setName(byId[id], c.small === undefined || w[c.small] ? 'small' : 'big'); s[c.week] = Math.min(w[c.week], 14); s[c.most] = Math.max(3, w[c.most]); }
      });
    });
    const some = function (list) { return list.some(function (id) { return grows.indexOf(id) >= 0; }); };
    /** What the strip draws without a pot: the vine on its corner, and the tiny plants far inside. */
    GH.vine = some(['climbing-glory']) ? 'climbing-glory' : some(['pink-climbing-glory']) ? 'pink-climbing-glory' : null;
    GH.grown = { laven: some(['lavender', 'pink-lavender']), daisy: some(['daisy', 'pink-daisy', 'black-eyed-susan']), tulip: some(['peony', 'white-peony', 'red-peony', 'poppy', 'pink-poppy', 'yellow-poppy']) };
    GH.full = grows.filter(function (id) { return id !== NONE; }).length / grows.length;
  }

  let now = '{}|{}';
  function choose(spots, pots) {
    const ask = JSON.stringify(spots || {}) + '|' + JSON.stringify(pots || {}); if (ask === now) return; now = ask;
    const t = tidy(spots, pots), all = growsIn(t.spots);
    composed.forEach(function (w, n) {
      const s = GH.SLOTS[n], id = t.spots[n]; s.length = w.length; w.forEach(function (v, k) { s[k] = v; });
      if (t.pots[n]) s[4] = t.pots[n];
      if (id === NONE) s[3] = NEVER;
      else if (id) { // somebody asked for this flower here, so it flowers by the end, also where the composition has a bud
        s[2] = setName(byId[id], s[5] ? 'small' : 'big'); s[3] = Math.min(s[3], 14); s[6] = Math.max(3, s[6]);
      }
    });
    reflect(t, all);
    GH.CACHES.forEach(function (c) { Object.keys(c).forEach(function (k) { delete c[k]; }); });
    GH.planting = Object.keys(t.spots).length || Object.keys(t.pots).length ? JSON.stringify(t) : '';
  }

  reflect({ spots: {}, pots: {} }, growsIn({}));

  Object.assign(GH, { PLANTS: PLANTS, GLAZES: GLAZES, PLACES: PLACES, KINDS: KINDS, NONE: NONE, planting: '', fits: fits, tidy: tidy, growsIn: growsIn, choose: choose, mirror: mirror, MIRROR: MIRROR, dye: dye, setName: setName });
})();
