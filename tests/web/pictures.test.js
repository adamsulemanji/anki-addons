/** Every picture is as it was. If one is meant to change: bun tests/web/pictures.js --write */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fingerprints } from './pictures.js';

test('the pictures are as they were', () => {
  expect(fingerprints()).toEqual(JSON.parse(readFileSync(new URL('pictures.json', import.meta.url), 'utf8')));
}, 60000);
