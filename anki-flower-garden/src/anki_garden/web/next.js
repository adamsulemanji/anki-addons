/* Anki Flower Garden — the line under the glasshouse on the deck screen: what comes next.
 *
 * Load last. A bare garden asks for its first plant, which goes in the teal pot in the doorway (garden:first:<plant>); until
 * something has grown it can be changed. After that one quiet line names the next thing that study brings. Nothing blinks.
 */
(function () {
  'use strict';
  const GH = window.GH, PX = window.PX, D = document, HERO = 0; let box = null;
  if (!window.Garden || !GH || !GH.PLANTS) return;
  const FIRST = ['peony', 'poppy', 'daisy', 'lavender', 'viola'];
  const el = function (tag, text) { const e = D.createElement(tag); if (text) e.textContent = text; return e; };
  const nameOf = function (id) { return GH.PLANTS.find(function (p) { return p.id === id; }).name.replace(/^./, function (c) { return c.toLowerCase(); }); };

  /** The next thing to happen: { id, what, day }. ahead: the garden week after today's work, and after each full day that follows. */
  function nextUp(week, ahead) {
    const all = [], grows = GH.growsIn(GH.tidy(window.Garden.items[0].state.spots, {}).spots);
    GH.calendar().forEach(function (c) {
      [['opens', c[2]], ['arrives', c[1]], ['best', c[3]]].forEach(function (e, rank) {
        if (e[1] === null || e[1] <= week) return; const day = ahead.findIndex(function (w) { return w >= e[1] - 1e-6; }); if (day >= 0) all.push({ id: grows[c[0]], what: e[0], day: day, rank: rank, at: e[1] });
      });
    });
    all.sort(function (a, b) { return a.day - b.day || a.rank - b.rank || a.at - b.at; });
    return all.length ? { id: all[0].id, what: all[0].what, day: all[0].day } : null;
  }
  function words(s) {
    if (s.session) {
      const m = s.session.minutes, n = function (k) { return k + (k === 1 ? ' minute' : ' minutes'); };
      return s.week <= 0 ? 'Study and your seedlings grow. Full bloom after ' + n(s.session.full) + '.' : s.week >= 16 ? 'In full bloom after ' + n(m) + ' of study.' : m < 1 ? 'Your seedlings have begun to grow.' : n(m) + ' of study so far. Full bloom at ' + s.session.full + '.';
    }
    if (GH.thirstLeft(s.thirst, s.watered) >= 2) return 'Your plants are thirsty. A little study perks them up.';
    const q = s.ahead.length ? nextUp(s.week, s.ahead) : null; if (!q) return '';
    const name = nameOf(q.id), what = q.what === 'arrives' ? 'a new ' + name + ' arrives' : 'your ' + name + (q.what === 'opens' ? ' opens' : ' is at its best'), What = what[0].toUpperCase() + what.slice(1);
    const days = q.day + (s.watered >= 1 ? 0 : 1); // today still counts until its work is done
    return q.day === 0 ? 'Finish today\u2019s cards and ' + what + '.' : days === 1 ? What + ' on your next study day.' : What + ' in about ' + days + ' study days.';
  }

  function pots(s) {
    const now = GH.growsIn(GH.tidy(s.spots, {}).spots)[HERO], row = el('div'); row.className = 'first';
    box.appendChild(el('p', FIRST.indexOf(now) < 0 ? 'Pick your first plant. Studying makes it grow.' : 'Your first plant: ' + nameOf(now) + '. Study today and it comes up.'));
    FIRST.forEach(function (id) {
      const p = GH.PLANTS.find(function (q) { return q.id === id; }), b = el('button'), c = el('canvas'), g = new PX.Surface(34, 44); b.type = 'button';
      c.width = 34; c.height = 44; c.setAttribute('aria-hidden', 'true'); GH.potted(g, 17, 42, GH.SET[GH.setName(p, 'small')][4], 'rest', { small: 1, noShadow: 1 }); c.getContext('2d').putImageData(g.img, 0, 0);
      b.appendChild(c); b.appendChild(el('span', p.name)); b.setAttribute('aria-pressed', String(id === now));
      b.addEventListener('click', function () { if (typeof window.pycmd === 'function') window.pycmd('garden:first:' + id); });
      row.appendChild(b);
    });
    box.appendChild(row);
  }
  let shown = null;
  function show() {
    box = D.getElementById('garden-next'); const it = window.Garden.items[0]; if (!it || !box) return; const s = it.state, key = JSON.stringify([s.week, s.watered, s.thirst, s.spots, s.ahead, s.session]); if (key === shown) return; shown = key;
    GH.choose(s.spots, s.pots, !!s.session);
    const had = D.activeElement && box.contains(D.activeElement) ? [].indexOf.call(box.querySelectorAll('button'), D.activeElement) : -1;
    box.textContent = ''; if (s.week < 0) pots(s); else { const t = words(s); if (t) box.appendChild(el('p', t)); }
    if (had >= 0 && box.querySelectorAll('button')[had]) box.querySelectorAll('button')[had].focus(); // the row was drawn again under it
  }
  const set = window.Garden.setState; window.Garden.setState = function (s) { set(s); show(); };
  window.GardenNext = { nextUp: nextUp, words: words };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', show); // in the head there is no line yet; the garden starts first
  show();
})();
