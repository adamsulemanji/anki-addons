# Anki Flower Garden — Overview (engine spec)

How the garden works: state model, formulas, flows, data contract. The one-page concept is
[brief.md](brief.md). Companions: [design-guide.md](design-guide.md) (pixel art, light,
motion, copy) and [feature-map.md](feature-map.md) (file map, roadmap, decisions log).

**Model name: the Glasshouse**. One small glasshouse
that fills with potted plants over a term, about a semester. Daily reviews water it. Every number below is tunable; the simulator (§9) is the tuning instrument.

---

## 1. State model

Everything derives from two sources:

- **The collection** (read-only): revlog, card queues, the scheduler's day cutoff.
- **The garden file** (the only data we write): epoch, the term's two dates, journal, what
  each surface last showed. Lives in the **profile folder** (`garden/state.json` +
  `garden/journal.jsonl`), not add-on config, so it survives add-on updates and reinstalls.

**The revlog is the source of truth.** Care is computed from review history, never from
watching live sessions, so reviews synced from a phone count and the state is always
recomputable. The journal is a cache plus the few facts the revlog cannot give back (§8).

Day boundaries use Anki's own day cutoff. **For care, day one is install day** (the epoch);
the past is never replayed. The start date of the term (§2) is something else: it only says
which week the garden is in.

## 2. The term sets the week; study sets the condition

Two things decide what the garden looks like, and they do not mix:

- **The calendar** decides how far it has grown: the garden week, 0 to 16, from the term's
  start date to its end date. Missed days never slow it and good ones never hurry it.
- **Study** decides how it is doing today: how much is watered, gold when the work is done,
  a grey sky after a missed day, rain when far behind (§3, §4).

So a student who never studies still gets a full glasshouse, in the rain.

### The week

```
week = clamp(16 × (today - start) / (end - start), 0, 16)      # in days; today is the Anki day
```

It is 0 on the start date and before it, and 16 on the end date and after it. Nothing else
goes in.

**The term** (`term.py`). A garden can have a chosen start and end date, each `null` for "choose
for me" (§7.5). A new garden resolves them once and keeps them in its file:

- Start: the chosen date, past or future; else today.
- End: the chosen date if it is at least 14 days after the start; else sixteen weeks: start
  + 111 days.

A garden week is a sixteenth of the term, whatever its length: 7 days in the sixteen weeks
of the default, about 23 in a year. The student never sees the word where it could be wrong:
the settings say "step". The dialog offers terms of 15 days to a year, with **16 weeks**,
**6 months** and **1 year** at one click. That limit is the dialog's (`TermForm`): a garden
that already has a later end keeps it, and so does one typed into the config by hand.

**Changing the dates later** moves the week at once and touches nothing else: same garden,
same journal, no question asked. `null` keeps the date the garden has. A start date that
overtakes the end, or a chosen end too soon after the start, has the end resolved again. A
garden from before there were terms has sixteen weeks from its epoch.

**The garden week is the only growth number the renderer takes.** The planting order is
authored in the art (`web/gh-art.js`, `SLOTS`: 33 pots, each with the week it is planted;
the strip has its own smaller order in `web/gh-strip.js`). A pot's stage comes from its age
in garden weeks: sprout from 0.3, bud from 1, bloom from 2; the week it flourishes is
authored per pot, as is the most grown it ever gets (design guide, "Growth over the term"). Species
are authored per pot. Python never knows about pots.

**The start is fast** (`state.quickened`). What study earns is counted evenly, in `grown`; what is shown is bent so that
the first flower (week 2) opens after four full days of study whatever the term, and week 16 comes when it always did.
`ahead` in the state is the shown week after today's work and after each of the next study days. From it `web/next.js`
writes the line under the strip. In a bare garden it says how to begin.

