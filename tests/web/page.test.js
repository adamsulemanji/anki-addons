/* The page runtime in a real Chrome: mounting, the return beat, the pointer, the clock and the size. */
import { describe, expect, test } from 'bun:test';
import { S, beatOf, debug, open, page, sent, set, useBrowser, visit } from './browser.js';

useBrowser();

describe('mounting', () => {
  test('both canvases are painted before the page has finished parsing', async () => {
    await visit({ state: S(), kinds: 'strip,sill' });
    const r = await page.evaluate(() => ({ at: window.atParse, filled: Garden.items.map((it) => { const d = it.ctx.getImageData(0, 0, it.canvas.width, it.canvas.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] === 255; return n; }) }));
    expect(r.at.items.map((i) => [i.kind, i.drawn])).toEqual([['strip', 1], ['sill', 1]]);
    expect(r.filled[0]).toBeGreaterThan(8000);
    expect(r.filled[1]).toBeGreaterThan(4000);
    expect(r.at.loops).toBe(1);
  });
  test('loaded from the head it waits for the canvases', async () => {
    await visit({ state: S(), head: '1' });
    expect((await debug()).items.length).toBe(1);
  });
  test('no state yet is day one, and the first real state is not a rise', async () => {
    await visit({});
    expect((await debug()).items[0].drawn).toBeGreaterThan(0);
    await set(S({ watered: 0.9 }));
    expect((await debug()).items[0]).toMatchObject({ shown: 0.9, event: null });
    expect(await sent('beat')).toEqual([]);
  });
  test('evaluated twice: one loop, one set of listeners, no replayed beat', async () => {
    await visit({ state: S({ watered: 0.6, event: { from: 0.3, to: 0.6, since: null } }) });
    await page.addScriptTag({ url: '/web/garden.js' });
    const before = await debug();
    await page.waitForTimeout(1000);
    const d = await debug();
    expect(d.loops).toBe(1);
    expect(d.drawn - before.drawn).toBeLessThanOrEqual(d.tick - before.tick + 2); // one loop's worth, not two, however long the wait really was
    expect(d.items[0].event).not.toBeNull(); // still the same beat
    expect((await sent('beat')).length).toBe(1);
    await page.locator('canvas').click();
    expect((await sent('open')).length).toBe(1);
  });
  test('stopAll lets go of the page', async () => {
    await visit({ state: S() });
    await page.evaluate(() => { window.c = document.querySelector('canvas'); Garden.stopAll(); c.click(); });
    expect(await sent('open')).toEqual([]);
    expect(await debug()).toMatchObject({ loops: 0, items: [] });
  });
});

