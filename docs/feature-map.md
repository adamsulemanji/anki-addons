# Anki Flower Garden — Feature Map

Where everything is, what still needs checking, and why things are the way they are. Companions: [overview.md](overview.md)
(engine spec, contracts) and [design-guide.md](design-guide.md) (art, light, motion);
concept in [brief.md](brief.md).

**Run things** (from the repo root):

```
uv run --python 3.12 --with pytest --with anki pytest     # everything in Python
bun run test:web                                          # runtime and art, headless Chrome
uv run --python 3.12 python tools/build_addon.py          # dist/anki-flower-garden.ankiaddon
tools/anki_run/run.sh all                                 # 39 scenarios in a real Anki, throwaway profile
tools/anki_run/run.sh play                                # a week-9 garden to try by hand, throwaway profile
```

## File map

```
anki-flower-garden/
├── docs/                         # brief, overview (spec), design-guide, this file
├── src/anki_garden/              # the add-on (this folder is what ships)
│   │                             # -- what the garden is; no Anki needed but in collect.py --
│   ├── term.py                   # start and end dates, the garden week
│   ├── state.py                  # the engine: care, growth, thirst, overcast and rain
│   ├── collect.py                # reads a live Anki collection into a Snapshot
│   ├── store.py                  # the garden file and journal in the profile folder
│   ├── service.py                # GardenService: cached state, refresh, memory
│   │                             # -- what is shown of it; no Anki needed --
│   ├── catalog.py                # what there is to choose (reads web/catalog.js), random gardens
│   ├── places.py                 # where each time zone is, for the sun
│   ├── options.py                # the settings: defaults, and which values are of use
│   ├── seasons.py                # the season of a day, the light of an hour
│   ├── display.py                # from the garden's state to what the pages are given
│   ├── web_pages.py              # the pages' HTML, and the list of scripts in their order
│   ├── messages.py               # what a page may say back
│   ├── term_form.py              # the dates in the settings, without widgets
│   ├── upkeep.py                 # guarded, one refresh at a time, day check, error log
│   │                             # -- inside Anki --
│   ├── __init__.py               # entry point: only one copy runs
│   ├── ui.py                     # Anki's hooks, the open profile, the background refresh
│   ├── page_link.py              # sends states to the open pages; awake or asleep
│   ├── windowsill.py             # the web view under the cards
│   ├── settings_control.py       # opens and saves the settings; reset, bring back, revive
│   ├── settings.py / widgets.py  # the dialog, and its hand-drawn parts
│   ├── config.json / config.md / manifest.json
│   └── web/                      # in the order they load
│       ├── catalog.js            # every plant, item, pot, paint, place, theme and hour of light
│       ├── px.js                 # the pixel surface
│       ├── gh-base.js            # palette, and the tools for hand-drawn grids; makes window.GH
│       ├── gh-growth.js          # stages, thirst and wilting, sway
│       ├── gh-light.js           # the light of an hour, the seasons beyond the glass
│       ├── gh-pots.js            # pots, baskets, the can and other things
│       ├── gh-flowers.js         # peony, daisy, poppy, lavender, viola
│       ├── gh-climbers.js        # morning glory, fuchsia
│       ├── gh-flora.js           # all other plants
│       ├── gh-life.js            # creatures and small events
│       ├── gh-items.js           # decorations, trees, special pots
│       ├── gh-house.js           # the glasshouse as a building, and its ground
│       ├── gh-planted.js         # what grows in it, where and from when
│       ├── gh-can.js             # the watering can's visit
│       ├── gh-strip.js           # all of it together: the picture on the deck screen
│       ├── gh-moments.js         # night life, rare moments, garlands, the finish
│       ├── gh-company.js         # its snail, the small moments, and plants that answer to the mouse
│       ├── gh-sill.js            # the windowsill
│       ├── gh-plants.js          # puts what somebody chose into the places
│       ├── garden.js             # the page runtime: mount, loop, state, clock
│       ├── next.js               # the line under the strip
│       └── shop.js / shop.css    # the page "Arrange flowers"
├── tools/
│   ├── simulate.py               # persona scripts → synthetic semester (fixture + tuner)
│   ├── build_addon.py            # builds dist/anki-flower-garden.ankiaddon
│   ├── anki_run/                 # runs the add-on in real Anki on a throwaway profile
│   └── clips/                    # films the README pictures and clips from the add-on's own art
├── tests/                        # pytest (engine, collect, store, service, ui, package)
│   └── web/                      # bun tests; pictures.json is a record of what the art draws
├── .github/workflows/test.yml    # the tests on Linux, macOS and Windows
└── design/mockups/glasshouse/    # the first version's mockup, kept as a record; it no longer runs
```

