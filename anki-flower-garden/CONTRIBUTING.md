# Contributing

Bug reports, Windows and Linux test results, and small fixes are all welcome. For a new
feature or new art, please open an issue first. The garden is deliberately small, and it is
kinder to find out early that an idea does not fit.

## Reporting a problem

Open an issue with the bug report form. The most useful things to include are:

- your Anki version (Help → About) and your operating system
- a screenshot
- the error log, if there is one: `garden/garden.log` in your Anki profile folder

Look through the screenshot and the log before you post them. Issues are public, and either can
show deck names or your user name.

## Rules that do not bend

1. **It never writes to the collection.** The add-on reads your reviews and nothing more.
2. **It does not use the network.** No analytics, no remote images or fonts in the add-on. The one
   exception is `updates.py`: off until somebody switches it on, it reads one file from GitHub and sends nothing.
3. **Neglect is never final.** Missed days bring grey skies, rain and wilting plants. Study always
   revives what has withered, faster than it went, and what was lost can be earned again.
4. **No numbers, streaks or pop-ups in the garden.**
5. **No dependencies.** What ships is standard-library Python 3.9 and plain JavaScript, with no
   build step for the page.

The reasons are in [docs/brief.md](docs/brief.md). Art follows
[docs/design-guide.md](docs/design-guide.md).

## Setting up

You need [uv](https://docs.astral.sh/uv/) and [bun](https://bun.sh/).

```bash
uv run --python 3.12 --with pytest --with anki pytest   # everything in Python
bun install
bun run lint                                            # every script parses
bun run test:web                                        # page and art, in headless Chrome
uv run --python 3.12 python tools/build_addon.py        # dist/anki-flower-garden.ankiaddon
```

On a Mac with Anki installed, `tools/anki_run/run.sh all` runs the add-on through 39 scenarios
in a real Anki, on a throwaway profile. Quit your own Anki first. Its
[README](tools/anki_run/README.md) explains the safety rules.

One timing test and one pixel-for-pixel picture test can fail on a slow or virtual machine. If
one does, check whether it also fails on an untouched `main`, and say so in the pull request.

## Adding to the garden

Everything there is to choose is in one file, `src/anki_garden/web/catalog.js`, which the pages and the Python both read.

- **A plant in other colours:** one line in `plants`, with a `dye`.
- **A new plant:** draw its five stages in `gh-flora.js`, large and small, and add its line to `plants`.
- **A decoration, tree or special pot:** draw it in `gh-items.js` and add its line to `items`.
- **A theme:** one entry in `themes`.
- **A new script:** put it in `web/` and into `SCRIPTS` in `web_pages.py`. The tests, the add-on file and the
  settings take it from there; `tools/clips/stage.html` has the same list, and a test compares them.

Gardens are saved by the number of a place and the name of a plant, so add places at the end and never rename an id.

`tests/web/pictures.json` has a fingerprint of the garden in many states. A change to the code that should not show must leave
it alone. When a picture is meant to change, look at it, then run `bun tests/web/pictures.js --write`.

## Sending a change

- Name the branch after the change, for example `fix/strip-width`.
- Keep a pull request to one change, and add a test for a bug you fix.
- If it changes how something looks, include before and after pictures.
- Add a line to [CHANGELOG.md](CHANGELOG.md) under "Unreleased" if a user would notice it.
- Never commit a real collection, or a screenshot of your own decks. Use made-up ones.

Contributions are made under the same license as the project, AGPL-3.0-or-later. Only send work that is yours to
license, art included.
