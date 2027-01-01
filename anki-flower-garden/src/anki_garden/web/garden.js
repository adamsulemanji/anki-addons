/* Anki Flower Garden — the page runtime. No art in here.
 *
 * Load last, after px.js, gh-art.js, gh-life.js and gh-strip.js. It finds
 *
 *   <canvas data-garden="strip">    the glasshouse from outside, 2 CSS px per art px, centred in its parent
 *   <canvas data-garden="sill">     the windowsill under the cards, drawn like the strip at half its size. Needs gh-sill.js. It is only looked at:
 *                                   it takes no clicks and tells Python nothing, so the strip still gets its own beat
 *   <canvas data-garden="window">   the garden, at the largest whole scale that fits the page
 *
 * draws them at once from window.GARDEN_STATE (docs/overview.md §7.1) and runs one clock for both.
 *
 * Garden.setState(state)   show a newer state. The page decides whether it earns the return beat.
 * Garden.setAwake(flag)    false while Anki is not the app in front: every picture stands still, as on a hidden page, and what
 *                          arrives waits. true carries on. A page built with window.GARDEN_AWAKE === false starts asleep.
 * Dozing                   the same standing still, when nobody has touched the page for a while: see DOZE. A touch, setAwake
 *                          turning true, or the page coming back into view ends it. window.GARDEN_DOZE_MS sets another
 *                          length in milliseconds, 0 for never. With motion off there is nothing to stop and it never dozes.
 * Garden.touch()           someone is here, though not on this page: they are studying next to the garden window. Ends a doze.
 * Garden.items             what is mounted
 * Garden.stopAll()         stop everything and let go of the page (also runs if this file is evaluated twice)
 * Garden.debug()           the current tick, hour and light, and counters, for tests. drawn: how often the art was asked for a
 *                          picture. written: how many of those reached the canvas; one that is the same as the picture already
 *                          there does not, and costs the page nothing. skipped: ticks on which the art was not even asked.
 * Garden._                 the decisions, as pure functions, for tests
 *
 * What it tells Python, through pycmd:
 *   garden:open                         the strip was clicked, or Enter or Space was pressed on it
 *   garden:beat:{"from","to","since"}   the strip's return beat started on tick `since`, or a rise that Python
 *                                       marked as owed was too small for one and is simply on screen
 *   garden:seen:{"watered","week"}      the garden window has shown this much, or has begun to water or grow its way there
 * Beat and seen wait until pycmd exists (Anki adds it a moment after the page loads). A browser has none.
 *
 * Two clocks, kept apart: the tick counts twelfths of a second since midnight UTC and drives motion;
 * the hour is local time and drives the light.
 */
