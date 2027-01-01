/* What the strip and the windowsill show, through the term, the seasons and the light. */
import { describe, expect, test } from 'bun:test';
import { S, debug, page, set, useBrowser, visit } from './browser.js';

useBrowser();

describe('the term', () => {
  test('every week adds something that shows, and no week brings a third of the garden', async () => {
    await visit({ state: S({ watered: 0.4 }) });
    const r = await page.evaluate(() => {
      const strip = (week) => { const g = new PX.Surface(264, GH.strip.height); GH.strip.draw(g, 200, { rain: false, event: null, hover: null, left: null, life: false, still: true, theme: 'light', week, hour: 12, watered: 0.99 }); return g.d.slice(); };
      const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
      const weeks = []; let was = strip(0);
      for (let w = 1; w <= 16; w++) { const now = strip(w); weeks.push(diff(was, now)); was = now; }
      return { weeks, all: diff(strip(0), strip(16)) };
    });
    console.log('pixels changed, week by week: ' + JSON.stringify(r));
    expect(Math.min(...r.weeks)).toBeGreaterThanOrEqual(120);
    expect(Math.max(...r.weeks)).toBeLessThan(r.all / 3);
  });
  test('a pot is planted in its own place and stays: nothing moves, shrinks or starts again', async () => {
    await visit({ state: S({ watered: 0.4 }) });
    const r = await page.evaluate(() => {
      const bad = [], seen = {};
      for (let k = 0; k <= 160; k++) {
        const week = k / 10, L = GH.strip.plan(week), here = {};
        L.forEach((q) => {
          const s = GH.strip.SLOTS[q.i], was = seen[q.i]; here[q.i] = 1;
          if (q.x !== s[0] || q.base !== s[1]) bad.push(['strip pot ' + q.i + ' is not in its own place', week]);
          if (was && q.st < was.st) bad.push(['strip pot ' + q.i + ' shrank', week]);
          seen[q.i] = { st: q.st };
        });
        Object.keys(seen).forEach((i) => { if (!here[i]) bad.push(['strip pot ' + i + ' went away', week]); });
      }
      const S16 = GH.strip.plan(16), close = [];
      S16.forEach((a, i) => S16.forEach((b, j) => { if (j > i && a.layer === b.layer && Math.abs(a.x - b.x) < 8) close.push([a.i, b.i]); }));
      return { bad, close, pots: S16.length };
    });
    expect(r.bad).toEqual([]);
    expect(r.close).toEqual([]); // no two pots share a spot
    expect(r.pots).toBe(15);
  });
  test('overcast: grey glass by day with nothing falling; rain and gold win; nothing after dark', async () => {
    await visit({ state: S({ watered: 0.4 }) });
    const r = await page.evaluate(() => {
      const strip = (o) => { const g = new PX.Surface(264, GH.strip.height); GH.strip.draw(g, 200, { rain: false, event: null, hover: null, left: null, life: false, still: true, theme: 'light', week: 9, hour: 12, watered: 0.2, ...o }); return g.d.slice(); };
      const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
      return {
        day: diff(strip({}), strip({ overcast: true })), morning: diff(strip({ hour: 6 }), strip({ hour: 6, overcast: true })), afternoon: diff(strip({ hour: 18 }), strip({ hour: 18, overcast: true })),
        evening: diff(strip({ hour: 20 }), strip({ hour: 20, overcast: true })), night: diff(strip({ hour: 23 }), strip({ hour: 23, overcast: true })),
        gold: diff(strip({ watered: 1 }), strip({ watered: 1, overcast: true })), rain: diff(strip({ rain: true }), strip({ rain: true, overcast: true })), drops: diff(strip({ overcast: true }), strip({ rain: true })),
      };
    });
    expect(r.day).toBeGreaterThan(300);
    expect(r.morning).toBeGreaterThan(300);
    expect(r).toMatchObject({ evening: 0, night: 0, gold: 0, rain: 0 });
    expect(r.drops).toBeGreaterThan(0); // rain is overcast with something falling
  });
  test('rain and overcast differ at a glance in a still frame, and rain brings no gold', async () => {
    await visit({ state: S({ watered: 0.4 }) });
    const r = await page.evaluate(() => {
      const C = GH.C, key = (names) => new Set(names.map((k) => PX.u32(C[k]))), glass = key(['glass1', 'glass2', 'glass3', 'glass4']), gold = key(['cream', 'gold']);
      const lum = (v) => 0.2126 * (v & 255) + 0.7152 * (v >> 8 & 255) + 0.0722 * (v >> 16 & 255), out = [];
      const strip = (o) => { const g = new PX.Surface(264, GH.strip.height); GH.strip.draw(g, 200, { event: null, hover: null, left: null, life: false, still: true, watered: 0.2, ...o }); return g.d.slice(); };
      for (const week of [0, 4, 9, 16]) for (const hour of [6, 12, 18]) {
        const a = strip({ week, hour, overcast: true }), b = strip({ week, hour, rain: true });
        let panes = 0, darker = 0, warm = 0;
        for (let i = 0; i < a.length; i++) {
          if (glass.has(a[i])) { panes++; if (lum(a[i]) - lum(b[i]) > 12) darker++; }
          if (gold.has(b[i]) && !gold.has(a[i])) warm++;
        }
        out.push({ week, hour, darker: darker / panes, warm });
      }
      return out;
    });
    for (const q of r) { expect(q.darker, JSON.stringify(q)).toBeGreaterThan(0.5); expect(q).toMatchObject({ warm: 0 }); }
  });
});

