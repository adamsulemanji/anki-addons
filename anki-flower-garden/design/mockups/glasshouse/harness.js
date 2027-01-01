/* Anki Flower Garden — drawing board harness (mockups only; load after web/px.js).
 *
 * Everything a direction draws goes through a Surface: a w×h pixel buffer written one
 * opaque pixel at a time, then shown at an integer scale with smoothing off. There is no
 * anti-aliasing, no alpha blending, no sub-pixel position and no rotation, by design —
 * a direction that looks good here is real pixel art, not scaled vector art.
 *
 * URL parameters (all optional):
 *   ?only=a                 show one direction
 *   ?f=24                   freeze the clock on frame 24 (deterministic screenshots)
 *   ?gray=1                 greyscale (state-legibility test)
 *   ?debug=1                per-panel colour count and off-palette count
 *   ?filmstrip=watering&frames=0-47&cols=8&scale=2   contact sheet of one panel
 *   ?panel=hero&scale=6     one panel alone, enlarged (with ?only=)
 */
(function () {
  'use strict';
  const PX = window.PX, Q = PX.query, u32 = PX.u32, hexOf = PX.hexOf, Surface = PX.Surface, DIRS = PX.dirs;

  /* ---------- board ---------- */
  function el(tag, cls, html) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html !== undefined) e.innerHTML = html;
    return e;
  }
  const semesterShows = [];
  const live = []; // {surface, canvas, ctx, draw, fps, lastF, visible, wrap, maxScale, palette, dbg}
  const frozen = Q.has('f') ? parseInt(Q.get('f'), 10) : null;
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let playing = frozen === null && !reduce;
  let clock = 0, lastNow = null, stepRequest = 0;

  function mount(panel, dir, host, opts) {
    opts = opts || {};
    const wrap = el('figure', 'px-panel' + (opts.cls ? ' ' + opts.cls : ''));
    const frame = el('div', 'px-frame');
    const canvas = document.createElement('canvas');
    canvas.width = panel.w; canvas.height = panel.h;
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', (opts.label || panel.caption || 'pixel art panel') + ' — direction ' + dir.name);
    frame.appendChild(canvas);
    wrap.appendChild(frame);
    if (opts.label || panel.caption) {
      const cap = el('figcaption', '', (opts.label ? '<b>' + opts.label + '</b>' : '') + (panel.caption ? '<span>' + panel.caption + '</span>' : ''));
      wrap.appendChild(cap);
    }
    host.appendChild(wrap);
    const item = {
      surface: new Surface(panel.w, panel.h), canvas: canvas, ctx: canvas.getContext('2d'), draw: panel.draw,
      fps: dir.fps || 12, lastF: null, visible: true, frame: frame, maxScale: opts.maxScale || panel.maxScale || 8,
      fixedScale: opts.scale || panel.scale || null, palette: dir.palette, wrap: wrap, fixedF: opts.fixedF,
    };
    if (Q.get('debug')) { item.dbg = el('div', 'px-debug'); wrap.appendChild(item.dbg); }
    live.push(item);
    return item;
  }
  function fit(item) {
    let s = item.fixedScale;
    if (!s) {
      const avail = item.wrap.parentElement.clientWidth || item.surface.w;
      s = Math.max(1, Math.min(item.maxScale, Math.floor(avail / item.surface.w)));
    }
    item.canvas.style.width = item.surface.w * s + 'px';
    item.canvas.style.height = item.surface.h * s + 'px';
    item.scaleNow = s;
  }
  function paint(item, f) {
    const g = item.surface;
    g.ox = 0; g.oy = 0; g._stack.length = 0; g.d.fill(0);
    try { item.draw(g, f); } catch (e) {
      console.error('panel draw failed', e);
      g.rect(0, 0, g.w, g.h, '#400'); g.text('ERR', 2, 2, '#f88');
    }
    item.ctx.putImageData(g.img, 0, 0);
    if (item.dbg) {
      const pal = new Set((item.palette || []).map(function (p) { return u32(p.hex); }));
      const seen = new Set(); let off = 0; const offs = new Set();
      for (let i = 0; i < g.d.length; i++) { const v = g.d[i]; if (v && !seen.has(v)) { seen.add(v); if (!pal.has(v)) { off++; offs.add(hexOf(v)); } } }
      item.dbg.textContent = g.w + '×' + g.h + ' @' + item.scaleNow + '× · ' + seen.size + ' colours · ' + off + ' off-palette' + (off ? ' (' + Array.from(offs).slice(0, 8).join(' ') + ')' : '');
    }
  }
  function tick(now) {
    if (lastNow === null) lastNow = now;
    if (playing) clock += Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;
    for (let i = 0; i < live.length; i++) {
      const it = live[i];
      if (!it.visible) continue;
      let f = it.fixedF !== undefined ? it.fixedF : frozen !== null ? frozen + stepRequest : Math.floor(clock * it.fps) + stepRequest;
      if (f !== it.lastF) { it.lastF = f; paint(it, f); }
    }
    requestAnimationFrame(tick);
  }

  function swatches(dir) {
    const box = el('div', 'px-palette');
    (dir.palette || []).forEach(function (p) {
      const s = el('div', 'px-swatch');
      s.innerHTML = '<i style="background:' + p.hex + '"></i><span><b>' + p.name + '</b><em>' + p.hex + (p.role ? ' · ' + p.role : '') + '</em></span>';
      box.appendChild(s);
    });
    return box;
  }
  function ankiMock(dir, host) {
    const sill = dir.panels.sill;
    const win = el('div', 'anki ' + (sill.theme === 'dark' ? 'anki-dark' : 'anki-light'));
    win.appendChild(el('div', 'anki-title', '<i></i><i></i><i></i><span>Anki — User 1</span>'));
    win.appendChild(el('div', 'anki-bar', '<b>Decks</b><span>Add</span><span>Browse</span><span>Stats</span><span>Sync</span>'));
    const slot = el('div', 'anki-sill');
    win.appendChild(slot);
    const rows = [['French', 42, 10], ['German', 31, 5], ['Italian', 55, 0], ['Japanese', 0, 20], ['Spanish', 12, 0]];
    const table = el('div', 'anki-decks', '<div class="anki-head"><span>Deck</span><span>Due</span><span>New</span></div>' +
      rows.map(function (r) { return '<div class="anki-row"><span>' + r[0] + '</span><span class="due">' + r[1] + '</span><span class="new">' + r[2] + '</span></div>'; }).join(''));
    win.appendChild(table);
    host.appendChild(win);
    const item = mount(sill, dir, slot, { cls: 'px-bare', scale: sill.scale || 2 });
    win.style.width = sill.w * (sill.scale || 2) + 'px';
    return item;
  }

  function buildDirection(dir, root, index) {
    const sec = el('section', 'dir');
    sec.id = 'dir-' + dir.id;
    const ch = dir.chrome || {};
    ['bg', 'ink', 'muted', 'line', 'accent', 'card'].forEach(function (k) { if (ch[k]) sec.style.setProperty('--' + k, ch[k]); });
    const head = el('header', 'dir-head');
    head.appendChild(el('p', 'eyebrow', 'Direction ' + String.fromCharCode(65 + index)));
    head.appendChild(el('h2', '', dir.name));
    head.appendChild(el('p', 'oneliner', dir.oneLiner || ''));
    if (dir.pitch) head.appendChild(el('p', 'pitch', dir.pitch));
    if (dir.facts) {
      const facts = el('dl', 'facts');
      dir.facts.forEach(function (f) { facts.appendChild(el('div', '', '<dt>' + f[0] + '</dt><dd>' + f[1] + '</dd>')); });
      head.appendChild(facts);
    }
    sec.appendChild(head);
    const P = dir.panels;

    const block = function (title, note) {
      const b = el('div', 'block');
      b.appendChild(el('h3', '', title + (note ? ' <span>' + note + '</span>' : '')));
      sec.appendChild(b);
      return b;
    };
    if (P.hero) mount(P.hero, dir, block('The garden', 'mid-semester, an ordinary good day'), { cls: 'px-hero' });
    if (P.watering) mount(P.watering, dir, block('The daily watering', 'what finishing today’s reviews looks like — loops'), { cls: 'px-hero' });
    if (P.semester) {
      const b = block('One semester', 'the same garden, sixteen weeks of showing up');
      const tabs = el('div', 'tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'Point in the semester');
      const stack = el('div', 'stack'); b.appendChild(tabs); b.appendChild(stack);
      const items = [], btns = [];
      let current = 0, userChose = false;
      const show = function (i) {
        current = i;
        items.forEach(function (it, k) { it.wrap.style.display = k === i ? '' : 'none'; it.visible = k === i; if (k === i) { fit(it); it.lastF = null; } });
        btns.forEach(function (bt, k) { bt.setAttribute('aria-pressed', String(k === i)); });
      };
      P.semester.forEach(function (p, i) {
        const bt = el('button', '', p.label); bt.type = 'button';
        bt.addEventListener('click', function () { userChose = true; show(i); });
        tabs.appendChild(bt); btns.push(bt);
        const it = mount(p, dir, stack, { cls: 'px-hero', noObserve: true }); it.sem = true; items.push(it);
      });
      semesterShows.push(function () { show(P.semester.length > 1 ? 1 : 0); });
      setInterval(function () { if (playing && !userChose && frozen === null) show((current + 1) % items.length); }, 3600);
    }
    if (P.growth) mount(P.growth, dir, block('One flower, every stage', P.growth.note || 'peony, from the day it is planted'), { cls: 'px-hero' });
    if (P.species) mount(P.species, dir, block('Species', 'told apart by silhouette first, colour second'), { cls: 'px-hero' });
    if (P.states) mount(P.states, dir, block('Condition', 'how the garden shows a good week, a tired week, and neglect — by pose before colour'), { cls: 'px-hero' });
    if (P.sill) ankiMock(dir, block('On the deck screen', 'the strip you see every time Anki opens, at true size'));
    if (P.extras) {
      const b = block('Also', '');
      const row = el('div', 'row row-2'); b.appendChild(row);
      P.extras.forEach(function (p) { const c = el('div', 'cell'); row.appendChild(c); mount(p, dir, c, { label: p.label }); });
    }
    const spec = block('The rules', 'what an artist or agent needs to draw the rest of the set');
    const cols = el('div', 'spec'); spec.appendChild(cols);
    const c1 = el('div', 'spec-col'); c1.appendChild(el('h4', '', 'Palette · ' + (dir.palette || []).length + ' colours')); c1.appendChild(swatches(dir)); cols.appendChild(c1);
    const c2 = el('div', 'spec-col'); c2.appendChild(el('h4', '', 'Drawing rules'));
    const ul = el('ul', 'rules'); (dir.rules || []).forEach(function (r) { ul.appendChild(el('li', '', r)); }); c2.appendChild(ul);
    if (dir.framing) { c2.appendChild(el('h4', '', 'Sill and garden')); c2.appendChild(el('p', 'framing', dir.framing)); }
    cols.appendChild(c2);
    const c3 = el('div', 'spec-col'); c3.appendChild(el('h4', '', 'Motion, in frames · ' + (dir.fps || 12) + ' fps clock'));
    const tb = el('table', 'motion');
    tb.innerHTML = '<thead><tr><th>Action</th><th>Frames</th><th>How it moves</th></tr></thead><tbody>' +
      (dir.motion || []).map(function (m) { return '<tr><td>' + m.name + '</td><td>' + m.frames + '</td><td>' + m.note + '</td></tr>'; }).join('') + '</tbody>';
    c3.appendChild(tb); cols.appendChild(c3);
    root.appendChild(sec);
  }

  function buildFilmstrip(dir, root) {
    const key = Q.get('filmstrip');
    let panel = dir.panels[key];
    if (!panel && /^semester\d$/.test(key)) panel = dir.panels.semester[+key.slice(-1)];
    if (!panel && /^extras\d+$/.test(key)) panel = dir.panels.extras[+key.slice(6)];
    if (!panel) { root.appendChild(el('p', '', 'No panel "' + key + '"')); return; }
    const m = (Q.get('frames') || '0-23').split('-').map(Number);
    const stepBy = parseInt(Q.get('step') || '1', 10);
    const cols = parseInt(Q.get('cols') || '6', 10), scale = parseInt(Q.get('scale') || '2', 10);
    const grid = el('div', 'film'); grid.style.gridTemplateColumns = 'repeat(' + cols + ', max-content)';
    root.appendChild(grid);
    for (let f = m[0]; f <= m[1]; f += stepBy) {
      const cell = el('div', 'film-cell'); grid.appendChild(cell);
      mount(panel, dir, cell, { label: 'f' + f, scale: scale, fixedF: f, cls: 'px-bare' });
    }
  }

  function start() {
    const root = document.getElementById('board');
    if (!root) return; // a page without a dev board (the mockup page, Anki) uses PX for drawing only
    const only = Q.get('only');
    const dirs = DIRS.filter(function (d) { return !only || d.id === only; });
    if (Q.get('gray')) document.documentElement.classList.add('gray');
    if (Q.get('filmstrip') && dirs.length) {
      document.body.classList.add('bare');
      buildFilmstrip(dirs[0], root);
    } else if (Q.get('panel') && dirs.length) {
      document.body.classList.add('bare');
      const key = Q.get('panel');
      let panel = dirs[0].panels[key];
      if (!panel && /^semester\d$/.test(key)) panel = dirs[0].panels.semester[+key.slice(-1)];
      if (!panel && /^extras\d+$/.test(key)) panel = dirs[0].panels.extras[+key.slice(6)];
      if (panel) mount(panel, dirs[0], root, { scale: parseInt(Q.get('scale') || '4', 10), cls: 'px-bare' });
    } else {
      const nav = document.getElementById('dir-nav');
      dirs.forEach(function (d, i) {
        const idx = DIRS.indexOf(d);
        buildDirection(d, root, idx);
        if (nav) nav.appendChild(el('a', '', '<b>' + String.fromCharCode(65 + idx) + '</b> ' + d.name)).setAttribute('href', '#dir-' + d.id);
      });
      const cmp = document.getElementById('compare');
      if (cmp && dirs.length > 1) {
        const keys = []; dirs.forEach(function (d) { (d.facts || []).forEach(function (f) { if (keys.indexOf(f[0]) < 0) keys.push(f[0]); }); });
        cmp.innerHTML = '<thead><tr><th></th>' + dirs.map(function (d) { return '<th>' + String.fromCharCode(65 + DIRS.indexOf(d)) + ' · ' + d.name + '</th>'; }).join('') + '</tr></thead><tbody>' +
          keys.map(function (k) { return '<tr><th>' + k + '</th>' + dirs.map(function (d) { const f = (d.facts || []).filter(function (x) { return x[0] === k; })[0]; return '<td>' + (f ? f[1] : '—') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody>';
      }
    }
    semesterShows.forEach(function (fn) { fn(); });
    live.forEach(fit);
    addEventListener('resize', function () { live.forEach(fit); });
    if ('IntersectionObserver' in window && frozen === null) {
      const io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { const it = live.filter(function (l) { return l.canvas === en.target; })[0]; if (it) it.visible = en.isIntersecting; });
      }, { rootMargin: '200px' });
      live.forEach(function (it) { if (!it.sem) io.observe(it.canvas); });
    }
    const play = document.getElementById('ctl-play'), step = document.getElementById('ctl-step'), gray = document.getElementById('ctl-gray');
    const label = function () { if (play) { play.textContent = playing ? 'Pause' : 'Play'; play.setAttribute('aria-pressed', String(!playing)); } };
    if (play) play.addEventListener('click', function () { playing = !playing; label(); });
    if (step) step.addEventListener('click', function () { playing = false; stepRequest++; label(); });
    if (gray) gray.addEventListener('click', function () { const on = document.documentElement.classList.toggle('gray'); gray.setAttribute('aria-pressed', String(on)); });
    label();
    requestAnimationFrame(tick);
    document.documentElement.setAttribute('data-ready', '1');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
