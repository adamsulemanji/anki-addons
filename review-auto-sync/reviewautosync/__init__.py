"""Quiet, change-aware review sync for Anki Desktop (Qt 6)."""
import json
from datetime import datetime
from functools import wraps
from html import escape
from pathlib import Path
from threading import Event
from time import monotonic

from anki.errors import NotFoundError
from aqt import gui_hooks, mw
from aqt.operations import QueryOp
from aqt.qt import (
    QAction, QApplication, QCheckBox, QDialog, QDialogButtonBox, QFormLayout,
    QLabel, QPushButton, QSpinBox, QTimer, Qt,
)
from aqt.utils import qconnect, tooltip
from .activity import ActivityFilter
from .history import History
from .log_view import show_log
from .network import Network
from .power import watch
from .quiet import Outcome, stamps, supervised
from .watchdog import Watchdog

MAX_FAILURES = 3
# Triggers which check the server for other device changes, and their settings.
RETURNS = {"Returned": "on_return", "Mac wake": "on_sleep"}
PAUSE_SECONDS = 600
SWITCH_SECONDS = 5  # Ignore a quick look at another app.
ANSWER_SECONDS = 0.3  # Let Anki draw the next card first.
WAKE_SECONDS = 5  # Give Wi-Fi a moment after the Mac wakes.
STATUS_ID = "reviewautosync-status"
SLEEP_SECONDS = 15  # macOS stops waiting for apps after 30.
OFFLINE_SECONDS = (60, 120, 300, 600)  # Wait longer while there is no connection.
RECONNECT_SECONDS = 3
RETRY_SECONDS = 3  # After an interrupted sync.
OFFLINE_NOTE = ("No internet connection. Your reviews are saved on this computer "
                "and will sync when you are back online.")
SERVER_NOTE = ("AnkiWeb did not answer properly. Your reviews are saved on this computer "
               "and will be sent later. If you are on public Wi-Fi, check its login page. "
               "If this continues, Anki’s Sync button shows the reason.")


def guarded(method):
    """An error in this add-on must never interrupt studying or Anki itself."""
    @wraps(method)
    def run(self, *args, **kwargs):
        try:
            return method(self, *args, **kwargs)
        except Exception as error:
            self.crashed(error)
    return run


