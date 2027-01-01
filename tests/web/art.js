/** The add-on's own scripts, in the order its pages load them, without a browser. */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = new URL('../..', import.meta.url).pathname;

/** The order is written down once, in the Python that builds the pages. */
export function scriptOrder(addon) {
  for (const f of readdirSync(addon).filter((f) => f.endsWith('.py'))) {
    const m = /^SCRIPTS = \(([^)]*)\)/m.exec(readFileSync(join(addon, f), 'utf8'));
    if (m) return [...m[1].matchAll(/"([^"]+\.js)"/g)].map((x) => x[1]);
  }
  throw new Error('no SCRIPTS in ' + addon);
}

/** Runs the art in this process and returns { GH, PX }. Only one add-on folder per process. */
export function loadArt(addon = join(ROOT, 'src/anki_garden')) {
  globalThis.ImageData ??= class { constructor(w, h) { this.width = w; this.height = h; this.data = new Uint8ClampedArray(w * h * 4); } };
  globalThis.window = globalThis;
  globalThis.location = { search: '', hash: '', href: '' };
  const names = scriptOrder(addon).filter((f) => f !== 'garden.js');
  for (const f of [...names.slice(0, -1), 'gh-sill.js', names[names.length - 1]]) (0, eval)(readFileSync(join(addon, 'web', f), 'utf8'));
  return { GH: globalThis.GH, PX: globalThis.PX };
}