(function () {
  'use strict';
  if (window.Garden && window.Garden.stopAll) window.Garden.stopAll();

  const DAY = 86400000, FPS = 12, TICKS = DAY / 1000 * FPS;
  const STRIP_CSS = 2;        // CSS px per art px on the deck screen
  const SILL_CSS = 1;         // and under the cards, where the card needs the room
  const DOZE = { strip: 3 * 60000, sill: 3 * 60000, window: 10 * 60000 }; // ms without a touch before the pictures stand still
  const DOZE_LATE = 60000;    // ms it may wait beyond that for an empty stage, so that no bee is left hanging in the air
  const EMPTY = 2 * FPS;      // ticks at the start of each of the life layer's minutes with no visitor about, on either picture
  const TOUCH = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart'];
  const num = function (v) { return typeof v === 'number' && isFinite(v); };
  const clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };

  /* ================= decisions: pure, no page, no clock ================= */
  const _ = {};

  _.TICKS = TICKS;
  _.tickAt = function (ms) { return Math.floor((ms % DAY) * FPS / 1000); };
  _.msToNextTick = function (ms) { const t = ms % DAY; return Math.max(1, Math.ceil((Math.floor(t * FPS / 1000) + 1) * 1000 / FPS - t)); };
  _.hourOf = function (date) { return date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600; };

  /** How long a page with these pictures on it goes untouched before it dozes, in ms. 0: never. The most patient one decides. */
  _.dozeAfter = function (kinds, set) { return num(set) && set >= 0 ? set : Math.max.apply(null, [0].concat(kinds.map(function (k) { return DOZE[k]; }))); };

  /** Any state from Python, made safe to draw. */
  _.normalize = function (s) {
    s = s || {};
    const ev = s.event, seen = s.seen;
    return {
      day: s.day || null,
      week: num(s.week) ? clamp(s.week, -1, 16) : 0, // below 0: bare, nothing is earned yet
      watered: num(s.watered) ? clamp(s.watered, 0, 1) : 0,
      rain: !!s.rain,
      overcast: !!s.overcast,
      thirst: num(s.thirst) ? clamp(s.thirst, 0, 10) : 0,
      season: typeof s.season === 'string' && window.GH && window.GH.SEASONS.indexOf(s.season) >= 0 ? s.season : null,
      event: ev && num(ev.from) && num(ev.to) ? { from: ev.from, to: ev.to, since: num(ev.since) ? ev.since : null } : null,
      finish: s.finish && num(s.finish.since) ? { since: s.finish.since } : null, // the deck of this session is done: petals on the strip
      seen: seen && num(seen.watered) ? { watered: seen.watered, week: num(seen.week) ? seen.week : null } : null,
      spots: s.spots && typeof s.spots === 'object' ? s.spots : {}, // what grows where, from the flower shop; none: as composed
      pots: s.pots && typeof s.pots === 'object' ? s.pots : {},
      decor: s.decor && typeof s.decor === 'object' ? s.decor : {}, paint: typeof s.paint === 'string' ? s.paint : '', // what stands in the yard and behind the house (gh-items.js)
      ahead: Array.isArray(s.ahead) ? s.ahead.filter(num) : [], // the week after each study day to come, for next.js
      session: s.session && num(s.session.cards) ? { done: num(s.session.done) ? s.session.done : 0, cards: s.session.cards } : null, // grows with each study session
      animate: s.animate !== false,
      hour: num(s.hour) ? s.hour : null,
    };
  };

  /** Does going from one level to another water at least one more pot on the strip, or finish the day? wet: GH.strip.wet */
  _.earns = function (week, from, to, wet) { return to > from && (to >= 1 || wet(week, to) > wet(week, from)); };

  /** The strip's return beat. Python marks every rise as owed ({ since: null }); it does not know about pots, so
   *  whether a rise is worth the can is decided here, and Python is told either way.
   *  shown: the level on screen now, or null on a fresh page. now: this tick.
   *  o: { length: ticks in a beat, wet: GH.strip.wet, played: `to` of the last rise this page reported }
   *  Returns { event, report }: event is the beat to play, or null for the plain picture at s.watered;
   *  report is what to tell Python, or null. */
  _.beat = function (s, shown, now, o) {
    const ev = s.event, earns = function (from, to) { return _.earns(s.week, from, to, o.wet); };
    if (ev && ev.since !== null) {
      const t = now - ev.since;
      if (t >= 0 && t < o.length && earns(ev.from, ev.to)) return { event: ev, report: null }; // the page was rebuilt in the middle
      if (shown !== null) shown = Math.max(shown, Math.min(ev.to, s.watered)); // that one has been seen
    } else if (ev) {
      if (shown !== null && shown >= ev.to && o.played === ev.to) return { event: null, report: null }; // Python had not heard yet
      const from = shown === null ? ev.from : Math.min(ev.to, Math.max(ev.from, shown)), rise = { from: from, to: ev.to, since: now };
      return { event: earns(from, ev.to) ? rise : null, report: rise };
    }
    if (shown === null || !earns(shown, s.watered)) return { event: null, report: null };
    const beat = { from: shown, to: s.watered, since: now };
    return { event: beat, report: beat };
  };

  /** What the garden window shows first: what it last showed today, or, when nobody knows, what is true now. */
  _.lastSeen = function (s) {
    const seen = s.seen || s;
    return { watered: Math.min(seen.watered, s.watered), week: seen.week === null ? s.week : Math.min(seen.week, s.week) };
  };

  /** What the garden window plays to get from one { watered, week } to a later one, starting now: the plants that grew, then
   *  the pots that were earned. GH: the art, which knows how long each takes.
   *  Returns { since, grow, event, end, until } or null when there is nothing to see. grow and event (either may be null) go to
   *  GH.scene; end: the tick it is over; until: the tick from which the scene no longer needs to be told of it. */
  _.sequence = function (from, to, now, GH) {
    const grow = GH.sceneGrowLength(to.week, from.week) > 0 ? { from: from.week, since: now } : null;
    const event = to.watered > from.watered && GH.sceneEventLength(to.week, from.watered, to.watered) > 0 ? { from: from.watered, to: to.watered, since: now } : null;
    if (!grow && !event) return null;
    const end = GH.sceneSequence(to.week, { grow: grow, event: event }).end;
    return { since: now, grow: grow, event: event, end: end, until: end + GH.SCENE_TAIL };
  };

  /** The strip in a parent `avail` CSS px wide. art: its full width. css: CSS px per art px, if not the strip's. Width stays even, so the house stays centred. */
  _.fitStrip = function (avail, dpr, art, css) {
    const scale = Math.max(1, Math.round((css || STRIP_CSS) * dpr)) / dpr, room = Math.floor(avail / scale + 1e-6);
    return { scale: scale, width: Math.max(2, Math.min(art, room - room % 2)) };
  };
  /** The garden in a page vw x vh CSS px. Whole device px per art px, as large as fits, never below one. */
  _.fitWindow = function (vw, vh, dpr, w, h) {
    const scale = Math.max(1, Math.floor(Math.min(vw * dpr / w, vh * dpr / h) + 1e-6)) / dpr;
    return { scale: scale, left: _.snap((vw - w * scale) / 2, dpr), top: _.snap((vh - h * scale) / 2, dpr) };
  };
  _.snap = function (css, dpr) { return Math.round(css * dpr) / dpr; };

  /** Design guide §5. */
  _.tooltip = function (s) {
    return s.watered >= 1 ? 'watered' : s.rain ? (s.season === 'winter' ? 'snow' : 'rain') + ' on the glass' : s.watered <= 0 ? 'the garden is thirsty' : 'watering';
  };

  /** The picture in words, for a screen reader: how grown, how watered, and the sky, which a tooltip leaves to the eye. */
  _.label = function (s) {
    const grown = s.session && s.week < 1.5 ? 'a garden of seedlings' : s.week >= 16 ? 'in full bloom' : s.week >= 5 ? 'filling with flowers' : s.week >= 2 ? 'the first flowers are open' : s.week >= 0.3 ? 'the first plants are coming up' : s.week >= 0 ? 'seeds and empty pots' : 'empty pots, and nothing planted yet';
    const water = s.watered >= 1 ? 'watered, in golden light' : s.watered <= 0 ? 'thirsty' : 'watering';
    const sky = s.watered >= 1 ? '' : s.rain ? (s.season === 'winter' ? ', snow' : ', rain') + ' on the glass' : s.overcast ? ', a grey sky' : '';
    const left = window.GH && s.thirst ? window.GH.thirstLeft(s.thirst, s.watered) : 0, sick = left >= 2 ? window.GH.ailing(30, left) : null; // as poorly as the picture looks
    return grown + ', ' + water + sky + (!sick ? '' : sick.dead > 15 ? ', most plants have withered' : sick.dead ? ', some plants have withered' : ', some plants are wilting') + (s.season ? ', ' + s.season : '');
  };

  /* ================= talking to Python ================= */
  const outbox = []; let mail = 0, tries = 0;
  function flush() {
    clearTimeout(mail); mail = 0;
    if (typeof window.pycmd === 'function') { while (outbox.length) window.pycmd(outbox.shift()); return; }
    if (outbox.length && tries++ < 100) mail = setTimeout(flush, 100); else outbox.length = 0; // ten seconds: there is no Python here
  }
  function tell(msg) { outbox.push(msg); tries = 0; flush(); }
  function open() { if (typeof window.pycmd === 'function') window.pycmd('garden:open'); }

  /* ================= the page ================= */
  const items = [], offs = [];
  const count = { drawn: 0, written: 0, skipped: 0, missed: 0, errors: 0 };
  let timer = 0, raf = 0, minute = 0, looping = false, lastTick = null, dpr = 0, watcher = null;
  let awake = window.GARDEN_AWAKE !== false, stopped = null; // stopped: the tick the pictures stand on while asleep
  let dozing = false, touched = performance.now(); // a clock that nobody can set
  const reduce = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function on(target, type, fn, how) { target.addEventListener(type, fn, how); offs.push(function () { target.removeEventListener(type, fn, how); }); }

  /** Nobody is looking: nothing moves, nothing starts, nothing counts as seen. */
  const asleep = function () { return document.hidden || !awake || dozing; };
  const tick = function () { return _.tickAt(Date.now()); };
  const moving = function (it) { return it.state.animate && !(reduce && reduce.matches); };
  const hourFor = function (s) { return s.hour === null ? _.hourOf(new Date()) : s.hour; };
  const ART = { // what differs between the two pictures
    strip: { w: function () { return window.GH.strip.w; }, h: function () { return window.GH.strip.h; } },
    sill: { w: function () { return window.GH.sill.w; }, h: function () { return window.GH.sill.h; } },
    window: { w: function () { return window.GH.W; }, h: function () { return window.GH.H; } },
  };

  /** The strip's art, or the sill's, which has the same shape. */
  const artOf = function (it) { return it.kind === 'sill' ? window.GH.sill : window.GH.strip; };

  /** The light on tick f. Until a beat or a settle is over it is the light from before; the art stages the turn to gold itself. */
  function lightOf(it, f) {
    const p = it.play, v = it.kind !== 'window' ? (it.event ? it.event.from : it.state.watered) : p && p.event && f < p.end ? p.event.from : it.view.watered;
    return window.GH.lightFor(hourFor(it.state), v >= 1, it.state.season);
  }

  /** The one place that turns our state into what the art is given. */
  function optsFor(it, still) {
    if (window.GH.choose) window.GH.choose(it.state.spots, it.state.pots, !!it.state.session, it.state.decor, it.state.paint);
    const s = it.state, o = { hour: hourFor(s), rain: s.rain, overcast: s.overcast, season: s.season, thirst: s.thirst, life: !still, still: !!still };
    if (it.kind !== 'window') {
      o.grew = still ? null : it.grew; o.finish = still ? null : it.finish;
      o.week = s.week; o.watered = s.watered; o.event = still ? null : it.event || it.after;
      // with motion off the pointer's answer is its last frame, held
      o.hover = still ? (it.over ? -1000 : null) : it.hover; o.left = still ? null : it.left;
      o.theme = document.querySelector('.nightMode, .night-mode') ? 'dark' : 'light';
    } else {
      const p = still ? null : it.play;
      o.week = it.view.week; o.watered = it.view.watered; o.event = p && p.event; o.grow = p && p.grow; o.pointer = still ? null : it.pointer;
    }
    return o;
  }

  /** Put a picture on the canvas, unless it is the one already there: what costs is not the drawing but the page being put together again. */
  function show(it, g) {
    const d = g.d, was = it.last; let i = 0;
    if (was) { while (i < d.length && d[i] === was[i]) i++; if (i === d.length) return; }
    it.ctx.putImageData(g.img, 0, 0);
    if (was) was.set(d); else it.last = d.slice();
    it.written++; count.written++;
  }

  const blank = function (g) { g.ox = g.oy = 0; g._stack.length = 0; g.d.fill(0); return g; };
  function paint(it, f, still) {
    const g = blank(it.surface);
    try {
      const o = optsFor(it, still);
      if (it.kind !== 'window') artOf(it).draw(g, f, o); else window.GH.scene(g, f, o);
      show(it, g);
    } catch (e) { // keep the last good picture and the clock
      if (!count.errors++) console.error('Garden: drawing the ' + it.kind + ' failed', e);
    }
    it.checked = f; it.light = lightOf(it, f); it.dirty = false; it.drawn++; count.drawn++;
    if (it.kind === 'window') seen(it);
  }

  /** The garden window tells Python once it has shown a level. What waits behind a settle has not been shown yet. */
  function seen(it) {
    if (asleep() || !it.known) return;
    const now = { watered: it.view.watered, week: it.view.week }, key = it.state.day + JSON.stringify(now);
    if (key === it.told) return;
    it.told = key;
    if (window.GARDEN_STATE) window.GARDEN_STATE = Object.assign({}, window.GARDEN_STATE, { seen: now });
    tell('garden:seen:' + JSON.stringify(now));
  }

  /** The count has gone backwards since this picture was drawn: midnight UTC, or someone set the clock back. */
  function rewind(it, f) {
    if (it.checked === null || f >= it.checked) return;
    if (it.checked - f > TICKS / 2) { // midnight UTC: the count starts again, what is playing carries on
      const back = function (o) { return o && Object.assign({}, o, { since: o.since - TICKS }); };
      it.event = back(it.event); it.after = back(it.after); it.pointer = back(it.pointer); it.arrived = back(it.arrived);
      if (it.play) it.play = Object.assign(back(it.play), { event: back(it.play.event), grow: back(it.play.grow), end: it.play.end - TICKS, until: it.play.until - TICKS });
      it.grew = back(it.grew); it.finish = back(it.finish);
      if (it.hover !== null) it.hover -= TICKS;
      if (it.left !== null) it.left -= TICKS;
    } else it.grew = it.finish = it.after = it.pointer = it.arrived = it.hover = it.left = null; // the clock was set back, or this is the morning after: all of it is over
    it.checked = f; it.dirty = true;
  }

  /** Bring an item to tick f. True if its picture may differ from the one on screen. */
  function due(it, f) {
    rewind(it, f);
    if (it.event) {
      const t = f - it.event.since;
      if (t < 0 || t >= artOf(it).EVENT) { it.after = t < 0 ? null : it.event; it.event = null; decide(it, f); it.dirty = true; }
    }
    if (it.kind === 'window') {
      follow(it, f);
      if (it.arrived && f > it.arrived.since + 1) { // still on that plant a whole tick later: it did not just sweep past
        if (!playing(it, f)) { it.pointer = Object.assign({}, it.arrived, { since: f }); it.dirty = true; }
        it.arrived = null;
      }
    }
    const rest = artOf(it).HOVER;
    if (it.left !== null && f - it.left > rest) { it.hover = it.left = null; it.dirty = true; }
    if (it.dirty || it.checked === null || lightOf(it, f) !== it.light) return true;
    if (f === it.checked) return false;
    if (it.event || it.left !== null || it.hover !== null && f - it.hover <= rest || f - it.checked > FPS) return true;
    const busy = it.kind !== 'window' ? artOf(it).busy : window.GH.sceneBusy, o = optsFor(it, false);
    for (let k = it.checked; k < f; k++) if (busy(k, o)) return true;
    it.checked = f; // the same picture still holds on this tick
    return false;
  }

  /* ---------- the loop: sleep to the next tick; ask for a frame only if there is something to draw ---------- */
  function sleep() {
    if (weary(tick())) { dozing = true; run(); return; }
    timer = setTimeout(wake, _.msToNextTick(Date.now()));
  }
  function wake() {
    timer = 0;
    if ((window.devicePixelRatio || 1) !== dpr) { refit(); if (timer || asleep()) return; } // moved to another screen; if that drew, the loop has restarted
    const f = tick();
    let any = false;
    items.forEach(function (it) { if (due(it, f)) any = it.dirty = true; else { it.skipped++; count.skipped++; } });
    if (lastTick !== null && f > lastTick + 1) count.missed += f - lastTick - 1;
    lastTick = f;
    if (any) raf = requestAnimationFrame(frame); else sleep();
  }
  function frame() {
    raf = 0;
    const f = tick();
    items.forEach(function (it) { if (it.dirty) { due(it, f); paint(it, f, false); } });
    sleep();
  }
  function halt() {
    clearTimeout(timer); clearTimeout(minute); cancelAnimationFrame(raf);
    timer = minute = raf = 0; looping = false; lastTick = null;
  }

  /** Draw every item now and set the right clock going: the loop, one still a minute, or, asleep, nothing. Asleep it draws only
   *  what is not on screen yet (a new or resized canvas), as it stood when it fell asleep. */
  function run() {
    halt();
    if (!items.length) return;
    const live = items.some(moving), rest = asleep();
    stopped = !rest ? null : stopped === null ? tick() : stopped;
    const f = rest ? stopped : tick();
    items.forEach(function (it) {
      if (rest && !it.dirty) return;
      if (live && !rest) due(it, f); // this may start things
      if (live) paint(it, f, false); else paint(it, 0, true);
    });
    if (rest) return;
    if (live) { looping = true; sleep(); } else minute = setTimeout(run, 60000 - Date.now() % 60000);
  }

  /* ---------- state ---------- */
  /** Start, resume or skip the strip's beat, given what is on screen. */
  function decide(it, f) {
    const art = artOf(it), s = it.state;
    const d = _.beat(s, it.shown, f, { length: art.EVENT, wet: art.wet, played: it.played });
    it.event = d.event; if (it.event) it.after = null;
    it.shown = d.event ? d.event.to : s.watered;
    if (d.report && it.kind === 'strip') {
      it.played = d.report.to;
      if (window.GARDEN_STATE) window.GARDEN_STATE = Object.assign({}, window.GARDEN_STATE, { event: d.report });
      tell('garden:beat:' + JSON.stringify(d.report));
    }
    if (!moving(it)) { it.event = null; it.shown = s.watered; } // it lands at once
  }

  const playing = function (it, f) { return !!it.play && f < it.play.end; };

  /** Bring the garden window's picture after its state. What is playing plays to its end, and only then does the next thing start. */
  function follow(it, f) {
    const v = it.view, to = { watered: it.state.watered, week: it.state.week };
    if (it.play && (!moving(it) || f < it.play.since || f >= it.play.until)) { it.play = null; it.dirty = true; } // motion went off, it is long over, or the clock was set back
    if (v.watered === to.watered && v.week === to.week) return;
    const back = to.watered < v.watered || to.week < v.week; // an undo, or a new garden: there at once
    if (!back && it.play && (f < it.play.end || !clear(it, f))) return;
    it.play = back || !moving(it) ? null : _.sequence(v, to, f, window.GH);
    it.view = to; it.dirty = true;
  }

  /** After a settle the scene keeps visitors away that should have come during it. Forgetting it while one of them would be on
   *  its way makes a bee appear in mid air, so the next settle waits until the picture is the same with and without. */
  const spare = [];
  function clear(it, f) {
    const o = optsFor(it, false), d = [o, Object.assign({}, o, { event: null, grow: null })].map(function (q, i) {
      const g = blank(spare[i] || (spare[i] = new window.PX.Surface(window.GH.W, window.GH.H)));
      try { window.GH.scene(g, f, q); } catch (e) { g.d.fill(0); } // paint() is the one that reports it
      return g.d;
    });
    return d[0].every(function (v, i) { return v === d[1][i]; });
  }

  /** Has a plant reached its next stage since the last state? Another choice of flowers, or another deck, is not growth. */
  function grewOn(it, was, s) {
    const same = function (k) { return JSON.stringify(was[k]) === JSON.stringify(s[k]); };
    if (s.week <= was.week || !same('spots') || !same('pots') || !same('decor') || !was.session !== !s.session) return false;
    if (window.GH.choose) window.GH.choose(s.spots, s.pots, !!s.session, s.decor, s.paint);
    return artOf(it).plan(s.week).some(function (q) { const old = q.was(was.week); return old === null || old < q.st; });
  }
  const finished = function (s) { return s.session ? s.session.cards > 0 && s.week >= 16 : s.watered >= 1; };
  function apply(it, s) {
    const f = tick(), known = it.known, newDay = known && it.state.day && s.day && it.state.day !== s.day, was = it.state;
    rewind(it, f);
    it.state = s; it.known = it.dirty = true;
    const words = (it.kind === 'window' ? 'The garden: ' : 'Garden: ') + _.label(s);
    if (it.words !== words) { it.words = words; it.canvas.setAttribute('aria-label', words); }
    if (it.kind === 'window') {
      if (!known) { it.play = null; it.view = _.lastSeen(s); } // from here on the page knows better than `seen` what it has shown
      else if (newDay) { it.play = null; it.view = { watered: 0, week: it.view.week }; }
      follow(it, f);
      return;
    }
    if (s.watered !== was.watered || s.week !== was.week) it.after = null;
    if (known && grewOn(it, was, s)) it.grew = { from: was.week, since: f };
    if (newDay) { it.event = null; it.shown = 0; it.played = null; }
    if (it.shown !== null && s.watered < it.shown) { it.event = null; it.shown = s.watered; it.played = null; }
    if (!known) it.shown = null;
    if (!it.event || !moving(it)) decide(it, f); // a beat already playing finishes first; due() then looks again
    // The last card is done: the windowsill marks it once, when the can is home again.
    if (it.kind === 'sill') { if (known && !newDay && !finished(was) && finished(s) && moving(it)) it.finish = { since: f + (it.event ? artOf(it).EVENT : 0) }; else if (!finished(s)) it.finish = null; }
    if (it.kind === 'strip') it.finish = s.finish;
    const tip = _.tooltip(s);
    if (it.kind === 'strip' && it.canvas.title !== tip) it.canvas.title = tip;
  }

  /** Asleep, a new state waits, so its beat is not spent unseen. */
  function receive(it, s) {
    if (it.kind === 'sill') s = Object.assign({}, s, { event: null }); // that one is the strip's
    if (!asleep()) { it.pending = null; apply(it, s); return; }
    if (!it.known) { // the first picture of a page that starts asleep: the level from before whatever is owed
      const owed = s.event && s.event.since === null, before = it.kind === 'window' ? _.lastSeen(s) : owed ? { watered: s.event.from } : {};
      apply(it, Object.assign({}, s, { event: owed ? null : s.event, seen: null }, before));
    }
    it.pending = s;
  }

  function setState(state) {
    if (!state) return;
    window.GARDEN_STATE = state;
    if (!items.length) return; // boot() will read it
    const s = _.normalize(state);
    items.forEach(function (it) {
      receive(it, s);
      if (it.kind === 'strip' && it.event) window.GARDEN_STATE = Object.assign({}, window.GARDEN_STATE, { event: it.event });
    });
    run();
  }

  /* ---------- asleep and awake ---------- */
  /** Without motion everything is at its end. */
  function land() {
    items.forEach(function (it) {
      if (!it.known || moving(it)) return;
      if (it.kind === 'window') follow(it, tick()); else { it.event = null; it.shown = it.state.watered; }
    });
  }
  /** The page was hidden or shown, or Anki went to the back or came to the front. */
  function attend() {
    if (!document.hidden && awake) { dozing = false; touched = performance.now(); }
    if (!asleep()) {
      items.forEach(function (it) {
        rewind(it, tick());
        if (it.pending) { const s = it.pending; it.pending = null; apply(it, s); }
        if (it.kind === 'strip') answer(it);
      });
      land();
    }
    run();
  }
  function setAwake(flag) {
    window.GARDEN_AWAKE = !!flag; // for this file, should it be evaluated again
    if (awake === !!flag) return;
    awake = !!flag; attend();
  }
  /** Someone is here. */
  function touch() {
    touched = performance.now();
    if (dozing && awake && !document.hidden) attend();
  }
  /** Time to doze: untouched for long enough, nothing playing or waiting its turn, and no visitor on stage. */
  function weary(f) {
    const ms = _.dozeAfter(items.map(function (it) { return it.kind; }), window.GARDEN_DOZE_MS), late = performance.now() - touched - ms;
    if (!ms || late < 0 || items.some(function (it) { return acting(it, f); })) return false;
    return late >= DOZE_LATE || items.every(function (it) {
      if (it.kind === 'strip' && artOf(it).passing && artOf(it).passing(f, optsFor(it))) return false;
      const from = it.kind === 'strip' && it.after ? it.after.since + artOf(it).EVENT : 0, min = window.GH.life ? window.GH.life.MIN : EMPTY;
      return (((f - from) % min) + min) % min < EMPTY;
    });
  }
  const acting = function (it, f) {
    if (it.kind !== 'window') return !!it.event || it.left !== null || it.hover !== null && f - it.hover <= artOf(it).HOVER;
    return playing(it, f) || it.view.watered !== it.state.watered || it.view.week !== it.state.week;
  };
  /** The strip's answer to the pointer, if it came or went. */
  function answer(it) {
    const open = it.hover !== null && it.left === null;
    if (it.over === open) return;
    if (it.over) { it.hover = tick(); it.left = null; } else it.left = tick();
    it.dirty = true;
  }

  /* ---------- size ---------- */
  function inner(el) { // the content box: [left, width]
    const c = getComputedStyle(el), r = el.getBoundingClientRect(), l = parseFloat(c.paddingLeft) + parseFloat(c.borderLeftWidth) || 0, e = parseFloat(c.paddingRight) + parseFloat(c.borderRightWidth) || 0;
    return [r.left + l, r.width - l - e];
  }
  function size(it, w, h) {
    if (it.surface && it.surface.w === w && it.surface.h === h) return;
    it.canvas.width = w; it.canvas.height = h; it.surface = new window.PX.Surface(w, h); it.last = null; it.dirty = true; it.checked = null;
  }
  function fit(it) {
    const st = it.canvas.style, W = ART[it.kind].w(), H = ART[it.kind].h();
    if (it.kind === 'window') {
      const p = _.fitWindow(window.innerWidth, window.innerHeight, dpr, W, H);
      size(it, W, H); it.scale = p.scale;
      st.width = W * p.scale + 'px'; st.height = H * p.scale + 'px'; st.left = p.left + 'px'; st.top = p.top + 'px';
      return;
    }
    st.width = '0px'; st.left = '0px'; // out of the way, so the parent shows its own width
    let host = it.canvas.parentElement, box = inner(host);
    while (box[1] < 1 && host.parentElement) { host = host.parentElement; box = inner(host); }
    it.host = host; it.room = box[1];
    const p = _.fitStrip(box[1], dpr, W, it.kind === 'sill' ? SILL_CSS : STRIP_CSS);
    size(it, p.width, H); it.scale = p.scale;
    st.width = p.width * p.scale + 'px'; st.height = H * p.scale + 'px';
    // moved by `left`, so it does not matter how the parent would have placed it
    st.left = _.snap(box[0] + (box[1] - p.width * p.scale) / 2, dpr) - it.canvas.getBoundingClientRect().left + 'px';
  }
  function refit() {
    dpr = window.devicePixelRatio || 1;
    items.forEach(fit);
    if (items.some(function (it) { return it.dirty; })) run(); // a resized canvas is blank until it is drawn
  }

  /* ---------- mounting ---------- */
  function mount(canvas) {
    const kind = canvas.dataset.garden, st = canvas.style;
    if (!ART[kind]) return;
    const it = { kind: kind, canvas: canvas, ctx: canvas.getContext('2d'), surface: null, scale: 1, host: null, room: 0, state: _.normalize(null), pending: null,
      known: false,   // a real state has arrived
      shown: null,    // the watered level on screen; during a beat, the one it ends on
      event: null,    // the beat that is playing: { from, to, since }
      after: null,    // the beat that has just played: the art counts its visitors from there, so none pops up half-way
      finish: null,   // the day, or the deck of this session, was done while somebody watched: { since }. The strip is told by Python
      grew: null,     // the garden has got further while somebody watched: { from: the week before, since }
      played: null, over: false, hover: null, left: null,
      // the garden window's own
      view: { watered: 0, week: 0 }, // what is on screen; during a settle, what it ends on
      play: null,     // the growth and settle that are playing, or have just played: see _.sequence
      told: null,     // what Python has heard was seen
      plant: -1, arrived: null, pointer: null, // the plant under the pointer; { x, y, since } of an arrival, and of the one being answered
      last: null,     // the pixels on the canvas; null while it is blank
      checked: null,  // the last tick the picture on screen is right for
      light: null, dirty: true, drawn: 0, written: 0, skipped: 0 };
    on(canvas, 'contextrestored', function () { it.last = null; it.dirty = true; run(); }); // the browser lost the canvas and gives it back blank
    st.display = 'block'; st.imageRendering = 'pixelated'; st.maxWidth = 'none'; st.margin = '0';
    if (kind === 'strip') {
      st.position = 'relative'; st.cursor = 'pointer';
      canvas.tabIndex = 0; canvas.setAttribute('role', 'button'); canvas.setAttribute('aria-label', 'Garden');
      const stir = function (over) {
        it.over = over;
        if (asleep()) return; // attend() looks again
        answer(it);
        if (!looping) { it.hover = it.left = null; it.dirty = true; run(); }
      };
      on(canvas, 'pointerenter', function () { stir(true); });
      on(canvas, 'pointerleave', function () { stir(false); });
      on(canvas, 'click', open);
      on(canvas, 'keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault(); e.stopPropagation();
        if (!e.repeat) open();
      });
    } else if (kind === 'sill') {
      st.position = 'relative'; canvas.setAttribute('role', 'img');
    } else {
      st.position = 'fixed';
      on(canvas, 'pointermove', function (e) {
        if (asleep()) return;
        const r = canvas.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / it.scale), y = Math.floor((e.clientY - r.top) / it.scale), plant = window.GH.sceneHit(it.view.week, x, y);
        if (plant !== it.plant) { it.plant = plant; it.arrived = plant < 0 ? null : { x: x, y: y, since: tick() }; } // due() takes it from here
      });
      on(canvas, 'pointerleave', function () { it.plant = -1; it.arrived = null; });
      canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'The garden');
      document.documentElement.style.background = document.body.style.background = window.GH.C.leaf1;
      document.body.style.margin = '0'; document.documentElement.style.overflow = 'hidden';
    }
    items.push(it);
  }

  /** Mount what is on the page and draw it now. Called as this file runs, and again when the page has finished parsing. */
  function boot() {
    const known = items.length;
    document.querySelectorAll('canvas[data-garden]').forEach(function (c) { if (!items.some(function (it) { return it.canvas === c; })) mount(c); });
    const fresh = items.slice(known);
    if (!fresh.length) return;
    dpr = window.devicePixelRatio || 1;
    fresh.forEach(fit);
    if (window.GARDEN_STATE) { const s = _.normalize(window.GARDEN_STATE); fresh.forEach(function (it) { receive(it, s); }); }
    run();
    if (!known) wire();
    if (watcher) fresh.forEach(function (it) { if (it.host) watcher.observe(it.host); });
  }

  function wire() {
    on(window, 'resize', refit);
    TOUCH.forEach(function (type) { on(window, type, touch, { passive: true, capture: true }); }); // capture: before anything on the page can keep it to itself
    on(document, 'visibilitychange', attend);
    if (reduce && reduce.addEventListener) on(reduce, 'change', function () { if (!asleep()) { land(); run(); } });
    if (window.ResizeObserver) watcher = new ResizeObserver(function (list) { // the parent can change width without the window doing so
      if (list.some(function (e) { return items.some(function (it) { return it.host === e.target && Math.abs(it.room - e.contentRect.width) > 0.5; }); })) refit();
    });
  }

  function stopAll() {
    halt();
    offs.splice(0).forEach(function (off) { off(); });
    if (watcher) { watcher.disconnect(); watcher = null; }
    items.length = 0;
  }

  function debug() {
    const first = items[0];
    return Object.assign({}, count, {
      loops: looping ? 1 : 0, tick: tick(), hidden: document.hidden, awake: awake, dozing: dozing, dpr: dpr, waiting: outbox.length,
      hour: first ? hourFor(first.state) : null, light: first ? lightOf(first, tick()) : null,
      items: items.map(function (it) {
        const common = { kind: it.kind, drawn: it.drawn, written: it.written, skipped: it.skipped, light: it.light, pending: !!it.pending, moving: moving(it), width: it.surface.w, height: it.surface.h, scale: it.scale };
        return Object.assign(common, it.kind !== 'window' ? { shown: it.shown, event: it.event, finish: it.finish, hover: it.hover, left: it.left }
          : { shown: it.view.watered, week: it.view.week, play: it.play, playing: playing(it, tick()), pointer: it.pointer });
      }),
    });
  }

  window.Garden = { setState: setState, setAwake: setAwake, touch: touch, items: items, stopAll: stopAll, debug: debug, _: _ };
  if (document.readyState === 'loading') on(document, 'DOMContentLoaded', boot);
  boot();
})();