**The flower shop**, which the settings call "Arrange flowers" (the settings' second page; `web/shop.js`) changes what grows in a place, and its glaze, or leaves
it empty. `web/gh-plants.js` has the catalogue; a place keeps its week and its turn with the can. Nothing chosen is the
authored garden, pixel for pixel. New colours are dyed from the finished sprites. The places are the
fifteen pots of the strip and the climber on its corner. Each pot of the sill is one of the strip's, with its glaze and its
weeks (`GH.ON_SILL`). Decorations, trees and
special pots are in `web/gh-items.js`, each drawn in stages by the garden week. Python keeps `spots`, `pots`, `decor`, `paint` and the `saved` gardens, by place,
checked against `shell.PLACED`, and sends them with the state.

At week 16 the glasshouse is full and stays full. **Reset progress** (in the
settings) archives the garden file and begins again: care from today, and a term that starts
today, with the chosen end date if it is far enough away. A chosen start date is forgotten.
**Bring back the last garden** (settings) undoes it: the garden archived last comes back with its
own dates, and the current one is archived in its place. The days it was away are recounted from
the revlog like any days that were never observed (§8).

### Care

The unit is a card, never an answer: a card answered three times today is one card.

```
answered  = distinct cards with a real answer in today's revlog
asked_now = the review + learning totals of Anki's own deck list (limits applied)
returning = answered cards that Anki is still asking for (a failed card on a step)
asked     = answered + (asked_now - returning)             # today's work, new cards excluded
F         = max(20, median(done over the last 28 study days, within 120 days))   # a usual day
target    = asked                                           # an ordinary day: all of it
          = min(asked, MERCY × F)   if the day opened with K ≥ 1   # MERCY = 1.5; K = overdue / F
c_d       = 0                                  if nothing answered
          = min(1, (answered - returning / 2) / target)     # continuous, capped at 1
G         = Σ c_d  since the epoch                          # a record; nothing visible reads it
```

- Partial days count partially. **Care caps at 1.0 a day: you cannot cram a garden.**
- **A full day is a finished day.** `c_d = 1` when Anki has nothing left to ask. Daily
  limits, buried and suspended cards and filtered decks count exactly as Anki counts them,
  because the deck list's own totals are what is asked. So taking work away (burying,
  suspending, postponing, forgetting, deleting, a lowered limit) can finish a day, and
  adding work (set due today, a filtered deck) raises what is asked; the level already
  shown never falls.
- **An answer is a button pressed.** Rescheduling, set due date, forget and FSRS
  reschedule rows are not answers. Answers imported with a deck's learning progress, and
  cards graded with Browser → Grade Now, count as study: Anki records them as ordinary
  answers and nothing tells them apart.
- **Mercy under a backlog.** `F` is the student's usual study day (days off do not drag it down, and
  it remembers that volume through a break). On a day that opens a usual day or more behind
  (`K ≥ 1`), a day and a half of usual work is a full day. That is decided at the day's
  first refresh and kept, so the target never moves during the day. With fewer than 5
  study days of history there is no usual day yet and no mercy; `F = 20` then serves only
  `K` and rain.
- A card still coming back counts half until Anki stops asking for it. New and crammed
  cards join both sides once answered: new cards alone water something, but cannot finish
  the day while reviews wait.
- `asked` may fall during a day (burying, suspending, a lowered limit). `c_d` never falls.
- `G` stays in the journal as the record of the work done. It only ever goes up.

## 3. Today (the watering)

```
watered = c_today, never decreasing within a day
```

- Pots go from dry to wet in a fixed authored order as `watered` rises. A dry pot has pale
  soil and a slack plant; a watered one has dark soil and stands up.
- `watered = 1` is **caught up**. It needs at least one answered card.
- Pots do not map to decks or cards. One level for the whole glasshouse.

## 4. Light and weather

Light answers two questions only: what time is it, and is the day's work done.

| Local hour | Light |
|---|---|
| 05:00–08:00 | early morning |
| 08:00–17:00 | day |
| 17:00–19:00 | late afternoon |
| 19:00–21:00 | evening |
| 21:00–05:00 | night |

- The hour comes from the computer's local clock, read in the page. No location, no
  network, no seasons (fixed bands all year).
- **Caught up means gold at any hour.** Gold holds for the rest of the day.
- **The sky has three steps: clear, overcast, rain.** All of them end at half watered, and
  none comes on the first day of a garden.
- **Overcast** is the morning after a missed day: yesterday had work and less than half of it
  was done (`c < 0.5`), and today is not yet half watered. If it rains, it is not overcast.
- **Rain** comes when the student is behind and has not started making it up: `K ≥ 3` (overdue
  cards ≥ three usual days, `K = overdue / F`, limits ignored) or three or more days in a row
  with work and none done; and `watered < 0.5`. A day or two off is not rain. Rain is cozy; it
  never storms.
- A day Anki was never opened counts as having had work only if cards are overdue or due cards
  were answered since. That evidence goes as the cards are answered, so the journal keeps
  today's `rain` and `overcast`, and the sky stays as it is until half watered.
- Rain and the hour combine (rain in the evening is evening light with rain).

## 5. Parked

Ideas from earlier designs. They are not in this version, and please open an issue before
building one: vitality
droop from retrievability, kemptness visuals (long grass, leaf litter), weeds from leeches
and the weed pull, milestone specimens and plaques, the species portrait from deck mix,
habit fauna (cat, owl), calendar seasons, sound, the day-one script, the congratulations
screen surface. (Seasons, and a cat and an owl that no habit calls, came later.) The engine keeps `K` (for rain) and the streak (journal only).

