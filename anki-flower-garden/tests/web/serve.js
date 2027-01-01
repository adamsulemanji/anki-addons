/* The page of fixture.html and the add-on's scripts, for the tests that need a browser. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const WEB = join(import.meta.dir, '../../src/anki_garden/web'), ART = process.env.GARDEN_ART_DIR || WEB;

export const S = (o) => ({ v: 1, day: '2026-12-24', week: 9, watered: 0.3, rain: false, event: null, seen: { watered: 0.3, week: 9 }, animate: true, hour: 12, ...o });
export const query = (server, q) => `http://localhost:${server.port}/?` + new URLSearchParams(Object.entries(q).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
export const serve = () => Bun.serve({ port: 0, hostname: 'localhost', async fetch(req) {
  const p = new URL(req.url).pathname;
  if (p === '/favicon.ico') return new Response('');
  const f = p === '/' ? join(import.meta.dir, 'fixture.html') : join(p === '/web/garden.js' ? WEB : ART, p.replace('/web/', ''));
  return existsSync(f) ? new Response(Bun.file(f)) : new Response('', { status: 404 });
} });
