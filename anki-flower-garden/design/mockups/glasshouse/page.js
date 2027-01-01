/* Glasshouse mockup — page layout. All art comes from gh-art.js, gh-life.js and gh-strip.js, and the
 * deck-screen strip is run by the add-on's own garden.js, loaded after this file. This file only arranges
 * the page and wires the controls; its words are in page-copy.js. */
(function () {
  'use strict';
  const GH = window.GH, D = window.GHDIRS, A = D.a, LIFE = D.life || { panels: { extras: [] }, motion: [] }, ST = GH.strip;
  GHStage.palette = new Set(Object.keys(GH.C).map(function (k) { return PX.u32(GH.C[k]); }));
  const T = window.GHTEXT || {};

  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  const page = document.getElementById('page'), nav = document.getElementById('nav');

  function section(id, navLabel, title, note, wide) {
    const s = el('section'); s.id = id;
    const w = el('div', 'wrap' + (wide ? ' wide' : '')); s.appendChild(w);
    w.appendChild(el('h2', '', title));
    if (note) w.appendChild(el('p', 'note', note));
    page.appendChild(s);
    const a = el('a', '', navLabel); a.href = '#' + id; nav.appendChild(a);
    return w;
  }
  /** One panel as a figure. opts: scale, maxScale, bare, label, caption, ticks */
  function figure(host, p, opts) {
    opts = opts || {};
    const fig = el('figure', opts.cls || ''), stage = el('div', 'stage' + (opts.bare ? ' bare' : ''));
    fig.appendChild(stage); host.appendChild(fig);
    const item = GHStage.mount(stage, { w: p.w, h: p.h, scale: opts.scale, maxScale: opts.maxScale || p.scale || 4, draw: p.draw, label: opts.label || p.label || p.caption });
    const label = opts.label !== undefined ? opts.label : p.label, cap = opts.caption !== undefined ? opts.caption : p.caption;
    if (label || cap) fig.appendChild(el('figcaption', '', (label ? '<b>' + label + '</b>' : '') + (opts.ticks ? '<span class="ticks">' + opts.ticks + '</span>' : '') + (cap || '')));
    return item;
  }
  /** A row of toggle buttons. choices: [[label, value]], onPick(value) */
  function toggles(host, name, choices, start, onPick) {
    const box = el('div');
    if (name) box.appendChild(el('label', '', name));
    const btns = choices.map(function (c, i) {
      const b = el('button', '', c[0]); b.type = 'button'; b.setAttribute('aria-pressed', String(i === start));
      b.addEventListener('click', function () { btns.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); }); onPick(c[1], i); });
      box.appendChild(b); return b;
    });
    host.appendChild(box);
    return { set: function (i) { btns.forEach(function (x, k) { x.setAttribute('aria-pressed', String(k === i)); }); } };
  }
  const extra = function (label) { return (A.panels.extras || []).filter(function (p) { return p.label === label; })[0]; };

  /* ---------------- header ---------------- */
  document.getElementById('title').textContent = T.title || 'The glasshouse';
  document.getElementById('lede').innerHTML = T.lede || '';

  const TIMES = [['Now', null], ['6:00', 6], ['12:00', 12], ['18:00', 18], ['20:00', 20], ['23:00', 23]];
  const clock = function () { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
  const onPlay = []; // told when Pause or Play is pressed

  /* ---------------- 1. the garden ---------------- */
  (function () {
    const w = section('garden', 'The garden', 'The garden window', T.garden, true);
    const P = A.panels, captions = T.weeks || {};
    let hour = null, rain = false, now = { week: 9, watered: 0.5 }, play = null, spot = null; // spot: the plant that is answering the pointer
    /** Another week or another level. The way up is played, as when the garden window opens; the way down, or with the page paused, is a cut. */
    const go = function (to) {
      const up = GHStage.playing && window.Garden && to.week >= now.week && to.watered >= now.watered;
      play = up ? window.Garden._.sequence(now, to, GHStage.tick, GH) : null; now = to; art.redraw();
    };
    const controls = el('div', 'controls'); w.appendChild(controls);
    toggles(controls, 'Semester', [['Week 1', 1], ['Week 4', 4], ['Week 8', 8], ['Week 9', 9], ['Week 12', 12], ['Week 16', 16]], 3, function (v) { go({ week: v, watered: now.watered }); cap.textContent = captions[v] || ''; });
    toggles(controls, 'Time', TIMES, 0, function (v) { hour = v; art.redraw(); });
    // it rains only until half of the day is done, so one switches the other off
    const level = function (v) { if (v >= 0.5) { rain = false; weather.set(0); } go({ week: now.week, watered: v }); };
    const day = toggles(controls, 'Today', [['Nothing reviewed', 0], ['Half done', 0.5], ['All done', 1]], 1, level);
    const weather = toggles(controls, 'Weather', [['Clear', false], ['Rain', true]], 0, function (v) { rain = v; art.redraw(); if (v && now.watered >= 0.5) { day.set(0); level(0); } });
    const fig = el('figure'), stage = el('div', 'stage'); fig.appendChild(stage); w.appendChild(fig);
    const art = GHStage.mount(stage, { w: P.hero.w, h: P.hero.h, maxScale: 4, label: 'The glasshouse garden, animated',
      draw: function (g, f, it) {
        if (play && f >= play.until) play = null;
        const p = it.pointer, plant = p ? GH.sceneHit(now.week, p.x, p.y) : -1;
        if (plant < 0 || play && f < play.end) spot = plant < 0 ? null : { plant: plant };
        else if (!spot || spot.plant !== plant) spot = { plant: plant, x: p.x, y: p.y, since: f };
        GH.scene(g, f, { week: now.week, hour: hour === null ? clock() : hour, watered: now.watered, rain: rain, life: true,
          event: play && play.event, grow: play && play.grow, pointer: spot && spot.since !== undefined ? spot : null });
      } });
    const cap = el('figcaption', '', captions[9] || P.hero.caption || ''); fig.appendChild(cap);
  })();

  /* ---------------- 2. the deck screen ----------------
   * The strip here is the add-on's own: a canvas that garden.js mounts, given states as Python would give them. */
  (function () {
    if (!ST) return;
    const w = section('deck', 'Deck screen', 'On the deck screen', T.deck);
    const st = { v: 1, day: 'mockup', week: 9, watered: 0, rain: false, event: null, seen: null, animate: GHStage.playing, hour: null };
    const push = function () { if (window.Garden) window.Garden.setState(Object.assign({}, st)); else window.GARDEN_STATE = Object.assign({}, st); };
    window.pycmd = function (m) { // Python's side of the conversation
      if (m === 'garden:open') location.hash = '#garden';
      if (m.indexOf('garden:beat:') === 0) st.event = JSON.parse(m.slice(12));
    };
    const decks = [['French', 10, 2, 42], ['German', 0, 0, 12], ['Italian', 20, 0, 0], ['Japanese', 8, 1, 27], ['Portuguese', 5, 0, 31], ['Spanish', 0, 3, 55]];
    const controls = el('div', 'controls'); w.appendChild(controls);
    const anki = el('div', 'anki');
    anki.appendChild(el('div', 'anki-title', '<i></i><i></i><i></i><span>User 1 - Anki</span>'));
    anki.appendChild(el('div', 'anki-bar', '<span class="on">Decks</span><span>Add</span><span>Browse</span><span>Stats</span><span>Sync</span>'));
    const body = el('div', 'anki-body');
    body.appendChild(el('div', 'anki-strip', '<canvas data-garden="strip"></canvas>'));
    const table = el('div', 'anki-table'); body.appendChild(table);
    const studied = el('div', 'anki-studied'); body.appendChild(studied);
    anki.appendChild(body);
    anki.appendChild(el('div', 'anki-foot', '<span>Get Shared</span><span>Create Deck</span><span>Import File</span>'));
    const scroller = el('div', 'scroller'); scroller.appendChild(anki); w.appendChild(scroller);
    const cap = el('p', 'note'); cap.style.marginTop = '14px'; w.appendChild(cap);

    const num = function (n, cls) { return '<span class="' + (n ? cls : 'zero') + '">' + n + '</span>'; };
    function show() {
      const left = 1 - st.watered;
      table.innerHTML = '<div class="anki-row head"><span>Deck</span><span>New</span><span>Learn</span><span>Due</span></div>' + decks.map(function (d) {
        return '<div class="anki-row' + (d[0] === 'French' ? ' cur' : '') + '"><span>' + d[0] + '</span>' + num(Math.round(d[1] * left), 'new') + num(Math.round(d[2] * left), 'learn') + num(Math.round(d[3] * left), 'due') + '</div>';
      }).join('');
      const done = Math.round(211 * (1 - left));
      studied.textContent = 'Studied ' + done + ' cards in ' + Math.round(done / 9) + ' minutes today';
      cap.textContent = (T.day || {})[st.rain ? 'rain' : left === 0 ? 'done' : left === 1 ? 'none' : 'part'] || '';
      push();
    }
    /** Today's level. It rains only until half of it is done; less than before means another day, with no beat to remember. */
    function water(v) {
      if (v < st.watered) st.event = null;
      st.watered = v;
      if (v >= 0.5 && st.rain) { st.rain = false; weather.set(0); }
      day.set(v >= 1 ? 2 : v === 0.5 ? 1 : v === 0 ? 0 : -1);
      show();
    }

    toggles(controls, 'Theme', [['Light', 'light'], ['Night', 'dark']], 0, function (v) { anki.classList.toggle('night', v === 'dark'); });
    toggles(controls, 'Window', [['560', 560], ['900', 900], ['1120', 1120]], 1, function (v) { anki.style.width = v + 'px'; });
    toggles(controls, 'Semester', [['Week 1', 1], ['Week 4', 4], ['Week 9', 9], ['Week 12', 12], ['Week 16', 16]], 2, function (v) { st.week = v; show(); });
    toggles(controls, 'Time', TIMES, 0, function (v) { st.hour = v; show(); });
    const day = toggles(controls, 'Today', [['Nothing reviewed', 0], ['Half done', 0.5], ['All done', 1]], 0, water);
    const weather = toggles(controls, 'Weather', [['Clear', false], ['Rain', true]], 0, function (v) { st.rain = v; if (v && st.watered >= 0.5) water(0); else show(); });
    const beat = el('div'); controls.appendChild(beat);
    const back = el('button', '', 'Come back from a review'); back.type = 'button'; beat.appendChild(back);
    back.addEventListener('click', function () { water(st.watered >= 1 ? 0 : Math.min(1, Math.round((st.watered + 0.25) * 100) / 100)); });
    onPlay.push(function () { st.animate = GHStage.playing; push(); });
    anki.style.width = '900px';
    show();

    const shots = T.shots || [];
    if (shots.length) {
      w.appendChild(el('h3', '', 'In Anki')).style.marginTop = '44px';
      const row = el('div', 'shots'); w.appendChild(row);
      shots.forEach(function (s) { const f = el('figure', 'shot', '<img src="' + s[0] + '" alt="' + s[1] + '" loading="lazy"><figcaption>' + s[2] + '</figcaption>'); row.appendChild(f); });
    }
  })();

  /* ---------------- 3. containers ---------------- */
  (function () {
    const w = section('containers', 'Containers', 'Not only pots on a bench', T.containers);
    const sheet = extra('Containers');
    if (sheet) figure(w, sheet, { maxScale: 3, label: '' });
    const grid = el('div', 'grid two'); grid.style.marginTop = '34px'; w.appendChild(grid);
    ['Fuchsia', 'Morning glory, trailing', 'Sweet pea', 'Lemon', 'Viola trough', 'Viola'].forEach(function (name) { const p = extra(name); if (p) figure(grid, p, { maxScale: 2 }); });
  })();

  /* ---------------- 4. small motions ---------------- */
  (function () {
    const w = section('motions', 'Small motions', 'The small motions', T.motions);
    const all = LIFE.panels.extras || [], cast = all.filter(function (p) { return p.key === 'sprites'; })[0];
    const grid = el('div', 'grid cards'); w.appendChild(grid);
    all.forEach(function (p) {
      if (p.key === 'sprites' || p.key === 'director') return;
      figure(grid, p, { cls: 'card', maxScale: 3 });
    });
    if (cast) { const h = el('h3', '', 'Every creature frame'); h.style.marginTop = '44px'; w.appendChild(h); figure(w, cast, { maxScale: 5, label: '', caption: T.cast || cast.caption }); }
    const idle = el('h3', '', 'Each plant moves its own way'); idle.style.marginTop = '44px'; w.appendChild(idle);
    const g2 = el('div', 'grid two'); w.appendChild(g2);
    if (A.panels.species) figure(g2, A.panels.species, { maxScale: 2, label: 'Idle', caption: T.idle });
    if (A.panels.growth) figure(g2, A.panels.growth, { maxScale: 2, label: 'One flower, every stage', caption: T.growth });
  })();

  /* ---------------- 5. watering ---------------- */
  (function () {
    const w = section('watering', 'Watering', 'The daily watering', T.watering, true);
    const P = A.panels;
    figure(w, P.watering, { maxScale: 4, label: 'One day, about 21 seconds' });
    const grid = el('div', 'grid two'); grid.style.marginTop = '34px'; w.appendChild(grid);
    const gm = extra('The growth moment'), rd = extra('A rough day');
    if (gm) figure(grid, gm, { maxScale: 4 });
    if (rd) figure(grid, rd, { maxScale: 3 });
    if (P.states) { const h = el('h3', '', 'Condition'); h.style.marginTop = '44px'; w.appendChild(h); figure(w, P.states, { maxScale: 4, label: '', caption: T.states }); }
  })();

  /* ---------------- 6. spec ---------------- */
  (function () {
    const w = section('spec', 'Spec', 'Palette, rules and frame tables', T.spec);
    const spec = el('div', 'spec'); w.appendChild(spec);
    const c1 = el('div'), c2 = el('div'); spec.appendChild(c1); spec.appendChild(c2);
    c1.appendChild(el('h3', '', A.palette.length + ' colours'));
    const pal = el('div', 'px-palette'); c1.appendChild(pal);
    A.palette.forEach(function (p) { pal.appendChild(el('div', 'px-swatch', '<i style="background:' + p.hex + '"></i><span><b>' + p.name + '</b><em>' + p.hex + ' · ' + p.role + '</em></span>')); });
    c2.appendChild(el('h3', '', 'Drawing rules'));
    const ul = el('ul', 'rules'); (A.rules || []).forEach(function (r) { ul.appendChild(el('li', '', r)); }); c2.appendChild(ul);
    const norm = function (m) { return Array.isArray(m) ? m : [m.name, m.frames, m.note]; };
    const table = function (title, list) {
      if (!list || !list.length) return;
      const box = el('details', 'frames'); box.appendChild(el('summary', '', title + ' <span>' + list.length + ' rows</span>')); w.appendChild(box);
      const sc = el('div', 'scroller'), t = el('table', 'motion');
      t.innerHTML = '<thead><tr><th>Motion</th><th>Frames × ticks</th><th>How</th></tr></thead><tbody>' + list.map(norm).map(function (m) { return '<tr><td>' + m[0] + '</td><td>' + m[1] + '</td><td>' + m[2] + '</td></tr>'; }).join('') + '</tbody>';
      sc.appendChild(t); box.appendChild(sc);
    };
    table('Frame table: plants, can and light (12 ticks a second)', A.motion);
    table('Frame table: creatures, light and water', LIFE.motion);
    table('Frame table: the deck-screen strip', (D.strip || {}).motion);
  })();

  document.getElementById('foot').innerHTML = T.foot || '';

  /* ---------------- controls ---------------- */
  const play = document.getElementById('ctl-play'), step = document.getElementById('ctl-step'), gray = document.getElementById('ctl-gray');
  const label = function () { play.textContent = GHStage.playing ? 'Pause' : 'Play'; onPlay.forEach(function (fn) { fn(); }); };
  play.addEventListener('click', function () { GHStage.playing = !GHStage.playing; label(); });
  step.addEventListener('click', function () { GHStage.step(); label(); });
  gray.addEventListener('click', function () { gray.setAttribute('aria-pressed', String(document.documentElement.classList.toggle('gray'))); });
  label();
  document.documentElement.setAttribute('data-ready', '1');
})();
