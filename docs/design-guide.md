# Anki Flower Garden — Design Guide

The quality-bar document: art direction, palette, light, motion, copy, and the quality
gates. Code matches this doc, not the other way around. Companions:
[overview.md](overview.md) (engine spec, contracts) and [feature-map.md](feature-map.md)
(file map, roadmap, decisions log); concept in [brief.md](brief.md).

**Direction: the Glasshouse**. True pixel
art: a small Victorian glasshouse full of potted flowers. The reference is the mockup at
`design/mockups/glasshouse/index.html`, which draws with the same files the add-on ships
(`src/anki_garden/web/`).

## 0. Pixel rules

- Everything is drawn through `PX.Surface` (`web/px.js`): one opaque pixel at a time.
  **No anti-aliasing, no alpha, no sub-pixel positions, no rotation, no CSS effects on the
  art.** Lighting and state changes are palette swaps.
- Shown only at whole device pixels per art pixel, with `image-rendering: pixelated`.
- Sprites are hand-drawn character grids placed by hand; plants are built from shared
  parts (heads at two or three angles, leaves, stems).
- Camera: straight-on shelf elevation, close. Garden 320×180; strip 264×88 shown at 2×.

## 1. Palette

31 colours in eight short ramps, defined once in `web/gh-art.js` (`GH.C`). Nothing on
screen may use a colour outside it; tests count off-palette pixels and the count is zero.

| Ramp | Colours |
|---|---|
| Clay | dark `#4c2b3b`, terra `#96434a` `#c26a50` `#df9268` `#f4c193` |
| Leaf | `#1f434d` `#2f6a5b` `#518f5e` `#86b46c` `#c3d88f` |
| Pink | plum `#5b2c62`, rose `#a23c7a` `#d66299` `#f097b6` `#fdd3da` |
| Lavender | `#7768b8` `#a595dc` `#d2c7f2` |
| Yellow | ochre `#d68a3a`, butter `#f3c552`, cream `#fcebad`, gold `#f8d998` |
| Glass | `#93c0b6` `#b4d7c9` `#d1e9dc` `#eaf6ec` |
| Wood | `#7c5449` `#a97b5a` `#d3a679` |
| Accents | paper `#fffaf0`, poppy `#e6563f` |

Drawing rules (from the art file, binding):

- Start from the black silhouette: at 1× a plant must be nameable from its architecture.
- Light falls from the upper left. The lit side has no outline; the right side and
  undersides close with the darkest colour of that ramp.
- Move one ramp step at a time and shift hue as you go: greens cool toward blue, pinks
  toward plum, white petals shade with pale lavender.
- Nothing beyond the glass is darker than the hedge mist, and nothing out there has an
  outline.
- Leaves spill over the pot rim, but some soil stays visible: soil is where dry, moist and
  wet are told apart.
- The container belongs to the slot, not the plant. No two baskets hang at the same height.

## 2. Light

Light is chosen by `GH.lightFor(hour, caughtUp)` (overview §4). Seven lights:

| Id | Light | Look |
|---|---|---|
| 4 | early morning | dawn: a pink sky, the far garden still lavender, pale mist close by; sun shafts. Must not be mistaken for day |
| 0 | day | clear, sun shafts creep 1 px at a time |
| 1 | late afternoon | pale sky, the garden beyond gone peach and terracotta in the low sun. Never cream or gold: those mean caught up |
| 5 | evening | lavender dusk; ramps kept, everything one or two steps down; no shafts |
| 6 | night | deep blue-plum glass, the garden beyond gone dark; plants still separate into flower, leaf and pot; the lantern is lit; no shafts. On the strip there is no garden beyond, so its glass is one family lit from the doorway: amber in the door, warm brown under the dome, plum in the wings |
| 2 | gold | caught up: gold glass, warm wood, the house lit. At any hour. |
| 3 | rain day | legacy id for dev panels; in the add-on rain is a flag over the hour's light |

- A light is a palette map applied to the baked background, plus (evening, night) a
  whole-frame map applied after the plants are drawn. Evening and night are **held**
  lights: they must read for hours, so flower, leaf and pot keep at least two tones each.
- The turn to gold takes 3 swaps by day. From evening or night it goes up through its own
  lamp-lit steps and never passes a daytime tone. A change of hour band on screen takes at
  most 3 swaps.
- The garden's lantern hangs unlit in every daytime light and is lit from evening.
- **Gold belongs to caught up.** A house with all its glass gold, gold doors and a lit step
  means the day's work is done. The pointer never brings gold or cream to the glass, the
  doors or the step, at any hour. After dark the doorway and the lantern are lamp-lit in
  amber (peach and tan): that is the hour's light and says nothing about the day's work.
  The one warm daytime light is late afternoon, whose low sun turns the lower panes peach, never cream or gold.
