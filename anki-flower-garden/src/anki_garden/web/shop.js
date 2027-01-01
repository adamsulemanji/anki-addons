/* Anki Flower Garden — the flower shop, the second page of the settings: your glasshouse in full bloom, and what can grow in it.
 *
 * Load after gh-plants.js. window.SHOP = { spots, pots, decor, paint, hour, season, saved, playing }, as GH.choose takes them.
 * saved: gardens to come back to. playing: the random garden of this study session, or null. Choose a plant and click the
 * places for it, or click a place and choose its plant. Everything is free: what is chosen here is what will grow, and studying
 * still earns it. Python hears of each change, garden:flowers:{spots, pots, decor}, and saves it when OK is pressed.
 * The saved gardens are sent as garden:saved:{gardens: [...]}. A locked place is left alone by "Surprise me".
 * The picture stands still, so that a change is easy to see. A button lies over every place, for the keyboard as well.
 */
(function () {
  'use strict';
  const GH = window.GH, PX = window.PX, D = document, C = GH.C, NONE = GH.NONE, start = window.SHOP || {};
  const THINGS = GH.PLANTS.concat(GH.ITEMS.filter(function (i) { return i.kind !== 'pot'; })), PLACES = GH.PLACES.concat(GH.YARD), HOUSE = GH.PLACES.length;
  const SHELVES = [['yard', 'Decorations'], ['tree', 'Trees'], ['pot', 'For the pots'], ['hang', 'For the porch'], ['climb', 'For the corner'], ['box', 'For the window box']];
  const plant = function (id) { return THINGS.find(function (p) { return p.id === id; }); };
  let t = GH.tidy(start.spots, start.pots, start.decor, start.paint), past = [];
  const MOST = 8, locked = new Set(); let saved = (start.saved || []).map(function (s) { return GH.tidy(s.spots, s.pots, s.decor, s.paint); });
  let tool = null; // { plant: id or 'none' }, { pot: glaze } or { lock: true }: what a click on a place does
  let place = -1;  // a place that was clicked while there was no tool: the next plant goes there

  const el = function (tag, cls, text) { const e = D.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const button = function (cls, text, act) { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
  function canvas(w, h, scale, draw) {
    const c = el('canvas'), g = new PX.Surface(w, h); c.width = w; c.height = h; c.style.width = w * scale + 'px'; c.style.height = h * scale + 'px';
    c.setAttribute('aria-hidden', 'true'); draw(g); c.getContext('2d').putImageData(g.img, 0, 0); return c;
  }
  function portrait(p) {
    if (p.kind === 'tree') return canvas(68, 88, 1, function (g) { GH.itemArt(p.id, 16).forEach(function (q) { g.spr(q[0], 34, 82, { anchor: 'bc' }); }); });
    if (p.kind === 'yard') return canvas(34, 44, 2, function (g) { GH.itemArt(p.id, 16).forEach(function (q) { g.spr(q[0], 17 + q[1], 38 + q[2], { anchor: 'bc' }); }); });
    if (p.kind === 'pot') return canvas(34, 44, 2, function (g) { GH.potted(g, 17, 42, GH.SET[GH.setName(p, 'small')][4], 'rest', { small: 1, noShadow: 1 }); });
    if (p.kind === 'hang') return canvas(34, 44, 2, function (g) { // the basket is in the picture, so it is hung by two cords
      const mini = GH.MINI[p.big], sp = p.dye ? GH.dye(mini, p.dye) : mini; g.line(17, 1, 8, 15, C.wood2); g.line(17, 1, 26, 15, C.wood3); g.spr(sp, 17 - (sp.w >> 1), 11);
    });
    const tall = p.kind !== 'box', set = GH.SET[GH.setName(p, 'big')][4];
    return canvas(68, tall ? 88 : 44, 1, function (g) { GH.potted(g, 34, g.h - 3, set, 'rest', { pot: { climb: 'clay', box: 'zinc' }[p.kind], noShadow: 1 }); });
  }

  /* ================= what is where ================= */
  const all = function () { return GH.growsIn(t.spots).concat(GH.YARD.map(function (q, n) { return t.decor[n] || NONE; })); };
  const fits = function (id, n) { return n < HOUSE ? GH.fits(id, n) : !!id && id !== NONE && plant(id).kind === PLACES[n].kind; };
  const put = function (c, n, id) { if (n < HOUSE) c.spots[n] = id; else if (id === NONE) delete c.decor[n - HOUSE]; else c.decor[n - HOUSE] = id; };
  const potIn = function (n) { return t.pots[n] || PLACES[n].pot; };
  const nameIn = function (n) { const id = all()[n]; return id === NONE ? 'empty' : plant(id).name; };
  const takes = function (n) { // does the tool do anything here?
    if (!tool) return true;
    if (tool.lock) return true;
    if (tool.pot) return !!PLACES[n].pot && all()[n] !== NONE;
    return tool.plant === NONE ? all()[n] !== NONE : fits(tool.plant, n);
  };
  const copy = function () { return JSON.parse(JSON.stringify(t)); };
  /** Every change goes through here. */
  function change(next, words) {
    const a = JSON.stringify(t), b = GH.tidy(next.spots, next.pots, next.decor, next.paint); said.textContent = words;
    if (JSON.stringify(b) !== a) { past.push(JSON.parse(a)); if (past.length > 100) past.shift(); t = b; tell(); }
    show();
  }
  function tell() { if (typeof window.pycmd === 'function') window.pycmd('garden:flowers:' + JSON.stringify(t)); }

  function use(n) { // a place was clicked
    const where = PLACES[n].where, next = copy();
    if (!tool) { place = place === n ? -1 : n; said.textContent = place < 0 ? '' : nameIn(n) === 'empty' ? 'This place is empty (' + where + '). Choose something for it.' : nameIn(n) + ', ' + where + '. Choose another for it, or take it out.'; show(); return; }
    if (!takes(n)) return;
    if (tool.lock) { const off = locked.delete(n); if (!off) locked.add(n); said.textContent = nameIn(n) + ', ' + where + (off ? ': not locked any more.' : ': locked. "Surprise me" leaves it alone.'); show(); return; }
    if (tool.pot) { next.pots[n] = tool.pot; change(next, 'A ' + tool.pot + ' pot.'); return; }
    const gone = tool.plant === NONE || all()[n] === tool.plant, was = nameIn(n); // a second click takes it out again
    put(next, n, gone ? NONE : tool.plant); change(next, gone ? was + ' taken out.' : plant(tool.plant).name + (n < HOUSE || PLACES[n].kind === 'tree' ? ' planted, ' : ' placed, ') + where + '.');
  }
  function take(next) { // a tool was clicked
    if (place >= 0 && !next.lock) { // a place is waiting
      const n = place; place = -1;
      if (next.plant === NONE || next.plant && fits(next.plant, n) || next.pot && PLACES[n].pot) { const c = copy(); if (next.pot) c.pots[n] = next.pot; else put(c, n, next.plant); change(c, next.pot ? 'A ' + next.pot + ' pot.' : next.plant === NONE ? nameIn(n) + ' taken out.' : plant(next.plant).name + ' planted. Click more places for more of it.'); tool = next.plant === NONE ? null : next; show(); return; }
    }
    tool = tool && tool.plant === next.plant && tool.pot === next.pot && tool.lock === next.lock ? null : next; place = -1;
    said.textContent = !tool ? '' : tool.lock ? 'Click what "Surprise me" should leave alone.' : tool.pot ? 'Click the pots that should be ' + tool.pot + '.' : tool.plant === NONE ? 'Click what should go.' : 'Click the places for ' + plant(tool.plant).name + '. A second click takes it out.';
    show();
  }
  const shuffled = function (list) { const a = list.slice(); for (let k = a.length - 1; k > 0; k--) { const r = Math.floor(Math.random() * (k + 1)), v = a[k]; a[k] = a[r]; a[r] = v; } return a; };
  const any = function (list) { return list[Math.floor(Math.random() * list.length)]; };

  /* ================= the page ================= */
  const root = D.getElementById('shop'), side = el('section', 'side'), stall = el('section', 'stall'), frame = el('div', 'frame'), said = el('p', 'said');
  said.setAttribute('role', 'status');
  const sheet = function (art, scale) { const c = el('canvas', 'view'); c.width = art.w; c.height = art.h; c.style.width = art.w * scale + 'px'; c.setAttribute('aria-hidden', 'true'); return { art: art, canvas: c, g: new PX.Surface(art.w, art.h) }; };
  const house = sheet(GH.strip, 2); frame.appendChild(house.canvas);
  const SIZE = { hang: [13, -8, 16], box: [22, -12, 2], climb: [7, -50, -22], yard: [13, -20, 2], tree: [22, -45, -17] }, W = GH.strip.w, H = GH.strip.h;
  const spots = PLACES.map(function (q, n) { // as high as the plant, so that a click on the flower is as good
    const z = SIZE[q.kind] || (q.small ? [7, -28, 2] : [14, -44, 2]), b = button('spot', '', function () { use(n); }), s = b.style, top = Math.max(0, q.base + z[1]);
    s.left = (q.x + W / 2 - z[0]) / W * 100 + '%'; s.top = top / H * 100 + '%'; s.width = 2 * z[0] / W * 100 + '%'; s.height = (Math.min(H, q.base + z[2]) - top) / H * 100 + '%'; s.zIndex = Math.round(q.base);
    frame.appendChild(b); return b;
  });

  const row = el('div', 'tools'), acts = el('div', 'tools'), out = button('tool', 'Take out', function () { take({ plant: NONE }); });
  acts.appendChild(out); row.appendChild(el('span', 'label', 'Pots'));
  const glazes = GH.GLAZES.map(function (pot) { const b = button('tool glaze', '', function () { take({ pot: pot }); }); b.setAttribute('aria-label', 'Pot colour: ' + pot); b.title = pot; b.appendChild(canvas(21, 13, 2, function (g) { GH.potted(g, 10, 12, null, 'rest', { pot: pot, small: 1, noShadow: 1 }); })); row.appendChild(b); return b; });
  const houses = el('div', 'tools'); houses.appendChild(el('span', 'label', 'House'));
  const paints = Object.keys(GH.PAINTS).map(function (name) {
    const b = button('tool house', '', function () { const c = copy(); c.paint = name; change(c, 'The glasshouse is ' + name + '.'); }); b.setAttribute('aria-label', 'Glasshouse colour: ' + name); b.title = name;
    b.appendChild(canvas(21, 13, 2, function (g) { const p = GH.PAINTS[name]; for (let y = 0; y < 13; y++) { const w = Math.round(10 * Math.sqrt(1 - Math.pow((12 - y) / 13, 2))); for (let x = -w; x < w; x++) g.px(10 + x, y, y === 0 || x < 2 - w ? p[0] : x > w - 3 || y > 10 ? p[1] : x === 0 || y === 6 ? C.paper : C.glass4); } }));
    houses.appendChild(b); return b;
  });
  const undo = button('tool', 'Undo', function () { t = past.pop(); said.textContent = 'Undone.'; tell(); show(); });
  const mix = button('tool', 'Surprise me', function () { // as shell.surprise: a few kinds that come back, and no decoration or tree twice
    const c = { spots: {}, pots: {}, decor: {}, paint: any(Object.keys(GH.PAINTS)) }, kinds = function (k) { return shuffled(THINGS.filter(function (p) { return p.kind === k; })); };
    const few = kinds('pot').slice(0, 6), pots = shuffled(GH.GLAZES).slice(0, 3); let order = []; while (order.length < HOUSE) order = order.concat(few);
    order = shuffled(order.slice(0, GH.PLACES.filter(function (q) { return q.kind === 'pot'; }).length));
    GH.PLACES.forEach(function (q, n) { c.spots[n] = (q.kind === 'pot' ? order.pop() : any(kinds(q.kind))).id; if (q.pot) c.pots[n] = any(pots); });
    const held = GH.YARD.map(function (q, n) { return locked.has(HOUSE + n) ? t.decor[n] : null; }), free = function (k) { return kinds(k).filter(function (p) { return held.indexOf(p.id) < 0; }); };
    const stand = { yard: free('yard'), tree: free('tree') }; GH.YARD.forEach(function (q, n) { c.decor[n] = stand[q.kind].pop().id; });
    locked.forEach(function (n) { put(c, n, all()[n]); if (n < HOUSE && PLACES[n].pot) c.pots[n] = potIn(n); });
    change(c, 'A new garden. Click again for another.');
  });
  const clear = button('tool', 'Clear', function () { const c = copy(); c.decor = {}; GH.PLACES.forEach(function (q, n) { c.spots[n] = NONE; }); change(c, 'All empty. Choose something, then click where it should go.'); });
  const lock = button('tool', 'Lock', function () { take({ lock: true }); });
  const usual = button('tool usual', 'Reset', function () { change({ spots: {}, pots: {}, decor: {} }, 'The usual flowers are back.'); });
  [undo, mix, lock, clear, usual].forEach(function (b) { acts.appendChild(b); });

  /* ---- the saved gardens ---- */
  const shelf = el('div', 'saved'), head = el('div', 'head'), views = {};
  const keep = button('tool', 'Save this garden', function () { saved.push(copy()); said.textContent = 'Saved. Click its picture to come back to it. OK keeps it.'; tellSaved(); show(); });
  head.appendChild(el('h2', '', 'Saved gardens')); head.appendChild(keep);
  function tellSaved() { if (typeof window.pycmd === 'function') window.pycmd('garden:saved:' + JSON.stringify({ gardens: saved })); }
  const playing = start.playing ? GH.tidy(start.playing.spots, start.playing.pots, start.playing.decor, start.playing.paint) : null;
  let shelved = '';
  function shelve() {
    const mine = JSON.stringify(t), key = JSON.stringify(saved); keep.disabled = saved.length >= MOST || saved.some(function (s) { return JSON.stringify(s) === mine; });
    keep.title = saved.length >= MOST ? 'There is room for ' + MOST + '. Remove one first.' : '';
    if (key !== shelved) {
      shelved = key; shelf.textContent = '';
      const card = function (s, name, k) {
        const box = el('div', 'keep'), id = JSON.stringify(s), b = button('use', '', function () { change(JSON.parse(id), name + ' is back.'); });
        if (!views[id]) { const v = sheet(GH.strip, 0.45); GH.choose(s.spots, s.pots, false, s.decor, s.paint); paintOn(v); views[id] = v.canvas; }
        const c = D.createElement('canvas'); c.width = views[id].width; c.height = views[id].height; c.style.width = '118px'; c.style.height = '39px'; c.getContext('2d').drawImage(views[id], 0, 0);
        b.appendChild(c); b.appendChild(el('small', '', name)); b.setAttribute('aria-label', 'Use ' + name); b.dataset.garden = id; box.appendChild(b);
        if (k >= 0) { const x = button('drop', '\u00d7', function () { saved.splice(k, 1); said.textContent = name + ' removed.'; tellSaved(); show(); }); x.setAttribute('aria-label', 'Remove ' + name); box.appendChild(x); }
        shelf.appendChild(box);
      };
      if (playing) card(playing, 'This session', -1);
      saved.forEach(function (s, k) { card(s, 'Garden ' + (k + 1), k); });
      if (!shelf.firstChild) shelf.appendChild(el('span', 'label none', 'None yet.'));
    }
    [].forEach.call(shelf.querySelectorAll('.use'), function (b) { b.setAttribute('aria-pressed', String(b.dataset.garden === mine)); });
  }

  const tiles = {};
  SHELVES.forEach(function (s) {
    const box = el('section', 'shelf'), line = el('div', 'row'); box.appendChild(el('h2', '', s[1]));
    THINGS.filter(function (p) { return p.kind === s[0]; }).forEach(function (p) {
      const b = tiles[p.id] = button('tile', '', function () { take({ plant: p.id }); }); b.appendChild(portrait(p)); b.appendChild(el('b', '', p.name)); b.appendChild(el('span', 'state')); line.appendChild(b);
    });
    box.appendChild(line); stall.appendChild(box);
  });

  function show() {
    const grows = all();
    THINGS.forEach(function (p) {
      const n = grows.filter(function (id) { return id === p.id; }).length, b = tiles[p.id]; b.querySelector('.state').textContent = n ? n + (p.kind === 'yard' ? ' placed' : ' planted') : '\u00a0';
      b.setAttribute('aria-pressed', String(!!tool && tool.plant === p.id)); b.classList.toggle('has', n > 0); b.classList.toggle('dim', place >= 0 && !fits(p.id, place));
    });
    spots.forEach(function (b, n) {
      const on = takes(n); b.disabled = !on; b.className = 'spot' + (grows[n] === NONE ? ' empty' : '') + (tool && on ? ' ready' : '') + (place === n ? ' picked' : '') + (locked.has(n) ? ' locked' : '') + (tool && tool.plant === grows[n] ? ' same' : '');
      b.setAttribute('aria-label', PLACES[n].where + ': ' + nameIn(n) + (potIn(n) && grows[n] !== NONE ? ', ' + potIn(n) + ' pot' : '') + (locked.has(n) ? ', locked' : ''));
    });
    out.setAttribute('aria-pressed', String(!!tool && tool.plant === NONE)); glazes.forEach(function (b, k) { b.setAttribute('aria-pressed', String(!!tool && tool.pot === GH.GLAZES[k])); });
    undo.disabled = !past.length; clear.disabled = grows.every(function (id) { return id === NONE; }); usual.disabled = JSON.stringify(t) === JSON.stringify(GH.tidy({}, {}, {}));
    lock.setAttribute('aria-pressed', String(!!tool && !!tool.lock)); paints.forEach(function (b) { b.setAttribute('aria-pressed', String(b.title === (t.paint || 'green'))); });
    shelve();
    if (!said.textContent) said.textContent = 'Choose something, then click where it should go. Or click a place first.';
    GH.choose(t.spots, t.pots, false, t.decor, t.paint); paintOn(house);
  }
  function paintOn(v) {
      v.g.ox = v.g.oy = 0; v.g._stack.length = 0; v.g.d.fill(0);
      v.art.draw(v.g, 700, { week: 16, watered: 0.99, hour: start.hour === undefined || start.hour === null ? 11 : start.hour, season: start.season, rain: false, event: null, thirst: 0, still: true });
      v.canvas.getContext('2d').putImageData(v.g.img, 0, 0);
  }
  D.addEventListener('keydown', function (e) { if (e.key === 'Escape' && (tool || place >= 0)) { tool = null; place = -1; said.textContent = ''; show(); e.preventDefault(); e.stopPropagation(); } });

  [frame, said, row, houses, acts, head, shelf, el('p', 'hint', 'Your glasshouse in full bloom. Everything is free, and studying makes it grow, the trees and the decorations too. OK keeps your changes.')].forEach(function (e) { side.appendChild(e); });
  root.appendChild(side); root.appendChild(stall); show();
  window.Shop = { state: function () { return copy(); }, use: use, take: take };
})();
