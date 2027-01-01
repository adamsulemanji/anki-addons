/* When the page stands still: asleep behind another app, dozing, and what is written to the canvas. */
import { describe, expect, test } from 'bun:test';
import { S, beatOf, debug, open, page, sent, set, url, useBrowser, visit } from './browser.js';

useBrowser();

describe('asleep: Anki is not the app in front', () => {
  const NOON = new Date('2026-12-24T18:00:00Z'), clock = { clock: NOON };
  const run = (ticks) => page.clock.runFor(ticks * 250 / 3);
  const awake = (v) => page.evaluate((v) => Garden.setAwake(v), v);
  const prints = () => page.evaluate(() => Garden.items.map((it, i) => print(i)));
  /** What a page that never slept has on screen now. */
  const sameAs = async (state, kinds) => { const now = await prints(), at = new Date(+NOON + (await page.evaluate(() => Date.now())) - +NOON - 40); await visit({ state, kinds }, { clock: at }); expect(now).toEqual(await prints()); };
  /** 600 ticks go by: nothing is drawn and nothing is said. Counts what reaches the canvases, not only what the runtime says it drew. */
  const still = async () => {
    await page.evaluate(() => { window.puts = 0; const p = CanvasRenderingContext2D.prototype; if (!p.was) { p.was = p.putImageData; p.putImageData = function (...a) { window.puts++; return p.was.apply(this, a); }; } });
    const a = await debug(), pics = await prints(), said = await page.evaluate(() => sent.length);
    await run(600);
    const b = await debug();
    expect(b.tick - a.tick).toBe(600);
    expect([await page.evaluate(() => puts), b.drawn - a.drawn, b.skipped - a.skipped, b.loops, b.awake]).toEqual([0, 0, 0, 0, false]);
    expect(await prints()).toEqual(pics);
    expect(await page.evaluate(() => sent.length)).toBe(said);
  };
  const plain = S({ watered: 0.6 });

  test('idle: stands still, and wakes on the right tick at once', async () => {
    await visit({ state: plain, kinds: 'strip,sill' }, clock);
    expect((await debug()).awake).toBe(true);
    await run(30); await awake(false);
    await still();
    const a = await debug();
    await awake(true);
    const b = await debug();
    expect([b.awake, b.loops, b.drawn - a.drawn]).toEqual([true, 1, 2]);
    await awake(true); // said twice
    expect((await debug()).drawn).toBe(b.drawn);
    await run(3);
    expect((await debug()).tick).toBe(b.tick + 3);
    await sameAs(plain, 'strip,sill');
  });
  test('in the middle of a beat: that frame is held, and the rest of the beat is over by the time it wakes', async () => {
    await visit({ state: S(), kinds: 'strip' }, clock);
    await set(S({ watered: 0.7 }));
    await run(15); await awake(false);
    const { event } = (await debug()).items[0];
    expect(await page.evaluate((event) => { const g = new PX.Surface(264, 88), it = Garden.items[0]; GH.strip.draw(g, event.since + 15, { week: 9, hour: 12, watered: 0.7, rain: false, life: true, still: false, event, hover: null, left: null, theme: 'light' }); const d = new Uint32Array(it.ctx.getImageData(0, 0, 264, 88).data.buffer); return g.d.every((v, i) => v === d[i]); }, event)).toBe(true);
    await still();
    await awake(true);
    expect((await debug()).items[0]).toMatchObject({ event: null, shown: 0.7 });
    expect((await sent('beat')).length).toBe(1);
  });
  test('a short sleep in a beat: it carries on where the clock is', async () => {
    await visit({ state: S(), kinds: 'strip' }, clock);
    await set(S({ watered: 0.7 }));
    await run(9); await awake(false); await run(12); await awake(true);
    const d = await debug();
    expect(d.tick - d.items[0].event.since).toBe(21);
    expect((await sent('beat')).length).toBe(1);
  });
  test('more owed during a beat does not start when the beat runs out asleep', async () => {
    await visit({ state: S(), kinds: 'strip' }, clock);
    await set(S({ watered: 0.5 })); await set(S({ watered: 0.8 }));
    await run(9); await awake(false);
    await still();
    await page.evaluate(() => { document.getElementById('host').style.width = '300px'; }); // a resized canvas is blank: it must be drawn, and only that
    await page.waitForTimeout(100); await run(3);
    const d = await debug();
    expect(d.items[0]).toMatchObject({ width: 150, event: { from: 0.3, to: 0.5 } });
    expect((await sent('beat')).length).toBe(1);
    await still();
    await awake(true);
    expect((await debug()).items[0].event).toMatchObject({ from: 0.5, to: 0.8 });
    expect((await sent('beat')).length).toBe(2);
  });
  test('a state that arrives asleep waits, and plays on waking', async () => {
    await visit({ state: S(), kinds: 'strip,sill' }, clock);
    await run(3); await awake(false);
    const a = await debug();
    for (const watered of [0.5, 0.8]) await set(S({ watered, event: { from: 0.3, to: watered, since: null } }));
    expect((await debug()).drawn).toBe(a.drawn);
    expect((await debug()).items.map((i) => [i.pending, i.shown])).toEqual([[true, 0.3], [true, 0.3]]);
    await still();
    await awake(true);
    const { tick, items } = await debug();
    expect(items[0].event).toEqual({ from: 0.3, to: 0.8, since: tick });
    expect(items[1].event).toEqual({ from: 0.3, to: 0.8, since: tick });
    expect((await sent('beat')).map(beatOf)).toEqual([{ from: 0.3, to: 0.8, since: tick }]);
  });
  test('built asleep: the picture from before what is owed, and everything plays on waking', async () => {
    await visit({ asleep: '1', state: S({ watered: 0.8, week: 9.4, event: { from: 0.3, to: 0.8, since: null } }) }, clock);
    const d = await debug();
    expect([d.awake, d.loops, d.items.map((i) => [i.drawn, i.shown])]).toEqual([false, 0, [[1, 0.3]]]);
    await still();
    expect(await page.evaluate(() => sent)).toEqual([]);
    await awake(true);
    const w = await debug();
    expect(w.items[0].event).toEqual({ from: 0.3, to: 0.8, since: w.tick });
    expect((await sent('beat')).length).toBe(1);
  });
  test('hidden and asleep are one thing: it takes both to wake', async () => {
    await visit({ state: S(), kinds: 'strip' }, clock);
    await awake(false); await page.evaluate(() => hide(true));
    await awake(true);
    expect((await debug()).loops).toBe(0);
    await awake(false); await page.evaluate(() => hide(false));
    await still();
    await awake(true);
    expect((await debug()).loops).toBe(1);
  });
  test('with motion off the minute stops too', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip,sill' }, clock);
    await awake(false);
    await set(S({ animate: false, watered: 0.8 }));
    await still(); await still();
    await awake(true);
    expect((await debug()).items.map((i) => [i.shown, i.drawn])).toEqual([[0.8, 2], [0.8, 2]]);
    await page.clock.runFor(61000);
    expect((await debug()).items[0].drawn).toBe(3);
  });
  test('the pointer comes and goes unanswered; on waking the doors are where they should be', async () => {
    await visit({ state: S(), kinds: 'strip' }, clock);
    await awake(false);
    const c = page.locator('canvas'), { drawn } = await debug();
    await c.hover();
    expect((await debug()).drawn).toBe(drawn);
    await still();
    await c.click(); // clicking still opens the garden
    expect((await sent('open')).length).toBe(1);
    await awake(true);
    const d = await debug();
    expect(d.items[0].hover).toBe(d.tick);
    await run(12); await awake(false); await page.mouse.move(5, 600); await awake(true); await run(12);
    expect((await debug()).items[0]).toMatchObject({ hover: null, left: null });
  });
  test('asleep across midnight UTC: what waited still plays', async () => {
    await visit({ state: S(), kinds: 'strip,sill' }, { clock: new Date('2026-12-24T23:59:50Z') });
    await awake(false);
    await set(S({ watered: 0.8, event: { from: 0.3, to: 0.8, since: null } }));
    await run(240);
    await awake(true);
    const { tick, items } = await debug();
    expect(tick).toBeLessThan(200);
    expect([items[0].event.since, items[1].event.since]).toEqual([tick, tick]);
  });
  test('asleep from the afternoon to the next morning: nothing from yesterday is left over', async () => {
    await visit({ state: S(), kinds: 'strip' }, { clock: new Date('2026-12-24T21:00:00Z') });
    await set(S({ watered: 0.8 }));
    await page.locator('canvas').hover();
    await run(60); await awake(false);
    await page.clock.fastForward(17 * 3600 * 1000);
    await page.mouse.move(5, 600);
    await awake(true); await run(12);
    expect((await debug()).items[0]).toMatchObject({ hover: null, left: null, event: null, shown: 0.8 });
    const state = S({ watered: 0.8 });
    const got = await prints();
    await visit({ state, kinds: 'strip' }, { clock: new Date('2026-12-25T14:00:06Z') });
    expect(got).toEqual(await prints());
  });
});