## Still to check by hand

The scenarios in `tools/anki_run` cover a lot, but they force focus and set fields from code.
Reports on any of these are welcome:

- Windows 10 or 11 on an ordinary computer: how smooth it is, a second screen with another
  scale, a screen reader. The scenarios ran on Windows Server 2025 without a graphics card.
- Linux on an ordinary desktop
- how much of a processor core the rain takes on a visible screen. If it is a lot, redraw it as
  slow drips
- a real AnkiWeb sync, and sleep and wake across the day change
- other add-ons that change the deck screen, and themes that change its margins
- the settings used by keyboard alone: the calendars, typing a date, the tab order

Known gaps:

- Animation, the glasshouse on the deck list and the light belong to Anki and not to a profile,
  so all profiles share them. The dates are each garden's own.

**Parked** (overview §5): weeds and weed pull · milestone plaques · species portrait · habit
fauna · calendar seasons · sound · day-one script · congratulations screen · diary scrubber.

## Decisions log

| When | Decision |
|---|---|
| Jul 2026 | Placement: strip on the deck screen + garden window; desktop only |
| Jul 2026 | Day-one epoch: install day starts the journey; no history replay |
| Jul 2026 | Care: continuous daily accrual, capped at 1.0 a day |
| Jul 2026 | Neglect never kills; recovery outpaces decay |
| Dec 2026 | **Direction: Glasshouse pixel art** (chosen from three pixel directions) |
| Dec 2026 | One semester: 16 garden weeks, five full days of care per week |
| Dec 2026 | Strip is a glasshouse seen from outside; the garden window is its inside |
| Dec 2026 | **Light follows the local clock; caught up is gold at any hour** |
| Dec 2026 | Rain is the only weather: a big backlog or three idle days in a row, and not yet half watered |
| Dec 2026 | **Gold means finished**: everything Anki asks for (daily limits respected); only a day that opens a usual day or more behind is full at a day and a half of usual work |
| Dec 2026 | The add-on never writes to the collection; supported from Anki 23.10 |
| Dec 2026 | Every planted pot waits for water; the garden waters right to left from the can |
| Dec 2026 | Gold holds for the rest of the day once the work is done |
| Dec 2026 | The garden moves only while Anki is the app in front (each picture makes Qt recomposite the page) |
| Dec 2026 | The add-on sets SIGPIPE to ignored when Anki left it at the system default (a cancelled page load could otherwise end Anki 26.08.1 on the Mac) |
| Dec 2026 | Return beat plays only when at least one more pot gets watered |
| Dec 2026 | Own "animate the garden" setting, on by default; Anki's reduce-motion flag ignored, the OS setting obeyed |
| 2026-12-27 | **The calendar sets the garden week; study sets the condition**. The week runs from 0 to 16 between a start and an end date, chosen in the settings or taken from the built-in terms, and missed days never slow it. Replaces "five full days of care per week"; `G` is only a record now |
| 2026-12-27 | Changing a date moves the week of the garden there is: no archive, no question. Care still counts from install day |
| 2026-12-27 | **Overcast**: the morning after a day less than half done is grey until today is half done. The sky is clear, overcast or rain |
| 2026-12-27 | The settings have their own dialog in place of Anki's JSON editor, which stays as the fallback |
| 2026-12-28 | The settings dialog looks like the garden: a full early-morning glasshouse on top, the season as sixteen beds, the hour on a band in the colours of its lights. Its own colours, day and night, in place of the system's controls |
| 2026-12-28 | **Rain by day is a step darker than overcast**, with cloud and longer streaks: white rain on the overcast glass could not be told from overcast in a still frame |
| 2026-12-28 | **The public name is Anki Flower Garden.** AnkiWeb already lists an Anki Garden and an AnkiGarden. The package `anki_garden`, the `garden/` folder in the profile and the settings keep their names, so installed copies update in place |
| 2026-12-28 | **No built-in term dates.** They fitted one calendar and surprised everybody else. A garden starts the day it is made and is full after sixteen weeks, unless the student chooses dates. "Start a new garden" became **Reset progress**, in the settings next to the dates and in the Tools menu |
| 2026-12-28 | **A season can be up to a year, still in sixteen steps**, with 16 weeks, 6 months and 1 year at one click. The settings say "step", because a step is a week only in the default |
| 2026-12-31 | **Chosen dates live in the garden file**, not in Anki's settings, which all profiles share. Dates in the settings from 1.0.0 count until dates are chosen for a garden |
| 2026-12-31 | **Bring back the last garden**: the way back from a reset changes places with the last archive, so nothing is lost either way. Only the last one: a list of gardens is another feature |
| 2026-12-31 | Answers water an open garden window, one refresh per 1.5 s at most, and keep it from dozing. The strip's return beat is as before |
| 2026-12-31 | **The windowsill**: the garden is in the review screen too, as a page of its own between the card and the buttons and never inside the card's page. It moves only to water, and it is not a button: a stray click must not open a window in the middle of a review |
| 2026-12-31 | **Plants wilt** (replaces "neglect never kills"): missed days that had work add up to a thirst of at most 10, a full day of study takes 3 away, from the first answer on. Wilting starts at 2. Plants go in the reverse of the watering order, and one always holds out. Can be switched off |
| 2026-12-31 | **Seasons**: by the calendar (either half of the world) or chosen. They change what is beyond the glass, the roof, the grass, rain to snow, and the hours of the light. Gold on glass still means caught up and nothing else |
| 2026-12-31 | The strip holds its old level until every answer is counted, or a refresh in the middle of studying would split its one beat in two |
| 2026-12-31 | **Study earns the garden** (replaces "the calendar sets the garden week", which is now a setting): a full day earns 16 / (0.85 × the days from start to end) of a week, a part of a day that part. It is worked out from the journal each time, so other dates change the pace of all of it |
| 2026-12-31 | **Plants can be lost**: at a thirst of 10 each further missed day takes one garden week, newest plants first, down to a bare house |
| 2026-12-31 | **Flower shop**: free, no currency, because the garden has no numbers and study already earns it. Every place can be planted or left empty, and the strip and the sill show the same flowers |
| 2026-12-31 | The settings ask one question about time, and no longer for a start date, which nobody needed and few understood |
| 2027-01-01 | **A fast start that slows down**: the first flower took twelve days of study, now four. The end date is as it was |
| 2027-01-01 | **One line under the strip** names the next thing to grow. It is the only text there, it never blinks or counts streaks, and it goes when the garden is full |
| 2027-01-01 | **One garden.** The garden window was a second set of plants to manage, so it went. The flower shop manages the glasshouse, and the windowsill shows its pots |
| 2027-01-01 | **A garden per study session** as a second way to grow. It stays for ten minutes after the last answer, so that it can be looked at on the deck screen |
| 2027-01-01 | **Small movements on the windowsill too.** It used to stand still next to the card. One pot at a time, for about a second, and off with "Animate the garden" |
| 2027-01-01 | **Fewer settings.** One choice of three for how the garden grows, each session by default; the first-plant picker, "Fill with this" and "Empty the garden" are gone. The flower shop is called "Arrange flowers", because nothing is sold |
| 2027-01-01 | **Decorations, trees and special pots**, all there from the start: nothing has to be unlocked. Trees stand behind the house, so that they hide no flower. Decorations gain company in stages, since a gnome cannot grow |
| 2027-01-01 | **One catalogue.** Plants, items, places, themes and hours were written down in Python and in JavaScript, with tests that compared them. Both read `web/catalog.js` now |
| 2027-01-01 | **Files by subject.** `shell.py`, `ui.py`, `gh-art.js` and `gh-strip.js` had become everything files. The walk-in garden's code is gone. `tests/web/pictures.json` showed at every step that no picture changed |
| 2027-01-01 | **The windowsill answers to the mouse**, which replaces "it is not a button" of 2026-12-31. It still opens nothing and never takes the keyboard. The snail has no number and never goes faster for quick answers |
| 2027-01-01 | **Fewer settings again.** "Always in bloom" is now a switch for the glasshouse in "Each session", where the pots go on growing. Gone: the random garden each session, for there is "Surprise me", and the version check, so nothing goes online. Old settings are read and dropped (`options.RETIRED`) |