- **Rain**: long white streaks outside the glass, spread one to a column, no dust and no
  sun shafts; in the garden window drops stand on the glass. By day the glass is one step below
  overcast, a low bank of cloud hangs in the sky and the nearest trees go to lavender, so
  the streaks show. After dark it keeps the hour's own glass. Never storms.
- **Rain and overcast must differ in a still picture**, on both surfaces, by tone as well
  as by streaks. A test holds this.
- **Overcast**: the step before rain. By day the glass goes one step down to grey
  and the sun shafts go; nothing falls and nothing is wet. After dark it shows nothing.
  Rain wins over it, and so does gold.
- After dark there are no bees, butterflies or birds, no dust and no glint; fireflies, a moth, an owl and a hedgehog have the night (`gh-moments.js`). Water drops and
  condensation may still play.

## 3. Motion grammar

- **12 ticks a second**, an integer tick from the wall clock. Motion is stepped: poses are
  held 2 to 4 ticks; nothing eases, tweens or fades.
- **One thing at a time.** None to three plants move at once. A scheduler (`GH.life`)
  plays one small event at a time with stillness between: in the garden at least a third
  of ticks have nothing playing (measured: about two thirds by day), on the strip more
  than half.
- Each species has its own idle (a nod, a sway, a swing on its chain); see the frame
  tables in the art files (`motion` in `gh-art.js`, `gh-life.js`, `gh-strip.js`), which are
  the per-animation spec.
- **Visitors come and go past the edge.** A flyer moves at most 6 px a tick, lifts off and lands
  without a hop, and is out of the picture before it ends. A test holds this at every half week.
- **Nothing gets worse on screen.** Drying and slack poses are swapped in while the
  picture is not being watched (a new day, a reopen). Recovery is animated: that is the
  point.
- **Watering order.** Every planted pot waits for water. In the garden the can starts at
  its end of the bench: the right bench, riser and right shelves first, then the floor
  right to left, the left side, and the first peony last. A half-watered garden stands
  on the right and droops on the left. The strip has its own order: the pots outside on
  the left, the left wing, the doorway, the right wing, the window box last.
