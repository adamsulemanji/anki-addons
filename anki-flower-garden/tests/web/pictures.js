/** A fingerprint of the pictures: thousands of gardens, drawn and hashed in groups.
 *
 *   bun tests/web/pictures.js [add-on folder]            print the fingerprints
 *   bun tests/web/pictures.js --write                    accept what is drawn now: after a change that is meant to show
 *
 * pictures.test.js compares them with pictures.json. A clean-up of the code must leave every one as it is. */
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { loadArt } from './art.js';

export function fingerprints(addon) {
  const { GH, PX } = loadArt(addon), out = {};
  let seed = 1; const random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const pick = (list) => list[Math.floor(random() * list.length)], often = (p) => random() < p;
  const PLANTS = GH.PLANTS.map((p) => p.id), ITEMS = GH.ITEMS.map((i) => i.id), POTS = [...GH.GLAZES, ...GH.ITEMS.filter((i) => i.kind === 'pot').map((i) => i.id)];
  const places = GH.PLACES.length, yard = GH.YARD.length, paints = Object.keys(GH.PAINTS);
  const garden = () => {
    const spots = {}, pots = {}, decor = {};
    if (often(0.6)) for (let n = 0; n < places; n++) if (often(0.5)) spots[n] = often(0.15) ? GH.NONE : pick(PLANTS);
    if (often(0.5)) for (let n = 0; n < places + yard; n++) if (often(0.3)) pots[n] = pick(POTS);
    if (often(0.6)) for (let n = 0; n < yard; n++) if (often(0.4)) decor[n] = pick([...ITEMS, ...PLANTS]);
    return [spots, pots, often(0.3), decor, often(0.5) ? pick(paints) : '', often(0.3)];
  };
  const weather = () => ({ hour: pick([null, 2, 5.5, 8, 12, 17.5, 20, 23]), season: pick([null, 'spring', 'summer', 'autumn', 'winter']), rain: often(0.12), overcast: often(0.12), thirst: often(0.3) ? random() * 10 : 0 });
  const state = (f) => {
    const s = { ...weather(), week: often(0.1) ? -1 : Math.round(random() * 64) / 4, watered: pick([0, 0.2, 0.5, 0.9, 0.99, 1]), life: often(0.8), still: often(0.1), theme: pick(['light', 'dark']) };
    if (s.hour === null) s.hour = 11;
    if (often(0.2)) s.event = { from: s.watered * random() * 0.9, to: s.watered, since: f - Math.floor(random() * 180) };
    if (often(0.15)) s.hover = f - Math.floor(random() * 60);
    if (s.hover !== undefined && often(0.5)) s.left = s.hover + Math.floor(random() * 30);
    if (often(0.15)) s.grew = { from: Math.max(0, s.week - random() * 2), since: f - Math.floor(random() * 30) };
    if (often(0.1)) s.finish = { since: f - Math.floor(random() * 120) };
    return s;
  };
  const group = (name, n, draw) => { for (let g = 0; g < n; g++) { const h = createHash('sha256'); seed = 1000 * (g + 1) + name.length; draw(h); out[`${name} ${g}`] = h.digest('hex').slice(0, 16); } };
  const scene = (art) => (h) => {
    for (let i = 0; i < 25; i++) {
      GH.choose(...garden());
      for (let j = 0; j < 4; j++) {
        const f = Math.floor(random() * 1036800), s = state(f);
        for (const t of [f, f + 1, f + 7]) { const g = new PX.Surface(art.w, art.h); art.draw(g, t, s); h.update(new Uint8Array(g.d.buffer, g.d.byteOffset, g.d.byteLength)); h.update(art.busy(t, s) ? '1' : '0'); }
        h.update(JSON.stringify([art.wet(s.week, s.watered), GH.lightFor(s.hour, s.watered >= 1, s.season)]));
      }
    }
  };
  group('strip', 24, scene(GH.strip)); group('sill', 12, scene(GH.sill));
  const paint = (h, art, f, s) => { const g = new PX.Surface(art.w, art.h); art.draw(g, f, s); h.update(new Uint8Array(g.d.buffer, g.d.byteOffset, g.d.byteLength)); };
  group('each plant', 1, (h) => { // in every place it can have, at every size and stage, well and wilting
    for (const id of PLANTS) {
      const spots = {}; for (let n = 0; n < places; n++) if (GH.fits(id, n)) spots[n] = id;
      const decor = {}; for (let n = 0; n < yard; n++) if (GH.stands(id, n)) decor[n] = id;
      GH.choose(spots, {}, false, decor, '');
      for (const week of [1, 3, 6, 10, 16]) for (const [watered, thirst, f] of [[0, 0, 5], [1, 0, 300], [0, 5, 77], [0, 9, 1234]]) for (const art of [GH.strip, GH.sill]) paint(h, art, f, { week, watered, thirst, hour: 12, life: true });
    }
  });
  group('each thing', 1, (h) => {
    for (const { id, kind } of GH.ITEMS) for (let n = 0; n < yard; n++) if (kind === 'pot' || GH.stands(id, n)) {
      GH.choose({}, kind === 'pot' ? { [n]: id } : {}, false, kind === 'pot' ? {} : { [n]: id }, '');
      for (const week of [0, 4, 9, 16]) for (const season of ['spring', 'summer', 'autumn', 'winter']) paint(h, GH.strip, 100, { week, watered: 0.5, hour: week === 9 ? 23 : 12, season, life: true });
    }
  });
  group('catalog', 1, (h) => h.update(JSON.stringify([GH.PLANTS, GH.ITEMS, GH.THEMES, GH.PLACES, GH.YARD, GH.GLAZES, paints])));
  return out;
}

if (import.meta.main) {
  const arg = process.argv[2], got = JSON.stringify(fingerprints(arg === '--write' ? undefined : arg), null, 1);
  if (arg === '--write') writeFileSync(new URL('pictures.json', import.meta.url), got + '\n'); else console.log(got);
}
