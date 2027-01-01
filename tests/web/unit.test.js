/* The runtime's decisions, with no page and no art. */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../../src/anki_garden/web/garden.js', import.meta.url), 'utf8');
const window = { addEventListener() {} };
new Function('window', 'document', src)(window, { readyState: 'loading', addEventListener() {}, querySelectorAll: () => [] });
const _ = window.Garden._;

const state = (o) => _.normalize({ v: 1, day: '2026-12-24', week: 9, watered: 0, ...o });
const wet = (week, w) => (w >= 1 ? 10 : Math.floor(w * 10)); // ten pots, one per tenth
const o = { length: 48, wet, played: null };

describe('clocks', () => {
  test('the tick is twelfths of a second since midnight UTC, and wraps there', () => {
    expect(_.tickAt(Date.UTC(2026, 11, 24, 0, 0, 1))).toBe(12);
    expect(_.tickAt(Date.UTC(2026, 11, 24, 23, 59, 59, 999))).toBe(_.TICKS - 1);
    expect(_.tickAt(Date.UTC(2026, 11, 25))).toBe(0);
  });
  test('sleeping msToNextTick lands on the next tick, never short of it', () => {
    for (let ms = 1000; ms < 1300; ms++) expect(_.tickAt(ms + _.msToNextTick(ms))).toBe(_.tickAt(ms) + 1);
  });
  test('the hour is local time', () => {
    expect(_.hourOf(new Date(2026, 11, 24, 18, 45, 36))).toBeCloseTo(18.76, 5);
    expect(_.hourOf(new Date(2026, 11, 24, 0, 0, 0))).toBe(0);
  });
});

describe('normalize', () => {
  test('nothing at all is day one', () => {
    expect(_.normalize(null)).toEqual({ day: null, week: 0, watered: 0, rain: false, overcast: false, thirst: 0, season: null, event: null, finish: null, seen: null, spots: {}, pots: {}, decor: {}, paint: '', ahead: [], session: null, animate: true, hour: null });
  });
  test('overcast is a plain yes or no, and an older engine that does not send it means no', () => {
    expect(_.normalize({ week: 3 }).overcast).toBe(false);
    expect(_.normalize({ week: 3, overcast: true }).overcast).toBe(true);
    expect(_.normalize({ week: 3, overcast: 1 }).overcast).toBe(true);
  });
  test('out of range and broken values are made safe', () => {
    const s = _.normalize({ week: 40, watered: NaN, hour: '7', event: { from: 0.1 }, seen: {} });
    expect([s.week, s.watered, s.hour, s.event, s.seen]).toEqual([16, 0, null, null, null]);
  });
  test('hour 0 is midnight, not the real clock', () => expect(_.normalize({ hour: 0 }).hour).toBe(0));
});

