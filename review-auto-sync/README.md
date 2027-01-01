# Review Auto Sync

Syncs your Anki collection with AnkiWeb in the background, without the progress window. For Anki on the desktop (Qt 6).

## When it syncs

Each of these can be changed or turned off in **Tools → Review Auto Sync**:

- after every 20 cards
- after 30 seconds without activity, if something changed
- when you leave a deck
- when you leave Anki, or come back to it after at least 30 seconds
- every 15 minutes, to pick up reviews from your other devices
- when your Mac goes to sleep or wakes

A key press or click stops a sync that is running, and it tries again later. Offline, it waits and retries once there is a
connection.

## What it leaves to you

- It never chooses between a full upload and a full download. It pauses and asks you to use Anki's Sync button.
- It doesn't sync images or audio. Anki's Sync button does.
- Signing in is done in Anki. Syncing when Anki quits is Anki's own setting.

**Tools → Review Auto Sync Log** lists the last 200 syncs. The log stays on your computer and holds deck names, times and counts,
not the text of your cards.

## Install

1. Download the newest `review-auto-sync.ankiaddon` from the [releases](https://github.com/adamsulemanji/anki-addons/releases?q=review-auto-sync&expanded=true).
2. In Anki: **Tools → Add-ons → Install from file…**, pick it and restart Anki. Back up your collection first.

To update, do the same with the newer file. Your settings and log stay. [What is new](CHANGELOG.md)

## Tests

They use Anki's real collection with its own sync server on your computer, never AnkiWeb:

```sh
uv run --no-project --with pytest --with anki pytest tests
```
