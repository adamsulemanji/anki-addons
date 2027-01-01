/** What happens around the glasshouse now and then, drawn without a browser. */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

globalThis.ImageData = class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } };
globalThis.window = globalThis;
globalThis.location = { search: '', hash: '', href: '' };
for (const f of ['px.js', 'gh-art.js', 'gh-flora.js', 'gh-life.js', 'gh-items.js', 'gh-strip.js', 'gh-moments.js', 'gh-sill.js', 'gh-plants.js']) (0, eval)(readFileSync(new URL('../../src/anki_garden/web/' + f, import.meta.url), 'utf8'));
const { GH, PX } = globalThis, M = GH.moments, SEASONS = ['spring', 'summer', 'autumn', 'winter'];
const draw = (f, st) => { const g = new PX.Surface(276, GH.strip.h); GH.strip.draw(g, f, { week: 9, watered: 0.6, life: true, ...st }); return g.d; };
const same = (a, b) => a.every((v, i) => v === b[i]);
const at = (f, hour, season, more) => M.at(f, { light: GH.lightFor(hour, false, season), season, ...more });
const find = (kind, hour, season) => { for (let f = 0; f < 3e6; f += 7) { const m = at(f, hour, season); if (m && m.kind === kind) return f - m.u; } throw new Error('never: ' + kind); };
const CASES = [['rainbow', 12, 'spring'], ['geese', 12, 'autumn'], ['hummingbird', 12, 'summer'], ['cat', 12, 'summer'], ['owl', 23, 'winter'], ['star', 23, 'autumn'], ['hedgehog', 23, 'autumn']];

test('every moment comes, can be seen, and is over', () => {
  for (const [kind, hour, season] of CASES) {
    const f = find(kind, hour, season), len = M.LENGTH[kind]; let seen = 0;
    for (let u = 0; u < len; u += Math.max(1, len >> 5)) if (!same(draw(f + u, { hour, season }), draw(f + u, { hour, season, life: false }))) seen++;
    expect([kind, seen > 8]).toEqual([kind, true]);
    const after = at(f + len, hour, season); expect(after === null || after.u === 0).toBe(true);
  }
});
test('they are rare, and keep to their season and their hour', () => {
  for (const season of SEASONS) for (const hour of [8, 12, 18, 23]) {
    let n = 0, all = 0; for (let f = 0; f < 1036800; f += 24, all++) { const m = at(f, hour, season); if (!m) continue; n++; if (season === 'winter') expect(['owl', 'star']).toContain(m.kind); if (hour < 17) expect(['owl', 'star', 'hedgehog']).not.toContain(m.kind); }
    expect(n / all).toBeLessThan(0.4);
  }
  for (let f = 0; f < 200000; f += 50) { expect(at(f, 12, 'summer', { rain: true })).toBe(null); expect(at(f, 12, 'summer', { still: true })).toBe(null); }
});
test('the picture is drawn again on every tick it changes', () => {
  const spans = CASES.map(([k, hour, season]) => [find(k, hour, season), M.LENGTH[k], { hour, season }]);
  spans.push([5040, 120, { hour: 12, season: 'spring', watered: 1, event: { from: 0.5, to: 1, since: 5000 } }], [540, 220, { hour: 23, season: 'summer' }], [5000, 80, { hour: 23, season: 'winter' }]);
  for (const [f0, len, st] of spans) {
    const o = { week: 9, watered: 0.6, life: true, ...st }, ticks = []; // both ends and the middle
    for (const a of [-2, len >> 1, len - 40]) for (let u = a; u < a + 44; u++) ticks.push(f0 + u);
    for (const f of ticks) if (!same(draw(f, st), draw(f + 1, st))) expect([st, f - f0, GH.strip.busy(f, o)]).toEqual([st, f - f0, true]);
  }
});
test('the day is done: petals, butterflies and a light on the glass, once, after the can is home', () => {
  const ev = { hour: 12, season: 'spring', watered: 1, event: { from: 0.5, to: 1, since: 5000 } }, diff = (f) => { const a = draw(f, ev), b = draw(f, { ...ev, life: false }); return a.reduce((n, v, i) => n + (v !== b[i]), 0); };
  expect(diff(5048 + 24)).toBeGreaterThan(150);
  expect(GH.strip.passing(5048 + 24, { week: 9, life: true, ...ev })).toBe(true);
  const deck = { hour: 12, season: 'spring', watered: 0.99, finish: { since: 5048 } }; // one deck is done, not the day: petals, and no gold
  draw.plain = draw(5072, { ...deck, life: false });
  expect(draw(5072, deck).reduce((n, v, i, d) => n + (v !== draw.plain[i]), 0)).toBeGreaterThan(150);
  const half = { ...ev, watered: 0.6, event: { from: 0.5, to: 0.6, since: 5000 } }; // pots earned, but not the last
  for (const o of [half, { ...ev, still: true }]) expect(same(draw(5072, o), draw(5072, { ...o, life: false }))).toBe(true);
});
test('nobody is left hanging in the air when the page falls asleep', () => {
  for (const [kind, hour, season] of CASES) { const f = find(kind, hour, season) + (M.LENGTH[kind] >> 1); if (kind !== 'cat' && kind !== 'owl' && kind !== 'rainbow') expect([kind, GH.strip.passing(f, { week: 9, watered: 0.6, life: true, hour, season })]).toEqual([kind, true]); }
});
test('each season hangs its own garland, by day and by night, and no season hangs none', () => {
  for (const hour of [12, 23]) { const d = SEASONS.map((season) => draw(1000, { hour, season, life: false, still: true })); for (let i = 0; i < 4; i++) for (let j = 0; j < i; j++) expect(same(d[i], d[j])).toBe(false); }
  const inside = M.inside, plain = draw(1000, { hour: 12 }); M.inside = () => {}; try { expect(same(plain, draw(1000, { hour: 12 }))).toBe(true); } finally { M.inside = inside; }
});
test('nothing here is gold or cream but the finish', () => {
  const src = readFileSync(new URL('../../src/anki_garden/web/gh-moments.js', import.meta.url), 'utf8');
  const before = src.slice(0, src.indexOf('= all done ='));
  expect(before).not.toMatch(/C\.(gold|cream)|'(gold|cream)'/);
});
test('a small plant looks different at each stage', () => {
  for (const sp of ['speony', 'sdaisy', 'spoppy', 'slav', 'glory']) for (let k = 1; k < 5; k++) { const a = GH.SET[sp][k - 1].rest, b = GH.SET[sp][k].rest; expect([sp, k, a.w === b.w && a.h === b.h && same(a.data, b.data)]).toEqual([sp, k, false]); }
});