describe('the return beat', () => {
  test('a fresh page never starts one by itself', () => {
    expect(_.beat(state({ watered: 0.8 }), null, 500, o)).toEqual({ event: null, report: null });
  });
  test('a rise that wets another pot starts one and is reported', () => {
    const b = { from: 0.3, to: 0.55, since: 500 };
    expect(_.beat(state({ watered: 0.55 }), 0.3, 500, o)).toEqual({ event: b, report: b });
  });
  test('a rise that wets no pot does not, and neither does a fall', () => {
    expect(_.beat(state({ watered: 0.39 }), 0.31, 500, o).event).toBeNull();
    expect(_.beat(state({ watered: 0.1 }), 0.9, 500, o).event).toBeNull();
  });
  test('reaching 1 always earns it, already being there never does', () => {
    expect(_.beat(state({ watered: 1 }), 0.99, 500, { ...o, wet: () => 0 }).event).toEqual({ from: 0.99, to: 1, since: 500 });
    expect(_.beat(state({ watered: 1 }), 1, 500, o).event).toBeNull();
  });
  const ev = { from: 0.3, to: 0.55, since: 1000 };
  test('an event part-way through resumes from its own tick and is not reported again', () => {
    for (const now of [1000, 1020, 1047]) expect(_.beat(state({ watered: 0.55, event: ev }), null, now, o)).toEqual({ event: ev, report: null });
  });
  test('an event that is over, or from before the tick wrapped, is the plain end state', () => {
    for (const now of [1048, 90000, 999, 0]) {
      expect(_.beat(state({ watered: 0.55, event: ev }), null, now, o).event).toBeNull();
      expect(_.beat(state({ watered: 0.55, event: ev }), 0.3, now, o).event).toBeNull();
    }
  });
  test('an old event does not hide a newer rise', () => {
    expect(_.beat(state({ watered: 0.8, event: ev }), 0.55, 5000, o).event).toEqual({ from: 0.55, to: 0.8, since: 5000 });
  });
  test('since null means start now and say so, even on a fresh page', () => {
    const s = state({ watered: 0.55, event: { from: 0.3, to: 0.55, since: null } });
    expect(_.beat(s, null, 700, o)).toEqual({ event: { ...ev, since: 700 }, report: { ...ev, since: 700 } });
    expect(_.beat(s, 0.3, 700, o).report).toEqual({ ...ev, since: 700 });
  });
  test('since null for a rise that wets no pot: no can, but Python hears that it is on screen', () => {
    const small = { from: 0.31, to: 0.39, since: null }, d = _.beat(state({ watered: 0.39, event: small }), null, 700, o);
    expect(d).toEqual({ event: null, report: { ...small, since: 700 } });
    // Python hands that back with its tick; a page rebuilt a moment later must not play it either
    expect(_.beat(state({ watered: 0.39, event: d.report }), null, 710, o)).toEqual({ event: null, report: null });
  });
  test('since null from below what is on screen starts from the screen: no pot goes dry again', () => {
    const s = state({ watered: 0.9, event: { from: 0.3, to: 0.9, since: null } });
    expect(_.beat(s, 0.6, 700, { ...o, played: 0.6 }).event).toEqual({ from: 0.6, to: 0.9, since: 700 });
  });
  test('the same request again, after it has played here, is ignored', () => {
    const s = state({ watered: 0.55, event: { from: 0.3, to: 0.55, since: null } });
    expect(_.beat(s, 0.55, 900, { ...o, played: 0.55 }).event).toBeNull();
  });
});

describe('the garden window', () => {
  const seen = { watered: 0.3, week: 3 };
  test('begins with what it last showed, never ahead of what is true', () => {
    expect(_.lastSeen(state({ week: 3.4, watered: 0.5, seen }))).toEqual({ watered: 0.3, week: 3 });
    expect(_.lastSeen(state({ week: 2, watered: 0.1, seen }))).toEqual({ watered: 0.1, week: 2 });
    expect(_.lastSeen(state({ week: 3.4, watered: 0.5, seen: { watered: 0.3 } }))).toEqual({ watered: 0.3, week: 3.4 });
  });
  test('nobody knows what it last showed: what is true, so nothing plays', () => expect(_.lastSeen(state({ week: 3, watered: 0.5 }))).toEqual({ watered: 0.5, week: 3 }));

  // an art where a plant grows at every whole week, 20 ticks each, and a pot takes 10 ticks, and gold 5
  const GH = {
    SCENE_TAIL: 100,
    sceneGrowLength: (week, from) => Math.max(0, Math.floor(week) - Math.floor(from)) * 20,
    sceneEventLength: (week, from, to) => (wet(week, to) - wet(week, from)) * 10 + (to >= 1 && from < 1 ? 5 : 0),
    sceneSequence: (week, o) => { const g = o.grow ? o.grow.since + GH.sceneGrowLength(week, o.grow.from) : 0; return { end: o.event ? Math.max(g, o.event.since) + GH.sceneEventLength(week, o.event.from, o.event.to) : g }; },
  };
  const seq = (from, to) => _.sequence({ watered: 0.3, week: 3, ...from }, { watered: 0.3, week: 3, ...to }, 500, GH);
  test('growth and settle together: one start, one end, and then the tail', () => {
    expect(seq({}, { watered: 0.5, week: 4 })).toEqual({ since: 500, grow: { from: 3, since: 500 }, event: { from: 0.3, to: 0.5, since: 500 }, end: 540, until: 640 });
  });
  test('only what has something to show is handed on', () => {
    expect(seq({}, { watered: 0.5, week: 3.4 })).toMatchObject({ grow: null, end: 520 });
    expect(seq({}, { watered: 0.31, week: 5 })).toMatchObject({ event: null, grow: { from: 3 }, end: 540 });
    expect(seq({}, { watered: 0.31, week: 3.4 })).toBeNull();
    expect(seq({}, {})).toBeNull();
  });
  test('the last step to 1 is always worth seeing', () => expect(seq({ watered: 0.99 }, { watered: 1 }).end).toBeGreaterThan(500));
});