## 6. Surfaces and flows

One garden: the **strip** on the deck screen, and some of its pots on the **windowsill** under the cards.

- **The strip.** A small glasshouse seen from outside, 264×88 art pixels shown at 2×,
  centred above the deck list. Clicking it opens the flower shop.
- **The garden window** of 1.0 is gone: a second garden with other plants was one too many to look after. Its art
  (`GH.scene`) and the page's `window` kind are still in the scripts, where the tests use them, but no page opens them.
- **Thirst.** `thirst` in the state is how dry the garden was when today began, 0 to 10, in missed
  days (`state.thirst_before`, from the journal). The art takes 3 × `watered` off it
  (`GH.thirstLeft`), so plants get up while the day is being done. A day nobody saw counts as missed
  if a card was waiting since then when Anki was next opened; each line keeps that as `waited`.
- **Season.** `season` in the state is one of the four names. `GH.SUN` and `shell.SUN` hold the hours
  of light for each, and a test keeps them equal.
- **The windowsill.** A shelf with the twelve pots that stand in the glasshouse, 336×50 art pixels at 1×, between the card
  and the answer buttons. It is a web view of its own, so a card's style and scripts cannot reach
  it, nor it the card. It comes with the first card, stays on the deck's page after the last one,
  and goes on any other screen. It has no weather, no visitors (but butterflies when the day is done) and very little idle motion: a pot sways for a second about twice a minute, a plant that grew
  gives off a few sparks (`state.grew`), and the can comes,
  when an answer wets one more pot. It takes no clicks and no focus, and it reports nothing, so
  the strip's return beat is still owed afterwards. In a window under 480 points high, and with
  `show_sill` off, there is none.
- **Never wait.** A surface draws at once from the last known state (the journal's last
  record), then the state is refreshed off the main thread and pushed into the page. The
  deck screen is never held up by a query.
- **When the state refreshes:** after the first deck screen of a session has drawn,
  returning to the deck screen from study, after a sync, on a day rollover, when settings change, and while the windowsill is there, after an answer (at
  most once in 1.5 seconds). One refresh at a time.
- **The return beat (strip).** When a refresh raises `watered` enough to wet at least one
  more pot, or reaches 1, the can walks out and waters the new pots (48 ticks, 4 s), ending
  in the turn to gold if the day's work is done. Smaller rises update the picture quietly.
  Python marks every rise as owed; **the page decides** whether it earns the can (only the
  art knows about pots), and reports either way so the debt clears. The beat is remembered
  by its start tick, so a deck-screen rebuild in the middle picks it up where it was and
  never replays it. A state that arrives mid-beat waits for the beat to finish; a state that
  arrives while the page is hidden or resting plays when the page is next seen.
- **A garden per study session.** With `grow: "session"` the week is 16 × the progress with the deck that was opened last,
  subdecks included: its cards answered in this session, over those and what the deck list still shows for it (new,
  learning and review, within the daily limits). A card that comes back today counts half. A session is the last run of
  answers without a ten-minute break, read from the review log (`collect.study_session`); nothing is stored. The art
  plants a seedling in every place (`GH.youngAt`). `GardenUI._rested` draws the seedlings again once the break is over. Thirst and rain are off; gold still means a
  finished day, and here the deck's new cards belong to it. A finished deck gets the petals (`shell.deck_done`, `finish` in the state) but not the gold. The journal goes on, so the garden over the weeks is there when somebody switches back.
- **Day one.** Week 0: the empty glasshouse, stacked pots, seed packets, and the first two
  pots filled with soil and a marker. No script.
- **Resting in the background.** The garden moves only while Anki is the application in
  front and the surface's window is not minimised. Otherwise it holds a still picture,
  keeps any new state as owed, and on return draws the present moment and plays what is
  owed. (Each picture makes Qt recomposite the page; a garden nobody is watching costs
  nothing.)
- **Dozing.** After 3 minutes with no pointer, wheel
  or key on the page, the garden rests the same way, waiting first for a moment with no
  visitor on stage and never cutting a watering short. Any touch wakes it.
- **Reduced motion.** The add-on has its own "animate the garden" setting, on by default.
  It also obeys the operating system's reduced-motion setting. It ignores Anki's own
  "reduce motion" flag, which a fresh profile reports as on. With motion off every surface
  is a correct still picture.

## 7. Contracts

### 7.1 GardenState (Python → page), version 1

