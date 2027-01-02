# Glasshouse Garden

These settings have a window of their own: Tools > Garden settings, or Config in the list of
add-ons. If you see this text there instead, you have probably just updated the add-on: restart
Anki and the window is back. Changes take effect as soon as you press OK.

- **animate**: `true` lets the garden move. `false` shows a still picture instead. If your
  computer is set to reduce motion, the garden is still either way.
- **show_strip**: `true` shows the glasshouse above your deck list. `false` hides it, and
  Tools > Garden still opens the garden.
- **grow**: `"session"` starts every study session with seedlings in the pots under your cards. They grow with
  every card and are in full bloom when the deck's cards for today are done, and starts again after a break of ten minutes.
  `"weeks"` lets one garden grow over weeks of study. It goes on meanwhile either way.
- **surprise**: `false` starts every study session with your own garden, the one in **spots**, **pots**,
  **decor**, **paint** and **garland**. `true` gives each session a random one. Only for `"grow": "session"`.
- **house_in_bloom**: `true` keeps the glasshouse above the decks in full bloom, and only the pots under the cards
  grow. `false` lets the glasshouse grow along with them. Only for `"grow": "session"`.
- **show_sill**: `true` shows a windowsill with some of your plants below the cards while you
  review. The can waters it as you answer, a snail shows how far you are,
  and the plants answer to the mouse. `false` hides it.
- **spots** and **pots**: what grows where, and in which pot. Tools > Garden settings > Arrange flowers
  fills them in, by the number of the place: `{"0": "white-peony", "4": "none"}` and
  `{"0": "lilac"}`. `{}` means the usual garden.
- **decor**: the decorations and trees around the glasshouse, filled in by the same page. Places `0` to `2`
  are in the yard, `3` and `4` behind the house, `5` and `6` on the grass by the door, `7` and `8` on the
  roof, `9` and `10` beside the house: `{"0": "gnome", "3": "cherry"}`. On the grass a plant works too.
- **paint**: the colour of the glasshouse: `"green"`, `"white"`, `"wood"`, `"rose"`, `"lilac"` or `"plum"`.
- **garland**: `true` hangs a garland in the glasshouse that changes with the season. `false` is none.
- **saved**: up to eight gardens to come back to, filled in by the book "Saved gardens" on the same page.
- **bloom**: `true` shows every flower all the time, and nothing wilts. What you have earned is kept
  and goes on counting, so `false` brings your own garden back.
- **earn**: `true` starts with a bare garden and lets your study earn the plants: the more of a
  day's work you do, the more they grow. `false` lets them come with the calendar.
- **wilt**: `true` lets plants wilt when you miss days that had reviews, and wither if you stay
  away. Studying revives them. Once all have withered, each further missed day takes the newest
  away (with `earn` on), and you can earn them again. `false` keeps them well.
- **season**: what it looks like outside. `"auto"` follows the calendar, and `"auto-south"` does
  so for the southern half of the world. `"spring"`, `"summer"`, `"autumn"` or `"winter"` keeps
  it at that. The season also decides when it gets light and dark.
- **updates**: `true` asks GitHub for a newer version each time you open the settings, and shows a link there if
  there is one. Nothing about you is sent. `false` never goes online. A copy from AnkiWeb never asks: Anki
  updates that one.
- **hour**: `null` lets the light follow your computer's clock. A number from 0 to 24 holds
  the garden at that hour, for example `20` for evening. This is mostly for screenshots.
- **start**: the day your garden begins, written like `"2027-01-04"`, or `null` to let the
  garden choose. It can be in the past, and then your garden has already grown since, or in
  the future.
- **end**: the day your glasshouse is full, at least 14 days after the start, or `null` to
  let the garden choose. The settings window offers up to a year.

The garden fills up in sixteen steps. With **earn** on, study earns them, and the garden is full on
the end date if you do the whole day's work about six days a week. With it off they come evenly
between the two dates: a step is a week in a season of sixteen weeks. Your
reviews decide how it is doing: watered, golden, in the rain, or wilting.

When the garden chooses, it starts on the day you install it and is full after sixteen weeks.
Once your garden has its dates, `null` keeps them. To start again from today, use **Reset
progress** in the settings window. The garden you had is archived, not
deleted, and **Bring back the last garden** in the settings window undoes it.

Your garden is kept in the `garden` folder of your Anki profile, not here. Updating or
reinstalling the add-on does not touch it. Dates chosen in the settings window are kept there
too, so every profile has its own. The `start` and `end` here are only for gardens whose dates
nobody has chosen that way; change one here and it counts for the profile that is open. The
other settings are the same for all your Anki profiles.
