/* The runtime's decisions, with no page and no art. */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { loadArt } from './art.js';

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
    expect(_.normalize(null)).toEqual({ day: null, week: 0, watered: 0, rain: false, overcast: false, thirst: 0, season: null, event: null, finish: null, spots: {}, pots: {}, decor: {}, paint: '', garland: false, ahead: [], session: null, animate: true, hour: null, sun: null });
  });
  test('overcast is a plain yes or no, and an older engine that does not send it means no', () => {
    expect(_.normalize({ week: 3 }).overcast).toBe(false);
    expect(_.normalize({ week: 3, overcast: true }).overcast).toBe(true);
    expect(_.normalize({ week: 3, overcast: 1 }).overcast).toBe(true);
  });
  test('out of range and broken values are made safe', () => {
    const s = _.normalize({ week: 40, watered: NaN, hour: '7', event: { from: 0.1 } });
    expect([s.week, s.watered, s.hour, s.event]).toEqual([16, 0, null, null]);
  });
  test('the hour goes by the sun outside, and keeps the five lights', () => {
    const { GH } = loadArt(), sun = [6.5, 8.8, 14.5, 16.5, 17.75], light = (h) => GH.lightFor(GH.bySun(h, sun, 'winter'), false, 'winter');
    expect([0, 6.4, 6.6, 8.9, 14.4, 14.6, 16.4, 16.6, 17.7, 17.8, 23.9].map(light)).toEqual([6, 6, 4, 0, 0, 1, 1, 5, 5, 6, 6]);
    expect(GH.bySun(12, null, 'winter')).toBe(12);
    const late = [3, 5, 20, 23, 24.3]; expect([0.1, 0.5, 2.9, 3.1].map((h) => GH.lightFor(GH.bySun(h, late, 'summer'), false, 'summer'))).toEqual([5, 6, 6, 4]); // past midnight
    expect(_.normalize({ sun }).sun).toEqual(sun); for (const bad of [null, 'x', [1, 2], [5, 4, 3, 2, 1], [1, 2, 3, 4, NaN], [1, 2, 3, 4, 26]]) expect(_.normalize({ sun: bad }).sun).toBe(null);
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

describe('size', () => {
  const whole = (x) => expect(Math.abs(x - Math.round(x))).toBeLessThan(1e-6);
  test('whole device pixels per art pixel at every display scale', () => {
    for (const dpr of [1, 1.1, 1.25, 1.5, 1.75, 2, 2.2, 2.5, 3]) {
      whole(_.fitStrip(900, dpr, 264).scale * dpr);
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
  expect([_.dozeAfter(['strip']), _.dozeAfter(['sill'])]).toEqual([180000, 180000]);
  expect([_.dozeAfter(['strip'], 5000), _.dozeAfter(['sill'], 0)]).toEqual([5000, 0]); // 0: never
  for (const bad of [undefined, null, NaN, -1, Infinity, '5000', true]) expect(_.dozeAfter(['strip'], bad)).toBe(180000);
});
