/* A real Chrome with a page of the add-on in it, for the tests. Each test file calls useBrowser() once.
 * GARDEN_ART_DIR=<folder> runs them against another copy of the art files (garden.js always comes from src). */
import { afterAll, afterEach, beforeAll, expect, setDefaultTimeout } from 'bun:test';
import { chromium } from 'playwright-core';
import { query, serve } from './serve.js';

export { S } from './serve.js';
export let browser, page;
let server, errors = [];

export const url = (q) => query(server, q);
export const debug = () => page.evaluate(() => Garden.debug());
export const sent = (kind) => page.evaluate((k) => window.sent.filter((m) => m.startsWith('garden:' + k)), kind);
export const set = (s) => page.evaluate((x) => Garden.setState(x), s);
export const beatOf = (m) => JSON.parse(m.slice('garden:beat:'.length));

/** A new page in a window of its own, in place of the one before. Anything that goes wrong in it fails the test. */
export async function open(options) {
  if (page) await page.context().close();
  const context = await browser.newContext(options);
  page = await context.newPage();
  errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return page;
}

/** Opens fixture.html with these queries. clock: the page's time, which then only goes on with page.clock.runFor(). */
export async function visit(q, opts = {}) {
  const { clock, ...options } = opts;
  await open({ viewport: { width: 1000, height: 700 }, ...options });
  if (clock) { await page.clock.install({ time: +clock - 1000 }); await page.clock.pauseAt(+clock + 40); } // half way between two ticks, when this one has been drawn
  await page.goto(url(q));
  await page.evaluate(() => {
    const hash = (d) => { let h = 0; for (const v of d) h = (Math.imul(h, 31) + v) | 0; return h; };
    // a cheap fingerprint of what is on a canvas
    window.print = (i = 0) => { const it = Garden.items[i]; return hash(new Uint32Array(it.ctx.getImageData(0, 0, it.canvas.width, it.canvas.height).data.buffer)); };
    window.hide = (v) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); };
  });
}

export function useBrowser() {
  setDefaultTimeout(60000);
  beforeAll(async () => { server = serve(); browser = await chromium.launch({ channel: 'chrome' }); });
  afterEach(() => expect(errors).toEqual([]));
  afterAll(async () => { await browser?.close(); server?.stop(true); browser = page = null; });
}
