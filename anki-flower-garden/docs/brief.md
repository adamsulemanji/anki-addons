# Anki Flower Garden — Project Brief

**A desktop Anki add-on that grows a pixel-art glasshouse out of your real study life:
planted the day you install it, watered by showing up.**

Details: [overview.md](overview.md) (engine and contracts), [design-guide.md](design-guide.md)
(art, light, motion), [feature-map.md](feature-map.md) (files, roadmap, decisions).

## The idea

You open Anki and a small glasshouse stands above your decks. Your reviews water it. It fills with flowers over a
semester. Click it to choose what grows there.
One glasshouse above the decks, and a windowsill with some of its pots under the cards while you review.

## How time works

- **Today · the watering.** The share of today's due work you have done is how much of the
  glasshouse is watered. Come back from a review and the can walks out and waters the next
  pots. Finish and the whole house turns gold.
- **The hour · the light.** Morning, day, late afternoon, evening and night follow your
  computer's clock. Gold is the exception: caught up is gold at any hour.
- **The semester · the garden.** The garden has a start and an end date, yours or sixteen
  weeks from the day it began, and fills up in sixteen even steps between them, whatever you do. Pots are planted in an
  authored order and each plant grows through five stages.
- **Rough patches · the sky.** Miss a day and the next morning is overcast. Fall well behind
  and it rains on the glass. Both clear when you are half way through the day's work. Nothing
  dies and nothing goes backwards.

## Design laws

1. Every visual traces to a real number; the review history is the source of truth, so
   phone reviews and missed days count honestly.
2. Study grows the garden and keeps it; the end date sets the pace. Care counts from install day, and the past is
   never replayed.
3. You cannot cram a garden: care caps daily.
4. Neglect greys the sky, brings rain and lets plants wilt, then wither. Study brings them all back.
   After that the newest plants go, one missed day at a time, and can be earned again.
5. No numbers or dashboards in the garden.
6. The garden survives add-on reinstalls (its file lives in the profile folder).
7. The add-on never writes to the collection, and uses no network, except for the update check that somebody has to switch on.

## Not doing (v1)

No mobile (add-ons cannot run there) · no AI or external services · no per-deck or
per-card mapping · some extras are parked, not dropped (overview §5): weeds,
plaques, species portrait, habit fauna, seasons, sound.