```json
{
  "v": 1,
  "day": "2026-12-24",
  "week": 3.42,
  "watered": 0.55,
  "rain": false,
  "overcast": false,
  "event": null,
  "seen": { "watered": 0.3, "week": 3.2 },
  "animate": true,
  "hour": null
}
```

- `week` 0..16, `watered` 0..1 (§2, §3). `rain`, `overcast` §4: never both; a missing
  `overcast` is `false`.
- `event`: `null` or `{ "from": 0.3, "to": 0.55, "since": 123456 }`, today's latest rise;
  `since` is the page tick the strip showed it on (`null` while owed). It stays until a new
  rise or a new day.
- `seen`: what the garden window last showed today (`watered`) and ever (`week`).
- `hour`: `null` for the real clock, or a number 0–24 to force the hour (tests, mockup).

### 7.2 The art API (`web/`)

```
GH.lightFor(hour, caughtUp)   -> light id: 0 day, 1 late afternoon, 2 gold, 3 rain day,
                                 4 early morning, 5 evening, 6 night (7, 8: turn to gold only)
GH.scene(g, f, { week, hour, watered, rain, overcast, event, grow, pointer, life, still })   320×180
GH.sceneWet(week, watered)            -> pots shown wet in the garden
GH.sceneEventLength(week, from, to)   -> ticks the watering settle takes
GH.sceneGrowLength(week, from)        -> ticks the growth moments take
GH.sceneSequence(week, {event, grow}) -> {growStart, growEnd, settleStart, settleEnd, end}
GH.SCENE_TAIL                         -> ticks to keep passing event/grow after `end`
GH.sceneHit(week, x, y)               -> the pot under a point, or -1
GH.sceneBusy(f, state)                -> false when the next tick is identical
GH.strip.draw(g, f, { week, hour, watered, rain, overcast, event, hover, left, life, theme, still })
GH.strip.wet(week, watered)           -> pots shown wet on the strip
GH.strip.busy(f, state)
GH.sill.draw / wet / busy                                        as GH.strip, 264×46: week, hour, watered, event, still
```

`g` is a `PX.Surface`, `f` the integer 12-per-second tick. Each picture is a pure function
of its arguments. `event` is `{from, to, since}`; `grow` is `{from: week last seen, since}`.
An explicit `light` still overrides the clock in dev panels.

### 7.3 The page runtime (`web/garden.js`)

```
<canvas data-garden="strip|sill|window">   mounted on load, drawn at once from window.GARDEN_STATE
Garden.setState(state)                      called by Python after a refresh
Garden.setAwake(flag)                       Anki in front or not; asleep behaves like a hidden page
Garden.touch()                              someone is studying next to the window: ends a doze
window.GARDEN_DOZE_MS                       optional: doze interval in ms, 0 for never (tests, runner)
pycmd("garden:open")                        the strip was clicked
pycmd("garden:beat:" + JSON)                {from, to, since}: the strip showed this rise
pycmd("garden:seen:" + JSON)                {watered, week}: the window showed or began playing this
```

One loop per page, wall-clock tick, whole device pixels per art pixel. The loop draws only
when the picture changes, never writes a picture identical to the one on the canvas
(`debug().written` counts what reached the canvas, `drawn` what the art was asked for),
and stops while the page is hidden, asleep or dozing. Messages queue until `pycmd`
exists. With motion off, events land at once and are still reported.

The `window` kind, which no page of the add-on uses now, plays growth, then the settle, then holds the event through
`GH.SCENE_TAIL` so no visitor pops in at the hand-over. It reads `state.seen` once, from
the page's first state, and after that trusts its own record, so repeated pushes never
replay or cut a sequence. A rise that arrives mid-sequence waits, gets its own settle, and
is reported when that settle starts; if the window closes first, the next opening plays it.

### 7.4 The service (`anki_garden/service.py`, no aqt imports)

```
GardenService(profile_dir)
  .cached_state(animate, hour) -> dict   GardenState from the journal; instant, no queries
  .refresh(col, animate, hour) -> dict   collect + compute + journal; off the main thread
  .beat_started(from_, to, since) / .window_seen(watered, week)
  .configure(start, end)                 the dates in Anki's shared settings
  .choose(start, end) / .chosen()        the dates chosen for this garden; they win over those
  .dates() -> (term, today)              what the settings dialog shows
  .new_garden(animate, hour)             archive and start again; `day` is the new start date
  .bring_back(animate, hour) -> dict     changes places with the last archive; None if there is none
  .can_bring_back() -> bool
```

The dates are the service's own, not arguments of `refresh`, so that a refresh that was under
way cannot bring back the start date from before a new garden.

### 7.5 The settings (`config.json`, `settings.py`)

