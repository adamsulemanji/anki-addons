/* Anki Flower Garden: the shots. Each one is a pure function of the frame number: it gives the add-on's own drawing
 * function (GH.strip.draw) a tick and the same options the page runtime gives them, so every frame is the
 * real art and the same frame every time. Nothing here draws a plant.
 *
 * A shot: { w, h    the picture in art pixels (one CSS pixel each)
 *           frames  how many, at 12 a second
 *           clear   true when the picture has no ground of its own (the strip alone): the GIF keeps it see-through
 *           ground  the colour behind it where see-through will not do (video)
 *           build(root) -> draw(i)  puts the picture together once and returns the function that shows frame i }
 *
 * The timings a person may want to change are the constants at the top of each shot.
 */
(function () {
  'use strict';
  const GH = window.GH, PX = window.PX, FPS = 12;
  const SW = GH.strip.w, SH = GH.strip.h;
  const sec = function (s) { return Math.round(s * FPS); };

  /* ---------- the picture ---------- */
  function picture(root, w, h, x, y, scale, paint) {
    const c = document.createElement('canvas'), g = new PX.Surface(w, h), ctx = c.getContext('2d');
    c.width = w; c.height = h;
    c.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + w * scale + 'px;height:' + h * scale + 'px';
    root.appendChild(c);
    return { el: c, show: function (f, o) {
      g.ox = g.oy = 0; g._stack.length = 0; g.d.fill(0);
      paint(g, f, o);
      ctx.putImageData(g.img, 0, 0);
    } };
  }
  /** The deck screen's picture, 264 x 88. Options as garden.js builds them for GH.strip.draw. */
  const strip = function (root, x, y, scale) { return picture(root, SW, SH, x || 0, y || 0, scale || 1, function (g, f, o) { GH.strip.draw(g, f, Object.assign({ life: true, theme: 'light', hover: null, left: null }, o)); }); };

  /** Which stretch of a timeline frame i falls in: parts = [[name, frames], ...] -> { name, t: frames into it, start }. */
  function part(parts, i) {
    let start = 0;
    for (let k = 0; k < parts.length; k++) {
      if (i < start + parts[k][1] || k === parts.length - 1) return { name: parts[k][0], t: i - start, start: start, n: k };
      start += parts[k][1];
    }
  }
  const total = function (parts) { return parts.reduce(function (n, p) { return n + p[1]; }, 0); };

  /* ---------- Anki's deck screen, with made-up decks ---------- */
  const DECKS = [['Languages', 0], ['French', 1], ['Italian', 1], ['Japanese', 1], ['Spanish', 1]];
  /** A deck screen w x h art pixels with the strip on it. Returns { strip, counts(rows), night(flag) }; rows = [[new, learn, due], ...]. */
  function deckScreen(root, w, h, o) {
    o = o || {};
    const a = document.createElement('div'); a.className = 'anki' + (o.night ? ' night' : '');
    a.style.width = w * 2 + 'px'; a.style.height = h * 2 + 'px';
    a.innerHTML = '<div class="bar"><span>Decks</span><span>Add</span><span>Browse</span><span>Stats</span><span>Sync</span></div><div class="slot"></div><div class="table"></div>' +
      (o.foot === false ? '' : '<div class="foot"><span>Get Shared</span><span>Create Deck</span><span>Import File</span></div>');
    root.appendChild(a);
    const table = a.querySelector('.table'), top = (29 + 6) / 2; // the slot's place, in art pixels
    const num = function (v, cls) { return '<span class="' + (v ? cls : 'zero') + '">' + v + '</span>'; };
    function counts(rows) {
      const sum = [0, 1, 2].map(function (k) { return rows.reduce(function (n, r) { return n + r[k]; }, 0); });
      table.innerHTML = '<div class="row head"><span>Deck</span><span>New</span><span>Learn</span><span>Due</span><span></span></div>' + DECKS.slice(0, rows.length + 1).map(function (d, i) {
        const r = d[1] ? rows[i - 1] : sum;
        return '<div class="row' + (d[1] ? ' sub' : ' cur') + '"><span>' + (d[1] ? '' : '\u2013\u2002') + d[0] + '</span>' + num(r[0], 'new') + num(r[1], 'learn') + num(r[2], 'due') + '<span></span></div>';
      }).join('');
    }
    counts(o.rows || DECKS.slice(1).map(function () { return [0, 0, 0]; }));
    return { el: a, strip: strip(root, Math.round((w - SW) / 2), top, 1), top: top, left: Math.round((w - SW) / 2), counts: counts, night: function (on) { a.classList.toggle('night', !!on); } };
  }
  const NONE = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];

  const shots = {};

  /* ================= 1. The semester: day one to full bloom ================= */
  (function () {
    const LENGTH = 15.0;
    /* When each garden week is reached, in seconds: WEEK_AT[k] is the moment week k is on screen. Between two entries the
     * garden grows evenly. These follow the music: a week on every beat (0.625 s), week 16 at 10.0 s, and the final chord
     * at 12.5 s. Change them here for another track. */
    const BEAT = 0.625;
    const WEEK_AT = Array.from({ length: 17 }, function (_, k) { return BEAT * k; });
    const GOLD_AT = 12.5;  // the glass turns gold, as when the day's reviews are done: the final chord. null: it stays day
    const HOUR = 11;       // the light: a clear morning
    const START = 300;     // the tick the clip starts on: picks which small visitors happen to come by
    function weekAt(s) {
      if (s <= WEEK_AT[0]) return 0;
      for (let k = 1; k < WEEK_AT.length; k++) if (s < WEEK_AT[k]) return k - 1 + (s - WEEK_AT[k - 1]) / (WEEK_AT[k] - WEEK_AT[k - 1]);
      return 16;
    }
    /** open: frames of the finished, gold house shown first (a GIF's first frame is what a page shows before it plays). */
    function semester(place, open) {
      open = open || 0;
      return function (root) {
        const p = place(root), gold = GOLD_AT === null ? Infinity : sec(GOLD_AT);
        return function (n) {
          const i = n < open ? sec(LENGTH) - open + n : n - open;
          const f = START + i, week = Math.round(weekAt(i / FPS) * 100) / 100;
          const o = { week: week, hour: HOUR };
          if (i >= gold) o.light = GH.turnToGold(GH.lightFor(HOUR, false), i - gold);
          if (p.counts) p.counts(i >= gold); // gold means the day's reviews are done, so the counts say so too
          if (p.strip) p.strip.show(f, Object.assign({ watered: i >= gold + 3 ? 1 : 0.999, theme: p.night ? 'dark' : 'light' }, o, { light: undefined }));
        };
      };
    }
    shots['semester-strip'] = { title: 'The semester from outside: the glasshouse on the deck screen fills up', w: SW, h: SH, frames: sec(LENGTH), clear: true, ground: '#f5f5f5',
      build: semester(function (root) { return { strip: strip(root) }; }) };
    // the deck screen over the semester: what a student sees each time Anki opens
    const OPEN = sec(1.5);
    /* The banner: the name over the glasshouse from outside, on a lawn, over the semester. The letters are Pixelify Sans Bold
     * (SIL Open Font License) on the art's own pixel grid. */
    const NAME = [
      '....###.....................###...........###.......#########.....###.....................................................................#######...........................................###............................',
      '....###.....................###...........###.......#########.....###.....................................................................#######...........................................###............................',
      '..#######...................###...........###.......###########...###...................................................................###########.........................................###............................',
      '..###.###...................###.....................###.....###...###...................................................................###.....###.........................................###............................',
      '#####.#####...#########.....###.....###...###.......###.....###...###.....#######.....###...###...###.....#######.......#######.........###.....###.....#######.........#######.......#########.....#######.....#########..',
      '###.....###...#########.....###.....###...###.......###...........###.....#######.....###...###...###.....#######.......#######.........###.....###.....#######.........#######.......#########.....#######.....#########..',
      '###.....###...###########...###.#######...###.......#######.......###...###########...###...###...###...###########...###########.......###.###.###...###########.....###########...###########...###########...###########',
      '###.....###...###.....###...###.#####.....###.......#######.......###...###.....###...###...###...###...###.....###...###.....###.......###.###.......###.....###.....###.....###...###.....###...###.....###...###.....###',
      '###########...###.....###...#########.....###.......#######.......###...###.....###...###...###...###...#######.###...###.....###.......###.#######...###.....###.....###.....###...###.....###...#######.###...###.....###',
      '###########...###.....###...#####.........###.......###...........###...###.....###...###...###...###...#######.......###...............###...#####...###.....###.....###...........###.....###...#######.......###.....###',
      '###########...###.....###...#########.....###.......###...........###...###.....###...###...###...###...#######.###...###...............###...#####...###.....###.....###...........###.....###...#######.###...###.....###',
      '###.....###...###.....###...###.#####.....###.......###...........###...###.....###...###...###...###...###.....###...###...............###.....###...###.....###.....###...........###.....###...###.....###...###.....###',
      '###.....###...###.....###...###.#######...###.......###...........###...###########...###############...###########...###...............###########...#############...###...........###########...###########...###.....###',
      '###.....###...###.....###...###.....###...###.......###...........###.....#######.....#######.#####.......#######.....###.................#######.......#######.###...###.............#######.......#######.....###.....###',
      '###.....###...###.....###...###.....###...###.......###...........###.....#######.....#######.#####.......#######.....###.................#######.......#######.###...###.............#######.......#######.....###.....###',
    ];
    shots.banner = { title: 'The banner: the name, and the glasshouse outside from bare pots to full bloom', w: 320, h: 126, frames: OPEN + sec(LENGTH), ground: '#d1e9dc',
      build: semester(function (root) {
        const lawn = document.createElement('div'); lawn.style.cssText = 'position:absolute;left:0;right:0;top:116px;bottom:0;background:#86b46c'; root.appendChild(lawn);
        const c = document.createElement('canvas'), ctx = c.getContext('2d'); c.width = NAME[0].length; c.height = NAME.length;
        c.style.cssText = 'left:' + Math.round((320 - c.width) / 2) + 'px;top:10px'; ctx.fillStyle = '#1f434d'; root.appendChild(c);
        NAME.forEach(function (row, y) { for (let x = 0; x < row.length; x++) if (row[x] === '#') ctx.fillRect(x, y, 1, 1); });
        return { strip: strip(root, 28, 31) };
      }, OPEN) };
    // the picture a shared link shows: the banner's last frame, 2:1
    shots['preview-still'] = { still: true, title: 'Still: the name over the finished glasshouse, for link previews', w: 320, h: 160, frames: 1, ground: '#d1e9dc', build: function (root) {
      root.style.background = '#d1e9dc';
      const lawn = document.createElement('div'); lawn.style.cssText = 'position:absolute;left:0;right:0;top:139px;bottom:0;background:#86b46c'; root.appendChild(lawn);
      const c = document.createElement('canvas'), ctx = c.getContext('2d'); c.width = NAME[0].length; c.height = NAME.length;
      c.style.cssText = 'left:' + Math.round((320 - c.width) / 2) + 'px;top:16px'; ctx.fillStyle = '#1f434d'; root.appendChild(c);
      NAME.forEach(function (row, y) { for (let x = 0; x < row.length; x++) if (row[x] === '#') ctx.fillRect(x, y, 1, 1); });
      const st = strip(root, 28, 54);
      return function () { st.show(START, { week: 16, hour: HOUR, watered: 1 }); };
    } };
    shots['semester-decks-dark'] = { title: 'The semester on the deck screen, Anki\'s night theme', w: 480, h: 270, frames: sec(LENGTH),
      build: semester(function (root) { const d = deckScreen(root, 480, 270, { night: true }); return { night: true, strip: d.strip, counts: function (done) { d.counts(done ? NONE : [[0, 2, 14], [0, 0, 9], [0, 1, 11], [0, 0, 6]]); } }; }) };
    shots['semester-decks'] = { title: 'The semester on the deck screen: the glasshouse above the deck list fills up week by week', w: 480, h: 270, frames: sec(LENGTH),
      build: semester(function (root) { const d = deckScreen(root, 480, 270); return { strip: d.strip, counts: function (done) { d.counts(done ? NONE : [[0, 2, 14], [0, 0, 9], [0, 1, 11], [0, 0, 6]]); } }; }) };
    shots['semester-decks'].on = semester; // the same growth, for another framing
  })();

  /* ================= 2. Watering: the last reviews of the day ================= */
  (function () {
    const WEEK = 9, HOUR = 14, FROM = 0.6, START = 30;
    const GOLD_TICK = 44; // ticks into the strip's beat at which the glass is gold
    const PARTS = [['before', sec(1.0)], ['beat', GH.strip.EVENT], ['gold', sec(2.5)]];
    function opts(i) {
      const p = part(PARTS, i), since = START + PARTS[0][1];
      return { f: START + i, p: p, o: { week: WEEK, hour: HOUR, watered: p.name === 'before' ? FROM : 1, event: p.name === 'before' ? null : { from: FROM, to: 1, since: since } } };
    }
    shots.watering = { title: 'Watering: the can waters the last pots and the house turns gold', w: SW, h: SH, frames: total(PARTS), clear: true, ground: '#f5f5f5',
      build: function (root) { const s = strip(root); return function (i) { const q = opts(i); s.show(q.f, q.o); }; } };

    // the same moment on the deck screen: the counts reach nothing, then the can goes out
    const LEFT = [[0, 2, 9], [0, 0, 6], [0, 1, 4], [0, 0, 7]];
    const LEAD = sec(1.75), OUT = sec(7.5) - GOLD_TICK; // the counts stay this long; the can goes out on frame OUT, so the gold comes at 7.5 s
    shots['watering-decks'] = { title: 'Watering on the deck screen: the counts reach nothing, the can goes out, gold', w: 480, h: 270, frames: sec(9.67),
      build: function (root) {
        const d = deckScreen(root, 480, 270);
        return function (i) {
          d.counts(i < LEAD ? LEFT : NONE);
          d.strip.show(START + i, { week: WEEK, hour: HOUR, watered: i < OUT ? FROM : 1, event: i < OUT ? null : { from: FROM, to: 1, since: START + OUT } });
        };
      } };


  })();

  /* ================= 3. Light: one day ================= */
  (function () {
    const WEEK = 11, WATERED = 0.5, START = 40;
    const HOURS = [[6.5, 'early morning'], [12, 'day'], [18, 'late afternoon'], [20, 'evening'], [23, 'night']];
    function day(hold, make) {
      return function (root) {
        const p = make(root);
        return function (i) { p.show(START + i, { week: WEEK, watered: WATERED, hour: HOURS[Math.min(HOURS.length - 1, Math.floor(i / hold))][0] }); };
      };
    }
    shots.light = { title: 'Light: one day on the glasshouse, early morning to night', w: SW, h: SH, frames: HOURS.length * sec(1.5), clear: true, ground: '#f5f5f5', build: day(sec(1.5), strip) };
  })();

  /* ================= 4. Weather: grey, rain, then it clears ================= */
  (function () {
    const WEEK = 10, HOUR = 13, BEHIND = 0.2, START = 30;
    function weather(parts, make, length) {
      return function (root) {
        const p = make(root);
        return function (i) {
          const q = part(parts, i), since = START + parts[0][1] + parts[1][1];
          const cleared = q.n >= 2; // half of today's reviews are done: the rain stops and the can goes out
          p.show(START + i, { week: WEEK, hour: HOUR, overcast: q.name === 'grey', rain: q.name === 'rain', watered: cleared ? 0.5 : BEHIND, event: cleared ? { from: BEHIND, to: 0.5, since: since } : null });
        };
      };
    }
    const S = [['grey', sec(1.25)], ['rain', sec(2.25)], ['beat', GH.strip.EVENT], ['clear', sec(0.5)]];
    shots.weather = { title: 'Weather: a grey sky, rain, then half the day is done and it clears', w: SW, h: SH, frames: total(S), clear: true, ground: '#f5f5f5', build: weather(S, strip) };
  })();

  /* ================= the README's four main points ================= */
  (function () {
    // the growing garden, close, on Anki's home screen: the glasshouse and a short list of decks under it
    const W = 288, H = 212;
    shots['grow-home'] = { title: 'The semester on the home screen: the glasshouse fills up, then turns gold', w: W, h: H, frames: shots['semester-decks'].frames, ground: '#f5f5f5',
      build: shots['semester-decks'].on(function (root) { const d = deckScreen(root, W, H, { foot: false }); return { strip: d.strip, counts: function (done) { d.counts(done ? [[0, 0, 0], [0, 0, 0]] : [[0, 2, 14], [0, 0, 9]]); } }; }) };
    // the finished garden at dawn, nearly all of today done: nothing moves but the garden's own small things. 240 ticks is one whole sway, so it loops without a seam
    shots['dawn-home'] = { title: 'The finished garden at dawn on the home screen, with only its own small movements', w: W, h: H, frames: 240, ground: '#f5f5f5',
      build: function (root) { const d = deckScreen(root, W, H, { foot: false }); d.counts([[0, 0, 1], [0, 0, 0]]); return function (i) { d.strip.show(200 + i, { week: 16, hour: 6.5, watered: 0.999 }); }; } };
    /* The other three are the glasshouse alone on Anki's light page, one size, so they sit in a row and look the same on a light and a
     * dark README. The room under the house is for the hour's bar of the light clip. */
    const PW = SW + 12, PH = SH + 20;
    const page = function (title, frames, y, make) { return { title: title, w: PW, h: PH, frames: frames, ground: '#f5f5f5', build: function (root) { return make(strip(root, 6, y), root); } }; };
    // watering: a moment of thirsty pots, the can's round, a moment of gold
    const LEAD = 4, GOLD = 14;
    shots['watering-page'] = page('Watering: the can waters the last pots and the house turns gold', LEAD + GH.strip.EVENT + GOLD, 10, function (s) {
      return function (i) { s.show(30 + i, { week: 9, hour: 14, watered: i < LEAD ? 0.6 : 1, event: i < LEAD ? null : { from: 0.6, to: 1, since: 30 + LEAD } }); }; });
    // light: the whole day in 8 seconds, with the settings window's bar of the day's lights and its knob at the hour
    const INK = { night: '#5b2c62', early: '#f097b6', day: '#93c0b6', late: '#df9268', evening: '#7768b8' }, BANDS = [[5, 8, 'early'], [8, 17, 'day'], [17, 19, 'late'], [19, 21, 'evening']];
    const DAYLEN = sec(8), BX = 6, BY = 95, BW = SW, KNOB = 7;
    shots['light-page'] = page('Light: the whole day, with the bar of its lights from the settings', DAYLEN, 4, function (s, root) {
      const at = function (h) { return Math.round(KNOB / 2 + (BW - KNOB) * h / 24); };
      const bar = picture(root, BW, 13, BX, BY - 4, 1, function (g, f, o) {
        g.rect(1, 4, BW - 2, 5, INK.night); g.rect(0, 5, BW, 3, INK.night);
        BANDS.forEach(function (b) { g.rect(at(b[0]), 4, at(b[1]) - at(b[0]), 5, INK[b[2]]); });
        const x = at(o.hour) - 3; g.rect(x + 1, 0, KNOB - 2, 13, '#586a64'); g.rect(x, 1, KNOB, 11, '#586a64'); g.rect(x + 2, 1, KNOB - 4, 11, '#ffffff'); g.rect(x + 1, 2, KNOB - 2, 9, '#ffffff');
      });
      return function (i) { const hour = (5 + 24 * i / DAYLEN) % 24; s.show(40, { week: 11, watered: 0.5, hour: hour, still: true }); bar.show(0, { hour: hour }); }; });
    // weather: rain and nothing else. 96 ticks from tick 14 comes round to the same picture
    shots['weather-page'] = page('Weather: rain on a day that has fallen behind', 96, 10, function (s) { return function (i) { s.show(14 + i, { week: 10, hour: 13, rain: true, watered: 0.2 }); }; });
  })();

  /* ================= stills ================= */
  (function () {
    const ROWS = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]], W = 334, H = 286;
    const deck = function (night) { return { still: true, w: W, h: H, frames: 1, build: function (root) {
      const d = deckScreen(root, W, H, { night: night, rows: ROWS });
      return function () { d.strip.show(200, { week: 10, hour: night ? 23 : 12, watered: night ? 0.6 : 1, theme: night ? 'dark' : 'light' }); };
    } }; };
    shots['deck-light'] = Object.assign(deck(false), { title: 'Still: the glasshouse above the deck list, gold, Anki\'s light theme' });
    shots['deck-dark'] = Object.assign(deck(true), { title: 'Still: the glasshouse above the deck list at night, Anki\'s night theme' });
    shots['day-one-outside'] = { still: true, title: 'Still: the glasshouse on day one', w: 264, h: 88, frames: 1, ground: '#f5f5f5', build: function (root) { root.style.background = '#f5f5f5'; const st = strip(root, 0, 0); return function () { st.show(200, { week: 0, hour: 11, watered: 0.999 }); }; } };
  })();

  /* ---------- what render.mjs talks to ---------- */
  let draw = null;
  window.Clips = {
    fps: FPS,
    list: function () { return Object.keys(shots).map(function (k) { const s = shots[k]; return { id: k, title: s.title, w: s.w, h: s.h, frames: s.frames, clear: !!s.clear, ground: s.ground || null, still: !!s.still, rate: s.rate || 1 }; }); },
    open: function (id, solid) {
      const s = shots[id], root = document.getElementById('stage');
      if (!s) throw new Error('no shot called ' + id);
      root.innerHTML = ''; root.style.cssText = 'width:' + s.w + 'px;height:' + s.h + 'px;background:' + (s.clear && !solid ? 'transparent' : s.ground || 'transparent');
      draw = s.build(root);
      return { w: s.w, h: s.h, frames: s.frames };
    },
    frame: function (i) { draw(i); },
  };

  // by hand: stage.html?shot=semester&play=1, or &frame=40
  const Q = new URLSearchParams(location.search);
  if (Q.has('shot') && (Q.has('play') || Q.has('frame'))) {
    const s = window.Clips.open(Q.get('shot'), true), zoom = +(Q.get('zoom') || 3);
    document.getElementById('stage').style.zoom = zoom; document.documentElement.style.background = '#14211f';
    if (Q.has('frame')) window.Clips.frame(+Q.get('frame'));
    else { const t0 = performance.now(); let last = -1; (function loop(now) { const i = Math.floor((now - t0) * FPS / 1000) % s.frames; if (i !== last) { last = i; window.Clips.frame(i); } requestAnimationFrame(loop); })(t0); }
  }
})();
