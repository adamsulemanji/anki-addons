/* The flower shop, the decorations, and the line under the glasshouse. */
import { scriptOrder } from './art.js';
import { describe, expect, test } from 'bun:test';
import { S, open, page, sent, set, useBrowser, visit } from './browser.js';

useBrowser();

describe('the flower shop', () => {
  const draws = () => page.evaluate(() => {
    const hash = (d) => { let h = 0; for (const v of d) h = (Math.imul(h, 31) + v) | 0; return h; }, out = [];
    for (const week of [0, 3, 9, 16]) {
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
      expect((await draws()).length).toBe(8);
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
    expect((await draws()).length).toBe(8);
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
    await press('.tool', 'Reset'); const up = () => page.evaluate(() => document.querySelector('.tile.garland').getAttribute('aria-pressed')); expect(await up()).toBe('false');
    expect(await press('.garland')).toBe('The garland is up. It changes with the season.'); expect((await last()).garland).toBe(true); expect(await up()).toBe('true');
    await press('.tool', 'Surprise me'); expect((await last()).garland).toBe(true); // it stays up
    expect(await press('.garland')).toBe('The garland is down.'); expect('garland' in (await last())).toBe(false); await press('.garland'); await press('.tool', 'Clear'); expect('garland' in (await last())).toBe(false); // empty is empty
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
  test('there is no garland until it is hung, and it goes by the season', async () => {
    await visit({ state: S({ animate: false }) }); const look = (garland, season) => page.evaluate(([v, s]) => { GH.choose({}, {}, false, {}, '', v); const g = new PX.Surface(GH.strip.w, GH.strip.h); GH.strip.draw(g, 700, { week: 9, watered: 0.5, hour: 12, season: s, still: true }); GH.choose({}, {}); return g.d.join(); }, [garland, season]);
    for (const s of ['spring', 'summer', 'autumn', 'winter']) expect([s, (await look(true, s)) === (await look(undefined, s))]).toEqual([s, false]);
    expect(await page.evaluate(() => [{}, { garland: true }, { garland: false }].map((c) => JSON.stringify(GH.tidy({}, {}, {}, '', c.garland))))).toEqual(['{"spots":{},"pots":{},"decor":{}}', '{"spots":{},"pots":{},"decor":{},"garland":true}', '{"spots":{},"pots":{},"decor":{}}']);
  });
  test('the house can be painted, and green is as it was', async () => {
    await visit({ state: S({ animate: false }) }); const shot = (paint, hour) => page.evaluate(([p, h]) => { Garden.setState({ ...Garden.items[0].state, paint: p, hour: h}); return document.querySelector('canvas').toDataURL(); }, [paint, hour]);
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
    const html = await page.evaluate(async ([s, scripts]) => {
      const names = [...scripts, 'next.js'], f = document.createElement('iframe');
      f.srcdoc = '<head><script>window.GARDEN_STATE=' + JSON.stringify(s) + '<' + '/script>' + names.map((n) => '<script src="/web/' + n + '"><' + '/script>').join('') + '</head><body><canvas data-garden="strip"></canvas><div id="garden-next"></div></body>';
      await new Promise((done) => { f.onload = done; document.body.append(f); }); return f.contentDocument.getElementById('garden-next').textContent;
    }, [S({ week: -1, watered: 0, animate: false }), scriptOrder()]);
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
