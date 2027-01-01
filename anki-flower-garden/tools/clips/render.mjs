#!/usr/bin/env node
/* Films the clips: opens tools/clips/stage.html in headless Chrome, asks it for one frame at a time, and hands the frames
 * to ffmpeg. The frames come from the add-on's own drawing code at a tick that this script sets, so a run from the same
 * commit gives the same pictures.
 *
 *   node tools/clips/render.mjs                       every output in OUTPUTS, into dist/clips/
 *   node tools/clips/render.mjs semester watering     only these shots
 *   node tools/clips/render.mjs --out DIR             somewhere else
 *   node tools/clips/render.mjs --sheet semester      a contact sheet of one shot (every 6th frame), to check it quickly
 *   node tools/clips/render.mjs --list                the shots
 *
 * Needs node, ffmpeg and a Chrome that Playwright can start (playwright or playwright-core; CHROME=/path/to/chrome to name one).
 * With gifsicle on the path (or GIFSICLE=/path/to/gifsicle) the GIFs come out several times smaller, with the same pixels.
 * Every picture is a whole number of screen pixels per art pixel: `scale` below. Nothing is smoothed.
 */
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

/* What is made from each shot: [file, shot, scale, options]. gif: see-through where the shot is (`clear`), unless solid.
 * mp4: 24 frames a second (each tick twice), H.264, on the shot's ground colour. png: frame 0 of a still. */
const OUTPUTS = [
  ['clips/semester.gif', 'semester', 4],
  ['clips/semester.mp4', 'semester', 6],
  ['clips/semester-strip.gif', 'semester-strip', 4],
  ['clips/semester-decks.gif', 'semester-decks', 2],
  ['clips/semester-decks.mp4', 'semester-decks', 4],
  ['clips/semester-readme.gif', 'semester-readme', 4],
  ['clips/banner.gif', 'banner', 4],
  ['clips/semester-decks-dark.gif', 'semester-decks-dark', 2],
  ['clips/semester-square.mp4', 'semester-square', 3],
  ['clips/watering.gif', 'watering', 4],
  ['clips/watering.mp4', 'watering-decks', 4],
  ['clips/watering-decks.gif', 'watering-decks', 2],
  ['clips/watering-inside.gif', 'watering-inside', 4],
  ['clips/watering-inside.mp4', 'watering-inside', 6],
  ['clips/watering-square.mp4', 'watering-square', 3],
  ['clips/light.gif', 'light', 4],
  ['clips/light.mp4', 'light-inside', 6],
  ['clips/light-inside.gif', 'light-inside', 4],
  ['clips/weather.gif', 'weather', 4],
  ['clips/weather.mp4', 'weather-inside', 6],
  ['clips/weather-inside.gif', 'weather-inside', 4],
  ['clips/inside.gif', 'inside', 2],
  ['clips/inside.mp4', 'inside', 4],
  ['clips/step-inside.gif', 'inside-readme', 2],
  ['clips/step-inside-dark.gif', 'inside-readme-dark', 2],
  ['clips/semester-tall.mp4', 'semester-tall', 2],
  ['clips/follow.mp4', 'follow', 6],
  ['clips/follow-square.mp4', 'follow-square', 6],
  ['clips/details.mp4', 'details', 6],
  ['clips/details.gif', 'details', 4],
  ['clips/details-square.mp4', 'details-square', 6],
  ['clips/details-tall.mp4', 'details-tall', 6],
  ['clips/grow-home.gif', 'grow-home', 4],
  ['clips/dawn-home.gif', 'dawn-home', 4],
  ['clips/watering-page.gif', 'watering-page', 4],
  ['clips/light-page.gif', 'light-page', 4],
  ['clips/weather-page.gif', 'weather-page', 4],
  ['clips/bee.gif', 'bee', 6],
  ['clips/water.gif', 'water', 6],
  ['clips/butterfly.gif', 'butterfly', 6],
  ['clips/ladybird.gif', 'ladybird', 6],
  ['clips/lantern.gif', 'lantern', 6],
  ['stills/deck-light.png', 'deck-light', 4],
  ['stills/deck-dark.png', 'deck-dark', 4],
  ['stills/inside.png', 'inside-still', 4],
  ['stills/5-inside.png', 'inside-full', 4],
  ['stills/5-inside-gold.png', 'inside-gold', 4],
  ['stills/day-one-inside.png', 'day-one-inside', 4],
  ['stills/day-one-outside.png', 'day-one-outside', 4],
  ['stills/github-preview-a.png', 'preview-still', 4],
];

function args() {
  const a = process.argv.slice(2), o = { out: path.join(here, '..', '..', 'dist', 'clips'), only: [], list: false, sheet: null };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--out') o.out = path.resolve(a[++i]);
    else if (a[i] === '--list') o.list = true;
    else if (a[i] === '--sheet') o.sheet = a[++i];
    else o.only.push(a[i]);
  }
  return o;
}

async function browser() {
  let pw;
  try { pw = require('playwright'); } catch (e) { pw = require('playwright-core'); }
  return pw.chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
}

function ffmpeg(list) {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y'].concat(list), { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) throw new Error('ffmpeg failed: ' + list.join(' '));
}

