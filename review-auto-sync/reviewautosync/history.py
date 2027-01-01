"""Per-profile sync history. Card IDs stay in memory and are never written."""
import json
import os
from datetime import datetime
from pathlib import Path
from tempfile import NamedTemporaryFile

LIMIT = 200
# Results shown in plainer words.
RESULTS = {"Ended": "Finished"}
# Stored trigger names, shown in the words used by the settings.
LABELS = {
    "Card count": "Every X cards", "Idle": "No activity", "Left reviews": "Left deck",
    "Switched away": "Left Anki", "Returned": "Returned to Anki",
    "Background": "Other device check", "Anki": "Sync button",
}


def now():
    return datetime.now().astimezone().isoformat(timespec="seconds")


class History:
    def __init__(self, folder):
        self.path = Path(folder) / "reviewautosync-history.json"
        self.rows = []
        self.current = None
        self.inflight = None
        self.warning = self.notice = ""
        self.writable = True
        self.clear_batch()
        try:
            rows = json.loads(self.path.read_text(encoding="utf-8"))
            if not isinstance(rows, list):
                raise ValueError
            for row in rows[:LIMIT]:
                format_row(row)
            self.rows = rows[:LIMIT]
        except FileNotFoundError:
            pass
        except (OSError, ValueError, KeyError, TypeError, IndexError, AttributeError):
            self.writable = False
            self.warning = "Could not read the log. New entries will only appear in this session."

    def clear_batch(self):
        self.cards = set()
        self.decks = {}
        self.answers = 0

    def record(self, card_id, name):
        self.cards.add(card_id)
        self.answers += 1
        ids, count = self.decks.get(name, (set(), 0))
        ids.add(card_id)
        self.decks[name] = (ids, count + 1)

    def restore_batch(self):
        # A review may have been graded while a previous attempt was in
        # flight. Merge totals, deduplicating card IDs independently.
        cards, decks, answers = self.inflight
        self.cards.update(cards)
        self.answers += answers
        for name, (old_ids, old_count) in decks.items():
            ids, count = self.decks.get(name, (set(), 0))
            ids.update(old_ids)
            self.decks[name] = (ids, old_count + count)

    def start(self, trigger):
        self.current = dict(
            start=now(), end=None, trigger=trigger, cards=len(self.cards),
            answers=self.answers, decks=[
                [name, len(ids), count]
                for name, (ids, count) in sorted(self.decks.items())
            ],
        )
        self.inflight = (self.cards, self.decks, self.answers)
        self.rows.insert(0, self.current)
        self.displaced = self.rows[LIMIT:]
        del self.rows[LIMIT:]
        self.clear_batch()
        # Avoid writing a provisional entry for a queued or no-op job.
        # Only the UI needs to see the in-progress row.

    def finish(self, status="Ended"):
        if self.current is None:
            return
        if status in ("Postponed", "Failed", "Manual sync needed", "Superseded",
                      "Not synced", "No connection", "AnkiWeb error",
                      "Sign in needed"):
            self.restore_batch()
        self.inflight = None
        # Routine background checks and repeated failures without reviews would
        # push useful entries out of the log.
        repeat = (status == "Failed" and not self.current["answers"]
                  and len(self.rows) > 1 and self.rows[1].get("status") == "Failed")
        routine = status == "Up to date" and self.current["trigger"] == "Background"
        if status in ("Unchanged", "Postponed") or repeat or routine:
            self.rows.pop(0)
            self.rows.extend(self.displaced)
            self.current = None
            return
        if (status in ("No connection", "AnkiWeb error") and len(self.rows) > 1
                and self.rows[1].get("status") == status):
            # One row covers a whole outage. The newest counts include the rest.
            self.current["start"] = self.rows.pop(1)["start"]
        self.current["status"] = status
        self.current["end"] = now()
        self.current = None
        self.save()

    def save(self):
        if not self.writable:
            return
        temp = None
        try:
            with NamedTemporaryFile(mode="w", dir=self.path.parent, encoding="utf-8",
                                    delete=False) as handle:
                temp = handle.name
                json.dump(self.rows, handle, ensure_ascii=False)
            os.replace(temp, self.path)
            self.warning = ""
        except OSError:
            self.warning = "Could not save the log. Recent entries may disappear on restart."
            if temp:
                try:
                    os.remove(temp)
                except OSError:
                    pass


def format_row(row, running=False):
    start = datetime.fromisoformat(row["start"])
    end_label = "In progress" if running else "Unknown"
    if row["end"]:
        end = datetime.fromisoformat(row["end"])
        end_label = end.strftime("%H:%M:%S" if end.date() == start.date() else "%Y-%m-%d %H:%M:%S")
    decks = []
    for name, cards, answers in row["decks"]:
        if len(row["decks"]) > 1:
            name = f"{name}  ({cards} / {answers})"
        decks.append(name)
    return (start.strftime("%Y-%m-%d %H:%M:%S"), end_label, str(row["cards"]),
            str(row["answers"]), "\n".join(decks) or "—",
            LABELS.get(row["trigger"], str(row["trigger"])),
            RESULTS.get(row.get("status"), str(row.get(
                "status", "Finished" if row["end"] else ("Running" if running else "Unknown")))))