describe('the return beat', () => {
  test('starts on a rise, is reported once, runs 48 ticks and ends in the plain state', async () => {
    await visit({ state: S({ hour: 12 }) });
    await set(S({ watered: 0.7 }));
    const m = await sent('beat');
    expect(m.length).toBe(1);
    const b = beatOf(m[0]);
    expect(Object.keys(b)).toEqual(['from', 'to', 'since']);
    expect([b.from, b.to]).toEqual([0.3, 0.7]);
    const d0 = await debug();
    expect(d0.tick - b.since).toBeLessThan(6);
    expect(d0.items[0].event).toEqual(b);
    // the refresh that follows says the same thing without the event: the beat goes on
    await set(S({ watered: 0.7 }));
    expect((await debug()).items[0].event).toEqual(b);
    await page.waitForTimeout(4400);
    const d1 = await debug();
    expect(d1.items[0]).toMatchObject({ event: null, shown: 0.7 });
    expect((await sent('beat')).length).toBe(1);
    // every tick of it was drawn
    expect(d1.items[0].drawn - d0.items[0].drawn).toBeGreaterThanOrEqual(40);
    // and the picture is the one a fresh page draws for that state
    const same = await page.evaluate((s) => { Garden.setState({ ...s, animate: false }); const a = print(); Garden.stopAll(); window.GARDEN_STATE = { ...s, animate: false }; return new Promise((r) => { const e = document.createElement('script'); e.src = '/web/garden.js'; e.onload = () => r(a === print()); document.body.append(e); }); }, S({ watered: 0.7 }));
    expect(same).toBe(true);
  });
  test('a rebuilt page picks it up where it was and says nothing', async () => {
    await visit({ state: S() });
    await set(S({ watered: 0.7 }));
    const b = beatOf((await sent('beat'))[0]);
    await visit({ state: S({ watered: 0.7, event: b }) });
    const d = await debug();
    expect(d.tick - b.since).toBeLessThan(48);
    expect(d.items[0].event).toEqual(b);
    expect(await sent('beat')).toEqual([]);
    await page.waitForTimeout(4400);
    expect((await debug()).items[0]).toMatchObject({ event: null, shown: 0.7 });
    expect(await sent('beat')).toEqual([]);
    await page.reload(); // long over: the plain state at once
    expect((await debug()).items[0].event).toBeNull();
  });
  test('since null: starts on a fresh page and reports its tick', async () => {
    await visit({ state: S({ watered: 0.7, event: { from: 0.3, to: 0.7, since: null } }) });
    const b = beatOf((await sent('beat'))[0]);
    expect(typeof b.since).toBe('number');
    // a refresh worked out before Python heard about it must not start it again
    await set(S({ watered: 0.7, event: { from: 0.3, to: 0.7, since: null } }));
    await page.waitForTimeout(4400);
    await set(S({ watered: 0.7, event: { from: 0.3, to: 0.7, since: null } }));
    expect((await sent('beat')).length).toBe(1);
  });
  test('a report waits for pycmd, which Anki adds after the page loads', async () => {
    await visit({ state: S({ watered: 0.7, event: { from: 0.3, to: 0.7, since: null } }), pycmd: 'late' });
    expect((await debug()).waiting).toBe(1);
    await page.evaluate(() => { window.pycmd = window.bridge; });
    await page.waitForTimeout(300);
    expect((await sent('beat')).length).toBe(1);
  });
  test('a small rise only changes the picture', async () => {
    await visit({ state: S() });
    const to = await page.evaluate(() => { const w = GH.strip.wet; for (let x = 0.301; x < 1; x += 0.001) if (w(9, x) > w(9, 0.3)) return x - 0.002; });
    expect(to).toBeGreaterThan(0.3);
    await set(S({ watered: to }));
    expect((await debug()).items[0]).toMatchObject({ event: null, shown: to });
    expect(await sent('beat')).toEqual([]);
  });
  test('since null with nothing for the can to do: quiet, but reported', async () => {
    await visit({ state: S({ week: 1, watered: 0.5, event: { from: 0.4, to: 0.5, since: null } }) });
    expect(await page.evaluate(() => GH.strip.wet(1, 0.5) - GH.strip.wet(1, 0.4))).toBe(0);
    expect((await debug()).items[0]).toMatchObject({ event: null, shown: 0.5 });
    expect((await sent('beat')).map(beatOf)[0]).toMatchObject({ from: 0.4, to: 0.5 });
  });
  test('more reviews during a beat are watered in the next one', async () => {
    await visit({ state: S() });
    // as Python sends it: the second refresh was worked out before the first beat was reported
    await set(S({ watered: 0.6, event: { from: 0.3, to: 0.6, since: null } }));
    await set(S({ watered: 0.9, event: { from: 0.3, to: 0.9, since: null } }));
    await page.waitForTimeout(4600);
    const m = (await sent('beat')).map(beatOf);
    expect(m.map((b) => [b.from, b.to])).toEqual([[0.3, 0.6], [0.6, 0.9]]);
    expect(m[1].since - m[0].since).toBeGreaterThanOrEqual(48);
  });
  test('a new day starts again from dry', async () => {
    await visit({ state: S({ watered: 0.5 }) });
    await set(S({ day: '2026-12-25', watered: 0.6 }));
    expect((await sent('beat')).map(beatOf)[0]).toMatchObject({ from: 0, to: 0.6 });
    await set(S({ day: '2026-12-26', watered: 0 }));
    expect((await debug()).items[0]).toMatchObject({ event: null, shown: 0 });
  });
  test('a beat across midnight UTC, when the tick wraps, plays to its end', async () => {
    await visit({ state: S() }, { clock: new Date('2026-12-24T23:59:58Z') });
    await page.locator('canvas').hover();
    await set(S({ watered: 0.7 }));
    await page.clock.runFor(3000);
    const d = await debug();
    expect(d.tick).toBeLessThan(60);
    expect(d.items[0].event.since).toBeLessThan(0);
    expect(d.items[0].hover).toBeLessThan(0);
    await page.clock.runFor(2000);
    expect((await debug()).items[0]).toMatchObject({ event: null, shown: 0.7 });
    expect((await sent('beat')).length).toBe(1);
  });
});

