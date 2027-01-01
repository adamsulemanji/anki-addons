# Running the garden inside the real Anki

```
tools/anki_run/run.sh list              the scenarios
tools/anki_run/run.sh partial           one of them
tools/anki_run/run.sh shop narrow       some
tools/anki_run/run.sh all               every scenario, about fourteen minutes
tools/anki_run/run.sh all --web-from-git HEAD
                                        with the page scripts of a commit, while
                                        someone is editing the ones on disk
```

## Trying it by hand

```
tools/anki_run/run.sh play              a garden for each study session
tools/anki_run/run.sh play --weeks 9    one that grows over the weeks, 1 to 16
tools/anki_run/run.sh play --hour 23    at a fixed hour, here night
tools/anki_run/run.sh play --day-one    a fresh install
```

This opens Anki on a throwaway profile and leaves it to you: 40 reviews and some
new cards are waiting, and nothing is done today. It says what to try. The command ends when you quit Anki.
Nothing is forced here, so this is also how to see the garden stop when you
click another app. The safety rules below hold, except the time limit.

## What it needs

Needs a Mac with Anki in `/Applications` and `uv`. No window opens and nothing takes
the keyboard: Anki draws on a screen that is not there (`screen.json`), without the
graphics card, so you can go on working, also in an Anki that `play` opened. With
`GARDEN_RUN_VISIBLE=1` it has real windows, which come to the front; CPU figures and
frame rates are only worth something that way. The exit code is 0 if every
check passed.

Each run builds the `.ankiaddon` file, makes a new Anki base folder, installs the
file there with Anki's own installer, fills a collection with some weeks of
study, starts Anki on that folder, drives it, and closes it.

Results are in `/private/tmp/anki-garden-run/<scenario>/out`: screenshots,
`report.json` (checks, numbers, what the pages said) and Anki's own output. Set
`GARDEN_RUN_ROOT` to put them elsewhere under `/private/tmp`.

To try another version of Anki, give a Python that has it:

```
uv venv --python 3.9 /private/tmp/anki-2310
uv pip install --python /private/tmp/anki-2310/bin/python "aqt[qt6]==23.10"
GARDEN_RUN_PYTHON=/private/tmp/anki-2310/bin/python tools/anki_run/run.sh all
```

That takes today's Qt. For the browser engine that 23.10 came with, add
`PyQt6==6.5.3 PyQt6-Qt6==6.5.3 PyQt6-WebEngine==6.5.0 PyQt6-WebEngine-Qt6==6.5.3`
to the second line. The report names the engine and the page scripts it had.

## Safety rules

The runner enforces the first four.

1. It never touches your Anki. Every start has `-b <throwaway folder>`, and a
   folder outside `/private/tmp` is refused.
2. It does not start while any Anki is running, and stops only the one it
   started, after 110 seconds at most.
3. It only ever deletes folders it made (they hold a marker file).
4. The profiles have no AnkiWeb account. Update checks are off in the
   preferences and taken out by the driver (23.10 has no preference for it), and
   Anki is given a proxy that leads nowhere.
5. `garden_run_driver` is for this runner only. It is not in the built add-on,
   and does nothing in an Anki that the runner did not start.

## Reading the numbers

`screen locked: True` means nobody could see the window. macOS then slows
drawing and timers, so do not judge CPU, frame rates or times from such a run.
The pictures and the other checks still hold.

CPU is the whole of Anki with its web processes, over ten seconds. Compare
`partial` (strip moving) with `motion-off` and `strip-off`. Beside each figure is
how many of the strip's pictures reached the canvas in those seconds: one that is
the same as the last is not written.

Every report has the load of the Mac at its start and end; CPU figures taken on a
busy one say little. "too early for" means a screenshot was taken before the
browser had shown what the page wrote. The art has a second to appear, and the
report says how long it needed. If it needs longer, the check fails.

The garden stands still while Anki is not the program in front. Runs must not
depend on that, so the driver tells the garden that Anki is in front, whatever is
true, except where `background` says otherwise. What Qt really reported is
printed with each scenario.

## Other installs and other screens

`play-gold` plays a whole day, from the first card to gold light. `medical` has the decks that
`play` opens (`med.py`): those of a second-year medical student, with suspended, buried and late
cards, and decks that stay unfinished.
`ankiweb` installs the file into a folder named by a number, as AnkiWeb does.
`two-copies` has both, and only one may run. `doze` waits until the garden stands
still because nobody touches it; everywhere else the driver turns that off.
`bare` starts with nothing and earns the first plants; `lost` comes back after eighteen missed days.
`shop` plants, empties and saves places on the settings' second page.
`wilt` opens a garden after nine missed days in winter, and studies.
`sill` answers cards above the windowsill, and `sill-gold` finishes the day there.
`read-only` takes away the right to write in the garden's folder, and gives it back.
`past-start` has a start date 60 days back and no study at all, `year` the same in a
season of a year, `term-end` changes the
end date of a grown garden, and `settings` uses the dialog.
`scale-125`, `scale-150`, `scale-175` and `scale-ui` stand in for screens where a point is not
a whole number of pixels. They check the page and Qt's sizes on a Mac; they are
not a run on Windows.

## Files

- `run.py`: the scenarios' settings and seeds; builds, installs, starts, reports.
- `seed.py`: makes the profile and the collection with Anki's own packages.
- `garden_run_driver/`: the add-on that plays the scenarios inside Anki. A new
  scenario needs a line in `run.py` and a function here.
