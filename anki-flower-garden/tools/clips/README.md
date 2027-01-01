# Clips

Films the GIFs, videos and stills that show the add-on: the README pictures, the listing and
the launch clips. Every frame comes from the add-on's own drawing code
(`src/anki_garden/web/`) at a tick this tool sets, so the same commit gives the same
pictures, and a change to the art only needs a new run.

```bash
node tools/clips/render.mjs                    # everything, into dist/clips/
node tools/clips/render.mjs semester light     # only these shots
node tools/clips/render.mjs --list             # the shots and their lengths
node tools/clips/render.mjs --sheet weather    # a contact sheet, to check a shot quickly
```

Needs node, ffmpeg, and Playwright with a Chrome it can start. With `gifsicle` on the path the
GIFs come out several times smaller, with the same pixels.

To watch a shot, open `tools/clips/stage.html?shot=semester&play=1` in a browser.

## What is where

- `shots.js`: the shots. Each is a function of the frame number that hands `GH.scene` or
  `GH.strip.draw` a tick and the options the page runtime would. The timings a person may
  want to change are constants at the top of each shot; the week times of the semester
  (`WEEK_AT`) sit on the beats of the music.
- `stage.html`: the page they are filmed on, with a deck screen of made-up decks.
- `render.mjs`: takes the frames and makes the files. `OUTPUTS` at its top lists every file,
  its shot and its scale.

## Rules

- One art pixel is always a whole number of screen pixels. Nothing is smoothed or dithered.
- Twelve frames a second, the add-on's own tick. Videos repeat each frame once (24 a second).
- The glasshouse alone has no ground of its own: its GIFs are see-through with hard edges, so
  they sit on a light or a dark page.
- Only made-up decks. No real collection is ever opened.
- The videos are silent. Music is added outside the repository.
