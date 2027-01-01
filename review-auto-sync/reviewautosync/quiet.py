"""Work done on Anki's serialized collection worker. Never call Qt here."""
from dataclasses import dataclass

from anki.errors import Interrupted, NetworkError, SyncError, SyncErrorKind


@dataclass(frozen=True)
class Outcome:
    status: str
    refresh: bool = False
    message: str = ""


def stamps(col):
    # The desktop DBProxy is used only for this single read-only query.
    # Read all three together. A changed USN can distinguish two syncs
    # whose timestamps happen to coincide.
    (row,) = col.db.all("select mod, ls, usn from col")
    modified, last_sync, usn = row
    return modified, last_sync, usn


def exchange(col, expected, auth, cancelled, check_remote, keep_deck=False):
    if col is None or col is not expected:
        return Outcome("Superseded")
    if cancelled.is_set():
        return Outcome("Postponed")

    # The add-on must never choose a full upload or download. This also
    # respects a forced schema change waiting for a manual sync.
    if col.schema_changed():
        return Outcome("Manual sync needed")
    before = stamps(col)
    if not check_remote and before[0] == before[1]:
        return Outcome("Unchanged")

    # Input during queueing or preflight cancels admission. Once the call
    # starts, a key press or click aborts it the way Anki's own Cancel does.
    # The backend rolls back its transaction and the work stays pending.
    if cancelled.is_set():
        return Outcome("Postponed")
    deck = col.decks.get_current_id() if keep_deck else None
    try:
        response = col.sync_collection(auth, sync_media=False)
    except Interrupted:
        return Outcome("Postponed")
    except NetworkError:
        return Outcome("No connection")
    except SyncError as error:
        if error.kind is SyncErrorKind.AUTH:
            return Outcome("Sign in needed")
        # A server outage, a Wi-Fi login page or a reply which was cut short.
        return Outcome("AnkiWeb error")
    # SyncCollectionResponse.required is the action STILL required. Only 0
    # (NO_CHANGES) indicates that the collection needs no further action.
    if response.required != 0:
        return Outcome("Manual sync needed")
    after = stamps(col)
    changed = before != after
    # Anki syncs the selected deck. Do not move someone who is studying here
    # to the deck last used on another device.
    if (changed and keep_deck and col.decks.get_current_id() != deck
            and col.decks.have(deck)):
        col.decks.set_current(deck)
    return Outcome("Synced" if changed else "Up to date", changed,
                   getattr(response, "server_message", ""))


def supervised(watchdog, *args):
    """Run exchange() with a watchdog which can stop it from outside."""
    watchdog.start()
    try:
        result = exchange(*args)
    finally:
        watchdog.finish()
    if watchdog.timed_out and result.status == "Postponed":
        return Outcome("No connection")
    return result