describe('size', () => {
  const whole = (x) => expect(Math.abs(x - Math.round(x))).toBeLessThan(1e-6);
  test('whole device pixels per art pixel at every display scale', () => {
    for (const dpr of [1, 1.1, 1.25, 1.5, 1.75, 2, 2.2, 2.5, 3]) {
      whole(_.fitStrip(900, dpr, 264).scale * dpr);
      const w = _.fitWindow(1280, 720, dpr, 320, 180);
      whole(w.scale * dpr); whole(w.left * dpr); whole(w.top * dpr);
    }
    expect(_.fitStrip(900, 2, 264)).toEqual({ scale: 2, width: 264 });
    expect(_.fitStrip(900, 1, 264)).toEqual({ scale: 2, width: 264 });
  });
  test('a narrow parent crops to an even width that fits', () => {
    expect(_.fitStrip(528, 1, 264).width).toBe(264);
    expect(_.fitStrip(527, 1, 264).width).toBe(262);
    expect(_.fitStrip(391, 1, 264).width).toBe(194);
    expect(_.fitStrip(0, 1, 264).width).toBe(2);
  });
  test('the window takes the largest whole scale and centres it', () => {
    expect(_.fitWindow(1280, 720, 1, 320, 180)).toEqual({ scale: 4, left: 0, top: 0 });
    expect(_.fitWindow(1279, 720, 1, 320, 180).scale).toBe(3);
    expect(_.fitWindow(1000, 700, 1, 320, 180)).toEqual({ scale: 3, left: 20, top: 80 });
    expect(_.fitWindow(200, 100, 1, 320, 180).scale).toBe(1);
  });
});

test('tooltips are the design guide words', () => {
  expect(_.tooltip(state({}))).toBe('the garden is thirsty');
  expect(_.tooltip(state({ watered: 0.4 }))).toBe('watering');
  expect(_.tooltip(state({ watered: 1, rain: true }))).toBe('watered');
  expect(_.tooltip(state({ rain: true }))).toBe('rain on the glass');
});

test('the label says in words what the picture shows', () => {
  expect(_.label(state({ week: 0 }))).toBe('seeds and empty pots, thirsty');
  expect(_.label(state({ week: 1, watered: 0.4 }))).toBe('the first plants are coming up, watering');
  expect(_.label(state({ week: 3, overcast: true }))).toBe('the first flowers are open, thirsty, a grey sky');
  expect(_.label(state({ week: 9, rain: true }))).toBe('filling with flowers, thirsty, rain on the glass');
  expect(_.label(state({ week: 16, watered: 1, rain: true }))).toBe('in full bloom, watered, in golden light');
  for (let w = 0; w <= 16; w += 0.5) expect(_.label(state({ week: w, watered: 0.3 }))).not.toMatch(/[0-9!]/); // no numbers in the garden
});

test('a page starts awake unless it was built asleep', () => {
  const load = (w) => { new Function('window', 'document', 'cancelAnimationFrame', src)(w, { readyState: 'loading', hidden: false, addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [] }, () => {}); return w.Garden; };
  const awake = (o) => load({ addEventListener() {}, removeEventListener() {}, ...o }).debug().awake;
  expect([awake({}), awake({ GARDEN_AWAKE: undefined }), awake({ GARDEN_AWAKE: true }), awake({ GARDEN_AWAKE: false })]).toEqual([true, true, true, false]);
  const w = { addEventListener() {}, removeEventListener() {} }, G = load(w);
  G.setAwake(false);
  expect([G.debug().awake, w.GARDEN_AWAKE]).toEqual([false, false]);
  expect(load(w).debug().awake).toBe(false); // evaluated again
});

test('how long a page goes untouched before it dozes', () => {
  expect([_.dozeAfter(['strip']), _.dozeAfter(['window']), _.dozeAfter(['strip', 'window'])]).toEqual([180000, 600000, 600000]);
  expect([_.dozeAfter(['strip'], 5000), _.dozeAfter(['window'], 0)]).toEqual([5000, 0]); // 0: never
  for (const bad of [undefined, null, NaN, -1, Infinity, '5000', true]) expect(_.dozeAfter(['strip'], bad)).toBe(180000);
});