| Key | Default | |
|---|---|---|
| `animate` | `true` | motion (§6) |
| `show_strip` | `true` | the glasshouse above the deck list |
| `show_sill` | `true` | the windowsill under the cards |
| `spots`, `pots` | `{}` | from the flower shop: place to plant or `"none"`, place to glaze; what is not named is as usual |
| `surprise` | `true` | each study session has other flowers, pots, trees and decorations (`shell.surprise`, by the last answer before it) |
| `decor` | `{}` | from the same page: place in the yard (0 to 2) or behind the house (3, 4) to decoration or tree |
| `bloom` | `false` | every page is given week 16 and no thirst; the garden file goes on as it is |
| `earn` | `true` | study earns the garden week (`state.so_far`); off: the calendar sets it. A garden that has earned nothing has week -1, and no plants |
| `wilt` | `true` | plants wilt after missed days; off sends the page a thirst of 0 |
| `season` | `"auto"` | the calendar's, `"auto-south"`, or one of the four |
| `hour` | `null` | 0–24 holds the light at that hour (screenshots) |
| `start`, `end` | `null` | `"YYYY-MM-DD"`, or `null` for "choose for me" (§2) |

Tools → Garden settings… and Config in Anki's list of add-ons open the same dialog. It shows
when the garden is full, as a length or a date; one that nobody touches stays `null`. The start date and `earn`
are in the config only. OK applies everything at once,
without a question. At the top is the strip, drawn by the same scripts: always a full
house (week 16) in the early morning. It is a picture and not the garden's own state, so only
the motion switch and moving the hour's slider change it; what its page says goes nowhere. On a screen too low for it
the dialog has no picture. Moving the hour's slider holds the light there. The dialog's module
is loaded when Anki starts, because an update replaces the files while the old add-on still
runs. **Reset progress** is the only thing in it that does not wait for OK: it asks, archives
the garden and starts a new one today (§2), and the dates in the dialog follow. If the
dialog cannot open, Anki's plain editor does. What the dates mean is in `shell.TermForm`,
without Qt. Anki's settings are shared by all profiles, so the dates somebody chooses in the
dialog are kept in the garden file (`chose`, `chosen_start`, `chosen_end`) and are that garden's
alone. `start` and `end` in the config count for a garden until then, as in 1.0.0; changing one
in Anki's plain editor chooses it for the garden that is open.

## 8. Data and performance

One aggregate pass per refresh: Anki's deck totals, the overdue count, and the revlog of
the last 30 days (plus the 120 days before them for `F`); growth older than that is taken
from the journal. Measured about 45 ms on a 40k-card collection and about 90 ms at 1,500
reviews a day, however old the garden is (target < 150 ms). The one slow case: after a
year or more without opening Anki on this computer, refreshes recount the gap for the
next 30 days.

**The add-on never writes to the collection.** It reads with `select` statements plus
`deck_due_tree`, `sched.today`, `sched.day_cutoff` and `get_config`. One thing to know: the
first scheduler question of a new day makes Anki itself unbury yesterday's buried cards.
The deck screen asks the same question, and the add-on lets it go first whenever the deck
screen is drawn; if Anki sits open across the day change, the garden's own day check may
be the first to ask. Either way it is Anki's ordinary start-of-day step, the one any
screen would trigger.

**What was asked on a past day is not in the revlog.** The journal records it while the
day is live. A past day never observed (phone-only days) is measured against `F`: a usual
day's work earns a full day. Answers synced up to 30 days late are recounted from the revlog; later ones count only if
Anki was not opened on this computer in between. `F` may
look back before install day (an established user does not start from 20); growth never
does. If the computer's clock was far ahead on install day, the garden re-anchors to
today once the real date shows a few days of study and none after it. Judgement calls are marked `# JUDGMENT:` in `collect.py` and `state.py`.

Journal line per day Anki was opened: `{date, due, done, c, G, week, K, rain, overcast, streak, mercy,
term}` (`term`: the two dates, for the day the garden file is lost).
The garden file also holds the epoch, `term_start` and `term_end`, the day's event, and `seen`. Supported: Anki 23.10
and later, desktop.

## 9. Determinism and the simulator

Same collection, dates and install day give the same garden. `tools/simulate.py` plays persona
scripts (consistent, human, spotty, backlogged, high-volume, very-high-volume, night-owl)
through the engine for a term (112 days unless `--days` says otherwise) and reports what study
still decides: days of gold, the longest streak, overcast and rainy mornings and how many are
still so at the end of the day, and days that turn gold before the last card. The garden week
is the same for all of them. It is the fixture for the engine tests, and what
the mercy, overcast and rain rules are judged by.
