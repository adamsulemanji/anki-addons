<h1 align="center">Glasshouse Garden</h1>

<p align="center">
  <img src="docs/media/dawn.gif" width="560" alt="Anki's home screen at dawn. Above the decks stands a glasshouse in full bloom, with pink light in its windows">
</p>

<p align="center">
  <strong>A pixel-art glasshouse that grows while you study.</strong><br>
  A little garden that lives above your decks in Anki.
</p>

<p align="center">
  <a href="#install"><strong>Install</strong></a> &nbsp;·&nbsp;
  <a href="#how-it-works">How it works</a> &nbsp;·&nbsp;
  <a href="#three-ways-to-grow">Three ways to grow</a> &nbsp;·&nbsp;
  <a href="#questions">Questions</a>
</p>

> A modified version, December 2026 and January 2027, of [Anki Flower Garden](https://github.com/Skyfox-io/anki-flower-garden)
> by Skyfox-io, who made the glasshouse and its art. Do you like it? [Support the original author](https://ko-fi.com/skyfoxio).
> [CHANGELOG.md](CHANGELOG.md) lists what is different here. Skyfox-io is not responsible for this version.

## How it works

Open a deck and the pots under your cards are seedlings. Each card you finish makes them grow, a snail walks along to show how far
you are, and when the deck is done for today, they are in full bloom. The glasshouse above your decks is always in bloom. Finish
everything for the day and it turns gold.

Would you rather grow one garden over a whole semester, or toward an exam? It can do that too: see
[Three ways to grow](#three-ways-to-grow).

<table>
  <tr>
    <td width="33%" valign="top">
      <img src="docs/media/watering.gif" alt="A watering can waters the last pots, and the glasshouse turns gold">
      <br><strong>Your reviews water the garden</strong><br>
      Halfway through today's cards, half the garden is watered. Finish and it all turns gold.
    </td>
    <td width="33%" valign="top">
      <img src="docs/media/light.gif" alt="The glasshouse from early morning to night, with a marker moving along a coloured bar of the day">
      <br><strong>The light follows your clock</strong><br>
      It's morning in the garden when it's morning for you. At night the lantern is on.
    </td>
    <td width="33%" valign="top">
      <img src="docs/media/weather.gif" alt="Rain falls on the glasshouse under a grey sky">
      <br><strong>Your consistency affects the weather</strong><br>
      Skip a day and it goes grey. Fall well behind and it rains. Study and it clears up.
    </td>
  </tr>
</table>

## While you review

A small shelf with the same flowers and pots as your glasshouse keeps you company below the cards. The pots sway a little now and
then and sparkle when they grow, and the can comes when your
answers have earned a pot its water.

<p align="center">
  <img src="docs/media/windowsill.png" width="528" alt="The review screen: a question, and below it a shelf of potted flowers with a watering can pouring over one of them">
</p>

## Install

You need Anki 23.10 or later on a computer. Tested on macOS, and with automated tests on
Windows.

1. Download the newest `anki-flower-garden.ankiaddon` from the [releases](https://github.com/adamsulemanji/anki-addons/releases?q=anki-flower-garden&expanded=true).
2. In Anki, choose Tools → Add-ons → Install from file… and pick the file.
3. Restart Anki. The glasshouse is now above your decks.

Open a deck: the pots under your cards are seedlings, and they grow as you study.

Only keep one garden add-on: this one and Anki Flower Garden cannot run together. To switch, delete the other in
Tools → Add-ons first. You'll keep your garden.

## Choose your flowers

Click the glasshouse, or open Tools → Garden settings… → Arrange flowers, to arrange it. Choose a plant and click where it
should grow, as often as you like, or take plants out. A place can be empty, or have an empty pot, basket or box. Pots come in four colours. The shelf below
your cards has the same pots and the colour of your glasshouse, and one of your decorations stands beside them. Everything is free; studying is what makes it grow.

Besides peonies, poppies, daisies, lavender and violas there are tulips, sunflowers, roses, hydrangeas, orchids,
strawberries, a fern and a bonsai, many of them in several colours, and cacti and succulents: a barrel cactus, a prickly
pear, a moon cactus, an echeveria, an aloe, a jade plant, a zebra plant, a snake plant and a string of pearls.

Around the house there is room for seven decorations, two of them on the roof, such as a garden gnome, a sleepy cat, a
windmill or a fairy house. Plants in pots can stand on the grass too. Four trees fit behind and beside the house, such as
a cherry, a willow, a ginkgo or a palm. Two of them follow the season: a "season
surprise" (a snowman in winter) and a four-season tree. They grow with your garden: a tree starts as a
sapling that just peeks over the roof, and flowers come up around the gnome. There are seven special pots, and the
glasshouse itself comes in six colours. Everything is there from the start.

"Surprise me" mixes a whole new garden, often with a theme: a Japanese garden, a desert, a kitchen garden, one by moonlight.
"Themes" lets you choose which. "Lock" the places that it should leave alone, and press "Save this garden" in the book when you
like one: a book keeps up to eight, and a click on its picture brings a garden back.

<p align="center">
  <img src="docs/media/shop.png" width="640" alt="Arranging the flowers: the garden in full bloom, and beside it shelves of plants to choose from">
</p>

## Three ways to grow

In Tools → Garden settings…, "How it grows" has three choices:

- **Each session.** The pots under your cards start as seedlings. Each card you finish makes them grow, and they are in full bloom
  when the deck's cards for today are done: a small deck blooms fast, a big one slowly. After a break of ten minutes it starts
  again. The glasshouse stays in bloom meanwhile, unless you turn off "Glasshouse always in bloom": then it grows along. Choose in
  the settings what each session grows: your own garden, or a random one. This is how a new garden begins.
- **Over the weeks.** One garden that fills up over about sixteen weeks of study, six months, a year, or by a date you pick,
  such as an exam. Plants wilt when you miss days, which you can switch off. "Revive all plants" in
  the settings brings them all back at one click.
- **Always in bloom.** Every flower, all the time.

Your garden over the weeks is kept and goes on growing whichever you choose, so you can switch at any time.

<p align="center">
  <img src="docs/media/settings.png" width="600" alt="The Garden settings window: on the left how the garden grows; on the right switches for the glasshouse, the windowsill and the animation">
</p>

"Reset progress…" starts a fresh garden today and archives the old one. Changed your mind?
"Bring back the last garden…" appears next to it. Each Anki profile has its own garden and its
own dates.

## Questions

**Does it change my cards?**
No. It only reads your review history and how many cards are due. There's no account and
no tracking, and it does not go online unless you ask it to, see below.

**How do I get new versions?**
In Garden settings → More options, switch on "Tell me about new versions". Each time you open the settings it then asks
GitHub for the newest version and shows a link if there is one. It sends nothing about you. It is off to begin with.

**Does it work on my phone?**
Anki's phone apps can't run add-ons. Reviews you do there still water the garden once they sync.

**Can I turn the animation off?**
Yes, in Garden settings. It also stays still if your computer is set to reduce motion, and it
stops when you switch to another app.

**How do I remove it?**
Delete it in Tools → Add-ons. Your garden stays in the `garden` folder of your Anki profile, in
case you come back. Delete that too if you want it gone.

**Something looks wrong.**
Please [open an issue](https://github.com/adamsulemanji/anki-addons/issues)
with your Anki version, your operating system and a screenshot.

## Develop

Standard-library Python and plain JavaScript, with no dependencies and no build step for
the page. You need [uv](https://docs.astral.sh/uv/) and [bun](https://bun.sh/).

```bash
uv run --python 3.12 --with pytest --with anki pytest   # everything in Python
bun install && bun run test:web                         # page and art, in headless Chrome
uv run --python 3.12 python tools/build_addon.py        # dist/anki-flower-garden.ankiaddon
```

On a Mac with Anki installed, you can try a garden that is already nine weeks along, on a
throwaway profile that never touches your own (quit your Anki first):

```bash
tools/anki_run/run.sh play              # about week 9, nothing studied yet today
tools/anki_run/run.sh play --hour 23    # the same at night
tools/anki_run/run.sh play --day-one    # a fresh install
tools/anki_run/run.sh all               # every scenario in a real Anki
```

[CONTRIBUTING.md](CONTRIBUTING.md) has the ground rules, and these explain how it works:

- [docs/brief.md](docs/brief.md): the idea in one page
- [docs/overview.md](docs/overview.md): engine, light, surfaces, contracts
- [docs/design-guide.md](docs/design-guide.md): pixel art rules, light, motion, copy
- [docs/feature-map.md](docs/feature-map.md): file map, roadmap, decisions

Changes are listed in [CHANGELOG.md](CHANGELOG.md).

## License

Copyright (C) 2026 Skyfox-io, and adamsulemanji for the changes. Glasshouse Garden is free software, code and art alike: you
can redistribute it and change it under the terms of the GNU Affero General Public License,
[version 3](LICENSE) or, at your option, any later version. It comes with no warranty.