describe('timing of the art', () => {
  test('visitors fly on without a hop, leave the picture before they go, and keep to their share of the time', async () => {
    await visit({ state: S({ animate: false }) });
    const r = await page.evaluate(() => {
      const L = GH.life, out = { hops: [], cut: [], budget: [] }, FLYERS = ['bee', 'butterfly', 'ladybird', 'bird'];
      for (let week = 0; week <= 16; week += 0.5) {
        const A = GH.strip.anchors({ week }), loop = L.MIN * 3, { w, h } = GH.strip;
        let was = null, still = 0;
        for (let f = 0; f <= loop; f++) {
          const q = GH.strip.ambient(f, A, 0), name = q.names[0];
          if (f < loop && !name) still++;
          if (q.names.length > 1 || f % L.MIN === 0 && name) out.budget.push([week, f, q.names]);
          const o = FLYERS.includes(name) ? q.bird || q.behind.concat(q.front).find((p) => p.sp && !L.SPR.SNAIL.includes(p.sp)) : null, now = o && { name, x: o.x, y: o.y, w: o.sp.w, h: o.sp.h };
          if (was && now && Math.max(Math.abs(now.x - was.x), Math.abs(now.y - was.y)) > 6) out.hops.push([week, name, f, now.x - was.x, now.y - was.y]);
          if (was && !now && was.x + was.w > 0 && was.x < w && was.y + was.h > 0 && was.y < h) out.cut.push([week, was.name, f, was.x, was.y]);
          was = now;
        }
        if (still < loop * 0.55) out.budget.push([week, 'still', still / loop]);
      }
      return out;
    });
    expect(r).toEqual({ hops: [], cut: [], budget: [] });
  });
  test('the bee never comes near the peony in the doorway', async () => { // half hidden in one, its stripes were a smile
    await visit({ state: S({ animate: false }) });
    const near = await page.evaluate(() => {
      const out = []; let seen = 0;
      for (let week = 0; week <= 16; week += 0.5) {
        const A = GH.strip.anchors({ week });
        for (let f = 0; f < GH.life.MIN * 3; f++) { const q = GH.strip.ambient(f, A, 0); if (q.names[0] !== 'bee') continue; seen++; if (q.front[0].x > 90 && q.front[0].x < 165) out.push([week, f]); }
      }
      return { out, flew: seen > 100 };
    });
    expect(near).toEqual({ out: [], flew: true });
  });
});