/** Frames of one shot at one scale, as PNG files in a new folder. clear: keep the page see-through. */
async function film(br, shot, scale, clear, every) {
  const ctx = await br.newContext({ viewport: { width: shot.w, height: shot.h }, deviceScaleFactor: scale });
  const page = await ctx.newPage();
  page.on('pageerror', function (e) { throw e; });
  await page.goto(pathToFileURL(path.join(here, 'stage.html')).href);
  await page.evaluate(function (a) { window.Clips.open(a[0], a[1]); }, [shot.id, !clear]);
  const dir = mkdtempSync(path.join(tmpdir(), 'clip-' + shot.id + '-'));
  let n = 0;
  for (let i = 0; i < shot.frames; i += every || 1) {
    await page.evaluate(function (k) { window.Clips.frame(k); }, i);
    await page.screenshot({ path: path.join(dir, String(n++).padStart(5, '0') + '.png'), omitBackground: clear, clip: { x: 0, y: 0, width: shot.w, height: shot.h } });
  }
  await ctx.close();
  return dir;
}

function gif(dir, file, fps, clear) {
  // one palette for the whole clip, no dithering: the art is flat colour and must stay so
  const pal = path.join(dir, 'palette.png'), src = ['-framerate', String(fps), '-i', path.join(dir, '%05d.png')];
  ffmpeg(src.concat(['-vf', 'palettegen=stats_mode=full:max_colors=256' + (clear ? ':reserve_transparent=1' : ':reserve_transparent=0'), '-update', '1', pal]));
  ffmpeg(src.concat(['-i', pal, '-lavfi', 'paletteuse=dither=none:diff_mode=rectangle' + (clear ? ':alpha_threshold=128' : ''), '-loop', '0', file]));
  // gifsicle, when there is one, stores only what changes between frames; the pictures stay the same, pixel for pixel
  const sic = process.env.GIFSICLE || 'gifsicle', r = spawnSync(sic, ['-O3', '--no-comments', '-b', file], { stdio: 'ignore' });
  if (r.error || r.status !== 0) { if (!gif.warned) console.error('gifsicle was not found (GIFSICLE=/path/to/gifsicle): the GIFs are right but larger than they need to be'); gif.warned = true; }
}
function mp4(dir, file, fps, smooth) { // smooth: the camera has a frame of its own for every one shown
  ffmpeg(['-framerate', String(fps), '-i', path.join(dir, '%05d.png'), '-vf', 'fps=' + (smooth ? fps : fps * 2) + ',format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '12', '-tune', 'animation',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', '-an', file]);
}

const o = args();
const br = await browser();
try {
  const probe = await br.newPage();
  await probe.goto(pathToFileURL(path.join(here, 'stage.html')).href);
  const shots = await probe.evaluate(function () { return window.Clips.list(); }), fps = await probe.evaluate(function () { return window.Clips.fps; });
  await probe.close();
  const byId = Object.fromEntries(shots.map(function (s) { return [s.id, s]; }));

  if (o.list) {
    shots.forEach(function (s) { console.log(s.id.padEnd(18) + String(s.w + 'x' + s.h).padEnd(9) + (s.still ? 'still   ' : (s.frames / fps / s.rate).toFixed(2).padStart(5) + ' s  ') + s.title); });
  } else if (o.sheet) {
    const s = byId[o.sheet]; if (!s) throw new Error('no shot called ' + o.sheet);
    const dir = await film(br, s, 2, false, 6), file = path.join(o.out, o.sheet + '-sheet.png'), n = Math.ceil(s.frames / 6), cols = Math.min(n, s.w > 300 ? 4 : 5);
    mkdirSync(o.out, { recursive: true });
    ffmpeg(['-i', path.join(dir, '%05d.png'), '-vf', 'tile=' + cols + 'x' + Math.ceil(n / cols) + ':padding=4:color=0x14211f', '-frames:v', '1', '-update', '1', file]);
    rmSync(dir, { recursive: true, force: true });
    console.log(file);
  } else {
    const made = [];
    for (const [file, id, scale] of OUTPUTS) {
      if (o.only.length && !o.only.includes(id) && !o.only.includes(path.basename(file))) continue;
      const s = byId[id]; if (!s) throw new Error('no shot called ' + id);
      const to = path.join(o.out, file), kind = path.extname(file).slice(1), clear = s.clear && kind === 'gif';
      mkdirSync(path.dirname(to), { recursive: true });
      const dir = await film(br, s, scale, clear);
      if (kind === 'gif') gif(dir, to, fps, clear); else if (kind === 'mp4') mp4(dir, to, fps * s.rate, s.rate > 1);
      else ffmpeg(['-i', path.join(dir, '00000.png'), '-frames:v', '1', '-update', '1', to]);
      rmSync(dir, { recursive: true, force: true });
      const row = { file: file, shot: id, width: s.w * scale, height: s.h * scale, scale: scale, seconds: s.still ? 0 : +(s.frames / fps / s.rate).toFixed(2), bytes: statSync(to).size };
      made.push(row);
      console.log(file.padEnd(30) + (row.width + 'x' + row.height).padEnd(11) + (row.seconds ? row.seconds.toFixed(2) + ' s' : 'still').padEnd(9) + (row.bytes / 1e6).toFixed(2) + ' MB');
    }
    if (!o.only.length) writeFileSync(path.join(o.out, 'clips.json'), JSON.stringify(made, null, 1) + '\n');
  }
} finally {
  await br.close();
}