describe('what reaches the canvas', () => {
  const NOON = new Date('2026-12-24T18:00:00Z'), clock = { clock: NOON }, run = (ticks) => page.clock.runFor(ticks * 250 / 3);
  /** On every canvas: is what is shown what the art was last asked for, and how often was the canvas really written to? */
  const watch = () => page.evaluate(() => {
    window.puts = {}; const p = CanvasRenderingContext2D.prototype; if (!p.was) p.was = p.putImageData;
    p.putImageData = function (...a) { const k = this.canvas.dataset.garden; window.puts[k] = (window.puts[k] || 0) + 1; return p.was.apply(this, a); };
    window.shows = () => Garden.items.every((it) => { const d = new Uint32Array(it.ctx.getImageData(0, 0, it.canvas.width, it.canvas.height).data.buffer); return d.some((v) => v) && it.surface.d.every((v, i) => v === d[i]); });
  });
  /** The canvases against a page built just now with the same state. */
  const asNew = async (state, o = {}) => {
    const got = await page.evaluate(() => Garden.items.map((it, i) => print(i))), now = await page.evaluate(() => Date.now()), size = page.viewportSize();
    await visit({ state: { ...state, event: null }, kinds: 'strip,sill' }, { clock: new Date(now - 40), viewport: size, ...o });
    expect(got).toEqual(await page.evaluate(() => Garden.items.map((it, i) => print(i))));
  };

  for (const [name, o] of Object.entries({ day: { watered: 0.7 }, night: { watered: 0.7, hour: 23 }, rain: { rain: true } })) test('an idle minute, ' + name + ': a picture is written when it is another one, and only then', async () => {
    const state = S(o);
    await visit({ state, kinds: 'strip,sill' }, clock);
    await watch();
    const a = await debug();
    await run(720);
    const b = await debug(), puts = await page.evaluate(() => window.puts);
    // counted from the art alone: ticks whose picture is not the one before
    const want = await page.evaluate(([from, to, s]) => {
      const q = { hour: s.hour, week: s.week, watered: s.watered, rain: s.rain, life: true, still: false, event: null, hover: null, left: null, theme: 'light' };
      return [GH.strip, GH.sill].map(({ w, h, draw }) => {
        let last = null, n = 0;
        for (let f = from; f <= to; f++) { const g = new PX.Surface(w, h); draw(g, f, q); if (last && g.d.some((v, i) => v !== last[i])) n++; last = g.d; }
        return n;
      });
    }, [a.tick, b.tick, state]);
    expect(b.tick - a.tick).toBe(720);
    expect(b.items.map((it, i) => it.written - a.items[i].written)).toEqual(want);
    expect([puts.strip, puts.sill || 0]).toEqual(want);
    expect(b.written - a.written).toBe(want[0] + want[1]);
    b.items.forEach((it, i) => expect(it.drawn - a.items[i].drawn).toBeGreaterThanOrEqual(want[i]));
    if (name === 'day') expect(want[0]).toBeLessThan((b.items[0].drawn - a.items[0].drawn) * 0.85); // it is worth having
    if (name === 'rain') expect(want).toEqual([720, want[1]]);
  });
  test('the first picture is written, and with motion off a minute that changes nothing writes nothing', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip,sill' }, clock);
    expect((await debug()).items.map((i) => [i.drawn, i.written])).toEqual([[1, 1], [1, 1]]);
    await page.clock.runFor(61000);
    expect((await debug()).items.map((i) => [i.drawn, i.written])).toEqual([[2, 1], [2, 1]]);
    await set(S({ animate: false, watered: 1 }));
    expect((await debug()).items.map((i) => [i.drawn, i.written])).toEqual([[3, 2], [3, 2]]);
  });
  test('never a stale picture: states, theme, size, sleep and a lost canvas', async () => {
    const s = S({ watered: 0.6 });
    await visit({ state: s, kinds: 'strip,sill' }, clock);
    await watch();
    const ok = async () => { await run(3); expect(await page.evaluate(() => shows())).toBe(true); };
    for (const o of [{ watered: 0.2 }, { watered: 0.6 }, { watered: 0.6, hour: 23 }, { watered: 0.6 }, { watered: 0.6, week: 4 }, { watered: 0.6, rain: true }, { watered: 0.6 }]) { await set(S(o)); await ok(); }
    await page.evaluate(() => document.body.classList.add('nightMode')); await ok();
    await page.evaluate(() => document.body.classList.remove('nightMode')); await ok();
    for (const width of [420, 1000]) { await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(150); await ok(); }
    await page.evaluate(() => Garden.setAwake(false)); await set(S({ watered: 0.1 })); await ok();
    await page.evaluate(() => Garden.setAwake(true)); await ok();
    await page.evaluate(() => Garden.items.forEach((it) => { it.ctx.clearRect(0, 0, 999, 999); it.canvas.dispatchEvent(new Event('contextrestored')); }));
    expect(await page.evaluate(() => shows())).toBe(true); // at once, though the picture is the same
    await asNew(S({ watered: 0.1 }));
  });
  test('a canvas that grows past its first size is written whole', async () => {
    await visit({ state: S({ animate: false }) }, { ...clock, viewport: { width: 300, height: 700 } });
    await watch();
    for (const [width, art] of [[1000, 264], [300, 150], [1000, 264]]) {
      const n = (await debug()).written;
      await page.setViewportSize({ width, height: 700 }); await page.waitForTimeout(150);
      const d = await debug();
      expect([d.items[0].width, d.written - n, d.errors, await page.evaluate(() => shows())]).toEqual([art, 1, 0, true]);
    }
  });
  test('a picture that comes back is written again', async () => {
    const at = (watered) => S({ watered, animate: false });
    await visit({ state: at(0.2) }, clock);
    const first = await page.evaluate(() => print()), n = (await debug()).written;
    await set(at(0.8)); const other = await page.evaluate(() => print());
    await set(at(0.2));
    expect([other === first, await page.evaluate(() => print()) === first, (await debug()).written - n]).toEqual([false, true, 2]);
  });
});

