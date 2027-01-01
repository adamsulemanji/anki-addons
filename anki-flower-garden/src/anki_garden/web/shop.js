/* Anki Flower Garden — the flower shop, the second page of the settings: your glasshouse in full bloom, and what can grow in it.
 *
 * Load after gh-plants.js. window.SHOP = { spots, pots, hour, season }, as GH.choose takes them. Choose a plant and click the
 * places for it, or click a place and choose its plant. Everything is free: what is chosen here is what will grow, and studying
 * still earns it. Python hears of each change, garden:flowers:{spots, pots}, and saves it when OK is pressed.
 * The picture stands still, so that a change is easy to see. A button lies over every place, for the keyboard as well.
 */
(function () {
  'use strict';
  const GH = window.GH, PX = window.PX, D = document, C = GH.C, NONE = GH.NONE, start = window.SHOP || {};
  const SHELVES = [['pot', 'For the pots'], ['hang', 'For the porch'], ['climb', 'For the corner'], ['box', 'For the window box']];
  const plant = function (id) { return GH.PLANTS.find(function (p) { return p.id === id; }); };
  let t = GH.tidy(start.spots, start.pots), past = [];
  let tool = null; // { plant: id or 'none' } or { pot: glaze }: what a click on a place does
  let place = -1;  // a place that was clicked while there was no tool: the next plant goes there

  const el = function (tag, cls, text) { const e = D.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  const button = function (cls, text, act) { const b = el('button', cls, text); b.type = 'button'; b.addEventListener('click', act); return b; };
  function canvas(w, h, scale, draw) {
    const c = el('canvas'), g = new PX.Surface(w, h); c.width = w; c.height = h; c.style.width = w * scale + 'px'; c.style.height = h * scale + 'px';
    c.setAttribute('aria-hidden', 'true'); draw(g); c.getContext('2d').putImageData(g.img, 0, 0); return c;
  }
  function portrait(p) {
    if (p.kind === 'pot') return canvas(34, 44, 2, function (g) { GH.potted(g, 17, 42, GH.SET[GH.setName(p, 'small')][4], 'rest', { small: 1, noShadow: 1 }); });
    if (p.kind === 'hang') return canvas(34, 44, 2, function (g) { // the basket is in the picture, so it is hung by two cords
      const mini = GH.MINI[p.big], sp = p.dye ? GH.dye(mini, p.dye) : mini; g.line(17, 1, 8, 15, C.wood2); g.line(17, 1, 26, 15, C.wood3); g.spr(sp, 17 - (sp.w >> 1), 11);
    });
    const tall = p.kind !== 'box', set = GH.SET[GH.setName(p, 'big')][4];
    return canvas(68, tall ? 88 : 44, 1, function (g) { GH.potted(g, 34, g.h - 3, set, 'rest', { pot: { climb: 'clay', box: 'zinc' }[p.kind], noShadow: 1 }); });
  }

  /* ================= what is where ================= */
  const all = function () { return GH.growsIn(t.spots); };
  const potIn = function (n) { return t.pots[n] || GH.PLACES[n].pot; };
  const nameIn = function (n) { const id = all()[n]; return id === NONE ? 'empty' : plant(id).name; };
  const takes = function (n) { // does the tool do anything here?
    if (!tool) return true;
    if (tool.pot) return !!GH.PLACES[n].pot && all()[n] !== NONE;
    return tool.plant === NONE ? all()[n] !== NONE : GH.fits(tool.plant, n);
  };
  const copy = function () { return { spots: Object.assign({}, t.spots), pots: Object.assign({}, t.pots) }; };
  /** Every change goes through here. */
  function change(next, words) {
    const a = JSON.stringify(t), b = GH.tidy(next.spots, next.pots); said.textContent = words;
    if (JSON.stringify(b) !== a) { past.push(JSON.parse(a)); if (past.length > 100) past.shift(); t = b; tell(); }
    show();
  }
  function tell() { if (typeof window.pycmd === 'function') window.pycmd('garden:flowers:' + JSON.stringify(t)); }

  function use(n) { // a place was clicked
    const where = GH.PLACES[n].where, next = copy();
    if (!tool) { place = place === n ? -1 : n; said.textContent = place < 0 ? '' : nameIn(n) === 'empty' ? 'This place is empty (' + where + '). Choose a plant for it.' : nameIn(n) + ', ' + where + '. Choose another plant for it, or take it out.'; show(); return; }
    if (!takes(n)) return;
    if (tool.pot) { next.pots[n] = tool.pot; change(next, 'A ' + tool.pot + ' pot.'); return; }
    const gone = tool.plant === NONE || all()[n] === tool.plant, was = nameIn(n); // a second click takes it out again
    next.spots[n] = gone ? NONE : tool.plant; change(next, gone ? was + ' taken out.' : plant(tool.plant).name + ' planted, ' + where + '.');
  }
  function take(next) { // a tool was clicked
    if (place >= 0) { // a place is waiting
      const n = place; place = -1;
      if (next.plant === NONE || next.plant && GH.fits(next.plant, n) || next.pot && GH.PLACES[n].pot) { const c = copy(); if (next.pot) c.pots[n] = next.pot; else c.spots[n] = next.plant; change(c, next.pot ? 'A ' + next.pot + ' pot.' : next.plant === NONE ? nameIn(n) + ' taken out.' : plant(next.plant).name + ' planted. Click more places for more of it.'); tool = next.plant === NONE ? null : next; show(); return; }
    }
    tool = tool && tool.plant === next.plant && tool.pot === next.pot ? null : next;
    said.textContent = !tool ? '' : tool.pot ? 'Click the pots that should be ' + tool.pot + '.' : tool.plant === NONE ? 'Click what should go.' : 'Click the places for ' + plant(tool.plant).name + '. A second click takes it out.';
    show();
  }
  const each = function (f) { const c = copy(); GH.PLACES.forEach(function (q, n) { f(c, q, n); }); return c; };
  const any = function (list) { return list[Math.floor(Math.random() * list.length)]; };

  /* ================= the page ================= */
  const root = D.getElementById('shop'), side = el('section', 'side'), stall = el('section', 'stall'), frame = el('div', 'frame'), said = el('p', 'said');
  said.setAttribute('role', 'status');
  const sheet = function (art, scale) { const c = el('canvas', 'view'); c.width = art.w; c.height = art.h; c.style.width = art.w * scale + 'px'; c.setAttribute('aria-hidden', 'true'); return { art: art, canvas: c, g: new PX.Surface(art.w, art.h) }; };
  const house = sheet(GH.strip, 2); frame.appendChild(house.canvas);
  const SIZE = { hang: [13, -8, 16], box: [22, -12, 2], climb: [7, -50, -22] }, W = GH.strip.w, H = GH.strip.h;
  const spots = GH.PLACES.map(function (q, n) { // as high as the plant, so that a click on the flower is as good
    const z = SIZE[q.kind] || (q.small ? [7, -28, 2] : [14, -44, 2]), b = button('spot', '', function () { use(n); }), s = b.style, top = Math.max(0, q.base + z[1]);
    s.left = (q.x + W / 2 - z[0]) / W * 100 + '%'; s.top = top / H * 100 + '%'; s.width = 2 * z[0] / W * 100 + '%'; s.height = (Math.min(H, q.base + z[2]) - top) / H * 100 + '%'; s.zIndex = Math.round(q.base);
    frame.appendChild(b); return b;
  });

  const row = el('div', 'tools'), acts = el('div', 'tools'), out = button('tool', 'Take out', function () { take({ plant: NONE }); });
  row.appendChild(out); row.appendChild(el('span', 'label', 'Pot colour'));
  const glazes = GH.GLAZES.map(function (pot) { const b = button('tool glaze', '', function () { take({ pot: pot }); }); b.setAttribute('aria-label', 'Pot colour: ' + pot); b.title = pot; b.appendChild(canvas(17, 13, 2, function (g) { GH.potted(g, 8, 12, null, 'rest', { pot: pot, small: 1, noShadow: 1 }); })); row.appendChild(b); return b; });
  const fill = button('tool', 'Fill with this', function () { const id = tool.plant; change(each(function (c, q, n) { if (GH.fits(id, n)) c.spots[n] = id; }), plant(id).name + ' everywhere it can grow.'); });
  row.appendChild(fill);
  const undo = button('tool', 'Undo', function () { t = past.pop(); said.textContent = 'Undone.'; tell(); show(); });
  const mix = button('tool', 'Surprise me', function () { change(each(function (c, q, n) { c.spots[n] = any(GH.PLANTS.filter(function (p) { return p.kind === q.kind; })).id; if (q.pot) c.pots[n] = any(GH.GLAZES); }), 'A new mix. Click again for another.'); });
  const clear = button('tool', 'Empty the garden', function () { change(each(function (c, q, n) { c.spots[n] = NONE; }), 'All empty. Choose a plant and click the places for it.'); });
  const usual = button('tool usual', 'Usual garden', function () { change({ spots: {}, pots: {} }, 'The usual garden is back.'); });
  [undo, mix, clear, usual].forEach(function (b) { acts.appendChild(b); });

  const tiles = {};
  SHELVES.forEach(function (s) {
    const box = el('section', 'shelf'), line = el('div', 'row'); box.appendChild(el('h2', '', s[1]));
    GH.PLANTS.filter(function (p) { return p.kind === s[0]; }).forEach(function (p) {
      const b = tiles[p.id] = button('tile', '', function () { take({ plant: p.id }); }); b.appendChild(portrait(p)); b.appendChild(el('b', '', p.name)); b.appendChild(el('span', 'state')); line.appendChild(b);
    });
    box.appendChild(line); stall.appendChild(box);
  });

  function show() {
    const grows = all();
    GH.PLANTS.forEach(function (p) {
      const n = grows.filter(function (id) { return id === p.id; }).length, b = tiles[p.id]; b.querySelector('.state').textContent = n ? n + ' planted' : '\u00a0';
      b.setAttribute('aria-pressed', String(!!tool && tool.plant === p.id)); b.classList.toggle('has', n > 0); b.classList.toggle('dim', place >= 0 && !GH.fits(p.id, place));
    });
    spots.forEach(function (b, n) {
      const on = takes(n); b.disabled = !on; b.className = 'spot' + (grows[n] === NONE ? ' empty' : '') + (tool && on ? ' ready' : '') + (place === n ? ' picked' : '') + (tool && tool.plant === grows[n] ? ' same' : '');
      b.setAttribute('aria-label', GH.PLACES[n].where + ': ' + nameIn(n) + (potIn(n) && grows[n] !== NONE ? ', ' + potIn(n) + ' pot' : ''));
    });
    out.setAttribute('aria-pressed', String(!!tool && tool.plant === NONE)); glazes.forEach(function (b, k) { b.setAttribute('aria-pressed', String(!!tool && tool.pot === GH.GLAZES[k])); });
    fill.disabled = !tool || !tool.plant || tool.plant === NONE; undo.disabled = !past.length; usual.disabled = !Object.keys(t.spots).length && !Object.keys(t.pots).length; clear.disabled = grows.every(function (id) { return id === NONE; });
    if (!said.textContent) said.textContent = 'Choose a plant, then click where it should grow. Or click a place first.';
    GH.choose(t.spots, t.pots);
    { const v = house;
      v.g.ox = v.g.oy = 0; v.g._stack.length = 0; v.g.d.fill(0);
      v.art.draw(v.g, 700, { week: 16, watered: 0.99, hour: start.hour === undefined || start.hour === null ? 11 : start.hour, season: start.season, rain: false, event: null, thirst: 0, still: true });
      v.canvas.getContext('2d').putImageData(v.g.img, 0, 0);
    }
  }
  D.addEventListener('keydown', function (e) { if (e.key === 'Escape' && (tool || place >= 0)) { tool = null; place = -1; said.textContent = ''; show(); e.preventDefault(); e.stopPropagation(); } });

  [frame, said, row, acts, el('p', 'hint', 'Your glasshouse in full bloom. Everything is free, and studying makes it grow. OK keeps your changes.')].forEach(function (e) { side.appendChild(e); });
  root.appendChild(side); root.appendChild(stall); show();
  window.Shop = { state: function () { return copy(); }, use: use, take: take };
})();
