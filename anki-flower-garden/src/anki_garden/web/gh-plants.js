/* Anki Flower Garden — which plants there are to choose from, and where the chosen ones stand.
 *
 * Load after gh-art.js, gh-life.js, gh-strip.js and, where there is one, gh-sill.js.
 *
 * GH.PLANTS       what the flower shop has. kind: pot, hang or tree. usual: it grows there unless somebody chooses otherwise.
 * GH.ROOM         how many of a kind can be chosen.
 * GH.choose(ids)  plant these everywhere. Nothing, or the usual ones: the garden as it was composed. A place keeps its pot, its
 *                 week and its turn with the can; only what grows in it changes. Cheap when nothing has changed.
 * GH.assign       who stands where, for tests.
 *
 * shell.PLANTS has the same names, and a test compares them.
 */
(function () {
  'use strict';
  const GH = window.GH, PX = window.PX, C = GH.C;
  /* A colour that is not drawn but dyed: the finished pictures of a plant with some of their colours exchanged. */
  const WHITE = 'rose4>paper rose3>paper rose2>lav3 rose1>lav2 plum>lav1', PINK = 'lav3>rose4 lav2>rose3 lav1>rose2 plum>rose1';
  const PLANTS = [
    { id: 'peony', name: 'Peony', kind: 'pot', usual: 1, big: 'peony', small: 'speony' },
    { id: 'poppy', name: 'Poppy', kind: 'pot', usual: 1, big: 'poppy', small: 'spoppy' },
    { id: 'daisy', name: 'Daisy', kind: 'pot', usual: 1, big: 'daisy', small: 'sdaisy' },
    { id: 'lavender', name: 'Lavender', kind: 'pot', usual: 1, big: 'lav', small: 'slav' },
    { id: 'viola', name: 'Viola', kind: 'pot', usual: 1, small: 'vio' },
    { id: 'white-peony', name: 'White peony', kind: 'pot', big: 'peony', small: 'speony', dye: WHITE },
    { id: 'pink-poppy', name: 'Pink poppy', kind: 'pot', big: 'poppy', small: 'spoppy', dye: 'terra3>rose4 poppy>rose3 terra2>rose2 terra1>rose1' },
    { id: 'black-eyed-susan', name: 'Black-eyed Susan', kind: 'pot', big: 'daisy', small: 'sdaisy', dye: 'paper>butter lav3>ochre lav2>terra3 butter>wood2 ochre>wood1' },
    { id: 'pink-lavender', name: 'Pink lavender', kind: 'pot', big: 'lav', small: 'slav', dye: PINK },
    { id: 'fuchsia', name: 'Fuchsia', kind: 'hang', usual: 1, big: 'fuchsia' },
    { id: 'white-fuchsia', name: 'White fuchsia', kind: 'hang', usual: 1, big: 'fuchsiaw' },
    { id: 'morning-glory', name: 'Morning glory', kind: 'hang', usual: 1, big: 'trail' },
    { id: 'pink-glory', name: 'Pink glory', kind: 'hang', big: 'trail', dye: PINK },
    { id: 'lemon', name: 'Lemon tree', kind: 'tree', usual: 1, big: 'lemon' },
    { id: 'orange', name: 'Orange tree', kind: 'tree', big: 'lemon', dye: 'butter>terra3 ochre>terra2 cream>terra4' },
  ];
  const ROOM = { pot: 9, hang: 3, tree: 1 }, byId = {};
  PLANTS.forEach(function (p) { byId[p.id] = p; });
  const USUAL = PLANTS.filter(function (p) { return p.usual; }).map(function (p) { return p.id; });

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

  /* ================= who stands where ================= */
  const owner = {}; // a name in GH.SET: the plant it belongs to
  PLANTS.forEach(function (p) { if (!p.dye) [p.big, p.small].forEach(function (n) { if (n) owner[n] = p; }); });
  /** places: [{ own, week }], own = the plant composed for it. Returns an id for each. A chosen plant keeps the places it has; those of
   *  one that was not chosen go round; and one that has none of its own is given a fair share, from whoever has most. */
  function assign(places, chosen) {
    const count = {}, out = places.map(function (q) { return chosen.indexOf(q.own) >= 0 ? q.own : null; });
    chosen.forEach(function (id) { count[id] = out.filter(function (o) { return o === id; }).length; });
    const turn = places.map(function (q, i) { return i; }).sort(function (a, b) { return places[a].week - places[b].week || a - b; });
    const scarce = function () { return chosen.reduce(function (a, b) { return count[b] < count[a] ? b : a; }); };
    turn.forEach(function (i) { if (out[i] === null) { out[i] = scarce(); count[out[i]]++; } });
    const fair = Math.max(1, Math.floor(places.length / chosen.length));
    chosen.filter(function (id) { return !byId[id].usual; }).forEach(function (id) {
      while (count[id] < fair) {
        const from = chosen.reduce(function (a, b) { return count[b] > count[a] || count[b] === count[a] && byId[a] && !byId[a].usual && byId[b].usual ? b : a; });
        if (from === id || count[from] <= count[id] + 1 && !(count[id] === 0 && byId[from].usual)) break;
        const i = turn.filter(function (k) { return out[k] === from; })[count[from] > 1 ? 1 : 0]; // not its first, which is the one people know
        out[i] = id; count[from]--; count[id]++;
      }
    });
    return out;
  }

  const tables = [[GH.SLOTS, 2, 3, function (s) { return s[5]; }]];
  if (GH.strip) tables.push([GH.strip.SLOTS, 2, 3, function (s) { return s[7]; }]);
  if (GH.sill && GH.sill.SLOTS) tables.push([GH.sill.SLOTS, 1, 2, function () { return 1; }]);
  const plots = [];
  tables.forEach(function (t) {
    const groups = {};
    t[0].forEach(function (s) {
      const p = owner[s[t[1]]]; if (!p) return; // the climbers and the window boxes stay what they are
      const size = p.kind === 'pot' && t[3](s) ? 'small' : 'big', key = p.kind + size;
      (groups[key] = groups[key] || { kind: p.kind, size: size, col: t[1], list: [] }).list.push({ slot: s, name: s[t[1]], own: p.id, week: s[t[2]] });
    });
    Object.keys(groups).forEach(function (k) { plots.push(groups[k]); });
  });

  /** A list somebody chose, made usable: known names, each once, no more than there is room for, and some of every kind. */
  function tidy(ids) {
    const list = Array.isArray(ids) ? ids.filter(function (id, n) { return Object.prototype.hasOwnProperty.call(byId, id) && ids.indexOf(id) === n; }) : [], out = [];
    Object.keys(ROOM).forEach(function (kind) {
      const mine = list.filter(function (id) { return byId[id].kind === kind; }).slice(-ROOM[kind]);
      (mine.length ? mine : USUAL.filter(function (id) { return byId[id].kind === kind; })).forEach(function (id) { out.push(id); });
    });
    return PLANTS.map(function (p) { return p.id; }).filter(function (id) { return out.indexOf(id) >= 0; });
  }
  let asked = '', now = USUAL.join();
  function choose(ids) {
    const ask = Array.isArray(ids) ? ids.join() : ''; if (ask === asked) return; asked = ask;
    const all = tidy(ids), key = all.join(); if (key === now) return; now = key;
    plots.forEach(function (g) {
      let chosen = all.filter(function (id) { return byId[id].kind === g.kind; });
      const fits = chosen.filter(function (id) { return byId[id][g.size]; }); if (fits.length) chosen = fits; // a viola is small, and goes in a large pot only if it must
      const who = assign(g.list, chosen);
      g.list.forEach(function (q, i) { q.slot[g.col] = who[i] === q.own ? q.name : setName(byId[who[i]], g.size); });
    });
    GH.CACHES.forEach(function (c) { Object.keys(c).forEach(function (k) { delete c[k]; }); });
    GH.planting = key;
  }

  Object.assign(GH, { PLANTS: PLANTS, ROOM: ROOM, USUAL: USUAL, choose: choose, tidy: tidy, assign: assign, dye: dye, setName: setName });
})();