describe('the pointer and the keyboard', () => {
  test('hover answers, click and keys open the garden, and it has a name', async () => {
    await visit({ state: S({ watered: 0.4 }) });
    const c = page.locator('canvas'), LABEL = await page.evaluate(() => Garden._.label(Garden.items[0].state));
    expect(LABEL).toContain('watering');
    expect(await c.evaluate((e) => [e.title, e.getAttribute('aria-label'), e.getAttribute('role'), getComputedStyle(e).cursor])).toEqual(['watering', 'Garden: ' + LABEL, 'button', 'pointer']);
    await c.hover();
    await page.waitForTimeout(400);
    expect((await debug()).items[0].hover).not.toBeNull();
    await page.mouse.move(5, 600);
    await page.waitForTimeout(900);
    expect((await debug()).items[0]).toMatchObject({ hover: null, left: null });
    await c.click();
    await page.keyboard.press('Tab');
    await c.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Space');
    expect((await sent('open')).length).toBe(3);
  });

  test('the pointer never brings gold: gold and cream on the house mean caught up', async () => {
    await visit({ state: S({ watered: 0.4 }) });
    const r = await page.evaluate(() => {
      const warm = [GH.C.cream, GH.C.gold].map(PX.u32), out = [];
      const count = (o) => { const g = new PX.Surface(264, 88); GH.strip.draw(g, 200, { rain: false, event: null, left: null, life: false, still: false, theme: 'light', ...o }); let n = 0; for (let i = 0; i < g.d.length; i++) if (warm.indexOf(g.d[i]) >= 0) n++; return n; };
      for (const week of [0, 4, 9, 16]) for (const hour of [6, 12, 20, 23]) for (const rain of [false, true]) { // not 17 to 19: that hour's own low sun is warm in the lower panes, and the open door leaves carry it
        const o = { week, hour, rain, watered: 0.5 }, rest = count({ ...o, hover: null }), half = count({ ...o, hover: 199 }), open = count({ ...o, hover: 150 });
        if (half > rest || open > rest) out.push({ week, hour, rain, rest, half, open });
      }
      const o = { week: 9, hour: 12, hover: null };
      return { out, earned: count({ ...o, watered: 1 }) > count({ ...o, watered: 0.5 }) + 1000 };
    });
    expect(r.out).toEqual([]);
    expect(r.earned).toBe(true); // the check can see gold when it is there
  });
});