test('zero off-palette pixels: every hour, across weeks, levels, rain, beats and the pointer', async () => {
  await visit({ state: S({ animate: true }), kinds: 'strip,sill' });
  const r = await page.evaluate(() => {
    const pal = new Set(Object.values(GH.C).map(PX.u32)), out = { pictures: 0, notPlain: 0, lights: {}, off: 0, alpha: 0, where: [] };
    const check = (label) => Garden.items.forEach((it) => {
      const d = new Uint32Array(it.ctx.getImageData(0, 0, it.canvas.width, it.canvas.height).data.buffer); let off = 0;
      for (const v of d) { const a = v >>> 24; if (a === 0) continue; if (a !== 255) out.alpha++; else if (!pal.has(v)) off++; }
      out.pictures++; out.off += off; if (off && out.where.length < 5) out.where.push(it.kind + ' ' + label + ' ' + off);
    });
    const base = { v: 1, day: 'd', event: null, animate: true };
    for (let hour = 0; hour < 24; hour++) for (const week of [0, 1, 4.3, 9, 13, 16]) for (const watered of [0, 0.4, 1]) for (const rain of [false, true]) {
      const s = { ...base, day: 'd', hour, week, watered, rain }; Garden.setState(s);
      Garden.items.forEach((it) => { it.event = it.after = null; }); Garden.setState(s); // land it: the plain picture, not the start of a beat or a settle
      const d = Garden.debug(); if (d.items.some((i) => i.event || i.shown !== watered)) out.notPlain++;
      out.lights[d.items[0].light] = (out.lights[d.items[0].light] || 0) + 1;
      check([hour, week, watered, rain]);
    }
    for (const hour of [6, 12, 18, 20, 23]) for (let k = 0; k < 48; k += 3) {
      Garden.setState({ ...base, day: 'e' + hour + k, hour, week: 9, watered: 1, event: { from: 0.4, to: 1, since: Garden.debug().tick - k } }); check(['beat', hour, k]);
    }
    for (const hour of [6, 12, 18, 20, 23]) { Garden.setState({ ...base, day: 'h' + hour, hour, week: 9, watered: 0, animate: false }); Garden.items[0].canvas.dispatchEvent(new PointerEvent('pointerenter')); check(['pointer', hour]); Garden.items[0].canvas.dispatchEvent(new PointerEvent('pointerleave')); }
    return { ...out, errors: Garden.debug().errors };
  });
  console.log('palette sweep:', JSON.stringify(r));
  expect(r).toMatchObject({ off: 0, alpha: 0, errors: 0, notPlain: 0 });
  expect(Object.keys(r.lights)).toEqual(['0', '1', '2', '4', '5', '6']); // every light there is, gold included
});