class ReviewSync:
    def __init__(self):
        self.config = dict(every_cards=20, idle_seconds=30, on_exit=True,
                           on_background=True, on_return=True,
                           background_minutes=15, on_sleep=True)
        self.config.update(mw.addonManager.getConfig(__name__) or {})
        self.timer = QTimer(mw)
        self.timer.setSingleShot(True)
        qconnect(self.timer.timeout, self.try_sync)
        self.listener = ActivityFilter(mw, self.activity)
        self.sleep_timer = QTimer(mw)
        self.sleep_timer.setSingleShot(True)
        qconnect(self.sleep_timer.timeout, self.allow_sleep)
        self.sleep_allow = None
        self.network = Network(self.online)
        self.history = self.job = None
        self.watching = self.queue_doubtful = False
        self.status_text = "Auto sync on"
        self.last_synced = self.native_before = None
        self.close_profile()

    @guarded
    def close_profile(self):
        self.timer.stop()
        if self.watching:
            mw.app.removeEventFilter(self.listener)
        self.watching = self.active = self.native = self.refreshing = False
        self.cancel_job()
        self.allow_sleep()
        self.deck_names = {}
        self.away = None
        self.retry_after = 0
        self.dirty = self.exiting = self.returning = False
        self.refresh_pending = self.blocked = self.paused = False
        self.failures = self.offline_tries = 0
        self.held = False
        self.last_input = self.last_answer = self.last_check = monotonic()
        self.count_from = self.count_tries = 0
        self.expect_native_reset = False

    @guarded
    def open_profile(self):
        self.close_profile()
        self.history = History(Path(mw.pm.collectionPath()).parent)
        self.active = True
        self.last_synced = None
        # Pick up anything an earlier session did not manage to send.
        self.dirty = self.local_changes()
        self.state_changed(mw.state, "startup")

    def crashed(self, error):
        # Stop until the profile is reopened. Anki's own sync is unaffected.
        print("Review Auto Sync stopped:", repr(error))
        self.active = self.native = False
        try:
            if self.history is not None:
                self.history.notice = (
                    f"Automatic sync stopped after an error ({type(error).__name__}). "
                    "Restart Anki to try again. Anki’s Sync button still works.")
            self.timer.stop()
            if self.job is not None:
                self.job.set()
                self.job = None
                self.abort()
            if self.watching:
                self.watching = False
                mw.app.removeEventFilter(self.listener)
        except Exception as second:
            print("Review Auto Sync cleanup:", repr(second))
        finally:
            self.allow_sleep()
            self.show_status()

    def status(self):
        """Short text for Anki's toolbar. None means leave it as it is."""
        if self.history is None or self.native or self.job is not None:
            return None
        if not self.active:
            return "Auto sync off"
        if self.blocked:
            return "Sync needs attention"
        count = len(self.history.cards)
        waiting = f"{count} waiting" if count else "Changes waiting" if self.dirty else ""
        if self.offline_tries:
            return f"Offline, {waiting[0].lower()}{waiting[1:]}" if waiting else "Offline"
        return waiting or (f"Synced {self.last_synced}" if self.last_synced else "Auto sync on")

    def show_status(self):
        # Decoration only. A toolbar problem must not affect syncing.
        try:
            text = self.status()
            if text is None or text == self.status_text:
                return
            self.status_text = text
            mw.toolbar.web.eval(
                f"(e => {{ if (e) e.textContent = {json.dumps(text)}; }})"
                f"(document.getElementById({json.dumps(STATUS_ID)}));")
        except Exception as error:
            print("Review Auto Sync status:", repr(error))

    def mark_synced(self):
        self.last_synced = datetime.now().strftime("%I:%M %p").lstrip("0")

    @property
    def answers(self):
        return self.history.answers if self.active else 0

    @guarded
    def state_changed(self, new, old):
        if not self.active or self.native:
            return
        if new == "review":
            self.exiting = False
        if old == "review" and new in ("overview", "deckBrowser") and self.answers:
            self.exiting = bool(self.config["on_exit"])
        if new != old and not self.refreshing:
            self.activity()
        self.schedule()

    @guarded
    def answered(self, reviewer, card, ease):
        if not self.active or self.native:
            return
        did = card.odid or card.did
        if did not in self.deck_names:
            self.deck_names[did] = mw.col.decks.name_if_exists(did) or f"Deck {did}"
        self.history.record(card.id, self.deck_names[did])
        self.last_answer = monotonic()
        self.dirty = True
        if self.returning:
            self.return_deferred = True
        self.resume()
        self.activity()
        self.schedule()

    @guarded
    def changed(self, changes, handler):
        if (not self.active or self.native or self.refreshing
                or not getattr(changes, "mtime", False)):
            return
        if self.expect_native_reset:
            self.expect_native_reset = False
            # Native completion calls mw.reset(), which sets every change
            # flag even if a sync failed or the user declined a transfer.
            if handler is None and all(getattr(changes, field, False) for field in (
                    "card", "note", "deck", "notetype", "study_queues", "config",
                    "browser_table", "tag", "browser_sidebar", "note_text")):
                return
        self.dirty = True
        if self.returning:
            self.return_deferred = True
        self.resume()
        self.activity()
        self.schedule()

    @guarded
    def app_state(self, state):
        if not self.active:
            return
        if state != Qt.ApplicationState.ApplicationActive:
            if self.away is None:
                self.away = monotonic()
                self.schedule()
            return
        away, self.away = self.away, None
        if self.native:
            return
        if away is not None and monotonic() - away >= 30:
            self.resume(now=True)
            self.retry_soon(0)
        if self.blocked and self.history.notice:
            self.warn(self.history.notice)
            return
        if away is not None and self.config["on_return"] and monotonic() - away >= 30:
            # A remote change cannot be inferred from the desktop timestamp.
            self.returning = "Returned"
            self.return_deferred = False
            self.last_input = monotonic()
        self.schedule()

    def resume(self, now=False):
        # Repeated failures pause automatic sync. Try once more on return, or
        # when there is new work and the pause has expired.
        if self.paused and (now or monotonic() >= self.retry_after):
            self.paused = self.blocked = False
            self.failures = MAX_FAILURES - 1
            self.retry_after = 0
            self.history.notice = ""

    @guarded
    def online(self):
        # Qt reports that a connection is back.
        if self.active and not self.native:
            self.resume(now=True)
            self.retry_soon(RECONNECT_SECONDS)
            self.schedule()

    def retry_soon(self, seconds):
        if self.offline_tries:
            self.held = False
            self.retry_after = monotonic() + seconds

    @guarded
    def system_sleep(self, allow):
        # The Mac waits for allow() before sleeping. Never hold it for long.
        self.allow_sleep()
        self.sleep_allow, self.sleep_tried = allow, False
        if (not self.active or not self.config["on_sleep"] or mw.col is None
                or mw.safeMode or mw.restoring_backup):
            self.allow_sleep()
            return
        self.sleep_timer.start(SLEEP_SECONDS * 1000)
        self.sleep_step()

    def sleep_step(self):
        # Called again when a sync which was already running has finished.
        if self.sleep_allow is None or self.job is not None or self.native:
            return
        auth = mw.pm.sync_auth()
        if (self.sleep_tried or not auth or mw.progress.busy() or self.network.offline()
                or (self.blocked and not self.paused)):
            self.allow_sleep()
            return
        self.sleep_tried = True
        self.timer.stop()
        self.launch(auth, "Mac sleep")

    def allow_sleep(self):
        allow, self.sleep_allow = self.sleep_allow, None
        if allow is None:
            return
        self.sleep_timer.stop()
        if self.job is not None:
            self.job.set()
            self.abort()
        allow()

    @guarded
    def system_wake(self):
        # The monotonic clock stops during sleep, so do not rely on it.
        if not self.active or self.native:
            return
        self.resume(now=True)
        self.held = False
        self.last_input = monotonic()
        self.retry_after = self.last_input + WAKE_SECONDS
        if self.config["on_sleep"] and not self.blocked:
            self.returning, self.return_deferred = "Mac wake", False
        self.schedule()

    @guarded
    def activity(self, interrupt=True):
        # A single timer rechecks this value. Mouse motion never queues jobs.
        self.last_input = monotonic()
        if self.job is not None:
            self.job.set()
            if interrupt:
                self.abort()
        elif (self.active and not self.native and not self.refresh_pending
                and mw.state == "review" and mw.reviewer.state == "transition"
                and not getattr(mw, "_background_op_count", 0)):
            # Anki rejected a grade and left the reviewer without a card.
            self.refresh_pending = True
            self.schedule()

    def before_answer(self, proceed, reviewer, card):
        # A sync makes Anki rebuild its queue, often with another card in
        # front. Anki then rejects a grade for the card already on screen.
        # Without a queue it accepts the grade and builds a new one, and any
        # write makes it drop the queue. The grade itself is not touched.
        if self.queue_doubtful:
            self.queue_doubtful = False
            try:
                queued = mw.col.sched.get_queued_cards().cards
                if not queued or queued[0].card.id != card.id:
                    mw.col.db.execute("update col set mod = mod")
            except Exception as error:
                print("Review Auto Sync queue:", repr(error))
        return proceed

    def abort(self):
        # Anki's UI waits on the collection while a sync runs. Stop the
        # exchange first so the user's key or click is handled immediately.
        # This does not wait for the collection and is harmless when idle.
        if mw.col is not None:
            mw.col.abort_sync()

    def reason(self):
        if self.returning:
            return self.returning
        return self.local_reason() or (
            "Background" if self.config["background_minutes"] else None)

    def local_reason(self):
        if not self.dirty:
            return None
        if self.away is not None and self.config["on_background"]:
            return "Switched away"
        if self.exiting and mw.state in ("deckBrowser", "overview"):
            return "Left reviews"
        every = self.config["every_cards"]
        if every and len(self.history.cards) >= every and self.answers >= self.count_from:
            return "Card count"
        return "Idle" if self.config["idle_seconds"] else None

    def schedule(self):
        self.timer.stop()
        pending = self.active and not self.native and (self.refresh_pending or (
            (not self.blocked or self.paused and self.config["background_minutes"])
            and (self.job is not None or self.reason())))
        if bool(pending) != self.watching:
            self.watching = bool(pending)
            if self.watching:
                mw.app.installEventFilter(self.listener)
            else:
                mw.app.removeEventFilter(self.listener)
        if pending and self.job is None:
            wait = self.wait_seconds()
            if self.refresh_pending:
                wait = min(wait, 1) if wait > 0 else 1
            self.timer.start(max(1, int(wait * 1000)))
        self.show_status()

    def wait_seconds(self):
        reason = self.reason()
        if reason in RETURNS:
            delay = 0.75 if not self.return_deferred else (self.config["idle_seconds"] or 30)
        elif reason == "Left reviews":
            delay = 1
        else:
            delay = self.config["idle_seconds"] or 30
        ready = self.last_input + delay
        if reason == "Switched away":
            ready = self.away + SWITCH_SECONDS
        elif reason == "Card count":
            ready = self.last_answer + ANSWER_SECONDS
        wait = max(ready, self.retry_after) - monotonic()
        if reason != "Background":
            return wait
        # Input inside Anki postpones the check. Other apps do not.
        since = self.last_check if self.away is not None else max(
            self.last_check, self.last_input)
        due = max(since + 60 * self.config["background_minutes"], self.retry_after)
        return due - monotonic()

    @guarded
    def try_sync(self):
        if not self.active or self.native or self.job:
            return
        if self.refresh_pending:
            self.refresh()
        self.resume()
        if self.blocked:
            self.schedule()
            return
        if self.wait_seconds() > 0:
            self.schedule()
            return
        if (mw.col is None or mw.safeMode or mw.restoring_backup):
            return
        # Work in another Anki window is only a concern while Anki is in front.
        # A revealed answer is safe because a sync no longer reloads the card.
        if (mw.state not in ("deckBrowser", "overview", "review")
                or (mw.state == "review" and mw.reviewer.state not in ("question", "answer"))
                or (self.away is None and (
                    QApplication.activeModalWidget() is not None
                    or QApplication.activeWindow() not in (None, mw)))
                or mw.progress.busy() or mw.media_syncer.is_syncing()
                or getattr(mw, "_background_op_count", 0)):
            self.timer.start(2000)
            return
        reason = self.reason()
        if not reason:
            self.schedule()
            return
        if self.network.offline() and not self.held:
            # Do not try yet. Qt can be wrong, so do try once this expires.
            self.held = True
            self.no_connection()
            self.schedule()
            return
        self.held = False
        auth = mw.pm.sync_auth()
        if not auth:
            self.blocked = True
            self.schedule()
            self.warn("Sign in using Anki’s Sync button to enable automatic sync.")
            return
        self.launch(auth, reason)

    def launch(self, auth, reason):
        # Capture all UI state before entering the collection worker.
        expected, token = mw.col, Event()
        self.job = token
        was_dirty = self.dirty
        check_remote = (self.returning or bool(self.failures or self.offline_tries)
                        or reason == "Background")
        keep_deck = mw.state in ("review", "overview")
        self.returning = self.dirty = self.exiting = False
        self.queue_doubtful = True
        self.deck_names.clear()
        self.history.start(f"Every {self.config['every_cards']} cards"
                           if reason == "Card count" else reason)
        def others_waiting():
            # Another collection operation is queued behind this one.
            return getattr(mw, "_background_op_count", 0) > 1
        def done(result):
            if self.job is not token or not self.active:
                return
            if mw.col is not expected:
                self.cancel_job()
                self.schedule()
                return
            self.complete(result, was_dirty, reason)
        def failed(exc):
            done(Outcome("Failed", message=type(exc).__name__))
        try:
            watchdog = Watchdog(expected, token, others_waiting)
            QueryOp(parent=mw, op=lambda col: supervised(
                watchdog, col, expected, auth, token, check_remote, keep_deck
            ), success=done).failure(failed).run_in_background()
        except Exception as exc:
            if self.job is token:
                failed(exc)
            else:
                raise

    def cancel_job(self):
        if self.job is not None:
            self.job.set()
            self.abort()
            self.job = None
            self.history.finish("Superseded")

    def no_connection(self, note=OFFLINE_NOTE):
        wait = OFFLINE_SECONDS[min(self.offline_tries, len(OFFLINE_SECONDS) - 1)]
        self.offline_tries += 1
        self.retry_after = monotonic() + wait
        # Say it once per outage. The log keeps showing it until sync works.
        self.warn(note, show=self.offline_tries == 1)

    def warn(self, message, show=True):
        self.history.notice = message
        if show and QApplication.activeWindow() is mw:
            tooltip(escape(message), period=6000, parent=mw)

    @guarded
    def complete(self, result, was_dirty, reason):
        self.job = None
        self.last_check = monotonic()
        self.history.finish(result.status)
        self.settle(result, was_dirty, reason)
        self.sleep_step()

    def settle(self, result, was_dirty, reason):
        if result.status == "Postponed":
            self.dirty |= was_dirty
            self.retry_after = max(self.retry_after, monotonic() + RETRY_SECONDS)
            if reason == "Card count":
                # The user kept going. Try after the next answer, then less
                # often so a fast reviewer does not interrupt every sync.
                self.count_tries += 1
                self.count_from = self.answers + (1 if self.count_tries < 3 else 5)
            if reason in RETURNS and self.config[RETURNS[reason]]:
                self.returning, self.return_deferred = reason, True
            if (self.config["on_exit"] and self.answers
                    and mw.state in ("deckBrowser", "overview")):
                self.exiting = True
            self.schedule()
            return
        self.count_from = self.count_tries = 0
        self.history.notice = ""
        if result.status == "Manual sync needed":
            self.blocked = True
            self.warn("Automatic sync paused. Use Anki’s Sync button to check what is required.")
        elif result.status == "Sign in needed":
            self.blocked = self.dirty = True
            self.warn("AnkiWeb needs you to sign in again. Use Anki’s Sync button.")
        elif result.status in ("No connection", "AnkiWeb error"):
            if reason in RETURNS and self.config[RETURNS[reason]]:
                self.returning, self.return_deferred = reason, True
            elif reason == "Background":
                self.last_check -= 60 * self.config["background_minutes"]
            self.dirty |= was_dirty or reason not in (*RETURNS, "Background")
            self.no_connection(
                OFFLINE_NOTE if result.status == "No connection" else SERVER_NOTE)
        elif result.status == "Failed":
            self.failures += 1
            self.dirty = True
            self.paused = self.blocked = self.failures >= MAX_FAILURES
            self.retry_after = monotonic() + (
                PAUSE_SECONDS if self.paused else 60 * self.failures)
            self.warn(f"Sync failed ({result.message}). Use Anki’s Sync button before switching devices.")
        else:
            self.failures = self.retry_after = self.offline_tries = 0
            if result.status in ("Synced", "Up to date"):
                self.mark_synced()
            if result.message:
                self.warn("AnkiWeb: " + result.message)
            if result.refresh or self.refresh_pending:
                self.refresh_pending = True
                self.refresh()
        self.schedule()

    def card_changed(self):
        # The question on screen only needs reloading if the sync altered it.
        # A grade based on its old schedule would be rejected by Anki.
        shown = mw.reviewer.card
        if shown is None or mw.reviewer.state == "transition":
            return True
        try:
            card = mw.col.get_card(shown.id)
            note = card.note()
        except NotFoundError:
            return True
        fields = ("mod", "nid", "did", "queue", "due", "ivl", "reps")
        return (any(getattr(card, f) != getattr(shown, f) for f in fields)
                or note.mod != shown.note().mod)

    def refresh(self):
        # Leave refresh_pending set to retry when the UI is not ready.
        if (mw.col is None or mw.state not in ("deckBrowser", "overview", "review")
                or QApplication.activeWindow() not in (None, mw)
                or QApplication.activeModalWidget() is not None
                or mw.progress.busy() or getattr(mw, "_background_op_count", 0)):
            return
        self.refresh_pending = False
        self.refreshing = True
        try:
            mw.col.models._clear_cache()
            if mw.state != "review" or self.card_changed():
                mw.reset()
            else:
                # Keep the card, revealed side and typed answer. Anki builds
                # a new queue from the synced collection for the next card.
                mw.update_undo_actions()
            mw.toolbar.redraw()
            mw.flags.require_refresh()
        finally:
            self.refreshing = False

    @guarded
    def sync_started(self):
        # Manual / built-in sync owns its own UI, media and one-way decisions.
        self.cancel_job()
        self.native_before = self.sync_point()
        self.native = True
        self.expect_native_reset = False
        self.schedule()
        self.deck_names.clear()
        self.retry_after = self.failures = self.count_from = self.count_tries = 0
        self.offline_tries = 0
        self.held = False
        self.returning = self.dirty = self.exiting = False
        self.refresh_pending = self.blocked = self.paused = False
        if self.history is not None:
            self.history.notice = ""
            self.history.start("Anki")

    @guarded
    def sync_finished(self):
        self.native = False
        self.expect_native_reset = True
        self.last_check = monotonic()
        pending = self.local_changes()
        if self.history is not None:
            self.history.finish("Not synced" if pending else "Ended")
        if self.active:
            if not pending and self.sync_point() != self.native_before:
                # The hook does not report success, but this only moves on it.
                self.mark_synced()
            if pending:
                # Anki's sync was offline, canceled or needs a decision.
                self.dirty = True
                self.last_input = monotonic()
                self.retry_after = self.last_input + 60
            self.schedule()
            self.sleep_step()

    def sync_point(self):
        try:
            return stamps(mw.col)[1:]
        except Exception:
            return None

    def local_changes(self):
        # Anki has finished with the collection when its finish hook runs.
        try:
            modified, last_sync, _ = stamps(mw.col)
        except Exception:
            return False
        return modified != last_sync