describe('the loop', () => {
  test('idle ticks are not drawn', async () => {
    // a whole minute, on a set clock so that the count is the same every run
    for (const week of [4, 9, 16]) {
      await visit({ state: S({ week, watered: 0.7 }), kinds: 'strip,sill' }, { clock: new Date('2026-12-24T18:00:00Z') });
      const a = await debug();
      await page.clock.runFor(60000);
      const b = await debug();
      const [strip, sill] = b.items.map((it, i) => ({ drawn: it.drawn - a.items[i].drawn, skipped: it.skipped - a.items[i].skipped }));
      console.log(`one idle minute, 720 ticks, week ${week}:`, JSON.stringify({ strip, sill }));
      for (const it of [strip, sill]) {
        expect(it.drawn + it.skipped).toBeGreaterThan(710);
        expect(it.skipped).toBeGreaterThan(240); // design guide: still for at least a third of the time
      }
    }
  });
  test('in real time it keeps 12 ticks a second', async () => {
    await visit({ state: S({ watered: 0.7 }), kinds: 'strip,sill' });
    // A busy machine can stop the whole page for a moment, and no loop keeps time through that. So a bare loop runs beside
    // the garden's and counts the ticks that nobody could have kept; the time spent drawing shows that the garden is not the cause.
    await page.evaluate(() => {
      const bare = window.bare = { missed: 0, art: 0 }; let last = null;
      const next = () => setTimeout(() => requestAnimationFrame(() => { const f = Garden._.tickAt(Date.now()); if (last !== null && f > last + 1) bare.missed += f - last - 1; last = f; next(); }), Garden._.msToNextTick(Date.now()));
      next();
      for (const [o, k] of [[GH.sill, 'draw'], [GH.strip, 'draw']]) { const was = o[k]; o[k] = (...a) => { const t = performance.now(); was(...a); bare.art += performance.now() - t; }; }
    });
    const a = await debug();
    await page.waitForTimeout(4000);
    const [b, bare] = await page.evaluate(() => [Garden.debug(), window.bare]), n = b.tick - a.tick;
    expect(n).toBeGreaterThanOrEqual(47);
    expect(b.items[0].drawn + b.items[0].skipped - a.items[0].drawn - a.items[0].skipped).toBeGreaterThanOrEqual(n - 2 - bare.missed);
    expect(b.missed - a.missed).toBeLessThanOrEqual(2 + bare.missed);
    expect(bare.art).toBeLessThan(n * 1000 / 12 / 4); // a quarter of the time at the very most
  });
  test('busy() false really means the next tick is the same picture', async () => {
    await visit({ state: S() });
    const r = await page.evaluate(() => {
      const out = { quiet: 0, ticks: 0, wrong: [] }, A = new PX.Surface(GH.strip.w, GH.strip.h), B = new PX.Surface(GH.sill.w, GH.sill.h);
      const shot = (g, fn, f, o) => { g.ox = g.oy = 0; g._stack.length = 0; g.d.fill(0); fn(g, f, o); return g.d.slice(); };
      const eq = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
      for (const [name, g, fn, busy] of [['strip', A, GH.strip.draw, GH.strip.busy], ['sill', B, GH.sill.draw, GH.sill.busy]]) {
        for (const o of [{ week: 9, hour: 12, watered: 0.5 }, { week: 16, hour: 23, watered: 0.5 }, { week: 3.4, hour: 6, watered: 1 }, { week: 9, hour: 18, watered: 0.2, rain: true }, { week: 9, hour: 12, watered: 0.7, event: { from: 0.3, to: 0.7, since: -48 } },
          { week: 9.4, hour: 20, watered: 1, event: { from: 0.3, to: 1, since: 0 }, grew: { from: 7.5, since: 0 } },
          { week: 9.4, hour: 12, watered: 0.6, event: { from: 0.3, to: 0.6, since: 400 }, grew: { from: 7.5, since: 400 } }, { week: 9, hour: 12, watered: 0.5, hover: 200, left: 300 }]) {
          const st = { rain: false, event: null, hover: null, left: null, life: true, still: false, theme: 'light', ...o };
          let prev = shot(g, fn, 0, st);
          for (let f = 0; f < 1500; f++) { const next = shot(g, fn, f + 1, st); out.ticks++; if (!busy(f, st)) { out.quiet++; if (!eq(prev, next)) out.wrong.push([name, JSON.stringify(o), f]); } prev = next; }
        }
      }
      return { ...out, wrong: out.wrong.length, first: out.wrong.slice(0, 5) };
    });
    console.log('busy():', JSON.stringify(r));
    expect(r.wrong).toBe(0);
  });
  test('a hidden page stops, holds a new state, and plays its beat when it is seen', async () => {
    await visit({ state: S(), kinds: 'strip,sill' });
    await page.evaluate(() => hide(true));
    const a = await debug();
    expect(a.loops).toBe(0);
    await set(S({ watered: 0.8 }));
    await page.waitForTimeout(1000);
    const b = await debug();
    expect(b.drawn).toBe(a.drawn);
    expect(await sent('beat')).toEqual([]);
    await page.evaluate(() => hide(false));
    const c = await debug();
    expect(c.loops).toBe(1);
    expect(c.items[0].event).toMatchObject({ from: 0.3, to: 0.8 });
    expect(c.items[1].event).toMatchObject({ from: 0.3, to: 0.8 });
  });
  test('the light follows the clock on screen', async () => {
    await visit({ state: S({ hour: null }), kinds: 'strip,sill' }, { clock: new Date('2026-12-24T16:59:50-06:00'), timezoneId: 'America/Chicago' });
    const a = await debug();
    expect(a.light).toBe(0);
    await page.clock.runFor(12000);
    const b = await debug();
    expect(b.light).toBe(1);
    expect(b.items.map((i) => i.light)).toEqual([1, 1]);
  });
});

