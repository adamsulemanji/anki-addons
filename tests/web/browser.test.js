/* The runtime in a real Chrome, with the real art.
 * GARDEN_ART_DIR=<folder> runs it against another copy of the art files (garden.js always comes from src).
 * scales.js next to this looks at display scales. */
import { afterAll, afterEach, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import { chromium } from 'playwright-core';
import { S, query, serve } from './serve.js';

setDefaultTimeout(60000);
let server, browser, page, errors;

const url = (q) => query(server, q);
const debug = () => page.evaluate(() => Garden.debug());
const sent = (kind) => page.evaluate((k) => window.sent.filter((m) => m.startsWith('garden:' + k)), kind);
const set = (s) => page.evaluate((x) => Garden.setState(x), s);
const beatOf = (m) => JSON.parse(m.slice('garden:beat:'.length));

async function visit(q, opts = {}) {
  const { clock, ...ctx } = opts;
  if (page) await page.context().close();
  const context = await browser.newContext({ viewport: { width: 1000, height: 700 }, ...ctx });
  page = await context.newPage();
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  if (clock) { await page.clock.install({ time: +clock - 1000 }); await page.clock.pauseAt(+clock + 40); } // time stands still but for clock.runFor(), and half way between two ticks, when this one has been drawn
  await page.goto(url(q));
  await page.evaluate(() => {
    const hash = (d) => { let h = 0; for (const v of d) h = (Math.imul(h, 31) + v) | 0; return h; };
    // a cheap fingerprint of what is on a canvas, and of what the garden's art draws for a tick and options
    window.print = (i = 0) => { const it = Garden.items[i]; return hash(new Uint32Array(it.ctx.getImageData(0, 0, it.canvas.width, it.canvas.height).data.buffer)); };
    window.scene = (f, o) => { const g = new PX.Surface(GH.W, GH.H); GH.scene(g, f, { hour: 12, rain: false, life: true, ...o }); return hash(g.d); };
    window.hide = (v) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
  });
}

beforeAll(async () => {
  server = serve();
  browser = await chromium.launch({ channel: 'chrome' });
});
afterEach(() => expect(errors).toEqual([]));
afterAll(async () => { await browser?.close(); server?.stop(true); });

describe('mounting', () => {
  test('both canvases are painted before the page has finished parsing', async () => {
    await visit({ state: S(), kinds: 'strip,window' });
    const r = await page.evaluate(() => ({ at: window.atParse, filled: Garden.items.map((it) => { const d = it.ctx.getImageData(0, 0, it.canvas.width, it.canvas.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) n += d[i] === 255; return n; }) }));
    expect(r.at.items.map((i) => [i.kind, i.drawn])).toEqual([['strip', 1], ['window', 1]]);
    expect(r.filled[0]).toBeGreaterThan(8000);
    expect(r.filled[1]).toBe(320 * 180);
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

describe('the garden window', () => {
  const NOON = new Date('2026-12-24T18:00:00Z');
  const W = async () => (await debug()).items[0];
  const run = (ticks) => page.clock.runFor(ticks * 250 / 3); // in threes, to stay on whole milliseconds
  /** Is the picture on screen the one the art draws for this tick and these options? */
  const shows = (o) => page.evaluate((o) => print() === scene(Garden.debug().tick, o), o);
  const opened = S({ week: 9.4, watered: 0.6, seen: { watered: 0.3, week: 7 } });

  test('an opening: growth, then the settle, played to the end whatever Python pushes meanwhile', async () => {
    await visit({ kinds: 'window', state: opened }, { clock: NOON });
    const play = (await W()).play, t0 = (await debug()).tick;
    expect(play).toMatchObject({ since: t0, grow: { from: 7, since: t0 }, event: { from: 0.3, to: 0.6, since: t0 } });
    const seq = await page.evaluate((p) => GH.sceneSequence(9.4, p), play), tail = await page.evaluate(() => GH.SCENE_TAIL);
    expect([seq.growEnd > t0, seq.settleStart, seq.settleEnd > seq.settleStart, seq.end]).toEqual([true, seq.growEnd, true, play.end]);
    expect(play.until).toBe(play.end + tail);
    // told at the first paint
    expect(await sent('seen')).toEqual(['garden:seen:{"watered":0.6,"week":9.4}']);
    await run(3);
    // the refresh comes back: `seen` is now the same as the rest, the week a little later, and the push is repeated until it is answered
    const pushed = S({ week: 9.41, watered: 0.6, seen: { watered: 0.6, week: 9.4 } });
    for (let i = 0; i < 3; i++) { await set(pushed); await run(3); }
    let wrong = 0, pictures = new Set();
    const o = { week: 9.4, watered: 0.6, grow: play.grow, event: play.event };
    for (let t = (await debug()).tick; t < play.end; t += 3) {
      if (!(await shows(o))) wrong++;
      pictures.add(await page.evaluate(() => print()));
      await run(3);
    }
    expect(wrong).toBe(0);
    expect(pictures.size).toBeGreaterThan(40); // it did move
    // afterwards: the plain garden, and no second round
    for (let t = 0; t < tail + 60; t += 12) { expect((await W()).playing).toBe(false); await run(12); }
    expect((await W()).play).toBeNull();
    expect(await shows({ week: 9.41, watered: 0.6 })).toBe(true);
    expect(await sent('seen')).toEqual(['garden:seen:{"watered":0.6,"week":9.4}', 'garden:seen:{"watered":0.6,"week":9.41}']);
    expect(await sent('beat')).toEqual([]);
  });
  test('opened again after that: the plain picture', async () => {
    await visit({ kinds: 'window', state: S({ week: 9.41, watered: 0.6, seen: { watered: 0.6, week: 9.41 } }) }, { clock: NOON });
    expect((await W()).play).toBeNull();
    expect(await shows({ week: 9.41, watered: 0.6 })).toBe(true);
    await run(60);
    expect((await W()).play).toBeNull();
    expect(await shows({ week: 9.41, watered: 0.6 })).toBe(true);
  });
  test('the scene is told of a sequence until its tail is over, and never of a light', async () => {
    await visit({ kinds: 'window', state: opened }, { clock: NOON });
    await page.evaluate(() => { const was = GH.scene; window.calls = []; GH.scene = function (g, f, o) { calls.push([f, !!o.event, !!o.grow, 'light' in o]); return was(g, f, o); }; });
    const { until } = (await W()).play;
    await run(until - (await debug()).tick + 60);
    const calls = await page.evaluate(() => window.calls);
    expect(calls.filter((c) => c[3])).toEqual([]);
    expect(calls.filter(([f, ev, gr]) => ev !== f < until || gr !== f < until)).toEqual([]);
    expect(calls.at(-1)[0]).toBeGreaterThan(until);
  });
  test('more reviews during the settle: one more settle, after it, from where it ended', async () => {
    await visit({ kinds: 'window', state: S({ watered: 0.5 }) }, { clock: NOON });
    const first = (await W()).play;
    await run(12);
    await set(S({ watered: 0.65, seen: { watered: 0.5, week: 9 } }));
    await run(12);
    await set(S({ watered: 0.8, seen: { watered: 0.5, week: 9 } }));
    expect((await W()).play).toEqual(first);
    expect((await sent('seen')).length).toBe(1); // not shown yet, so not said
    const plays = [];
    for (let t = 0; t < 900; t += 3) { const p = (await W()).play; if (p && !plays.some((q) => q.since === p.since)) plays.push(p); await run(3); }
    expect(plays.map((p) => [p.event.from, p.event.to])).toEqual([[0.3, 0.5], [0.5, 0.8]]);
    expect(plays[1].since).toBeGreaterThanOrEqual(first.end);
    expect((await sent('seen')).at(-1)).toBe('garden:seen:{"watered":0.8,"week":9}');
    expect((await sent('seen')).length).toBe(2);
    expect(await W()).toMatchObject({ play: null, shown: 0.8 });
  });
  test('the second settle waits for a visitor that the first one kept away, so none appears in mid air', async () => {
    // find a moment to open the window at which ending the first settle early would show
    await visit({ kinds: 'window', state: S() }, { clock: NOON });
    const find = await page.evaluate(() => {
      const t0 = Garden.debug().tick, o = { week: 9, watered: 0.5 };
      for (let s = t0; s < t0 + 2880; s += 12) {
        const event = { from: 0.3, to: 0.5, since: s }, end = GH.sceneSequence(9, { event }).end;
        let f = end; while (f < end + GH.SCENE_TAIL && scene(f, { ...o, event }) !== scene(f, o)) f++;
        if (f > end + 20) return { s, t0, end, clear: f };
      }
    });
    expect(find).toBeDefined();
    await visit({ kinds: 'window', state: S({ watered: 0.5 }) }, { clock: new Date(+NOON + (find.s - find.t0) * 1000 / 12) });
    expect((await W()).play).toMatchObject({ since: find.s, end: find.end });
    await set(S({ watered: 0.8 }));
    await run(find.clear - find.s - 1);
    expect((await W()).play.since).toBe(find.s);
    await run(3);
    expect((await W()).play).toMatchObject({ since: find.clear, event: { from: 0.5, to: 0.8 } });
  });
  test('nothing earned and nothing grown: the new level is simply there', async () => {
    await visit({ kinds: 'window', state: S() }, { clock: NOON });
    const to = await page.evaluate(() => { let x = 0.3; while (!GH.sceneEventLength(9, 0.3, x + 0.002)) x += 0.001; return +x.toFixed(3); });
    expect(to).toBeGreaterThan(0.3);
    await set(S({ watered: to }));
    expect(await W()).toMatchObject({ play: null, shown: to });
    expect((await sent('seen')).length).toBe(2);
  });
  test('the last of the day: the light turns with the settle, not before it', async () => {
    await visit({ kinds: 'window', state: S({ watered: 1 }) }, { clock: NOON });
    const { play, light } = await W();
    expect(light).toBe(0);
    await run(play.end - play.since - 9);
    expect((await W()).light).toBe(0);
    await run(12);
    expect((await W()).light).toBe(2);
    expect(await shows({ week: 9, watered: 1, event: play.event })).toBe(true);
  });
  test('an undo and a new garden are there at once; a new day starts from dry', async () => {
    await visit({ kinds: 'window', state: opened }, { clock: NOON });
    await set(S({ week: 9.4, watered: 0.5 }));
    expect(await W()).toMatchObject({ play: null, shown: 0.5 });
    await set(S({ week: 9.4, watered: 0.7, day: '2026-12-25' }));
    expect((await W()).play.event).toMatchObject({ from: 0, to: 0.7 });
    await set(S({ week: 0, watered: 0, seen: { watered: 0, week: 0 }, day: '2026-12-25' }));
    expect(await W()).toMatchObject({ play: null, shown: 0, week: 0 });
    expect(await shows({ week: 0, watered: 0 })).toBe(true);
  });
  test('motion off: it lands at once and is reported, also when it goes off half way', async () => {
    await visit({ kinds: 'window', state: { ...opened, animate: false } });
    expect(await W()).toMatchObject({ play: null, shown: 0.6, week: 9.4 });
    expect((await debug()).loops).toBe(0);
    expect(await sent('seen')).toEqual(['garden:seen:{"watered":0.6,"week":9.4}']);
    await visit({ kinds: 'window', state: opened }, { clock: NOON });
    await run(12);
    await set({ ...opened, watered: 0.8 }); // waiting its turn
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForTimeout(50);
    expect(await W()).toMatchObject({ play: null, shown: 0.8 });
    expect((await sent('seen')).at(-1)).toBe('garden:seen:{"watered":0.8,"week":9.4}');
  });
  test('across midnight UTC, when the tick wraps, it plays on', async () => {
    await visit({ kinds: 'window', state: S({ week: 9.4, watered: 0.6, seen: { watered: 0.3, week: 9.4 } }) }, { clock: new Date('2026-12-24T23:59:59Z') });
    const before = (await W()).play, day = 86400 * 12;
    await run(24);
    const { play } = await W();
    expect(play).toMatchObject({ since: before.since - day, end: before.end - day, until: before.until - day });
    expect(await shows({ week: 9.4, watered: 0.6, event: play.event })).toBe(true);
    expect((await sent('seen')).length).toBe(1);
    await run(before.until - before.since);
    expect((await W()).play).toBeNull();
  });

  describe('the pointer', () => {
    /** Screen points on two plants and on none, for week 9. */
    const points = () => page.evaluate(() => {
      const r = Garden.items[0].canvas.getBoundingClientRect(), k = r.width / 320, at = {}, pt = (x, y) => [r.left + (x + 0.5) * k, r.top + (y + 0.5) * k];
      for (let y = 20; y < 160; y++) for (let x = 5; x < 315; x++) { const i = GH.sceneHit(9, x, y), all = [[2, 0], [0, 2], [2, 2]].every(([a, b]) => GH.sceneHit(9, x + a, y + b) === i); if (all) (at[i] = at[i] || []).push([x, y]); }
      const ids = Object.keys(at).filter((i) => i >= 0), [a, b] = ids;
      return { a: pt(...at[a][0]), a2: pt(at[a][0][0] + 2, at[a][0][1] + 2), b: pt(...at[b][0]), none: pt(...at[-1][0]), art: at[a][0] };
    });
    const at = (p) => page.mouse.move(...p);
    test('a plant answers once for each arrival', async () => {
      await visit({ kinds: 'window', state: S() }, { clock: NOON });
      const p = await points();
      await at(p.none); await run(3);
      expect((await W()).pointer).toBeNull();
      await at(p.a); await run(3);
      const first = (await W()).pointer;
      expect(first).toMatchObject({ x: p.art[0], y: p.art[1] });
      expect((await debug()).tick - first.since).toBeLessThan(3);
      expect(await shows({ week: 9, watered: 0.3, pointer: first })).toBe(true);
      expect(await shows({ week: 9, watered: 0.3 })).toBe(false); // and it can be seen
      await at(p.a2); await run(15); // still the same plant
      expect((await W()).pointer).toEqual(first);
      expect(await shows({ week: 9, watered: 0.3 })).toBe(true);
      await at(p.b); await run(3);
      const second = (await W()).pointer;
      expect(second.since).toBeGreaterThan(first.since);
      await at(p.none); await run(15); await at(p.b); await run(3);
      expect((await W()).pointer.since).toBeGreaterThan(second.since);
    });
    test('sweeping past is not an arrival, and neither is one during a settle', async () => {
      await visit({ kinds: 'window', state: S() }, { clock: NOON });
      const p = await points();
      await at(p.a); await page.clock.runFor(84); await at(p.none); await run(6); // there when one tick passed
      expect((await W()).pointer).toBeNull();
      await set(S({ watered: 0.6 }));
      const { play } = await W();
      await run(6); await at(p.a); await run(6);
      expect((await W()).pointer).toBeNull();
      await run(play.end - play.since); // over, and the pointer has not moved
      expect((await W()).pointer).toBeNull();
      await at(p.b); await run(3);
      expect((await W()).pointer).not.toBeNull();
    });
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

describe('the term', () => {
  test('every week adds something that shows, and no week brings a third of the garden', async () => {
    await visit({ state: S({ watered: 0.4 }) });
    const r = await page.evaluate(() => {
      const strip = (week) => { const g = new PX.Surface(264, GH.strip.height); GH.strip.draw(g, 200, { rain: false, event: null, hover: null, left: null, life: false, still: true, theme: 'light', week, hour: 12, watered: 0.99 }); return g.d.slice(); };
      const room = (week) => { const g = new PX.Surface(320, 180); GH.scene(g, 200, { week, hour: 12, watered: 0.99, rain: false, life: false, still: true }); return g.d.slice(); };
      const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
      const out = { strip: [], room: [] };
      for (const k of ['strip', 'room']) { const draw = k === 'strip' ? strip : room; let was = draw(0); for (let w = 1; w <= 16; w++) { const now = draw(w); out[k].push(diff(was, now)); was = now; } out[k + 'All'] = diff(draw(0), draw(16)); }
      return out;
    });
    console.log('pixels changed, week by week: ' + JSON.stringify(r));
    for (const k of ['strip', 'room']) {
      expect(Math.min(...r[k])).toBeGreaterThanOrEqual(k === 'strip' ? 120 : 600);
      expect(Math.max(...r[k])).toBeLessThan(r[k + 'All'] / 3);
    }
  });
  test('the start is quick: buds by week 1, a first flower by week 2', async () => {
    await visit({ state: S({ watered: 0.4 }) });
    const r = await page.evaluate(() => [1, 2, 3].map((week) => GH.SLOTS.map((s) => GH.stageAt(week, s[3], s[6], s[7]))));
    expect(r[0].filter((st) => st >= 2).length).toBeGreaterThanOrEqual(2);
    expect(r[1].filter((st) => st >= 3).length).toBeGreaterThanOrEqual(2);
    expect(r[2].filter((st) => st >= 3).length).toBeGreaterThanOrEqual(5);
  });
  test('a plant flourishes in its own authored week, one or two a week to the end', async () => {
    await visit({ state: S({ watered: 0.4 }) });
    const r = await page.evaluate(() => GH.SLOTS.filter((s) => s[6] === 4).map((s) => { let w = 0; while (w <= 16 && GH.stageAt(w, s[3], s[6], s[7]) < 4) w += 0.1; return Math.round(w * 10) / 10; }).sort((a, b) => a - b));
    expect(r[r.length - 1]).toBeLessThanOrEqual(16); // every one of them gets there
    expect(r[r.length - 1]).toBeGreaterThan(15); // and the last weeks still have one to bring
    for (let w = 5; w < 16; w++) { const n = r.filter((x) => x > w && x <= w + 1).length; expect(n).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(3); }
  });
  test('a pot is planted in its own place and stays: nothing moves, shrinks or starts again', async () => {
    await visit({ state: S({ watered: 0.4 }) });
    const r = await page.evaluate(() => {
      const bad = [], seen = {}, grown = {};
      for (let k = 0; k <= 160; k++) {
        const week = k / 10, L = GH.strip.plan(week), here = {};
        L.forEach((q) => {
          const s = GH.strip.SLOTS[q.i], was = seen[q.i]; here[q.i] = 1;
          if (q.x !== s[0] || q.base !== s[1]) bad.push(['strip pot ' + q.i + ' is not in its own place', week]);
          if (was && q.st < was.st) bad.push(['strip pot ' + q.i + ' shrank', week]);
          seen[q.i] = { st: q.st };
        });
        Object.keys(seen).forEach((i) => { if (!here[i]) bad.push(['strip pot ' + i + ' went away', week]); });
        GH.SLOTS.forEach((s, i) => { const st = GH.stageAt(week, s[3], s[6], s[7]); if (grown[i] !== undefined && st < grown[i]) bad.push(['window pot ' + i + ' shrank', week]); grown[i] = st; });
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
      const room = (o) => { const g = new PX.Surface(320, 180); GH.scene(g, 200, { week: 9, hour: 12, watered: 0.2, rain: false, life: false, still: true, ...o }); return g.d.slice(); };
      const diff = (a, b) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++; return n; };
      const out = {};
      for (const [k, draw] of [['strip', strip], ['room', room]]) out[k] = {
        day: diff(draw({}), draw({ overcast: true })), morning: diff(draw({ hour: 6 }), draw({ hour: 6, overcast: true })), afternoon: diff(draw({ hour: 18 }), draw({ hour: 18, overcast: true })),
        evening: diff(draw({ hour: 20 }), draw({ hour: 20, overcast: true })), night: diff(draw({ hour: 23 }), draw({ hour: 23, overcast: true })),
        gold: diff(draw({ watered: 1 }), draw({ watered: 1, overcast: true })), rain: diff(draw({ rain: true }), draw({ rain: true, overcast: true })), drops: diff(draw({ overcast: true }), draw({ rain: true })),
      };
      return out;
    });
    for (const k of ['strip', 'room']) {
      expect(r[k].day).toBeGreaterThan(k === 'strip' ? 300 : 3000);
      expect(r[k].morning).toBeGreaterThan(k === 'strip' ? 300 : 3000);
      expect(r[k]).toMatchObject({ evening: 0, night: 0, gold: 0, rain: 0 });
      expect(r[k].drops).toBeGreaterThan(0); // rain is overcast with something falling
    }
    expect(r.room.afternoon).toBeGreaterThan(3000);
  });
  test('rain and overcast differ at a glance in a still frame, and rain moves no pot and brings no gold', async () => {
    await visit({ state: S({ watered: 0.4 }) });
    const r = await page.evaluate(() => {
      const C = GH.C, key = (names) => new Set(names.map((k) => PX.u32(C[k]))), glass = key(['glass1', 'glass2', 'glass3', 'glass4']), gold = key(['cream', 'gold']);
      const lum = (v) => 0.2126 * (v & 255) + 0.7152 * (v >> 8 & 255) + 0.0722 * (v >> 16 & 255), out = [];
      const strip = (o) => { const g = new PX.Surface(264, GH.strip.height); GH.strip.draw(g, 200, { event: null, hover: null, left: null, life: false, still: true, watered: 0.2, ...o }); return g.d.slice(); };
      const room = (o) => { const g = new PX.Surface(320, 180); GH.scene(g, 200, { watered: 0.2, life: false, still: true, ...o }); return g.d.slice(); };
      for (const [kind, draw] of [['strip', strip], ['room', room]]) for (const week of [0, 4, 9, 16]) for (const hour of [6, 12, 18]) {
        const a = draw({ week, hour, overcast: true }), b = draw({ week, hour, rain: true });
        let panes = 0, darker = 0, moved = 0, warm = 0;
        for (let i = 0; i < a.length; i++) {
          if (glass.has(a[i])) { panes++; if (lum(a[i]) - lum(b[i]) > 12) darker++; } else if (kind === 'room' && a[i] !== b[i]) moved++;
          if (gold.has(b[i]) && !gold.has(a[i])) warm++;
        }
        out.push({ kind, week, hour, darker: darker / panes, moved, warm });
      }
      return out;
    });
    for (const q of r) { expect(q.darker, JSON.stringify(q)).toBeGreaterThan(0.5); expect(q).toMatchObject({ moved: 0, warm: 0 }); }
  });
});

describe('the loop', () => {
  test('idle ticks are not drawn', async () => {
    // a whole minute, on a set clock so that the count is the same every run
    for (const week of [4, 9, 16]) {
      await visit({ state: S({ week, seen: { watered: 0.7, week }, watered: 0.7 }), kinds: 'strip,window' }, { clock: new Date('2026-12-24T18:00:00Z') });
      const a = await debug();
      await page.clock.runFor(60000);
      const b = await debug();
      const [strip, garden] = b.items.map((it, i) => ({ drawn: it.drawn - a.items[i].drawn, skipped: it.skipped - a.items[i].skipped }));
      console.log(`one idle minute, 720 ticks, week ${week}:`, JSON.stringify({ strip, garden }));
      for (const it of [strip, garden]) {
        expect(it.drawn + it.skipped).toBeGreaterThan(710);
        expect(it.skipped).toBeGreaterThan(240); // design guide: still for at least a third of the time
      }
    }
  });
  test('in real time it keeps 12 ticks a second', async () => {
    await visit({ state: S({ watered: 0.7 }), kinds: 'strip,window' });
    // A busy machine can stop the whole page for a moment, and no loop keeps time through that. So a bare loop runs beside
    // the garden's and counts the ticks that nobody could have kept; the time spent drawing shows that the garden is not the cause.
    await page.evaluate(() => {
      const bare = window.bare = { missed: 0, art: 0 }; let last = null;
      const next = () => setTimeout(() => requestAnimationFrame(() => { const f = Garden._.tickAt(Date.now()); if (last !== null && f > last + 1) bare.missed += f - last - 1; last = f; next(); }), Garden._.msToNextTick(Date.now()));
      next();
      for (const [o, k] of [[GH, 'scene'], [GH.strip, 'draw']]) { const was = o[k]; o[k] = (...a) => { const t = performance.now(); was(...a); bare.art += performance.now() - t; }; }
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
      const out = { quiet: 0, ticks: 0, wrong: [] }, A = new PX.Surface(GH.strip.w, GH.strip.h), B = new PX.Surface(GH.W, GH.H);
      const shot = (g, fn, f, o) => { g.ox = g.oy = 0; g._stack.length = 0; g.d.fill(0); fn(g, f, o); return g.d.slice(); };
      const eq = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; };
      for (const [name, g, fn, busy] of [['strip', A, GH.strip.draw, GH.strip.busy], ['scene', B, GH.scene, GH.sceneBusy]]) {
        for (const o of [{ week: 9, hour: 12, watered: 0.5 }, { week: 16, hour: 23, watered: 0.5 }, { week: 3.4, hour: 6, watered: 1 }, { week: 9, hour: 18, watered: 0.2, rain: true }, { week: 9, hour: 12, watered: 0.7, event: { from: 0.3, to: 0.7, since: -48 } },
          { week: 9.4, hour: 20, watered: 1, event: { from: 0.3, to: 1, since: 0 }, grow: { from: 7.5, since: 0 } },
          { week: 9.4, hour: 12, watered: 0.6, event: { from: 0.3, to: 0.6, since: 400 }, grow: { from: 7.5, since: 400 } }, { week: 9, hour: 12, watered: 0.5, pointer: { x: 114, y: 100, since: 200 } }]) {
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
    await visit({ state: S(), kinds: 'strip,window' });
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
    expect(c.items[1].play.event).toMatchObject({ from: 0.3, to: 0.8 });
    expect((await sent('seen')).at(-1)).toContain('0.8');
  });
  test('the light follows the clock on screen', async () => {
    await visit({ state: S({ hour: null }), kinds: 'strip,window' }, { clock: new Date('2026-12-24T16:59:50-06:00'), timezoneId: 'America/Chicago' });
    const a = await debug();
    expect(a.light).toBe(0);
    await page.clock.runFor(12000);
    const b = await debug();
    expect(b.light).toBe(1);
    expect(b.items.map((i) => i.light)).toEqual([1, 1]);
  });
});

describe('timing of the art', () => {
  test('visitors fly on without a hop, leave the picture before they go, and keep to their share of the time', async () => {
    await visit({ state: S({ animate: false }) });
    const r = await page.evaluate(() => {
      const L = GH.life, out = { hops: [], cut: [], budget: [] }, FLYERS = ['bee', 'butterfly', 'ladybird', 'bird'];
      for (const [mode, w, h, top, share] of [['garden', GH.W, GH.H, GH.OY, 0.4], ['strip', GH.strip.w, GH.strip.h, 0, 0.55]]) for (let week = 0; week <= 16; week += 0.5) {
        const A = mode === 'garden' ? L.sceneAnchors(week) : GH.strip.anchors({ week }), loop = L.MIN * L.SHOW[mode].length;
        let was = null, still = 0;
        for (let f = 0; f <= loop; f++) {
          const q = mode === 'garden' ? L.ambient(f, A, { mode, light: 0 }) : GH.strip.ambient(f, A, 0), name = q.names[0];
          if (f < loop && !name) still++;
          if (q.names.length > 1 || f % L.MIN === 0 && name) out.budget.push([mode, week, f, q.names]);
          const o = FLYERS.includes(name) ? q.bird || q.behind.concat(q.front).find((p) => p.sp && !L.SPR.SNAIL.includes(p.sp)) : null, now = o && { name, x: o.x, y: o.y + top, w: o.sp.w, h: o.sp.h };
          if (was && now && Math.max(Math.abs(now.x - was.x), Math.abs(now.y - was.y)) > 6) out.hops.push([mode, week, name, f, now.x - was.x, now.y - was.y]);
          if (was && !now && was.x + was.w > 0 && was.x < w && was.y + was.h > 0 && was.y < h) out.cut.push([mode, week, was.name, f, was.x, was.y]);
          was = now;
        }
        if (still < loop * share) out.budget.push([mode, week, 'still', still / loop]);
      }
      return out;
    });
    expect(r).toEqual({ hops: [], cut: [], budget: [] });
  });
  test('the bee rests on daisies in full view, and never touches a peony, in the air or at rest', async () => { // half hidden in one, its stripes were a smile
    await visit({ state: S({ animate: false }) });
    const r = await page.evaluate(() => {
      const L = GH.life, out = { stops: [], hidden: [], touched: [], seen: 0 };
      for (let week = 0; week <= 16; week += 0.5) for (let wet = 0; wet <= 34; wet += 2) {
        const A = GH.anchors(week, wet), own = new Set();
        GH.SLOTS.forEach((s) => {
          const st = GH.stageAt(week, s[3], s[6], s[7]); if (st < 0 || !/peony/.test(s[2])) return;
          const sp = GH.SET[s[2]][st].rest, k = GH.CONT[s[4]], x = s[0] - (sp.w >> 1), y = s[1] - (k && k.spr ? k.spr.moist.h : s[5] ? 12 : 16) + (k && k.seat !== undefined ? k.seat : 3) + 1 - sp.h;
          for (let v = 0; v < sp.h; v++) for (let u = 0; u < sp.w; u++) if (sp.data[v * sp.w + u]) own.add((x + u) + ',' + (y + v));
        });
        for (let f = 0; f < L.MIN * L.SHOW.garden.length; f++) {
          const q = L.ambient(f, A, { mode: 'garden', light: 0 }); if (q.names[0] !== 'bee') continue;
          const o = q.front.find((p) => p.sp && !L.SPR.SNAIL.includes(p.sp)); out.seen++;
          if (o.y0 !== undefined || o.y1 !== undefined) out.hidden.push([week, wet, f]);
          if (q.hold.length && !/daisy/.test(GH.SLOTS[q.hold[0]][2])) out.stops.push([week, wet, f, GH.SLOTS[q.hold[0]][2]]);
          if (o.sp.rows.some((row, y) => [...row].some((c, x) => c !== '.' && own.has((o.x + (o.flip ? o.sp.w - 1 - x : x)) + ',' + (o.y + y))))) out.touched.push([week, wet, f]);
        }
      }
      for (let week = 0; week <= 16; week += 0.5) { // the deck screen: the peony stands in the doorway
        const A = GH.strip.anchors({ week });
        for (let f = 0; f < L.MIN * L.SHOW.strip.length; f++) { const q = GH.strip.ambient(f, A, 0); if (q.names[0] === 'bee' && q.front[0].x > 90 && q.front[0].x < 165) out.touched.push(['strip', week, f]); }
      }
      return out;
    });
    expect(r.seen).toBeGreaterThan(1000);
    expect({ ...r, seen: 0 }).toEqual({ stops: [], hidden: [], touched: [], seen: 0 });
  });
  test('a settle and a growth never run longer than the design guide says', async () => {
    await visit({ state: S({ animate: false }) });
    const most = await page.evaluate(() => {
      let settle = 0, grow = 0;
      for (let k = 0; k <= 160; k += 2) {
        const week = k / 10;
        for (let a = 0; a < 40; a++) for (let b = a + 1; b <= 40; b++) settle = Math.max(settle, GH.sceneEventLength(week, a / 40, b / 40));
        for (let from = 0; from < k; from += 2) grow = Math.max(grow, GH.sceneGrowLength(week, from / 10));
      }
      return { settle, grow };
    });
    expect(most.settle).toBeLessThanOrEqual(147);
    expect(most.grow).toBeLessThanOrEqual(131);
  });
});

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
  const plain = S({ watered: 0.6, seen: { watered: 0.6, week: 9 } });

  test('idle: stands still, and wakes on the right tick at once', async () => {
    await visit({ state: plain, kinds: 'strip,window' }, clock);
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
    await sameAs(plain, 'strip,window');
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
    await visit({ state: S(), kinds: 'strip,window' }, clock);
    await run(3); await awake(false);
    const told = (await sent('seen')).length, a = await debug();
    for (const watered of [0.5, 0.8]) await set(S({ watered, event: { from: 0.3, to: watered, since: null } }));
    expect((await debug()).drawn).toBe(a.drawn);
    expect((await debug()).items.map((i) => [i.pending, i.shown])).toEqual([[true, 0.3], [true, 0.3]]);
    await still();
    expect((await sent('seen')).length).toBe(told);
    await awake(true);
    const { tick, items } = await debug();
    expect(items[0].event).toEqual({ from: 0.3, to: 0.8, since: tick });
    expect(items[1].play).toMatchObject({ since: tick, event: { from: 0.3, to: 0.8 } });
    expect((await sent('beat')).map(beatOf)).toEqual([{ from: 0.3, to: 0.8, since: tick }]);
    expect((await sent('seen')).at(-1)).toBe('garden:seen:{"watered":0.8,"week":9}');
  });
  test('built asleep: the picture from before what is owed, and everything plays on waking', async () => {
    await visit({ asleep: '1', state: S({ watered: 0.8, week: 9.4, seen: { watered: 0.3, week: 7 }, event: { from: 0.3, to: 0.8, since: null } }), kinds: 'strip,window' }, clock);
    const d = await debug();
    expect([d.awake, d.loops, d.items.map((i) => [i.drawn, i.shown])]).toEqual([false, 0, [[1, 0.3], [1, 0.3]]]);
    expect(await page.evaluate(() => print(1) === scene(Garden.debug().tick, { week: 7, watered: 0.3 }))).toBe(true);
    await still();
    expect(await page.evaluate(() => sent)).toEqual([]);
    await awake(true);
    const w = await debug();
    expect(w.items[0].event).toEqual({ from: 0.3, to: 0.8, since: w.tick });
    expect(w.items[1].play).toMatchObject({ since: w.tick, grow: { from: 7 }, event: { from: 0.3, to: 0.8 } });
    expect([(await sent('beat')).length, (await sent('seen')).length]).toEqual([1, 1]);
  });
  test('a settle that is waiting its turn does not start, and is not reported', async () => {
    await visit({ state: S({ watered: 0.5 }), kinds: 'window' }, clock);
    const { play } = (await debug()).items[0];
    await set(S({ watered: 0.8 }));
    await run(12); await awake(false);
    await still();
    expect((await debug()).items[0].play).toEqual(play);
    expect((await sent('seen')).length).toBe(1);
    await awake(true);
    const d = await debug();
    expect(d.items[0].play).toMatchObject({ since: d.tick, event: { from: 0.5, to: 0.8 } });
    expect((await sent('seen')).length).toBe(2);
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
    await visit({ state: S({ animate: false }), kinds: 'strip,window' }, clock);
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
    await visit({ state: S(), kinds: 'strip,window' }, { clock: new Date('2026-12-24T23:59:50Z') });
    await awake(false);
    await set(S({ watered: 0.8, event: { from: 0.3, to: 0.8, since: null } }));
    await run(240);
    await awake(true);
    const { tick, items } = await debug();
    expect(tick).toBeLessThan(200);
    expect([items[0].event.since, items[1].play.since]).toEqual([tick, tick]);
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
    await visit({ state: { ...state, event: null, seen: { watered: state.watered, week: state.week } }, kinds: 'strip,window' }, { clock: new Date(now - 40), viewport: size, ...o });
    expect(got).toEqual(await page.evaluate(() => Garden.items.map((it, i) => print(i))));
  };

  for (const [name, o] of Object.entries({ day: { watered: 0.7 }, night: { watered: 0.7, hour: 23 }, rain: { rain: true } })) test('an idle minute, ' + name + ': a picture is written when it is another one, and only then', async () => {
    const state = S({ ...o, seen: { watered: o.watered || 0.3, week: 9 } });
    await visit({ state, kinds: 'strip,window' }, clock);
    await watch();
    const a = await debug();
    await run(720);
    const b = await debug(), puts = await page.evaluate(() => window.puts);
    // counted from the art alone: ticks whose picture is not the one before
    const want = await page.evaluate(([from, to, s]) => {
      const q = { hour: s.hour, week: s.week, watered: s.watered, rain: s.rain, life: true, still: false, event: null, hover: null, left: null, grow: null, pointer: null, theme: 'light' };
      return [['strip', 264, 88, (g, f) => GH.strip.draw(g, f, q)], ['window', 320, 180, (g, f) => GH.scene(g, f, q)]].map(([, w, h, draw]) => {
        let last = null, n = 0;
        for (let f = from; f <= to; f++) { const g = new PX.Surface(w, h); draw(g, f); if (last && g.d.some((v, i) => v !== last[i])) n++; last = g.d; }
        return n;
      });
    }, [a.tick, b.tick, state]);
    expect(b.tick - a.tick).toBe(720);
    expect(b.items.map((it, i) => it.written - a.items[i].written)).toEqual(want);
    expect([puts.strip, puts.window]).toEqual(want);
    expect(b.written - a.written).toBe(want[0] + want[1]);
    b.items.forEach((it, i) => expect(it.drawn - a.items[i].drawn).toBeGreaterThanOrEqual(want[i]));
    if (name === 'day') expect(want[0]).toBeLessThan((b.items[0].drawn - a.items[0].drawn) * 0.85); // it is worth having
    if (name === 'rain') expect(want).toEqual([720, 720]);
  });
  test('the first picture is written, and with motion off a minute that changes nothing writes nothing', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip,window' }, clock);
    expect((await debug()).items.map((i) => [i.drawn, i.written])).toEqual([[1, 1], [1, 1]]);
    await page.clock.runFor(61000);
    expect((await debug()).items.map((i) => [i.drawn, i.written])).toEqual([[2, 1], [2, 1]]);
    await set(S({ animate: false, watered: 1 }));
    expect((await debug()).items.map((i) => [i.drawn, i.written])).toEqual([[3, 2], [3, 2]]);
  });
  test('never a stale picture: states, theme, size, sleep and a lost canvas', async () => {
    const s = S({ watered: 0.6, seen: { watered: 0.6, week: 9 } });
    await visit({ state: s, kinds: 'strip,window' }, clock);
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
  const plain = (o) => S({ watered: 0.6, seen: { watered: 0.6, week: 9 }, ...o });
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

  test('the strip after three minutes, the garden window after ten', async () => {
    await visit({ state: plain() }, clock);
    await run(3 * MIN - 24);
    expect([await dozing(), (await debug()).loops]).toEqual([false, 1]);
    await run(MIN);
    expect([await dozing(), (await debug()).loops]).toEqual([true, 0]);
    await still();
    await visit({ state: plain(), kinds: 'window' }, clock);
    await run(10 * MIN - 24);
    expect(await dozing()).toBe(false);
    await run(MIN);
    expect(await dozing()).toBe(true);
  });
  test('it settles on an empty stage: no visitor is left standing', async () => {
    for (const [kinds, start] of [['strip', 250], ['strip', 565], ['window', 190], ['window', 450]]) {
      await visit({ state: plain(), kinds, doze: 1000 }, { clock: new Date(+NOON + start * 250 / 3) }); // in the middle of a visit
      await page.evaluate(() => { GH.moments.at = () => null; }); // a cat on the roof may stay: see moments.test.js
      await run(24); expect(await dozing()).toBe(false);
      await run(MIN); expect(await dozing()).toBe(true);
      const { left } = await page.evaluate((kinds) => { // the stopped picture, against the same tick with nobody about. The snail lives there
        const it = Garden.items[0], f = it.checked, w = it.surface.w, g = new PX.Surface(w, it.surface.h), o = { week: 9, watered: 0.6, hour: 12, rain: false, life: false, still: false, event: null, hover: null, left: null, theme: 'light' };
        if (kinds === 'strip') GH.strip.draw(g, f, o); else GH.scene(g, f, o);
        let left = 0; g.d.forEach((v, i) => { const x = i % w, y = Math.floor(i / w); if (v !== it.surface.d[i] && !(kinds === 'window' && x > 130 && x < 146 && y > 134 && y < 146)) left++; }); return { left };
      }, kinds);
      expect(left).toBe(0);
    }
  });
  test('every touch wakes it and starts the wait again', async () => {
    await visit({ state: plain(), kinds: 'strip,window', doze: 20000 }, clock);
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
  test('so do the garden window’s sequences, and what waits behind them', async () => {
    await visit({ state: S({ week: 11, watered: 0.5, seen: { watered: 0.1, week: 9 } }), kinds: 'window', doze: 1000 }, clock);
    await set(S({ week: 11, watered: 0.9 }));
    for (let i = 0, busy = true; i < 300 && busy; i++) {
      await run(6); const d = await debug(), it = d.items[0]; busy = it.playing || it.shown !== 0.9;
      if (busy) expect(d.dozing).toBe(false);
    }
    expect((await debug()).items[0].shown).toBe(0.9);
    await run(MIN + 24);
    expect(await dozing()).toBe(true);
    expect((await sent('seen')).at(-1)).toBe('garden:seen:{"watered":0.9,"week":11}');
  });
  test('nor does it doze between two rises, however late it is', async () => {
    // the first ends just after the last moment it may put off dozing, and the second is still waiting for the stage to clear
    await visit({ state: S({ watered: 0.1, seen: { watered: 0.1, week: 9 } }), kinds: 'window', doze: 3000 }, clock);
    await run(684);
    await set(S({ watered: 0.5 })); await set(S({ watered: 0.9 }));
    let waited = false;
    for (let i = 0; i < 200; i++) {
      await run(3); const d = await debug(), it = d.items[0];
      if (it.shown === 0.9) break;
      waited = waited || !it.playing;
      expect([d.tick % 720, d.dozing]).toEqual([d.tick % 720, false]);
    }
    expect([waited, (await debug()).items[0].shown]).toEqual([true, 0.9]);
  });
  test('a state that arrives waits, and plays on waking', async () => {
    await visit({ state: S(), kinds: 'strip,window', doze: 1000 }, clock);
    await run(MIN + 24); expect(await dozing()).toBe(true);
    const told = (await sent('seen')).length;
    await set(S({ watered: 0.7, event: { from: 0.3, to: 0.7, since: null } }));
    expect((await debug()).items.map((i) => [i.pending, i.shown])).toEqual([[true, 0.3], [true, 0.3]]);
    await still();
    expect([(await sent('beat')).length, (await sent('seen')).length]).toEqual([0, told]);
    await page.mouse.move(500, 600); await page.waitForFunction(() => !Garden.debug().dozing);
    const { tick, items } = await debug();
    expect(items[0].event).toEqual({ from: 0.3, to: 0.7, since: tick });
    expect(items[1].play).toMatchObject({ since: tick, event: { from: 0.3, to: 0.7 } });
    expect([(await sent('beat')).length, (await sent('seen')).length]).toEqual([1, told + 1]);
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
    await page.context().close(); page = null;
    const context = await browser.newContext(); page = await context.newPage(); errors = [];
    await page.addInitScript(() => { window.on = {}; window.how = []; const T = ['pointermove', 'pointerdown', 'wheel', 'keydown', 'touchstart'], a = window.addEventListener, r = window.removeEventListener;
      window.addEventListener = function (t, f, o) { if (T.includes(t) && o && o.passive) window.on[t] = (window.on[t] || 0) + 1; else if (T.includes(t) && /garden\.js/.test(new Error().stack)) window.how.push(t); return a.call(window, t, f, o); };
      window.removeEventListener = function (t, f, o) { if (T.includes(t) && o && o.passive) window.on[t]--; return r.call(window, t, f, o); }; });
    await page.goto(url({ state: plain(), kinds: 'strip,window' }));
    await page.addScriptTag({ url: '/web/garden.js' });
    expect(await page.evaluate(() => [window.on, window.how])).toEqual([{ pointermove: 1, pointerdown: 1, wheel: 1, keydown: 1, touchstart: 1 }, []]); // all passive
    await page.evaluate(() => Garden.stopAll());
    expect(await page.evaluate(() => Object.values(window.on))).toEqual([0, 0, 0, 0, 0]);
  });
});

describe('motion off', () => {
  const cases = [['the setting', S({ animate: false }), {}], ['the system', S(), { reducedMotion: 'reduce' }]];
  for (const [name, state, ctx] of cases) test(name + ': stills only, events land at their end', async () => {
    const left = 60000 - Date.now() % 60000;
    if (left < 5000) await Bun.sleep(left + 50); // a still is drawn again when the minute turns, and that is not what is counted here
    await visit({ state, kinds: 'strip,window' }, ctx);
    const a = await debug();
    expect(a.loops).toBe(0);
    await page.waitForTimeout(700);
    expect((await debug()).drawn).toBe(a.drawn);
    const before = await page.evaluate(() => print());
    await set({ ...state, watered: 0.8 });
    const b = await debug();
    expect(b.items.map((i) => [i.kind === 'strip' ? i.event : i.play, i.shown])).toEqual([[null, 0.8], [null, 0.8]]);
    expect((await sent('seen')).at(-1)).toBe('garden:seen:{"watered":0.8,"week":9}');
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
  test('the window fills the page at the largest whole scale', async () => {
    await visit({ kinds: 'window', state: S() }, { viewport: { width: 1000, height: 700 } });
    expect(await place()).toMatchObject({ left: 20, top: 80, w: 960, h: 540, over: 0 });
    const inPalette = await page.evaluate(() => { const c = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return Object.values(GH.C).includes('#' + c.map((v) => v.toString(16).padStart(2, '0')).join('')); });
    expect(inPalette).toBe(true);
  });
});

test('zero off-palette pixels: every hour, across weeks, levels, rain, beats and the pointer', async () => {
  await visit({ state: S({ animate: true }), kinds: 'strip,window' });
  const r = await page.evaluate(() => {
    const pal = new Set(Object.values(GH.C).map(PX.u32)), out = { pictures: 0, notPlain: 0, lights: {}, off: 0, alpha: 0, where: [] };
    const check = (label) => Garden.items.forEach((it) => {
      const d = new Uint32Array(it.ctx.getImageData(0, 0, it.canvas.width, it.canvas.height).data.buffer); let off = 0;
      for (const v of d) { const a = v >>> 24; if (a === 0 && it.kind === 'strip') continue; if (a !== 255) out.alpha++; else if (!pal.has(v)) off++; }
      out.pictures++; out.off += off; if (off && out.where.length < 5) out.where.push(it.kind + ' ' + label + ' ' + off);
    });
    const base = { v: 1, day: 'd', event: null, seen: { watered: 0, week: 0 }, animate: true };
    for (let hour = 0; hour < 24; hour++) for (const week of [0, 1, 4.3, 9, 13, 16]) for (const watered of [0, 0.4, 1]) for (const rain of [false, true]) {
      const s = { ...base, day: 'd', hour, week, watered, rain }; Garden.setState(s);
      Garden.items.forEach((it) => { it.event = it.after = it.play = null; }); Garden.setState(s); // land it: the plain picture, not the start of a beat or a settle
      const d = Garden.debug(); if (d.items.some((i) => i.event || i.play || i.shown !== watered)) out.notPlain++;
      out.lights[d.items[0].light] = (out.lights[d.items[0].light] || 0) + 1;
      check([hour, week, watered, rain]);
    }
    for (const hour of [6, 12, 18, 20, 23]) for (let k = 0; k < 48; k += 3) {
      Garden.setState({ ...base, day: 'e' + hour + k, hour, week: 9, watered: 1, event: { from: 0.4, to: 1, since: Garden.debug().tick - k } }); check(['beat', hour, k]);
    }
    for (const hour of [6, 12, 18, 20, 23]) { Garden.setState({ ...base, day: 'h' + hour, hour, week: 9, watered: 0, animate: false }); Garden.items[0].canvas.dispatchEvent(new PointerEvent('pointerenter')); check(['pointer', hour]); Garden.items[0].canvas.dispatchEvent(new PointerEvent('pointerleave')); }
    // the garden's own events, from before they start until after the turn to gold
    const g = new PX.Surface(GH.W, GH.H);
    for (const hour of [6, 12, 18, 20, 23]) for (const [was, week, from, to] of [[0, 1, 0, 0.5], [3, 6, 0.2, 1], [13, 16, 0, 1]]) {
      const grow = { from: was, since: 5 }, event = { from, to, since: 5 }, end = GH.sceneSequence(week, { grow, event }).end;
      for (let f = 0; f < end + 5; f += 2) {
        g.ox = g.oy = 0; g._stack.length = 0; g.d.fill(0); GH.scene(g, f, { week, hour, watered: to, rain: false, life: true, grow, event });
        let off = 0; for (const v of g.d) if (!pal.has(v)) off++;
        out.pictures++; out.off += off; if (off && out.where.length < 5) out.where.push('garden event ' + [hour, week, f, off]);
      }
    }
    return { ...out, errors: Garden.debug().errors };
  });
  console.log('palette sweep:', JSON.stringify(r));
  expect(r).toMatchObject({ off: 0, alpha: 0, errors: 0, notPlain: 0 });
  expect(Object.keys(r.lights)).toEqual(['0', '1', '2', '4', '5', '6']); // every light there is, gold included
});

describe('studying next to the garden window', () => {
  test('Garden.touch() ends a doze, so that answers water it, but not the sleep of a page behind another app', async () => {
    await visit({ state: S({ week: 8, watered: 0.2 }), kinds: 'window', doze: 1000 }, { clock: new Date(2026, 6, 1, 12) });
    await page.clock.runFor(70000);
    expect((await debug()).dozing).toBe(true);
    await set(S({ week: 8, watered: 0.8 }));
    expect((await debug()).items[0]).toMatchObject({ pending: true, playing: false });
    await page.evaluate(() => Garden.touch());
    expect((await debug()).dozing).toBe(false);
    expect((await debug()).items[0]).toMatchObject({ pending: false, playing: true });
    await page.evaluate(() => { Garden.setAwake(false); Garden.touch(); });
    expect((await debug()).loops).toBe(0);
  });
  test('the window has words for what it shows, and they follow it', async () => {
    await visit({ state: S({ week: 8, watered: 0, overcast: true }), kinds: 'window' });
    const label = () => page.locator('canvas').getAttribute('aria-label');
    expect(await label()).toBe('The garden: filling with flowers, thirsty, a grey sky');
    await set(S({ week: 8, watered: 1 }));
    expect(await label()).toBe('The garden: filling with flowers, watered, in golden light');
  });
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
      const pics = { scene: [GH.W, GH.H, GH.scene], strip: [GH.strip.w, GH.strip.h, GH.strip.draw] };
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
    await visit({ state: S({ week: -1, watered: 0, thirst: 10 }), kinds: 'strip,window' });
    const got = await page.evaluate(() => [GH.strip.plan(-1).length, GH.sceneWet ? GH.sceneWet(-1, 0.5) : 0, GH.strip.wet(-1, 0.5), Garden.debug().items.map((i) => i.drawn > 0)]);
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

describe('the flower shop', () => {
  const draws = () => page.evaluate(() => {
    const hash = (d) => { let h = 0; for (const v of d) h = (Math.imul(h, 31) + v) | 0; return h; }, out = [];
    for (const week of [0, 3, 9, 16]) {
      for (const o of [{ life: true }, { still: true, watered: 0, thirst: 6 }, { watered: 0.5, hour: 23 }]) { const g = new PX.Surface(GH.W, GH.H); GH.scene(g, 700, { hour: 12, week, ...o }); out.push(hash(g.d)); }
      for (const art of [GH.strip, GH.sill]) { const g = new PX.Surface(art.w, art.h); art.draw(g, 700, { week, watered: 0.5, hour: 12, rain: false, event: null, thirst: 0, still: true }); out.push(hash(g.d)); }
    }
    return out;
  });
  const choose = (spots, pots) => page.evaluate(([s, p]) => GH.choose(s, p), [spots, pots]);
  /** What the strip and the sill show at full bloom: [plant or 'none', pot] for every pot. */
  const shown = () => page.evaluate(() => [GH.strip.plan(16).map((q) => [q.i, q.sp, q.pot]), GH.sill.plan(16).map((q) => [q.i, q.sp, q.pot])]);
  test('the usual flowers are the garden as it was composed, also after others', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip,sill' });
    const before = await draws();
    await choose({ 0: 'white-peony', 4: 'pink-glory', 15: 'pink-climbing-glory', 3: 'none' }, { 1: 'teal' });
    expect(await draws()).not.toEqual(before);
    await choose({}, {});
    expect(await draws()).toEqual(before);
    await choose({ 0: 'no such plant', 5: 'daisy', 4: 'poppy', 99: 'daisy', 8: 'poppy' }, { 5: 'teal', 1: 'gold' }); // unknown, misfits, and what is there already
    expect(await draws()).toEqual(before);
  });
  test('each plant can be drawn in every place that takes it, at every age', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip,sill' });
    for (const id of await page.evaluate(() => GH.PLANTS.map((p) => p.id))) {
      const n = await page.evaluate((p) => { const s = {}; GH.PLACES.forEach((q, i) => { if (GH.fits(p, i)) s[i] = p; }); GH.choose(s, {}); return Object.keys(s).length; }, id);
      expect(n).toBeGreaterThan(0);
      expect((await draws()).length).toBe(20);
    }
  });
  test('no two plants look alike, in full bloom', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip' });
    const alike = await page.evaluate(() => { const seen = new Map(), out = []; GH.PLANTS.forEach((p) => { const n = { pot: 1, hang: 9, box: 5, climb: 15 }[p.kind], g = new PX.Surface(GH.strip.w, GH.strip.h); GH.choose({ [n]: p.id }, {}); GH.strip.draw(g, 700, { week: 16, watered: 0.5, hour: 12, still: true }); const k = p.kind + g.d.join(); if (seen.has(k)) out.push([seen.get(k), p.id]); seen.set(k, p.id); }); GH.choose({}, {}); return out; });
    expect(alike).toEqual([]);
  });
  test('an empty garden is bare everywhere, and still runs', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip,sill' });
    await page.evaluate(() => { const s = {}; GH.PLACES.forEach((q, i) => { s[i] = 'none'; }); GH.choose(s, {}); });
    expect(await shown()).toEqual([[], []]);
    expect((await draws()).length).toBe(20);
    expect(await page.evaluate(() => GH.vine)).toBe(null);
  });
  test('a pot can stay empty, and a plant can stand on the grass but not on the roof', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip,sill' });
    const r = await page.evaluate(() => {
      const usual = JSON.stringify(GH.strip.SLOTS), t = GH.tidy({ 1: 'empty-pot', 4: 'empty-basket' }, { 21: 'starry', 22: 'teal', 23: 'teal' }, { 5: 'tulip', 6: 'empty-pot', 7: 'tulip', 8: 'cat', 9: 'cherry', 10: 'gnome' });
      const draw = (week) => { const g = new PX.Surface(GH.strip.w, GH.strip.h); GH.strip.draw(g, 700, { week, watered: 0.9, hour: 12, rain: false, event: null, thirst: 0, still: true }); return g.d.join(); };
      const tulip = (week, decor) => { GH.choose({}, {}, false, decor); return draw(week); };
      const grows = [0, 8, 16].map((w) => tulip(w, { 5: 'tulip' }) !== tulip(w, {}));
      const pot = [2, 9, 16].every((w) => { GH.choose({ 1: 'empty-pot' }, {}); return GH.strip.plan(w).some((q) => q.i === 1) && GH.calendar().every((c) => c[0] !== 1); });
      GH.choose({}, {}); return { t, grows, pot, back: JSON.stringify(GH.strip.SLOTS) === usual };
    });
    expect(r.t).toEqual({ spots: { 1: 'empty-pot', 4: 'empty-basket' }, pots: { 21: 'starry', 22: 'teal' }, decor: { 5: 'tulip', 6: 'empty-pot', 8: 'cat', 9: 'cherry' } });
    expect(r.grows).toEqual([false, true, true]); expect(r.pot).toBe(true); expect(r.back).toBe(true);
  });
  test('the sill has the pots of the glasshouse: same flower, same glaze, same day', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip,sill' });
    const same = () => page.evaluate(() => {
      const bad = [];
      for (let week = 0; week <= 16; week += 0.25) {
        const house = new Map(GH.strip.plan(week).map((q) => [q.i, q])), shelf = new Map(GH.sill.plan(week).map((q) => [q.i, q]));
        GH.ON_SILL.forEach((n, i) => { const a = house.get(n), b = shelf.get(i); if (!a !== !b || a && (a.pot !== b.pot || a.st !== b.st || a.sp.replace(/^s(?=peony|poppy|daisy|lav)/, '') !== b.sp.replace(/^s(?=peony|poppy|daisy|lav)/, ''))) bad.push([week, n, a, b]); });
      }
      return bad;
    });
    expect(await same()).toEqual([]);
    expect(await page.evaluate(() => GH.ON_SILL.map((n) => GH.strip.SLOTS[n][0]).every((x, k, a) => !k || a[k - 1] < x))).toBe(true); // in the same order
    await choose({ 0: 'viola', 3: 'pink-daisy', 6: 'none', 11: 'white-peony' }, { 3: 'teal', 0: 'lilac' });
    expect(await same()).toEqual([]);
    expect((await shown())[1].length).toBe(11);
  });
  test('a garden of one study session starts with a seedling in every place and ends full', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip,sill' });
    const r = await page.evaluate(() => {
      const usual = JSON.stringify(GH.strip.SLOTS); GH.choose({ 3: 'none' }, {}, true);
      const at = (week) => [GH.strip, GH.sill].map((a) => a.plan(week).map((q) => q.st)), out = { start: at(0), end: at(16), falls: 0, steps: 0 };
      let was = at(0)[0]; for (let w = 0.25; w <= 16; w += 0.25) { const is = at(w)[0]; is.forEach((st, k) => { if (st < was[k]) out.falls++; }); if (is.join() !== was.join()) out.steps++; was = is; }
      GH.choose({}, {}); out.back = JSON.stringify(GH.strip.SLOTS) === usual; return out;
    });
    expect(r.start).toEqual([Array(14).fill(1), Array(11).fill(1)]);
    expect(Math.min(...r.end.flat())).toBe(3);
    expect(r.falls).toBe(0); expect(r.steps).toBeGreaterThan(25); // something changes about every minute
    expect(r.back).toBe(true);
  });
  test('a page plants what Python sends', async () => {
    await visit({ state: S({ animate: false }), kinds: 'strip' });
    const before = await page.evaluate(() => print());
    await set(S({ animate: false, spots: { 1: 'pink-daisy', 0: 'none' } }));
    expect(await page.evaluate(() => print())).not.toBe(before);
    await set(S({ animate: false }));
    expect(await page.evaluate(() => print())).toBe(before);
  });
  test('the shop: plant first or place first, take out, pots, undo, and the usual garden', async () => {
    await visit({ state: S({ animate: false }) });
    await page.evaluate(async () => {
      document.body.innerHTML = '<div id="shop"></div>'; window.sent.length = 0;
      await new Promise((done) => { const s = document.createElement('script'); s.src = '/web/shop.js'; s.onload = done; document.body.append(s); });
    });
    const press = (sel, text) => page.evaluate(([q, t]) => { const b = [...document.querySelectorAll(q)].find((e) => !t || (e.querySelector('b') || e).textContent === t); b.click(); return document.querySelector('.said').textContent; }, [sel, text]);
    const spot = (n) => page.evaluate((i) => { document.querySelectorAll('.spot')[i].click(); return document.querySelector('.said').textContent; }, n);
    const last = async () => JSON.parse((await sent('flowers')).at(-1).slice('garden:flowers:'.length));
    await press('.dot[title="Pink poppy"]');
    expect(await spot(0)).toBe('Pink poppy planted, in the doorway.');
    await spot(3); expect(await last()).toEqual({ spots: { 0: 'pink-poppy', 3: 'pink-poppy' }, pots: {}, decor: {} });
    expect(await page.evaluate(() => document.querySelectorAll('.spot')[4].disabled)).toBe(true); // no poppies in a basket
    expect(await spot(3)).toBe('Pink poppy taken out.'); // the second click
    expect((await last()).spots[3]).toBe('none');
    const sorts = await page.evaluate(() => [document.querySelectorAll('.sort').length, GH.PLANTS.filter((p) => ![...document.querySelectorAll('.dot')].some((d) => d.title === p.name) && ![...document.querySelectorAll('.tile b')].some((b) => b.textContent === p.name)).map((p) => p.id)]);
    expect(sorts[1]).toEqual([]); // each plant is a tile, or a colour of one
    await press('.dot[title="Yellow tulip"]'); expect(await page.evaluate(() => [...document.querySelectorAll('.sort .tile[aria-pressed=true] b')].map((b) => b.textContent))).toEqual(['Yellow tulip']); await press('.tile', 'Yellow tulip');
    const offered = () => page.evaluate(() => [...document.querySelectorAll('.line .tool')].filter((b) => !b.hidden).map((b) => b.textContent));
    expect(await offered()).toEqual(['Undo']); await spot(1); expect(await offered()).toEqual(['Take it out', 'Undo']); await spot(1); // only where there is something to take out
    await press('.glaze'); await press('.glaze'); // on and off again: no tool
    expect(await spot(3)).toContain('empty');
    await press('.dot[title="Viola"]'); expect((await last()).spots[3]).toBe('viola');
    await press('.glaze[title=lilac]'); await spot(0); expect((await last()).pots).toEqual({ 0: 'lilac' });
    await press('.dot[title="Pink climbing glory"]'); await spot(15); expect((await last()).spots[15]).toBe('pink-climbing-glory');
    await press('.tool', 'Undo'); expect((await last()).spots[15]).toBeUndefined();
    await press('.tool', 'Surprise me'); expect(Object.values((await last()).spots)).not.toContain('none');
    await press('.tool', 'Reset');
    await press('.tile', 'Garden gnome'); await spot(3); expect((await last()).decor).toEqual({}); await spot(17); expect((await last()).decor).toEqual({ 1: 'gnome' });
    await spot(17); expect((await last()).decor).toEqual({}); await spot(16);
    await press('.tile', 'Cherry tree'); await spot(19); expect((await last()).decor).toEqual({ 0: 'gnome', 3: 'cherry' });
    await press('.glaze[title=teacup]'); await spot(1); expect((await last()).pots[1]).toBe('teacup');
    const seen = new Set();
    for (let k = 0; k < 12; k++) {
      await press('.tool', 'Surprise me'); const g = await last(), all = await page.evaluate((t) => { const u = GH.tidy(t.spots, t.pots, t.decor, t.paint); return JSON.stringify(u) === JSON.stringify(t); }, g);
      expect(all).toBe(true); expect(Object.keys(g.decor).slice(0, 5)).toEqual(['0', '1', '2', '3', '4']); expect(new Set(Object.values(g.decor)).size).toBe(Object.keys(g.decor).length); expect(JSON.stringify(g)).not.toContain('empty-'); seen.add(JSON.stringify(g));
    }
    expect(seen.size).toBe(12);
    const themed = await page.evaluate(() => { // what it says is what it is, and never the same theme twice in a row
      const b = [...document.querySelectorAll('.tool')].find((e) => e.textContent === 'Surprise me'), names = new Set(), bad = []; let was = '';
      for (let k = 0; k < 120; k++) {
        b.click(); const name = document.querySelector('.said').textContent.split('.')[0], q = GH.THEMES.find((x) => x.name === name), g = GH.tidy(Shop.state().spots, Shop.state().pots, Shop.state().decor, Shop.state().paint); names.add(name);
        if (q && (name === was || !q.paints.includes(g.paint || 'green') || Object.values(g.decor).some((d) => !q.yard.includes(d) && !q.tree.includes(d)) || Object.values(g.spots).some((p) => ![].concat(q.pot, q.hang, q.climb, q.box).includes(p)))) bad.push(name);
        was = name;
      }
      return [names.size, bad];
    });
    expect(themed).toEqual([9, []]);
    const themes = () => page.evaluate(() => [document.querySelector('.themes').hidden, [...document.querySelectorAll('.theme')].map((e) => e.textContent), [...document.querySelectorAll('.theme[aria-pressed=true]')].map((e) => e.textContent).join()]);
    expect((await themes())[0]).toBe(true); await press('.tool', 'Themes'); // not there until it is asked for
    expect((await themes()).slice(0, 2)).toEqual([false, ['Pink', 'Cottage', 'Desert', 'Japanese', 'Fairy', 'Sunny', 'Moonlight', 'Kitchen', 'Everything']]);
    expect(await press('.theme', 'Desert')).toContain('A desert garden.'); const desert = await last(); expect((await themes())[2]).toBe('Desert');
    expect(await press('.theme', 'Desert')).toContain('A desert garden.'); expect(await last()).not.toEqual(desert); // another one of the same kind
    expect(await press('.theme', 'Everything')).toContain('A bit of everything.');
    await press('.theme', 'Kitchen'); await press('.dot[title="Peony"]'); await spot(0); expect((await themes())[2]).toBe(''); await press('.dot[title="Peony"]'); // it has been changed
    await press('.tool', 'Themes'); expect((await themes())[0]).toBe(true);
    seen.add(JSON.stringify(await last()));
    await press('.tool', 'Clear'); const none = await last(); expect(Object.values(none.spots)).toEqual(Array(16).fill('none')); expect(none.decor).toEqual({});
    expect(await page.evaluate(() => [...document.querySelectorAll('.tool')].find((b) => b.textContent === 'Clear').disabled)).toBe(true);
    await press('.tool', 'Undo'); expect(JSON.stringify(await last())).toBe([...seen].pop());
    await press('.tool', 'Lock'); await spot(0); await spot(19); const kept = await last(); // a place that is locked keeps its plant, pot or tree
    for (let k = 0; k < 8; k++) { await press('.tool', 'Surprise me'); const g = await last(); expect([g.spots[0], g.pots[0], g.decor[3]]).toEqual([kept.spots[0], kept.pots[0], kept.decor[3]]); expect(new Set(Object.values(g.decor)).size).toBe(Object.keys(g.decor).length); }
    const savedNow = async () => JSON.parse((await sent('saved')).at(-1).slice('garden:saved:'.length)).gardens, mine = await last();
    await press('.head .tool', 'Save this garden'); expect(await savedNow()).toEqual([mine]);
    expect(await page.evaluate(() => document.querySelector('.head .tool').disabled)).toBe(true); // not the same one twice
    await press('.tool', 'Reset'); expect(await last()).toEqual({ spots: {}, pots: {}, decor: {} });
    const shown = () => page.evaluate(() => [[...document.querySelectorAll('.group')].filter((g) => !g.hidden).length, document.querySelector('.tab[aria-pressed=true]').textContent, [...document.querySelectorAll('.group:not([hidden]) .shelf:not([hidden])')].length]);
    await press('.tab', 'Plants'); expect(await shown()).toEqual([1, 'Plants', 6]); await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    await spot(19); expect(await shown()).toEqual([1, 'Trees', 1]); await spot(4); expect(await shown()).toEqual([1, 'Plants', 1]); await spot(4); // a place opens what fits it, and no more
    await press('.house[title=rose]'); expect((await last()).paint).toBe('rose'); await press('.head .tool', 'Save this garden'); expect((await savedNow()).length).toBe(2);
    const open = () => page.evaluate(() => [!document.querySelector('.desk').hidden, document.querySelectorAll('.keep').length, document.querySelector('.number').textContent]);
    const key = (k) => page.evaluate((w) => { const e = new KeyboardEvent('keydown', { key: w, bubbles: true, cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented; }, k);
    expect(await open()).toEqual([false, 2, '']); await press('.opener'); expect((await open())[0]).toBe(true); // the book of saved gardens
    expect(await page.evaluate(() => document.querySelector('.opener').textContent)).toBe('Saved gardens (2)');
    expect(await key('Escape')).toBe(true); expect((await open())[0]).toBe(false); expect(await key('Escape')).toBe(false); // the next one is Anki's, and closes the window
    await press('.opener'); await press('.keep .use'); expect(await last()).toEqual(mine); expect((await open())[0]).toBe(false);
    await press('.opener'); await press('.keep .drop'); expect((await savedNow()).length).toBe(1); await press('.again'); expect((await savedNow())[0]).toEqual(mine); expect((await savedNow()).length).toBe(2); // torn out and put back
    for (const name of ['Pink', 'Desert', 'Sunny', 'Fairy', 'Kitchen', 'Moonlight']) { await press('.theme', name); await press('.head .tool'); while (!(await page.evaluate(() => document.querySelector('.turn[aria-label="Next pages"]').disabled))) await key('ArrowRight'); }
    expect((await savedNow()).length).toBe(8); expect(await open()).toEqual([true, 4, '2 of 2']); expect(await page.evaluate(() => document.querySelector('.head .tool').disabled)).toBe(true); // full
    await key('ArrowLeft'); expect((await open())[2]).toBe('1 of 2'); for (let k = 0; k < 6; k++) await press('.keep .drop');
    expect((await savedNow()).length).toBe(2); expect((await open())[2]).toBe(''); await key('Escape');
    await press('.keep .use'); const first = await last(); expect(first).toEqual((await savedNow())[0]); await press('.keep .drop'); while ((await savedNow()).length) await press('.keep .drop');
    await press('.tool', 'Reset'); await press('.house[title=rose]'); await press('.head .tool', 'Save this garden'); expect((await savedNow()).length).toBe(1);
    expect(await savedNow()).toEqual([{ spots: {}, pots: {}, decor: {}, paint: 'rose' }]);
  });
});

describe('decorations, trees and special pots', () => {
  const art = (week, decor, pots) => page.evaluate(([w, d, p]) => { GH.choose({}, p || {}, false, d); const g = new PX.Surface(GH.strip.w, GH.strip.h); GH.strip.draw(g, 700, { week: w, watered: 0.99, hour: 12, still: true }); let h = 0; for (const v of g.d) h = (Math.imul(h, 31) + v) | 0; GH.choose({}, {}); return h; }, [week, decor, pots]);
  test('each grows with the garden, and none is the usual picture', async () => {
    await visit({ state: S({ animate: false }) });
    const list = await page.evaluate(() => GH.ITEMS); expect(list.length).toBe(29);
    for (const it of list) {
      if (it.kind === 'pot') { expect(await art(16, {}, { 0: it.id })).not.toBe(await art(16, {})); continue; }
      const n = it.kind === 'tree' ? 3 : 0, seen = new Set();
      const stages = await page.evaluate(([id, weeks]) => weeks.map((w) => GH.itemArt(id, w).map((q) => [q[0].w, q[0].h, q[1], q[2], [...q[0].data].reduce((a, v) => (Math.imul(a, 31) + v) | 0, 0)].join()).join(';')), [it.id, it.kind === 'tree' ? [0.6, 5, 9, 14] : [1, 6, 12]]);
      stages.forEach((s) => seen.add(s)); expect([it.id, seen.size]).toEqual([it.id, it.kind === 'tree' ? 4 : 3]);
      expect(await art(16, { [n]: it.id })).not.toBe(await art(16, {}));
    }
  });
  test('two things change with the season, and the others do not', async () => {
    await visit({ state: S({ animate: false }) });
    const looks = await page.evaluate(() => GH.ITEMS.filter((i) => i.kind !== 'pot').map((i) => [i.id, [1, 16].map((w) => new Set(['spring', 'summer', 'autumn', 'winter'].map((s) => GH.itemArt(i.id, w, s).map((q) => q[0].data.join()).join(';'))).size)]));
    for (const [id, n] of looks) expect([id, n[1]]).toEqual([id, id === 'seasonal' || id === 'fourseasons' ? 4 : 1]);
    expect(await page.evaluate(() => GH.itemArt('seasonal', 16, null).length === GH.itemArt('seasonal', 16, 'spring').length)).toBe(true); // no season: as in spring
  });
  test('the house can be painted, and green is as it was', async () => {
    await visit({ state: S({ animate: false }) }); const shot = (paint, hour) => page.evaluate(([p, h]) => { Garden.setState({ ...Garden.items[0].state, paint: p, hour: h, seen: null }); return document.querySelector('canvas').toDataURL(); }, [paint, hour]);
    for (const hour of [12, 23]) { const green = await shot('', hour), all = new Set(); for (const p of await page.evaluate(() => Object.keys(GH.PAINTS))) all.add(await shot(p, hour)); expect(all.size).toBe(6); expect(all.has(green)).toBe(true); expect(await shot('gold', hour)).toBe(green); }
  });
  test('a tree does not go in the yard, and nobody can name what there is not', async () => {
    await visit({ state: S({ animate: false }) });
    expect(await page.evaluate(() => GH.tidy({}, {}, { 0: 'cherry', 3: 'gnome', 1: 'dragon', 2: 'striped', 9: 'gnome', 4: 'pine' }).decor)).toEqual({ 4: 'pine' });
  });
  test('the page shows them, and a change of them is drawn', async () => {
    await visit({ state: S({ animate: false }) }); const shot = () => page.evaluate(() => document.querySelector('canvas').toDataURL()), before = await shot();
    await set(S({ animate: false, decor: { 2: 'birdbath', 4: 'apple' } })); expect(await shot()).not.toBe(before);
  });
});

describe('the line under the glasshouse', () => {
  const load = (state) => page.evaluate(async (s) => {
    const d = document.createElement('div'); d.id = 'garden-next'; document.body.append(d); Garden.setState(s); window.sent.length = 0;
    await new Promise((done) => { const e = document.createElement('script'); e.src = '/web/next.js'; e.onload = done; document.body.append(e); });
  }, state);
  const text = () => page.evaluate(() => document.getElementById('garden-next').textContent);
  const ahead = (from, by) => Array.from({ length: 40 }, (_, n) => Math.min(16, from + by * n));
  test('it is there when the script runs in the head, as Anki has it', async () => {
    await visit({ state: S({ animate: false }) });
    const html = await page.evaluate(async (s) => {
      const names = ['px.js', 'gh-art.js', 'gh-flora.js', 'gh-life.js', 'gh-items.js', 'gh-strip.js', 'gh-moments.js', 'gh-plants.js', 'garden.js', 'next.js'], f = document.createElement('iframe');
      f.srcdoc = '<head><script>window.GARDEN_STATE=' + JSON.stringify(s) + '<' + '/script>' + names.map((n) => '<script src="/web/' + n + '"><' + '/script>').join('') + '</head><body><canvas data-garden="strip"></canvas><div id="garden-next"></div></body>';
      await new Promise((done) => { f.onload = done; document.body.append(f); }); return f.contentDocument.getElementById('garden-next').textContent;
    }, S({ week: -1, watered: 0, animate: false }));
    expect(html).toContain('your first plant');
  });
  test('it names the next thing and counts the days, today among them until its work is done', async () => {
    await visit({ state: S({ animate: false }) });
    await load(S({ week: 1.1, watered: 0.5, thirst: 0, animate: false, ahead: [1.2, 1.5, 1.6, 2.01, 2.5] }));
    const next = (week, a) => page.evaluate(([w, l]) => GardenNext.nextUp(w, l), [week, a]);
    expect(await next(1.1, [1.2, 1.5, 1.65, 2.01])).toEqual({ id: 'peony', what: 'opens', day: 3 });
    expect(await next(1.9, [1.95, 2.01])).toEqual({ id: 'peony', what: 'opens', day: 1 });
    expect(await next(15.99, [16])).toBe(null);
    await set(S({ week: 1.9, watered: 0.5, thirst: 0, animate: false, ahead: [2.01, 2.2] })); expect(await text()).toBe('Finish today\u2019s cards and your peony opens.');
    await set(S({ week: 1.9, watered: 1, thirst: 0, animate: false, ahead: [1.9, 2.01] })); expect(await text()).toBe('Your peony opens on your next study day.');
    await set(S({ week: 1.9, watered: 0.5, thirst: 0, animate: false, ahead: [1.95, 2.01] })); expect(await text()).toBe('Your peony opens in about 2 study days.');
    await set(S({ week: 1.9, watered: 0.5, thirst: 0, animate: false, ahead: [1.95, 2.01], spots: { 0: 'white-peony' } })); expect(await text()).toContain('white peony');
    await set(S({ week: 1.9, watered: 0, thirst: 6, animate: false, ahead: [1.95, 2.01] })); expect(await text()).toContain('thirsty');
    await set(S({ week: 16, watered: 0, thirst: 0, animate: false, ahead: [] })); expect(await text()).toBe('');
  });
});
