/** The pages can draw everything that is in the catalogue. tests/test_ui_shell.py checks it from Python's side. */
import { expect, test } from 'bun:test';
import { loadArt } from './art.js';

const { GH } = loadArt(), { plants, items, glazes, paints, places, yard, themes } = globalThis.CATALOG;

test('every plant has all its stages, in colours that exist', () => {
  for (const p of plants) {
    for (const size of ['big', 'small']) {
      if (!p[size]) { expect(p.big || p.small).toBeTruthy(); continue; }
      const set = GH.SET[GH.setName(p, size)];
      if (p.kind !== 'climb') expect([p.id, size, set && set.length]).toEqual([p.id, size, 5]);
    }
    for (const pair of p.dye ? p.dye.split(' ') : []) for (const colour of pair.split('>')) expect([p.id, colour in GH.C]).toEqual([p.id, true]);
  }
});

test('every decoration, tree, pot and paint is drawn', () => {
  for (const item of items.filter((i) => i.kind !== 'pot')) for (const season of ['spring', 'summer', 'autumn', 'winter']) expect([item.id, GH.itemArt(item.id, 16, season).length > 0]).toEqual([item.id, true]);
  for (const pot of [...glazes, ...items.filter((i) => i.kind === 'pot').map((i) => i.id)]) expect([pot, !!GH.POTB[pot], !!GH.POTSM[pot]]).toEqual([pot, true, true]);
  for (const ink of Object.values(paints)) expect(ink.map((c) => c in GH.C)).toEqual([true, true]);
});

test('the places are the slots of the glasshouse, and then the climber', () => {
  expect(GH.PLACES.map((p) => p.kind)).toEqual(places);
  expect(yard.every((p) => ['yard', 'tree'].includes(p.kind) && p.where)).toBe(true);
  expect(themes.length).toBeGreaterThan(0);
});
