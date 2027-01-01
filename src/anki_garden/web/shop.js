/* Anki Flower Garden — the flower shop: a page of buttons, one for each plant, and the garden with what was chosen.
 *
 * Load after gh-plants.js. window.SHOP = { plants: [ids], hour, season }. Everything is free: what is chosen here is what will
 * grow, and studying still earns it. Python hears of each change: garden:plants:[ids]. An empty list means the usual ones.
 * The picture is the garden at its fullest and stands still, so that a change is easy to see.
 */
(function () {
  'use strict';
  const GH = window.GH, PX = window.PX, D = document, C = GH.C, start = window.SHOP || {};
  const SHELVES = [
    { kind: 'pot', title: 'For the pots', note: 'As many as you like' },
    { kind: 'hang', title: 'For the hanging baskets', note: 'Up to three' },
    { kind: 'tree', title: 'For the big tub', note: 'One tree' },
  ];
  const plant = function (id) { return GH.PLANTS.find(function (p) { return p.id === id; }); };
  // in the order they were chosen, so that the one that makes room is the one that has been there longest
  let chosen = GH.tidy(start.plants);

  const el = function (tag, cls, text) { const e = D.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  function canvas(w, h, scale, draw) {
    const c = el('canvas'), g = new PX.Surface(w, h); c.width = w; c.height = h; c.style.width = w * scale + 'px'; c.style.height = h * scale + 'px';
    c.setAttribute('aria-hidden', 'true'); draw(g); c.getContext('2d').putImageData(g.img, 0, 0); return c;
  }
  function portrait(p) {
    if (p.kind === 'tree') return canvas(60, 92, 1, function (g) { GH.potted(g, 30, 88, GH.SET[GH.setName(p, 'big')][4], 'rest', { pot: 'tub', noShadow: 1 }); });
    return canvas(34, 46, 2, function (g) {
      if (p.kind === 'hang') {
        const mini = GH.MINI[p.big], sp = p.dye ? GH.dye(mini, p.dye) : mini; // the basket is in the picture, so it is hung by two cords
        g.line(17, 2, 8, 16, C.wood2); g.line(17, 2, 26, 16, C.wood3); g.spr(sp, 17 - (sp.w >> 1), 12);
      } else GH.potted(g, 17, 44, GH.SET[GH.setName(p, 'small')][4], 'rest', { small: 1, noShadow: 1 });
    });
  }

  const tiles = {}, root = D.getElementById('shop'), said = el('p', 'said');
  said.setAttribute('role', 'status');
  const view = el('canvas', 'view'), scene = new PX.Surface(GH.W, GH.H);
  view.width = GH.W; view.height = GH.H; view.setAttribute('role', 'img'); view.setAttribute('aria-label', 'Your garden in full bloom, with the plants you chose');

  function show() {
    GH.PLANTS.forEach(function (p) {
      const on = chosen.indexOf(p.id) >= 0, t = tiles[p.id]; t.setAttribute('aria-pressed', String(on)); t.querySelector('.state').textContent = on ? '\u2713 Planted' : 'Add';
    });
    usual.disabled = GH.tidy(chosen).join() === GH.USUAL.join();
    GH.choose(chosen);
    scene.ox = scene.oy = 0; scene._stack.length = 0; scene.d.fill(0);
    GH.scene(scene, 0, { week: 16, watered: 0.99, hour: start.hour === undefined || start.hour === null ? 11 : start.hour, season: start.season, still: true });
    view.getContext('2d').putImageData(scene.img, 0, 0);
  }
  function tell() {
    const all = GH.tidy(chosen), same = all.join() === GH.USUAL.join();
    if (typeof window.pycmd === 'function') window.pycmd('garden:plants:' + JSON.stringify(same ? [] : all));
  }
  function pick(id) {
    const p = plant(id), mine = chosen.filter(function (q) { return plant(q).kind === p.kind; }); let words;
    if (mine.indexOf(id) >= 0) {
      if (mine.length === 1) { said.textContent = p.kind === 'tree' ? 'Pick the other tree to swap it.' : 'Something has to grow here. Add another one first.'; return; }
      chosen = chosen.filter(function (q) { return q !== id; }); words = p.name + ' taken out.';
    } else {
      const out = mine.length >= GH.ROOM[p.kind] ? mine[0] : null;
      chosen = chosen.filter(function (q) { return q !== out; }).concat(id); words = p.name + (out ? ' takes the place of ' + plant(out).name + '.' : ' added.');
    }
    said.textContent = words; show(); tell();
  }

  const usual = el('button', 'usual', 'Back to the usual flowers'); usual.type = 'button';
  usual.addEventListener('click', function () { chosen = GH.USUAL.slice(); said.textContent = 'The usual flowers are back.'; show(); tell(); });

  const stall = el('main', 'stall'), side = el('section', 'side');
  SHELVES.forEach(function (s) {
    const box = el('section', 'shelf'), head = el('h2', '', s.title), row = el('div', 'row'); head.appendChild(el('small', '', s.note)); box.appendChild(head);
    GH.PLANTS.filter(function (p) { return p.kind === s.kind; }).forEach(function (p) {
      const t = tiles[p.id] = el('button', 'tile'); t.type = 'button'; t.appendChild(portrait(p)); t.appendChild(el('b', '', p.name)); t.appendChild(el('span', 'state'));
      t.addEventListener('click', function () { pick(p.id); }); row.appendChild(t);
    });
    box.appendChild(row); stall.appendChild(box);
  });
  side.appendChild(view);
  side.appendChild(el('p', 'hint', 'This is your garden in full bloom. Everything here is free: pick what you like, and studying grows it.'));
  side.appendChild(said); side.appendChild(usual);
  root.appendChild(side); root.appendChild(stall); show();
  window.Shop = { pick: pick, chosen: function () { return chosen.slice(); } };
})();
