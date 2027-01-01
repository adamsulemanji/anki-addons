/* Glasshouse mockup — the page's stage.
 *
 * Mounts PX.Surface drawings on <canvas> elements and runs them all from one 12 fps
 * integer tick clock. This is page plumbing only: every pixel of art comes from a
 * draw(g, f, item) function in gh-art.js, gh-strip.js or gh-life.js.
 *
 *   GHStage.mount(host, {
 *     w, h,            art size in pixels; or width(hostCssWidth, scale) -> w for a strip that fills
 *     scale,           fixed integer scale; omit to fit the host (largest integer up to maxScale)
 *     maxScale,        default 6
 *     draw(g, f, item) paints tick f. item.pointer is {x, y, since} in art pixels while hovered
 *     label            accessible name
 *   }) -> item         item.restart() makes this item's own tick count from zero again
 *
 * URL: ?f=24 freezes every canvas on tick 24 (screenshots). ?debug=1 prints colour counts.
 */
(function () {
  'use strict';
  const Q = new URLSearchParams(location.search);
  const frozen = Q.has('f') ? parseInt(Q.get('f'), 10) : null;
  const debug = Q.has('debug');
  const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const FPS = 12;
  const live = [];
  let playing = frozen === null && !reduce, clock = 0, lastNow = null, stepped = 0;

  function size(it) {
    const o = it.opts, avail = Math.max(1, (it.host.parentElement || it.host).clientWidth); // the figure, not the shrink-wrapped stage
    let s = o.scale, w = o.w;
    if (o.width) { s = s || 2; w = Math.max(16, o.width(avail, s) | 0); }
    else if (!s) s = Math.max(1, Math.min(o.maxScale || 6, Math.floor(avail / o.w)));
    if (!it.g || it.g.w !== w) {
      it.g = new PX.Surface(w, o.h);
      it.canvas.width = w; it.canvas.height = o.h;
      it.last = null;
    }
    it.scale = s;
    it.canvas.style.width = w * s + 'px';
    it.canvas.style.height = o.h * s + 'px';
  }

  function paint(it, f) {
    const g = it.g;
    g.ox = 0; g.oy = 0; g._stack.length = 0; g.d.fill(0);
    try { it.opts.draw(g, f, it); } catch (e) {
      if (!it.failed) console.error('draw failed: ' + (it.opts.label || ''), e);
      it.failed = true;
      g.rect(0, 0, g.w, g.h, '#400'); g.text('ERR', 2, 2, '#f88');
    }
    it.ctx.putImageData(g.img, 0, 0);
    if (it.dbg) {
      const pal = GHStage.palette, seen = new Set(), offs = new Set();
      for (let i = 0; i < g.d.length; i++) { const v = g.d[i]; if (v && !seen.has(v)) { seen.add(v); if (pal && !pal.has(v)) offs.add(v); } }
      it.dbg.textContent = g.w + '×' + g.h + ' @' + it.scale + '× · ' + seen.size + ' colours · ' + offs.size + ' off-palette';
    }
  }

  function tick(now) {
    if (lastNow === null) lastNow = now;
    if (playing) clock += Math.min(0.1, (now - lastNow) / 1000);
    lastNow = now;
    const base = frozen !== null ? frozen + stepped : Math.floor(clock * FPS) + stepped;
    for (let i = 0; i < live.length; i++) {
      const it = live[i];
      if (!it.visible && it.last !== null) continue;
      const f = base - it.t0;
      if (f !== it.last || it.dirty) { it.last = f; it.dirty = false; it.now = base; paint(it, f); }
    }
    requestAnimationFrame(tick);
  }

  const io = 'IntersectionObserver' in window && frozen === null ? new IntersectionObserver(function (es) {
    es.forEach(function (en) { const it = live.filter(function (l) { return l.canvas === en.target; })[0]; if (it) it.visible = en.isIntersecting; });
  }, { rootMargin: '240px' }) : null;

  const GHStage = window.GHStage = {
    fps: FPS,
    palette: null, // Set of u32 colours, for ?debug=1
    get playing() { return playing; },
    set playing(v) { playing = !!v; },
    get tick() { return frozen !== null ? frozen + stepped : Math.floor(clock * FPS) + stepped; },
    step: function () { playing = false; stepped++; },
    mount: function (host, opts) {
      const canvas = document.createElement('canvas');
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', opts.label || 'pixel art');
      host.appendChild(canvas);
      const it = { host: host, canvas: canvas, ctx: canvas.getContext('2d'), opts: opts, g: null, last: null, visible: true, t0: 0, pointer: null, dirty: false };
      it.restart = function () { it.t0 = GHStage.tick; it.last = null; };
      it.redraw = function () { it.dirty = true; };
      if (debug) { it.dbg = document.createElement('div'); it.dbg.className = 'px-debug'; (host.parentElement || host).appendChild(it.dbg); }
      const at = function (ev) {
        const r = canvas.getBoundingClientRect();
        return { x: Math.floor((ev.clientX - r.left) / r.width * it.g.w), y: Math.floor((ev.clientY - r.top) / r.height * it.g.h) };
      };
      canvas.addEventListener('pointermove', function (ev) { const p = at(ev); it.pointer = { x: p.x, y: p.y, since: it.pointer ? it.pointer.since : GHStage.tick - it.t0 }; });
      canvas.addEventListener('pointerleave', function () { it.pointer = null; });
      size(it);
      live.push(it);
      if (io) io.observe(canvas);
      return it;
    },
    refit: function () { live.forEach(size); },
  };
  addEventListener('resize', GHStage.refit);
  requestAnimationFrame(tick);
})();
