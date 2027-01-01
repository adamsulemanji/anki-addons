/* Anki Flower Garden — the line under the glasshouse on the deck screen: what comes next.
 *
 * Load last. One quiet line names the next thing that study brings. Nothing blinks, and there is nothing to click.
 */
(function () {
  'use strict';
  const GH = window.GH,
    D = document;
  let box = null;
  if (!window.Garden || !GH || !GH.PLANTS) return;
  const el = function (tag, text) {
    const e = D.createElement(tag);
    if (text) e.textContent = text;
    return e;
  };
  const nameOf = function (id) {
    return GH.PLANTS.find(function (p) {
      return p.id === id;
    }).name.replace(/^./, function (c) {
      return c.toLowerCase();
    });
  };

  /** The next thing to happen: { id, what, day }. ahead: the garden week after today's work, and after each full day that follows. */
  function nextUp(week, ahead) {
    const all = [],
      grows = GH.growsIn(GH.tidy(window.Garden.items[0].state.spots, {}).spots);
    GH.calendar().forEach(function (c) {
      [['opens', c[2]], ['arrives', c[1]], ['best', c[3]]].forEach(function (e, rank) {
        if (e[1] === null || e[1] <= week) return;
        const day = ahead.findIndex(function (w) {
          return w >= e[1] - 1e-6;
        });
        if (day >= 0) all.push({ id: grows[c[0]], what: e[0], day: day, rank: rank, at: e[1] });
      });
    });
    all.sort(function (a, b) {
      return a.day - b.day || a.rank - b.rank || a.at - b.at;
    });
    return all.length ? { id: all[0].id, what: all[0].what, day: all[0].day } : null;
  }
  function words(s) {
    if (s.session) {
      const q = s.session,
        of = q.done + ' of ' + q.cards + (q.cards === 1 ? ' card' : ' cards') + ' done';
      return s.week <= 0
        ? 'Study a deck and your seedlings grow. Finish it for full bloom.'
        : s.week >= 16
          ? 'Full bloom! The deck is done for today.'
          : of + '. Finish the deck for full bloom.';
    }
    if (s.week < 0) return 'Study today and your first plant comes up.';
    if (GH.thirstLeft(s.thirst, s.watered) >= 2) return 'Your plants are thirsty. A little study perks them up.';
    const q = s.ahead.length ? nextUp(s.week, s.ahead) : null;
    if (!q) return '';
    const name = nameOf(q.id),
      what =
        q.what === 'arrives'
          ? 'a new ' + name + ' arrives'
          : 'your ' + name + (q.what === 'opens' ? ' opens' : ' is at its best'),
      What = what[0].toUpperCase() + what.slice(1);
    const days = q.day + (s.watered >= 1 ? 0 : 1); // today still counts until its work is done
    return q.day === 0
      ? 'Finish today\u2019s cards and ' + what + '.'
      : days === 1
        ? What + ' on your next study day.'
        : What + ' in about ' + days + ' study days.';
  }

  let shown = null;
  function show() {
    box = D.getElementById('garden-next');
    const it = window.Garden.items[0];
    if (!it || !box) return;
    const s = it.state,
      key = JSON.stringify([s.week, s.watered, s.thirst, s.spots, s.ahead, s.session, s.decor, s.pots, s.paint]);
    if (key === shown) return;
    shown = key;
    GH.choose(s.spots, s.pots, !!s.session, s.decor, s.paint);
    box.textContent = '';
    const t = words(s);
    if (t) box.appendChild(el('p', t));
  }
  const set = window.Garden.setState;
  window.Garden.setState = function (s) {
    set(s);
    show();
  };
  window.GardenNext = { nextUp: nextUp, words: words };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', show); // in the head there is no line yet; the garden starts first
  show();
})();