- The loop draws only when the picture changes and stops while the page is hidden.
- **Motion off** (add-on setting or the operating system's reduced-motion setting): every
  surface is a correct still; events land as their end state.

## 4. Scripted moments

| Moment | Where | Length | What happens |
|---|---|---|---|
| Return beat | strip | 48 ticks | the can walks out, waters the newly earned pots (at most two pours, only where it can be seen), passes behind flower heads, and is home by tick 43; turn to gold by tick 43 if caught up |
| Watering | windowsill | 48 ticks | the can visits the newly earned pots, two pours at most, from its own end; the shelf turns gold when the day is done. Otherwise the sill is a still picture: it stands next to something that is being read |
| Pointer | strip | 3 ticks, held | doors open wider, the can hops 1 px, the lantern lights by day; at night the doorway comes up to amber in two swaps. No gold or cream, at any hour |
| Window settle | garden | about 21 ticks a pot, 147 at most | the can travels to each newly earned pot (up to six; beyond that four are visited and the rest take one falling drop each); slack plants come up through their own frames; baskets swing from the push; ends in the turn to gold if caught up |
| Growth moment | garden | 16 ticks a pot, 131 at most | each plant that reached a new stage since the window last showed arrives through held steps with a sparkle, in planting order, before the settle; a seed comes up as an unfurling leaf, a new pot is set down |
| Pointer | garden | 6 ticks (a basket 12) | the plant under the pointer nods once |
| Turn to gold | both | 3 swaps | pale warm step, then gold; from evening or night, lamp steps |

## 5. Copy voice

The garden speaks in its own world, never scheduler jargon. No exclamation marks, no
praise, no guilt. It observes; it never judges. v1 has almost no words:

| Where | Says |
|---|---|
| strip tooltip, nothing watered | "the garden is thirsty" |
| strip tooltip, partly | "watering" |
| strip tooltip, caught up | "watered" |
| strip tooltip, rain | "rain on the glass" |
| menu | "Garden", "Garden settings…", "Reset progress…" |
| reset confirm | "Reset your progress and start again from today? The garden you have now is archived, not deleted." |
| label for a screen reader | the picture in words: "filling with flowers, watering, a grey sky". No numbers |
| bring back confirm | "Bring back the garden from before your last reset? The garden you have now is archived, not deleted." |
| strip tooltip, overcast | as without it: the grey glass says it |
| settings status line | "Day 12 of 138 · step 1.2 of 16", or "Starts in 8 days" |

Settings labels may be plain ("Animate the garden"). No numbers on the garden itself: the
only ones are in the settings dialog, where the dates are set.

**The settings dialog** sits around the picture and does not compete with it. Text and fields
are plain and in the system's font; the switches, the season's sixteen beds, the hour slider
and the calendar sign are drawn in 2-point pixels from the palette. Titles, links, focus and OK
are plum by day and lavender on a dark Anki. Cream and gold stay out: they mean caught up.
The dialog's own colours are `DAY` and `NIGHT` in `widgets.py`.

## 6. State encoding

Every state reads through pose or shape as well as colour (the greyscale test):

| State | Shape or pose | Colour |
|---|---|---|
| Dry / thirsty | slack plant, leaves down | pale soil |
| Watered | upright | dark soil |
| Stage | planted (mound and marker), sprout, bud, bloom, flourish: different silhouettes | — |
| Caught up | lantern lit, doors warm | gold |
| Overcast | no sun shafts | cooler glass |
| Rain | streaks, cloud, drops | glass a step below overcast |
| Night | lantern, fireflies | dark ramps |

### Growth over the term

The week comes from the calendar (overview §2), so the picture at a given week is the
same for everyone. It has to earn the look every week:

- **Every week adds something that shows.** In both views, each whole week from day one
  to week 16 brings at least one of: a new pot, a first flower, a plant flourishing. No
  week may pass with only a few pixels changed, and no week may bring a third of the
  garden at once. A test holds both ends.
- **The start is quick.** Day one is seeds and waiting pots. By week 1 the first plants
  are in bud, a basket is hung and the tree is in its tub; by week 2 the first flowers
  are open; by week 3 the bench is in bloom.
- **A plant's own clock**, in weeks after planting: sprout 0.3, bud 1, bloom 2. Flourishing
  is the big change, so each plant has its own authored week for it, one or two a week
  from week 5 to the last days.
- **Planting is spread over the whole term**, about two pots a week, a little faster at
  the start. The last pots go in during week 14.
- **A pot stays where it is planted.** In both views a pot appears in its own place and
  never moves, shrinks or goes away, so no plant ever seems to start again. What waits on
  day one (packets, stacked pots, the crate, the sack) gives way once, to the pot planted
  there. A test holds this at every tenth of a week.
- **Week 16 is a composed picture**: each pot has an authored "most grown it gets", and
  some are still in bud on the last day. Retiming a planting must not change it.

## 7. Designed worst cases

- **Day one (week 0).** Empty benches, stacked pots, seed packets, two filled pots with
  markers; on the strip also a crate, a soil sack and two empty baskets, each leaving when
  a plant takes its place. The first answers of day one already water a pot. Reads as
  potential, not emptiness.
- **Deep backlog.** Rain, dry pots, and still a tidy, lit, cozy house. No red, no counters.
- **The long absence.** Nothing has died or gone backwards; the first session back waters
  it and the rain stops at half.
- **Empty collection.** Same as day one.
- **Narrow window.** Below about 528 px the strip crops its ends symmetrically; the house
  stays centred, and the can, door and lantern stay inside the central 190 art
  pixels (whole down to 380 px).

## 8. Asset inventory

All art is code in `src/anki_garden/web/`:

| File | Holds |
|---|---|
| `px.js` | the surface: pixels, sprites, palette remap |
| `gh-art.js` | palette, parts, species (peony, daisy, poppy, lavender, morning glory, fuchsia, viola, sweet pea, lemon, trough violas), nine container kinds, the glasshouse interior, lights, watering, growth moment |
| `gh-flora.js` | more plants, drawn by strokes: tulips, sunflowers, roses, hydrangeas, orchids and others |
| `gh-items.js` | decorations for the yard, trees behind the house, special pots, and their stages |
| `gh-life.js` | bee, butterfly, ladybird, snail, bird, dust, glint, drops, condensation, petal, unfurl, and the scheduler |
| `gh-strip.js` | the glasshouse from outside: building, doors, lantern, can, the semester order of pots, return beat, pointer response |
| `gh-moments.js` | night life, rare moments, the garland of each season, the petals and butterflies of a finished day |
| `gh-sill.js` | the windowsill: shelf, its order of pots, the can's way |
| `garden.js` | the page runtime (no art) |

## 9. Quality gates

- Zero off-palette pixels in every light, week and state (automated sweep).
- 12 ticks a second with no skipped ticks while animating. Under 1% of a core whenever
  nobody is watching: Anki not in front, motion off, or dozing after a few minutes without
  input. While watched, an idle strip writes 1 to 7 pictures a second: about 2.6 averaged
  over an hour on a dry day, about 5 in gold, 12 in rain. Each picture a second costs about
  1% of a core in Anki, on top of about 2.5% while awake (measured with the screen locked),
  so a watched garden is not free.
- Strip painted with the deck list; never a blank frame, never a spinner.
- Pixel-exact at device pixel ratios 1, 2 and fractional (snapped).
- Greyscale check: dry vs watered, each stage, night vs day all distinguishable.
- Motion off: fully usable, nothing missing.
- The garden file survives an add-on reinstall.
- The add-on never writes to the collection.