describe('the windowsill under the cards', () => {
  const it0 = async () => (await debug()).items[0];
  const clock = { clock: new Date(2026, 6, 1, 12) };
  test('it waters a pot when one is earned, moves a little in between, and leaves the beat to the strip', async () => {
    await visit({ state: S({ week: 12, watered: 0.3, event: { from: 0, to: 0.3, since: null } }), kinds: 'sill' }, clock);
    expect(await it0()).toMatchObject({ kind: 'sill', event: null, shown: 0.3, width: 336, height: 50, scale: 1 }); // what is owed to the strip is not played here
    const still = (await it0()).written;
    await page.clock.runFor(60000);
    const moved = (await it0()).written - still; // each watered pot sways twice a minute
    expect(moved).toBeGreaterThan(5); expect(moved).toBeLessThan(100);
    await set(S({ week: 12, watered: 0.31 })); // not a whole pot
    expect((await it0()).event).toBeNull();
    await set(S({ week: 12, watered: 0.6, event: { from: 0.3, to: 0.6, since: null } }));
    expect((await it0()).event).toMatchObject({ from: 0.31, to: 0.6 });
    await page.clock.runFor(5000);
    expect(await it0()).toMatchObject({ event: null, shown: 0.6 });
    expect((await it0()).written).toBeGreaterThan(still + 20);
    expect(await page.evaluate(() => window.sent)).toEqual([]);
    await page.locator('canvas').click();
    expect(await page.evaluate(() => window.sent)).toEqual([]);
    expect(await page.locator('canvas').evaluate((c) => [c.tabIndex, c.title, c.getAttribute('role'), c.getAttribute('aria-label')])).toEqual([-1, '', 'img', 'Garden: filling with flowers, watering']);
  });
  test('a plant that has grown perks up in a few sparks, once, and not with motion off', async () => {
    await visit({ state: S({ week: 1.6, watered: 0.99, session: { done: 1, cards: 10 } }), kinds: 'sill' }, clock);
    const grew = () => page.evaluate(() => { const s = { week: 2.2, watered: 0.99, hour: 12, event: null }, g = new PX.Surface(336, 50), at = (f, o) => { g.d.fill(0); GH.sill.draw(g, f, { ...s, ...o }); return g.d.slice(); };
      const n = (a, b) => a.reduce((k, v, i) => k + (v !== b[i]), 0), grew = { from: 0.5, since: 100 }, out = [];
      for (let f = 100; f < 122; f++) out.push(n(at(f, { grew }), at(f, {}))); return { out, still: n(at(106, { grew, still: true }), at(106, { still: true })), other: n(at(106, { grew: { from: 2.15, since: 100 } }), at(106, {})) }; });
    const r = await grew();
    expect(Math.max(...r.out)).toBeGreaterThan(5); expect(r.out.slice(18)).toEqual([0, 0, 0, 0]); expect(r.still).toBe(0); expect(r.other).toBe(0);
    await page.clock.runFor(1000); const had = (await it0()).written;
    await set(S({ week: 2.2, watered: 0.99, session: { done: 2, cards: 10 } })); await page.clock.runFor(1000);
    expect((await it0()).written).toBeGreaterThan(had + 5);
  });
  test('the shelf has the colour of the house, one decoration, and its pots together in the middle', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip,sill' });
    const r = await page.evaluate(() => {
      const g = new PX.Surface(336, 50), look = (spots, decor, paint, o) => { GH.choose(spots, {}, false, decor, paint); g.d.fill(0); GH.sill.draw(g, 700, { week: 16, watered: 0.6, hour: 12, event: null, thirst: 0, still: true, ...o }); return g.d.join(); };
      const at = (week) => GH.sill.plan(week).map((q) => q.x), out = {};
      out.paints = new Set(Object.keys(GH.PAINTS).map((p) => look({}, {}, p))).size;
      look({}, {}, 'green'); out.usual = at(16); look({}, { 0: 'cat' }, 'green'); out.beside = [Math.max(...at(16)), GH.sill.friend()];
      look({}, { 0: 'pond' }, 'green'); out.pond = GH.sill.friend(); look({}, { 3: 'cherry' }, 'green'); out.tree = GH.sill.friend();
      const some = {}; GH.ON_SILL.forEach((n, k) => { if (k % 3) some[n] = 'none'; }); look(some, {}, 'green'); out.few = at(16);
      out.hours = new Set([6, 12, 18, 20, 23].map((hour) => look({}, {}, 'green', { hour }))).size; out.themes = look({}, {}, 'green', { theme: 'dark' }) !== look({}, {}, 'green', { theme: 'light' });
      GH.choose({}, {}); return out;
    });
    expect(r.paints).toBe(6); expect(r.hours).toBe(5); expect(r.themes).toBe(true);
    expect(r.usual[0]).toBe(-150); expect(r.beside[1]).toBe('cat'); expect(r.beside[0]).toBeLessThan(95); expect([r.pond, r.tree]).toEqual([null, null]);
    expect(r.few).toEqual([-36, -12, 12, 36]);
  });
  test('the last card is marked once: every plant perks up, a butterfly calls, and then it is as before', async () => {
    await visit({ state: S({ week: 15, watered: 0.9, session: { done: 9, cards: 10 } }), kinds: 'sill' }, clock);
    await page.clock.runFor(2000); const was = (await it0()).written;
    await set(S({ week: 16, watered: 0.9, session: { done: 10, cards: 10 } })); await page.clock.runFor(8000); const then = (await it0()).written;
    expect(then - was).toBeGreaterThan(40);
    await set(S({ week: 16, watered: 0.9, session: { done: 10, cards: 10 } })); await page.clock.runFor(4000); expect((await it0()).written - then).toBeLessThan(25); // not again
    const r = await page.evaluate(() => { Garden.stopAll(); const ok = new Set(Object.values(GH.C).map(PX.u32)), g = new PX.Surface(336, 50), o = { week: 16, watered: 1, hour: 12, event: null, thirst: 0 }, at = (f, p) => { g.d.fill(0); GH.sill.draw(g, f, { ...o, ...p }); return g.d.slice(); };
      const finish = { since: 1000 }, out = { off: 0, seen: 0, unseen: 0 }; let last = null;
      for (let f = 999; f <= 1000 + GH.sill.FINISH; f++) { const now = at(f, { finish }); for (const v of now) if (v && !ok.has(v)) out.off++; if (now.join() !== at(f, {}).join()) out.seen++; if (last && now.some((v, i) => v !== last[i]) && !GH.sill.busy(f - 1, { ...o, finish })) out.unseen++; last = now; }
      out.after = at(1000 + GH.sill.FINISH, { finish }).join() === at(1000 + GH.sill.FINISH, {}).join(); out.still = at(1040, { finish, still: true }).join() === at(1040, { still: true }).join(); return out; });
    expect(r).toMatchObject({ off: 0, unseen: 0, after: true, still: true }); expect(r.seen).toBeGreaterThan(50);
  });
  test('now and then the glasshouse lets one petal go, and busy() knows it', async () => {
    await visit({ state: S(), kinds: 'strip,sill' });
    const r = await page.evaluate(() => {
      Garden.stopAll(); const ok = new Set(Object.values(GH.C).map(PX.u32)), out = { off: 0, unseen: 0, moved: [0, 0] };
      [GH.strip, GH.sill].forEach((a, k) => { const g = new PX.Surface(a.w, a.h), o = { week: 14, watered: 0.99, hour: 12, season: 'spring', event: null, thirst: 0 }; let was = null;
        for (let f = 5000; f < 5720; f++) { g.d.fill(0); a.draw(g, f, o); const now = g.d.slice(); for (const v of now) if (v && !ok.has(v)) out.off++; if (was && now.some((v, i) => v !== was[i])) { out.moved[k]++; if (!a.busy(f - 1, o)) out.unseen++; } was = now; } });
      return out;
    });
    expect(r).toMatchObject({ off: 0, unseen: 0 }); expect(r.moved[0]).toBeGreaterThan(40); expect(r.moved[1]).toBeGreaterThan(20);
  });
  test('palette, edges and the watering, in every week and light', async () => {
    await visit({ state: S(), kinds: 'sill' });
    const r = await page.evaluate(() => {
      Garden.stopAll();
      const ok = new Set(Object.values(GH.C).map(PX.u32)), out = { off: 0, tall: 0, worse: 0, late: 0, home: 0, pictures: 0 }, g = new PX.Surface(336, 50);
      const draw = (f, o) => { g.d.fill(0); GH.sill.draw(g, f, { event: null, ...o }); out.pictures++; for (const v of g.d) if (v && !ok.has(v)) out.off++; return g.d.slice(); };
      for (let week = 0; week <= 16; week += 0.5) for (const hour of [6, 12, 18, 20, 23]) for (const watered of [0, 0.5, 1]) {
        draw(0, { week, hour, watered });
      }
      for (let week = 0; week <= 16; week += 1) for (const [from, to] of [[0, 0.1], [0, 1], [0.3, 0.6], [0.8, 1]]) {
        const event = { from, to, since: 0 }, o = { week, hour: 12, watered: to };
        const before = draw(0, { ...o, watered: from }).join();
        if (GH.sill.wet(week, to) > GH.sill.wet(week, from)) {
          if ([GH.sill.EVENT, GH.sill.EVENT - 1].some((f) => draw(f, { ...o, event }).join() !== draw(f, o).join())) out.home++;
          if (draw(0, { ...o, event }).join() !== before) out.late++;
          for (let f = 0; f < GH.sill.EVENT; f++) draw(f, { ...o, event });
        }
      }
      for (let w = 0; w < 16; w += 0.5) { const a = GH.sill.plan(w), b = GH.sill.plan(w + 0.5); for (const q of a) { const n = b.find((p) => p.i === q.i); if (!n || n.st < q.st || n.x !== q.x) out.worse++; } }
      return out;
    });
    expect(r).toMatchObject({ off: 0, worse: 0, late: 0, home: 0 });
  });
});

