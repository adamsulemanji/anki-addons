/* Anki Flower Garden — which plants there are to choose from, and what grows in each place.
 *
 * Load after gh-art.js, gh-flora.js (more plants), gh-life.js, gh-strip.js and, where there is one, gh-sill.js.
 *
 * There is one garden: the glasshouse of the deck screen (gh-strip.js). The windowsill under the cards shows some of its pots.
 *
 * GH.PLANTS              what the flower shop has. kind: pot, hang, climb or box.
 * GH.PLACES              the 16 places of the glasshouse, its slots in order and then the climber: { kind, own, pot, where }.
 * GH.fits(id, n)         can this plant grow in place n?
 * GH.choose(spots, pots, young, decor, paint) decor: { place in GH.YARD: id in GH.ITEMS }. paint: the colour of the house, in GH.PAINTS. young: a garden for one study session, in which every place has a seedling from the start.
 *                        spots: { place: plant or 'none' }, pots: { place: glaze }. What is not named is as it was composed, so
 *                        nothing at all is the usual garden, pixel for pixel. A place keeps its week and its turn with the can.
 *                        Cheap if nothing changed.
 *
 * shell.PLANTS, shell.GLAZES and shell.PLACES say the same, and a test compares them.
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
    { id: 'climbing-glory', name: 'Climbing glory', kind: 'climb', big: 'glory' },
    { id: 'pink-climbing-glory', name: 'Pink climbing glory', kind: 'climb', big: 'glory', dye: PINK },
    { id: 'viola-box', name: 'Viola box', kind: 'box', big: 'trough' },
    { id: 'pink-viola-box', name: 'Pink viola box', kind: 'box', big: 'trough', dye: PINK },
  ].concat(GH.FLORA || []);
  const ITEMS = GH.ITEMS || [], YARD = GH.YARD || [], stands = function (id, n) { return !!YARD[n] && (ITEMS.some(function (i) { return i.id === id && i.kind === YARD[n].kind; }) || potted(id, n)); };
  /** Is this a plant in a pot, on the grass? */
  const potted = function (id, n) { return !!YARD[n] && YARD[n].kind === 'yard' && !YARD[n].roof && PLANTS.some(function (p) { return p.id === id && p.kind === 'pot'; }); };
  const GLAZES = ['clay', 'teal', 'lilac', 'cream'].concat(ITEMS.filter(function (i) { return i.kind === 'pot'; }).map(function (i) { return i.id; })), NONE = 'none', NEVER = 99, byId = {}, has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };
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
  const X = 0, BASE = 1, SP = 2, WEEK = 3, POT = 4, LAYER = 5, MOST = 6, SMALL = 7, BEST = 8, YOUNG = 9; // columns of GH.strip.SLOTS
  const WHERE = { w: 'on the shelf', a: 'inside the door', d: 'in the doorway', h: 'hanging in the porch', b: 'window box', o: 'outside' };
  const slots = GH.strip ? GH.strip.SLOTS : [], composed = slots.map(function (s) { return s.slice(); }), VINE = composed.length;
  const PLACES = composed.map(function (s) {
    const p = owner[s[SP]];
    return { kind: p.kind, own: p.id, pot: GLAZES.indexOf(s[POT]) >= 0 ? s[POT] : null, small: !!s[SMALL], x: s[X], base: s[BASE], where: WHERE[s[LAYER]] + (s[LAYER] === 'w' || s[LAYER] === 'o' ? s[X] < 0 ? ', left' : ', right' : '') };
  });
  if (GH.strip) PLACES.push({ kind: 'climb', own: 'climbing-glory', pot: null, small: false, x: -108, base: 80, where: 'up the corner' });
  const fits = function (id, n) { const p = byId[id], q = PLACES[n]; return !!p && !!q && p.kind === q.kind; };

  /** Only what makes sense and differs from the usual garden. */
  function tidy(spots, pots, decor, paint) {
    const a = {}, b = {}, c = {};
    PLACES.forEach(function (q, n) {
      const id = spots && has(spots, n) ? spots[n] : null, pot = pots && has(pots, n) ? pots[n] : null;
      if (id !== null && id !== q.own && (id === NONE || has(byId, id) && fits(id, n))) a[n] = id;
      if (q.pot && GLAZES.indexOf(pot) >= 0 && pot !== q.pot) b[n] = pot;
    });
    YARD.forEach(function (q, n) { const id = decor && has(decor, n) ? decor[n] : null; if (!stands(id, n)) return; c[n] = id;
      const at = PLACES.length + n, pot = pots && has(pots, at) ? pots[at] : null; if (potted(id, n) && GLAZES.indexOf(pot) > 0) b[at] = pot; // clay is what it has anyway
    });
    const t = { spots: a, pots: b, decor: c }; if (GH.PAINTS && has(GH.PAINTS, paint) && paint !== 'green') t.paint = paint; // green is as it was
    return t;
  }
  const growsIn = function (spots) { return PLACES.map(function (q, n) { return spots[n] || q.own; }); };

  /* The sill has every pot that stands in the glasshouse, not what hangs, climbs or is a box. Each keeps its flower and its glaze,
   * and grows with it day by day. */
  const ON_SILL = [12, 6, 2, 11, 7, 1, 0, 14, 13, 3, 10, 8]; // from left to right, as they stand in the glasshouse
  function reflect(grows) {
    if (GH.sill && GH.sill.SLOTS) GH.sill.SLOTS.forEach(function (s, i) { // [x, species, week, pot, most, week it flourishes]
      const n = ON_SILL[i], from = slots[n], id = grows[n];
      if (id !== NONE) s[1] = setName(byId[id], 'small'); s[2] = from[WEEK]; s[3] = from[POT]; s[4] = from[MOST]; s[5] = from[BEST]; s[6] = from[YOUNG];
    });
    if (GH.sill && GH.sill.settle) GH.sill.settle();
    const some = function (list) { return list.some(function (id) { return grows.indexOf(id) >= 0; }); };
    /** What the strip draws without a slot: the climber on its corner, and the tiny plants far inside. */
    GH.vine = grows[VINE] === NONE ? null : grows[VINE]; GH.vineDye = GH.vine ? byId[GH.vine].dye : null;
    GH.grown = { laven: some(['lavender', 'pink-lavender']), daisy: some(['daisy', 'pink-daisy', 'black-eyed-susan', 'sunflower']), tulip: some(['peony', 'white-peony', 'red-peony', 'poppy', 'pink-poppy', 'yellow-poppy', 'tulip', 'yellow-tulip', 'purple-tulip', 'rose', 'pink-rose', 'white-rose']) };
    GH.full = grows.filter(function (id) { return id !== NONE && !/^empty-/.test(id); }).length / grows.length;
  }

  /** A plant of a study session: a sprout, a bud half-way to its first flower, in flower from step `opens`, at its best some
   *  steps later. One after another from left to right would look like a wave, so they take turns in the order of the slots. */
  GH.youngAt = function (week, opens, most) { return Math.min(most, week >= opens + 5.4 ? 4 : week >= opens ? 3 : week >= opens * 0.5 ? 2 : 1); };
  const opensAt = function (n) { return 1.5 + n * 0.62; }; // the last is at its best just before 16

  let now = '{}|{}||{}|';
  function choose(spots, pots, young, decor, paint) {
    const ask = JSON.stringify(spots || {}) + '|' + JSON.stringify(pots || {}) + '|' + (young ? 'y' : '') + '|' + JSON.stringify(decor || {}) + '|' + (paint || ''); if (ask === now) return; now = ask;
    const t = tidy(spots, pots, decor, paint), all = growsIn(t.spots);
    composed.forEach(function (w, n) {
      const s = slots[n], id = t.spots[n]; s.length = w.length; w.forEach(function (v, k) { s[k] = v; });
      if (t.pots[n]) s[POT] = t.pots[n];
      if (id === NONE) s[WEEK] = NEVER;
      else if (/^empty-/.test(id)) { s[SP] = 'bare'; s[WEEK] = 0; } // the pot and no more, from the start
      else if (id) { // somebody asked for this flower here, so it flowers by the end, also where the composition has a bud
        s[SP] = setName(byId[id], s[SMALL] ? 'small' : 'big'); s[WEEK] = Math.min(s[WEEK], 14); s[MOST] = Math.max(3, s[MOST]);
        if (byId[id].kind === 'hang') { s[MOST] = 4; s[WEEK] = Math.min(s[WEEK], 11); s[BEST] = Math.min(s[BEST] || 15.5, 15.5); } // a basket hardly flowers before its best
      }
    });
    GH.young = !!young; GH.decor = t.decor; GH.yardPots = {}; Object.keys(t.decor).forEach(function (n) { GH.yardPots[n] = t.pots[PLACES.length + Number(n)]; });
    if (young) slots.forEach(function (s, n) { if (s[WEEK] < NEVER) { s[WEEK] = 0; s[YOUNG] = opensAt(n); s[MOST] = s[SMALL] ? 4 : Math.max(3, s[MOST]); } });
    reflect(all); if (GH.paintHouse) GH.paintHouse(t.paint);
    GH.CACHES.forEach(function (c) { Object.keys(c).forEach(function (k) { delete c[k]; }); });
    GH.planting = Object.keys(t.spots).length || Object.keys(t.pots).length || Object.keys(t.decor).length || t.paint ? JSON.stringify(t) : ''; if (young) GH.planting += 'young';
  }
  /** When each place is planted, opens and is at its best: [[place, week, week or null, week or null]]. Empty ones are left out. */
  function calendar() {
    const L = slots.filter(function (s) { return s[WEEK] < NEVER && s[SP] !== 'bare'; }).map(function (s) { return [slots.indexOf(s), s[WEEK], s[MOST] >= 3 ? s[WEEK] + 2 : null, s[MOST] >= 4 ? Math.max(s[BEST] || 0, s[WEEK] + 4.5) : null]; });
    return L;
  }

  GH.yardSet = function (id) { return byId[id] && byId[id].kind === 'pot' ? GH.SET[setName(byId[id], 'small')] : null; };
  if (GH.strip) reflect(growsIn({}));
  Object.assign(GH, { PLANTS: PLANTS, GLAZES: GLAZES, PLACES: PLACES, NONE: NONE, planting: '', fits: fits, tidy: tidy, growsIn: growsIn, choose: choose, calendar: calendar, ON_SILL: ON_SILL, stands: stands, inPot: potted, dye: dye, setName: setName });
})();
