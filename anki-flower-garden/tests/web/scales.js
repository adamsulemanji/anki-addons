/* What is on the glass is the art, pixel for pixel, at the display scales people have.
 *
 * Each scale is a real one, in a Chrome of its own. Playwright's `deviceScaleFactor` lays the page out in 64ths of a point and
 * enlarges that, so boxes miss the screen's pixels: a soft last row at 125%, which no such screen shows.
 *
 * `bun run test:web` runs this apart from the other tests, which is why its name does not end in .test.js. At the end of the
 * long run a Mac lost the Chromes that were started here, and the tests after them failed as well. */
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { chromium } from 'playwright-core';
import { S, query, serve } from './serve.js';

let server;
beforeAll(() => { server = serve(); });
afterAll(() => { server?.stop(true); });

/** The pixels of the screenshot that are not the art's. */
const wrongPixels = async (b64) => {
  const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()), c = new OffscreenCanvas(img.width, img.height).getContext('2d');
  c.drawImage(img, 0, 0);
  const it = Garden.items[0], r = it.canvas.getBoundingClientRect(), dpr = devicePixelRatio, s = c.getImageData(0, 0, img.width, img.height), a = it.ctx.getImageData(0, 0, it.canvas.width, it.canvas.height);
  const k = Math.round(r.width * dpr / a.width), x0 = Math.round(r.left * dpr), y0 = Math.round(r.top * dpr);
  let bad = 0;
  for (let y = 0; y < a.height * k; y++) for (let x = 0; x < a.width * k; x++) { const i = (Math.floor(y / k) * a.width + Math.floor(x / k)) * 4, j = ((y0 + y) * s.width + x0 + x) * 4; if (a.data[i + 3] && (a.data[i] !== s.data[j] || a.data[i + 1] !== s.data[j + 1] || a.data[i + 2] !== s.data[j + 2])) bad++; }
  return { bad, dpr, shown: r.left >= 0 && x0 + a.width * k <= s.width && y0 + a.height * k <= s.height };
};

for (const scale of [1, 1.25, 1.5, 1.75, 2, 2.25, 2.8]) test(`the art is on the glass, pixel for pixel, at ${scale * 100}%`, async () => {
  const browser = await chromium.launch({ channel: 'chrome', args: ['--force-device-scale-factor=' + scale, '--window-size=700,560'] }); // in points
  try {
    const page = await browser.newPage({ viewport: null }), errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    for (const kinds of ['strip', 'window']) {
      await page.goto(query(server, { kinds, state: S({ animate: false }) }));
      const got = await page.evaluate(wrongPixels, (await page.screenshot()).toString('base64'));
      expect(got.dpr).toBeCloseTo(scale, 3);
      expect([kinds, got.shown, got.bad]).toEqual([kinds, true, 0]);
    }
    expect(errors).toEqual([]);
  } finally { await browser.close(); }
}, 60000);