sync = ReviewSync()
gui_hooks.profile_did_open.append(sync.open_profile)
gui_hooks.profile_will_close.append(sync.close_profile)
gui_hooks.state_did_change.append(sync.state_changed)
gui_hooks.reviewer_did_answer_card.append(sync.answered)
gui_hooks.operation_did_execute.append(sync.changed)
gui_hooks.sync_will_start.append(sync.sync_started)
gui_hooks.sync_did_finish.append(sync.sync_finished)
qconnect(mw.app.applicationStateChanged, sync.app_state)


def add_status(links, toolbar):
    links.append(toolbar.create_link(
        "reviewautosync", sync.status_text, open_log,
        tip="Review Auto Sync. Click to open its log.", id=STATUS_ID))


def quit_note():
    """Quitting relies on Anki's own sync, which the user can turn off."""
    if not sync.active or mw.pm.auto_syncing_enabled():
        return ""
    return ("Quitting Anki won’t sync, because Anki’s own sync on open and close is off. "
            "You can turn it on in Anki’s Preferences, under Syncing.")


def open_log(parent=None):
    show_log(parent or mw, sync.history, quit_note())


gui_hooks.top_toolbar_did_init_links.append(add_status)
gui_hooks.reviewer_will_answer_card.append(sync.before_answer)
can_watch_sleep = watch(sync.system_sleep, sync.system_wake)


