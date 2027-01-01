"""exchange() with real collections and a real server: what it sends, and what it leaves alone."""

from threading import Event

import pytest
from anki.collection import Collection
from anki.sync_pb2 import SyncAuth


def add(col, text):
    note = col.new_note(col.models.by_name("Basic"))
    note["Front"] = text
    col.add_note(note, col.decks.id("Default"))


@pytest.fixture
def pair(server, tmp_path):
    """Two computers of one person, both in step with the server."""
    one, two = (Collection(str(tmp_path / f"{name}.anki2")) for name in ("one", "two"))
    key = one.sync_login("test", "test", server).hkey
    auth = SyncAuth(hkey=key, endpoint=server)  # older Ankis leave the address out, which means AnkiWeb
    add(one, "first")
    for col, upload in ((one, True), (two, False)):
        needed = col.sync_collection(auth, sync_media=False)
        col.close_for_full_sync()
        col.full_upload_or_download(auth=auth, server_usn=needed.server_media_usn, upload=upload)
        col.reopen(after_full_sync=True)
    yield one, two, auth
    for col in (one, two):
        col.close()


def sync(quiet, col, auth, check=False, keep=False, token=None):
    return quiet.exchange(col, col, auth, token or Event(), check, keep)


def test_new_work_goes_out_and_arrives(quiet, pair):
    one, two, auth = pair
    assert sync(quiet, one, auth).status == "Unchanged"
    add(one, "second")
    assert sync(quiet, one, auth).status == "Synced"
    assert sync(quiet, two, auth).status == "Unchanged"  # it did not ask
    result = sync(quiet, two, auth, check=True)
    assert (result.status, result.refresh, two.card_count()) == ("Synced", True, 2)
    assert sync(quiet, two, auth, check=True).status == "Up to date"


def test_a_review_goes_out(quiet, pair):
    one, two, auth = pair
    card = one.sched.getCard()
    one.sched.answerCard(card, 3)
    assert sync(quiet, one, auth).status == "Synced"
    sync(quiet, two, auth, check=True)
    assert two.db.scalar("select count() from revlog") == 1 and two.get_card(card.id).reps == 1


def test_it_never_chooses_a_full_upload_or_download(quiet, pair, monkeypatch):
    one, _two, auth = pair
    monkeypatch.setattr(Collection, "full_upload_or_download", lambda *_a, **_k: pytest.fail("a full sync"))
    one.mod_schema(check=False)
    cards = one.card_count()
    assert sync(quiet, one, auth, check=True).status == "Manual sync needed"
    assert one.card_count() == cards and one.schema_changed()


def test_a_key_press_before_it_starts_stops_it(quiet, pair):
    one, _two, auth = pair
    add(one, "later")
    token = Event()
    token.set()
    assert sync(quiet, one, auth, token=token).status == "Postponed"
    assert sync(quiet, one, auth).status == "Synced"  # and nothing was lost


def test_another_profile_is_not_synced(quiet, pair):
    one, two, auth = pair
    assert quiet.exchange(one, two, auth, Event(), True).status == "Superseded"
    assert quiet.exchange(None, one, auth, Event(), True).status == "Superseded"


def test_offline_and_signed_out(quiet, pair, server):
    one, _two, auth = pair
    add(one, "waits")
    away = SyncAuth(hkey=auth.hkey, endpoint="http://127.0.0.1:9/")
    assert sync(quiet, one, away).status == "No connection"
    assert sync(quiet, one, SyncAuth(hkey="wrong", endpoint=server)).status == "Sign in needed"
    assert sync(quiet, one, auth).status == "Synced"


def test_the_deck_in_use_stays(quiet, pair):
    one, two, auth = pair
    here = two.decks.id("Here")
    two.decks.set_current(here)
    assert sync(quiet, two, auth).status == "Synced"
    sync(quiet, one, auth, check=True)
    there = one.decks.id("There")
    one.decks.set_current(there)
    sync(quiet, one, auth)
    assert sync(quiet, two, auth, check=True, keep=True).status == "Synced"
    assert two.decks.get_current_id() == here
