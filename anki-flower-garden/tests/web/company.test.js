/* The company on the windowsill: the snail, the small moments, and plants that answer to the pointer (gh-company.js). */
import { describe, expect, test } from 'bun:test';
import { page, S, set, useBrowser, visit } from './browser.js';
import { loadArt } from './art.js';

const { GH, PX } = loadArt(), A = GH.company, L = GH.sill.plan(14), g = new PX.Surface(336, 50);
const draw = (f, o) => { g.ox = g.oy = 0; g._stack.length = 0; g.d.fill(0); GH.sill.draw(g, f, { week: 14, watered: 0.5, hour: 12, season: 'spring', event: null, thirst: 0, ...o }); return g.d.slice(); };
const same = (a, b) => a.every((v, i) => v === b[i]);
const LOOKS = [
  ...[1, 2, 3].flatMap((n) => [[12, 'spring'], [23, 'spring'], [12, 'winter'], [20, 'autumn']].map(([hour, season]) => ({ treat: { n, since: 1000 }, hour, season, far: 0.5 }))),
  ...L.map((q) => ({ pokes: [{ i: q.i, n: 4, since: 1000 }] })), { far: 0.3, pokes: [{ i: A.SNAIL, n: 1, since: 1000 }] },
  { near: { x: 10, since: 1000 } }, { far: 0.6, walk: { from: 0.2, to: 0.6, since: 1000 } }, { far: 0.21, walk: { from: 0.2, to: 0.21, since: 1000 } },
  { treat: { n: 2, since: 1000 }, event: { from: 0.1, to: 0.5, since: 1010 } },
];
test('only colours of the garden, and busy whenever the next picture is another one', () => {
  const ok = new Set(Object.values(GH.C).map(PX.u32)), missed = []; let off = 0;
  for (const o of LOOKS) for (let f = 995, was = draw(f, o); f < 1095; f++) {
    const is = draw(f + 1, o); for (const v of is) if (v && !ok.has(v)) off++;
    if (!same(was, is) && !GH.sill.busy(f, { week: 14, watered: 0.5, hour: 12, season: 'spring', event: null, thirst: 0, ...o })) missed.push([JSON.stringify(o), f]);
    was = is;
  }
  expect(off).toBe(0); expect(missed).toEqual([]);
});
test('each of them shows, is over after a while, and is not there without motion', () => {
  for (const o of LOOKS.slice(0, -4)) {
    const rest = { ...o, treat: null, pokes: [] };
    expect([JSON.stringify(o), [1008, 1012, 1020, 1030].some((f) => !same(draw(f, o), draw(f, rest)))]).toEqual([JSON.stringify(o), true]);
    expect(same(draw(1100, o), draw(1100, rest))).toBe(true);
    expect(same(draw(1012, { ...o, still: true }), draw(1012, { ...rest, still: true }))).toBe(true);
  }
  expect(same(draw(1000, { near: { x: 10, since: 995 } }), draw(1000, {}))).toBe(false); expect(same(draw(1040, { near: { x: 10, since: 995 } }), draw(1040, {}))).toBe(true); // it lies still
});
test('the snail goes from one end to the other, a pixel at a time, and without `far` there is none', () => {
  expect(same(draw(5, {}), draw(5, { far: 0 }))).toBe(false); expect(same(draw(5, { far: 1 }), draw(5, { far: 0 }))).toBe(false);
  const walk = { from: 0.2, to: 0.6, since: 1000 }; let was = A.farAt(999, { far: 0.6, walk });
  expect(was).toBe(0.2); for (let f = 1000; f < 1080; f++) { const is = A.farAt(f, { far: 0.6, walk }); expect(is).toBeGreaterThanOrEqual(was); was = is; } expect(was).toBeCloseTo(0.6);
});
test('what is under the pointer', () => {
  for (const q of L) expect(A.hit(L, 5, {}, q.x + 3, 20)).toBe(q.i);
  expect(A.hit(L, 5, {}, 160, 20)).toBe(-1); expect(A.hit(L, 5, { far: 0 }, -153, 38)).toBe(A.SNAIL); expect(A.hit(L, 5, { far: 0 }, -153, 15)).not.toBe(A.SNAIL);
});

describe('on the page', () => {
  useBrowser();
  const clock = { clock: new Date('2026-12-24T18:00:00Z') }, it0 = () => page.evaluate(() => Garden.debug().items[0]), deck = (done) => S({ week: 16 * done, watered: 0.99, session: { done: done * 20, cards: 20 } });
  const point = (...a) => page.evaluate((v) => { const r = document.querySelector('canvas').getBoundingClientRect(); Garden.point(v[0] === null ? null : r.left + 168 + v[0], r.top + v[1], v[2]); }, a);
  test('the snail follows the deck, and each quarter has its moment once', async () => {
    await visit({ state: deck(0.1), kinds: 'sill' }, clock); expect(await it0()).toMatchObject({ far: 0.1, walk: null, treat: null });
    await set(deck(0.2)); expect((await it0()).walk).toMatchObject({ from: 0.1, to: 0.2 }); expect((await it0()).treat).toBe(null);
    await set(deck(0.3)); const t = (await it0()).treat; expect(t.n).toBe(1); await set(deck(0.35)); expect((await it0()).treat).toEqual(t);
    await set(deck(0.8)); expect((await it0()).treat.n).toBe(3); await set(deck(1)); expect((await it0()).treat.n).toBe(3); // the end has its own
    await set(deck(0.1)); expect((await it0()).walk).toBe(null); // another deck
    expect(await page.evaluate(() => [Garden._.quarter(0, 0.24), Garden._.quarter(0.2, 0.25), Garden._.quarter(0.4, 0.8), Garden._.quarter(0.9, 1), Garden._.far({ watered: 0.4, week: 16, session: null })])).toEqual([0, 1, 3, 0, 0.4]);
  });
  test('the pointer: plants lean, a click wobbles, and leaving ends it', async () => {
    await visit({ state: S({ week: 14, watered: 0.5 }), kinds: 'sill' }, clock); const a = await page.evaluate(() => print());
    const x = await page.evaluate(() => GH.sill.plan(14)[3].x); await point(x + 12, 20, false); await page.clock.runFor(200);
    expect((await it0()).near.x).toBe(x + 12); expect(await page.evaluate(() => print())).not.toBe(a);
    await point(x, 20, true); expect((await it0()).pokes.length).toBe(1); await point(x, 20, true); expect((await it0()).pokes.length).toBe(1);
    await point(null); expect((await it0()).near).toBe(null);
    await page.evaluate(() => Garden.setAwake(false)); await point(x, 20, true); expect((await it0()).near).toBe(null); // nobody is looking
  });
  test('without motion nothing answers, and the snail still shows how far it is', async () => {
    await visit({ state: { ...deck(0.2), animate: false }, kinds: 'sill' }, clock); const a = await page.evaluate(() => print());
    await point(0, 20, true); expect(await it0()).toMatchObject({ near: null, pokes: [] }); expect(await page.evaluate(() => print())).toBe(a);
    await set({ ...deck(0.6), animate: false }); expect(await it0()).toMatchObject({ far: 0.6, walk: null, treat: null });
  });
});