def settings():
    dialog = QDialog(mw)
    dialog.setWindowTitle("Review Auto Sync")
    layout = QFormLayout(dialog)

    def check(label, key):
        box = QCheckBox(label, dialog)
        box.setChecked(sync.config[key])
        layout.addRow(box)
        return box

    def number(label, key, maximum, unit):
        box = QSpinBox(dialog)
        box.setRange(0, maximum)
        box.setSpecialValueText("Off")
        box.setSuffix(unit)
        box.setValue(sync.config[key])
        layout.addRow(label, box)
        return box

    layout.addRow(QLabel("<b>Sync automatically</b>"))
    cards = number("After every", "every_cards", 1000, " cards")
    idle = number("After no activity for", "idle_seconds", 3600, " sec")
    background = number("Check for other device changes every", "background_minutes", 1440, " min")
    leaving = check("When I leave a deck", "on_exit")
    switching = check("When I leave or return to Anki", "on_background")
    switching.setChecked(sync.config["on_background"] or sync.config["on_return"])
    asleep = check("When my Mac sleeps or wakes", "on_sleep")
    asleep.setVisible(can_watch_sleep)
    if quit_note():
        warning = QLabel(quit_note(), dialog)
        warning.setWordWrap(True)
        layout.addRow(warning)
    buttons = QDialogButtonBox(
        QDialogButtonBox.StandardButton.Save | QDialogButtonBox.StandardButton.Cancel,
        dialog,
    )
    qconnect(buttons.accepted, dialog.accept)
    qconnect(buttons.rejected, dialog.reject)
    log_button = QPushButton("View Log", dialog)
    qconnect(log_button.clicked, lambda: open_log(dialog))
    buttons.addButton(log_button, QDialogButtonBox.ButtonRole.ActionRole)
    layout.addRow(buttons)
    if dialog.exec():
        config = dict(every_cards=cards.value(), idle_seconds=idle.value(),
                      background_minutes=background.value(), on_exit=leaving.isChecked(),
                      on_background=switching.isChecked(), on_return=switching.isChecked(),
                      on_sleep=asleep.isChecked())
        mw.addonManager.writeConfig(__name__, config)
        sync.config = config
        if not config["on_exit"]:
            sync.exiting = False
        if sync.returning and not config[RETURNS[sync.returning]]:
            sync.returning = False
        sync.activity()
        sync.schedule()
    dialog.deleteLater()


action = QAction("Review Auto Sync…", mw)
qconnect(action.triggered, settings)
mw.form.menuTools.addAction(action)
log_action = QAction("Review Auto Sync Log…", mw)
qconnect(log_action.triggered, lambda: open_log())
mw.form.menuTools.addAction(log_action)
mw.addonManager.setConfigAction(__name__, settings)
