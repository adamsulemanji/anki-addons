# Anki add-ons

Two add-ons for [Anki](https://apps.ankiweb.net) on the desktop.

| | |
| --- | --- |
| [**Glasshouse Garden**](anki-flower-garden) | A pixel-art glasshouse above your decks. Studying earns the plants, missed days make them wilt, and the view follows the season and the time of day. |
| [**Review Auto Sync**](review-auto-sync) | Syncs quietly with AnkiWeb while you study, when you leave a deck, and when your Mac sleeps or wakes. |

![The garden's settings](anki-flower-garden/docs/media/settings.png)

## Install

Download the file, then in Anki: Tools → Add-ons → Install from file…, and restart Anki.

- [anki-flower-garden.ankiaddon](anki-flower-garden/anki-flower-garden.ankiaddon?raw=true)
- [review-auto-sync.ankiaddon](review-auto-sync/review-auto-sync.ankiaddon?raw=true)

## Adding an add-on

Make a folder with the add-on in it, and a `manifest.json` next to its `__init__.py`:

```json
{ "package": "my_addon", "name": "My Add-on" }
```

After every push to `main`, [a GitHub Action](.github/workflows/build-addons.yml) builds each add-on and commits the newest file
as `<folder>/<folder>.ankiaddon`. Run `git pull` before you push again, because of that commit. To build them yourself:
`python3 tools/build_addons.py`. An add-on that needs its own build has a `tools/build_addon.py` that takes `--out`.

## Credit and licence

Glasshouse Garden is based on [Anki Flower Garden](https://github.com/Skyfox-io/anki-flower-garden) by Skyfox-io. It is a
modified version, under the same licence, [AGPL-3.0-or-later](anki-flower-garden/LICENSE), with the original history kept.