describe('seasons and thirst', () => {
  test('every season draws in every light, wet and dry, from the palette alone, and the same each time', async () => {
    await visit({ state: S() });
    const bad = await page.evaluate(() => {
      const ok = new Set(Object.values(GH.C).map((c) => PX.u32(c))), out = [];
      const pics = { sill: [GH.sill.w, GH.sill.h, GH.sill.draw], strip: [GH.strip.w, GH.strip.h, GH.strip.draw] };
      for (const [name, [w, h, fn]] of Object.entries(pics)) for (const season of [null, ...GH.SEASONS]) for (const hour of [7, 12, 16, 18, 23]) for (const rain of [false, true]) for (const thirst of [0, 5]) {
        const o = { week: 14, watered: 0.5, hour, rain, season, thirst, life: false };
        const [a, b] = [0, 1].map(() => { const g = new PX.Surface(w, h); fn(g, 30, o); return g.d; });
        if (!a.every((v, i) => v === b[i])) out.push([name, season, hour, rain, 'differs']);
        if (!a.every((v) => !v || ok.has(v))) out.push([name, season, hour, rain, 'colour']);
      }
      return out;
    });
    expect(bad).toEqual([]);
  }, 60000);
  test('plants ail from the far end, one always holds out, and study gets them up', async () => {
    await visit({ state: S() });
    const got = await page.evaluate(() => {
      const at = (t) => Array.from({ length: 10 }, (_, i) => GH.healthOf(i, 10, t));
      return { one: at(1), two: at(2), most: at(10), studied: at(GH.thirstLeft(3, 1)), half: GH.thirstLeft(4, 0.5), few: GH.healthOf(0, 1, 10) };
    });
    expect(got.one).toEqual(Array(10).fill(0));
    expect(got.two.filter(Boolean).length).toBe(2);
    expect(got.two[9]).toBe(1);
    expect(got.most).toEqual([1, ...Array(9).fill(2)]);
    expect(got.studied).toEqual(Array(10).fill(0));
    expect([got.half, got.few]).toEqual([2.5, 1]);
  });
  test('a garden that has earned nothing is bare, and draws, waters and plays all the same', async () => {
    await visit({ state: S({ week: -1, watered: 0, thirst: 10 }), kinds: 'strip,sill' });
    const got = await page.evaluate(() => [GH.strip.plan(-1).length, GH.sill.wet(-1, 0.5), GH.strip.wet(-1, 0.5), Garden.debug().items.map((i) => i.drawn > 0)]);
    expect(got).toEqual([0, 0, 0, [true, true]]);
    await set(S({ week: 0.1, watered: 0.3, event: { from: 0, to: 0.3, since: null } }));
    expect((await debug()).items[0].event).toMatchObject({ from: 0, to: 0.3 });
  });
  test('the page says it in words, and a wrong season is no season', async () => {
    await visit({ state: S() }); const c = page.locator('canvas[data-garden=strip]').first();
    const say = (o) => page.evaluate((s) => Garden.setState({ ...GARDEN_STATE, event: null, watered: 0, rain: true, ...s }), o).then(() => c.getAttribute('aria-label'));
    expect(await say({ season: 'winter', thirst: 9 })).toContain('snow on the glass, most plants have withered, winter');
    expect(await say({ season: 'nonsense', thirst: 0 })).toMatch(/rain on the glass$/);
  });
});