describe('motion off', () => {
  const cases = [['the setting', S({ animate: false }), {}], ['the system', S(), { reducedMotion: 'reduce' }]];
  for (const [name, state, ctx] of cases) test(name + ': stills only, events land at their end', async () => {
    const left = 60000 - Date.now() % 60000;
    if (left < 5000) await Bun.sleep(left + 50); // a still is drawn again when the minute turns, and that is not what is counted here
    await visit({ state, kinds: 'strip,sill' }, ctx);
    const a = await debug();
    expect(a.loops).toBe(0);
    await page.waitForTimeout(700);
    expect((await debug()).drawn).toBe(a.drawn);
    const before = await page.evaluate(() => print());
    await set({ ...state, watered: 0.8 });
    const b = await debug();
    expect(b.items.map((i) => [i.event, i.shown])).toEqual([[null, 0.8], [null, 0.8]]);
    expect((await sent('beat')).map(beatOf)[0]).toMatchObject({ from: 0.3, to: 0.8 });
    expect(b.items[0].drawn - a.items[0].drawn).toBe(1);
    expect(await page.evaluate(() => print())).not.toBe(before);
    // the pointer still gets an answer, held
    const calm = await page.evaluate(() => print());
    await page.evaluate(() => Garden.items[0].canvas.dispatchEvent(new PointerEvent('pointerenter')));
    expect(await page.evaluate(() => print())).not.toBe(calm);
    await page.evaluate(() => Garden.items[0].canvas.dispatchEvent(new PointerEvent('pointerleave')));
    expect(await page.evaluate(() => print())).toBe(calm);
    expect((await debug()).loops).toBe(0);
  });
  test('redrawn once a minute, so the light still moves', async () => {
    await visit({ state: S({ animate: false, hour: null }) }, { clock: new Date('2026-12-24T16:59:30-06:00'), timezoneId: 'America/Chicago' });
    const a = await debug();
    await page.clock.runFor(150000);
    const b = await debug();
    expect(b.drawn - a.drawn).toBe(3);
    expect([a.light, b.light]).toEqual([0, 1]);
  });
  test('switched back on it runs again', async () => {
    await visit({ state: S({ animate: false }) });
    await set(S());
    expect((await debug()).loops).toBe(1);
  });
});

describe('size', () => {
  /** The strip in the screenshot against the canvas, pixel for pixel. */
  const place = () => page.evaluate(() => { const it = Garden.items[0], r = it.canvas.getBoundingClientRect(), h = document.getElementById('host')?.getBoundingClientRect(); return { left: r.left, top: r.top, w: r.width, h: r.height, art: it.canvas.width, dpr: devicePixelRatio, host: h && [h.left, h.width], over: document.documentElement.scrollWidth - innerWidth }; });
  test('whole device pixels and centred, however the parent lays it out', async () => {
    for (const dsf of [1, 1.25, 1.5, 2]) for (const host of ['', 'display:flex;justify-content:center', 'text-align:-webkit-center', 'padding:0 15px;width:777px']) {
      await visit({ state: S(), host }, { deviceScaleFactor: dsf });
      const p = await place(), px = (p.w / p.art) * p.dpr;
      expect(Math.abs(px - Math.round(px))).toBeLessThan(0.01);
      expect(Math.abs(p.left * p.dpr - Math.round(p.left * p.dpr))).toBeLessThan(0.05);
      expect(Math.abs(p.left + p.w / 2 - (p.host[0] + p.host[1] / 2))).toBeLessThan(1);
      expect(p.over).toBe(0);
    }
  });
  test('a narrow parent crops both ends alike, and a resize refits at once', async () => {
    await visit({ state: S({ animate: false }) }, { viewport: { width: 390, height: 700 } });
    const p = await place();
    expect([p.art, p.w, p.over]).toEqual([194, 388, 0]);
    const same = await page.evaluate(() => {
      const it = Garden.items[0], full = new PX.Surface(264, 88), o = { week: 9, hour: 12, watered: 0.3, rain: false, event: null, hover: null, left: null, life: false, still: true };
      GH.strip.draw(full, 0, o);
      const d = new Uint32Array(it.ctx.getImageData(0, 0, 194, 88).data.buffer);
      let bad = 0; for (let y = 0; y < 88; y++) for (let x = 0; x < 194; x++) if (d[y * 194 + x] !== full.d[y * 264 + x + 35]) bad++;
      return bad;
    });
    expect(same).toBe(0);
    await page.setViewportSize({ width: 800, height: 700 });
    await page.waitForTimeout(100);
    expect((await place()).art).toBe(264);
    await page.evaluate(() => { document.getElementById('host').style.width = '300px'; }); // no window resize here
    await page.waitForTimeout(100);
    expect((await place()).art).toBe(150);
  });
  test('moved to a screen with another pixel ratio it refits, and still runs one loop', async () => {
    await visit({ state: S(), host: 'width:400px' });
    await page.evaluate(() => Object.defineProperty(window, 'devicePixelRatio', { configurable: true, get: () => 1.25 }));
    await page.waitForTimeout(300);
    const from = await debug(), a = from.items[0];
    expect(a.scale * 1.25).toBe(3);
    await page.waitForTimeout(2000);
    const to = await debug(), b = to.items[0];
    expect(b.drawn + b.skipped - a.drawn - a.skipped).toBeLessThanOrEqual(to.tick - from.tick + 2);
  });
});