describe('dozing: nobody has touched the page for a while', () => {
  const NOON = new Date('2026-12-24T18:00:00Z'), clock = { clock: NOON }, run = (ticks) => page.clock.runFor(ticks * 250 / 3), MIN = 720;
  const plain = (o) => S({ watered: 0.6, ...o });
  const dozing = async () => (await debug()).dozing;
  /** ten minutes: nothing is drawn, written or said */
  const still = async () => {
    const pics = () => page.evaluate(() => Garden.items.map((it, i) => print(i)).concat(sent.length)), a = await debug(), p = await pics();
    await page.evaluate(() => { window.puts = 0; const c = CanvasRenderingContext2D.prototype; if (!c.was) c.was = c.putImageData; c.putImageData = function (...x) { window.puts++; return c.was.apply(this, x); }; });
    await run(10 * MIN);
    const b = await debug();
    expect([b.dozing, b.loops, b.drawn - a.drawn, b.written - a.written, b.skipped - a.skipped, await page.evaluate(() => window.puts)]).toEqual([true, 0, 0, 0, 0, 0]);
    expect(await pics()).toEqual(p);
  };

  test('after three minutes', async () => {
    await visit({ state: plain() }, clock);
    await run(3 * MIN - 24);
    expect([await dozing(), (await debug()).loops]).toEqual([false, 1]);
    await run(MIN);
    expect([await dozing(), (await debug()).loops]).toEqual([true, 0]);
    await still();
  });
  test('it settles on an empty stage: no visitor is left standing', async () => {
    for (const start of [250, 565]) {
      await visit({ state: plain(), doze: 1000 }, { clock: new Date(+NOON + start * 250 / 3) }); // in the middle of a visit
      await page.evaluate(() => { GH.moments.at = () => null; }); // a cat on the roof may stay: see moments.test.js
      await run(24); expect(await dozing()).toBe(false);
      await run(MIN); expect(await dozing()).toBe(true);
      const { left } = await page.evaluate(() => { // the stopped picture, against the same tick with nobody about
        const it = Garden.items[0], f = it.checked, w = it.surface.w, g = new PX.Surface(w, it.surface.h), o = { week: 9, watered: 0.6, hour: 12, rain: false, life: false, still: false, event: null, hover: null, left: null, theme: 'light' };
        GH.strip.draw(g, f, o);
        let left = 0; g.d.forEach((v, i) => { if (v !== it.surface.d[i]) left++; }); return { left };
      });
      expect(left).toBe(0);
    }
  });
  test('every touch wakes it and starts the wait again', async () => {
    await visit({ state: plain(), kinds: 'strip,sill', doze: 20000 }, clock);
    const touches = { pointermove: () => page.mouse.move(300 + Math.random() * 300, 500), pointerdown: () => page.mouse.down(), wheel: () => page.mouse.wheel(0, 10), keydown: () => page.keyboard.press('a'), touchstart: () => page.evaluate(() => document.body.dispatchEvent(new Event('touchstart', { bubbles: true }))) };
    for (const [name, touch] of Object.entries(touches)) {
      await run(2 * MIN);
      expect([name, await dozing()]).toEqual([name, true]);
      await page.evaluate((type) => { window.got = 0; window.addEventListener(type, () => window.got++, { once: true }); }, name);
      const a = await debug();
      await touch(); await page.waitForFunction(() => window.got);
      const b = await debug();
      expect([name, b.dozing, b.loops, b.items[0].drawn - a.items[0].drawn]).toEqual([name, false, 1, 1]); // now, not a tick later
      await run(225); // not yet twenty seconds
      expect([name, await dozing()]).toEqual([name, false]);
    }
    // touched all along, it never dozes
    for (let i = 0; i < 12; i++) { await page.mouse.move(100 + i, 500); await page.waitForTimeout(20); await run(180); expect(await dozing()).toBe(false); }
  });
  test('Anki coming to the front, or the page into view, wakes it too', async () => {
    await visit({ state: plain(), doze: 20000 }, clock);
    const away = { awake: (v) => page.evaluate((v) => Garden.setAwake(v), v), shown: (v) => page.evaluate((v) => hide(!v), v) };
    for (const go of Object.values(away)) {
      await run(2 * MIN); expect(await dozing()).toBe(true);
      await page.evaluate(() => Garden.setAwake(true)); // no news
      expect(await dozing()).toBe(true);
      await go(false);
      await page.mouse.move(200 + Math.random() * 99, 500); await page.waitForTimeout(30); // a touch does not wake what is asleep for another reason
      expect((await debug()).loops).toBe(0);
      await run(2 * MIN); await go(true);
      expect([await dozing(), (await debug()).loops]).toEqual([false, 1]);
      await run(225); expect(await dozing()).toBe(false);
    }
  });
  test('a beat plays to its end first', async () => {
    await visit({ state: S(), doze: 59000 }, clock); // runs out eight ticks into the beat
    await run(700);
    expect(await dozing()).toBe(false);
    await set(S({ watered: 0.5 })); // it plays across the start of a minute, where the page would otherwise settle
    await set(S({ watered: 0.8 })); // and more is owed after it
    for (let i = 0; i < 31; i++) { await run(3); const d = await debug(); expect([d.dozing, !!d.items[0].event]).toEqual([false, true]); }
    await run(6);
    const d = await debug();
    expect([d.dozing, d.items[0].event, d.items[0].shown]).toEqual([true, null, 0.8]); // a beat ends on an empty stage
    expect((await sent('beat')).length).toBe(2);
    await still();
  });
  test('a state that arrives waits, and plays on waking', async () => {
    await visit({ state: S(), kinds: 'strip,sill', doze: 1000 }, clock);
    await run(MIN + 24); expect(await dozing()).toBe(true);
    await set(S({ watered: 0.7, event: { from: 0.3, to: 0.7, since: null } }));
    expect((await debug()).items.map((i) => [i.pending, i.shown])).toEqual([[true, 0.3], [true, 0.3]]);
    await still();
    expect((await sent('beat')).length).toBe(0);
    await page.mouse.move(500, 600); await page.waitForFunction(() => !Garden.debug().dozing);
    const { tick, items } = await debug();
    expect(items[0].event).toEqual({ from: 0.3, to: 0.7, since: tick });
    expect(items[1].event).toEqual({ from: 0.3, to: 0.7, since: tick });
    expect((await sent('beat')).length).toBe(1);
  });
  test('resized while dozing it is drawn as it stood, and dozes on', async () => {
    await visit({ state: plain(), doze: 1000 }, clock);
    await run(MIN + 24);
    const a = await debug();
    await page.setViewportSize({ width: 300, height: 700 }); await page.waitForTimeout(150);
    const b = await debug();
    expect([b.dozing, b.loops, b.items[0].width, b.written - a.written]).toEqual([true, 0, 150, 1]);
    await still();
  });
  test('the pointer that wakes it opens the doors', async () => {
    await visit({ state: plain(), doze: 1000 }, clock);
    await run(MIN + 24); expect(await dozing()).toBe(true);
    await page.locator('canvas').hover(); await page.waitForFunction(() => !Garden.debug().dozing);
    const d = await debug();
    expect(d.items[0].hover).toBe(d.tick);
  });
  test('0 is never, and with motion off nothing changes', async () => {
    await visit({ state: plain(), doze: 0 }, clock);
    await run(15 * MIN);
    expect([await dozing(), (await debug()).loops]).toEqual([false, 1]);
    await visit({ state: plain({ animate: false }), doze: 1000 }, clock);
    const a = await debug();
    await page.clock.runFor(5 * 60000);
    const b = await debug();
    expect([b.dozing, b.drawn - a.drawn]).toEqual([false, 5]); // still one look a minute
  });
  test('stopAll lets go of every listener, and there is one of each', async () => {
    await open();
    await page.addInitScript(() => { window.on = {}; window.how = []; const T = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart'], a = window.addEventListener, r = window.removeEventListener;
      window.addEventListener = function (t, f, o) { if (T.includes(t) && o && o.passive) window.on[t] = (window.on[t] || 0) + 1; else if (T.includes(t) && /garden\.js/.test(new Error().stack)) window.how.push(t); return a.call(window, t, f, o); };
      window.removeEventListener = function (t, f, o) { if (T.includes(t) && o && o.passive) window.on[t]--; return r.call(window, t, f, o); }; });
    await page.goto(url({ state: plain(), kinds: 'strip,sill' }));
    await page.addScriptTag({ url: '/web/garden.js' });
    expect(await page.evaluate(() => [window.on, window.how])).toEqual([{ pointermove: 1, pointerdown: 1, wheel: 1, keydown: 1, touchstart: 1 }, []]); // all passive
    await page.evaluate(() => Garden.stopAll());
    expect(await page.evaluate(() => Object.values(window.on))).toEqual([0, 0, 0, 0, 0]);
  });
});
