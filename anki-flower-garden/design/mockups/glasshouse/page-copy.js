/* Glasshouse mockup — the page's words. */
window.GHTEXT = {
  title: 'The glasshouse',
  lede: 'Everything on this page is live pixel art on one 31-colour palette, drawn frame by frame at 12 ticks a second. <b>The big scene is the inside of the glasshouse. The strip on the deck screen is the same glasshouse seen from outside.</b> A click on the strip steps in.',
  garden: 'One bay, 320 by 180 pixels, shown at up to four times. Pick a later week and what has grown since then arrives, a pot at a time. Raise Today and the can waters what the reviews have earned. It starts beside where it stands, at the right end of the bench, works round the room from right to left, and leaves the first peony for last. Pots still waiting droop over pale soil. The light comes from this computer’s clock; pick a time to see another part of the day. The lantern hangs unlit by day and is lit in the evening. All done is gold at any hour. Rain means behind, and less than half of today done. Left alone by day it has three small events a minute, one at a time, with stillness between. Rest the pointer on a plant and it nods once.',
  weeks: {
    1: 'Week 1. A bare bench, stacked pots, seed packets and one sprout on the stand. The strings for the sweet pea are already up.',
    4: 'Week 4. The first peony and a poppy are in flower. The baskets are hung and just planted.',
    8: 'Week 8. Half the semester in, and the bench is no longer bare.',
    9: 'Week 9. The first peony is in full flower on its stand, the shelves are about half full and the baskets are in flower.',
    12: 'Week 12. The climber is past the top shelf and the lemon has set fruit.',
    16: 'Week 16. A full house. The sweet pea reached the rail in week 14.',
  },

  deck: 'This is what you see every time Anki opens. This copy of it uses sizes and colours measured in the real app. Try the controls: the building fills over the semester, the soil goes from dry to wet in a fixed order as the day’s reviews get done, and the light follows the computer’s clock. Finishing the day turns it gold, whatever the hour. The can comes out when a return to this screen has earned at least one more pot. Rest the pointer on it and it answers.',
  day: {
    none: 'Nothing reviewed yet. Dry soil, everything a touch slack, the can waiting by the door.',
    part: 'Part of the day done. When you come back having earned at least one more pot, the can waters it. A smaller step is kept, with no animation.',
    done: 'All done. Gold at any hour, and lit from inside until tomorrow.',
    rain: 'Behind, and less than half of today done. The rain stops at half.',
  },
  shots: [
    ['shots/anki-deck-light.png', 'The glasshouse strip above the deck list in Anki, light theme', 'The add-on in Anki, light theme, on a test profile with everything done for the day: gold.'],
    ['shots/anki-deck-night.png', 'The glasshouse strip above the deck list in Anki, night theme', 'Anki’s night theme at eleven at night, part of the day done. The glass shows the hour; the doorway and the lantern are lit.'],
    ['shots/anki-garden-window.png', 'The garden scene in an Anki window', 'The garden window in Anki at four times, 1280 by 720, just after the can has watered what the day’s reviews earned.'],
  ],

  containers: 'Not everything has to sit in a pot on the bench. Each planting slot names its container, so the collection has variety by design and a glazed pot or a teacup can mark a milestone.',

  motions: 'Each loop below plays alone on a short length of bench so it can be judged. In the garden and on the strip a director schedules them: never two at once, at least two seconds between any two, and on the strip more than half of every minute is completely still. Two of them are events that happen once, so their replay here is a cut. All of them are live in the garden above: the snail walks every fourth minute, and the unfurling leaf is how a seed comes up when the garden grows. <b>On the strip:</b> bee, butterfly, dust, glint, drops and condensation, a ladybird late in the semester, and the bird is a robin on the roof.',
  cast: 'Every frame of every creature. The bird is outside the glass, so it is never darker than the mist out there.',
  idle: 'Peonies nod one after another, poppy petals flutter at the rim, lavender flicks, daisy heads bob in pairs.',
  growth: 'Planted, sprout, bud, bloom, flourish. A plant never goes back a stage.',

  watering: 'A scripted day in a loop, to study the can at work. It holds only what honestly reverses each day, and it waters one row: along the bench to the first peony, then up through the open glass to the two baskets, which drip for a few seconds. When the can is set down the day is caught up, so the light turns gold, whatever the hour. The loop ends on the next dry morning. The real garden, at the top of the page, waters every planted pot, from right to left with the first peony last.',
  states: 'What a hard stretch looks like. Unkempt, never dead: nothing you grew is ever lost.',

  spec: 'The rules the art is drawn to, and the frames of every motion.',
  foot: '',
};
