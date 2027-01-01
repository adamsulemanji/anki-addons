"""Anki Flower Garden: what keeps it running well inside Anki, and needs no Anki itself.

No error that reaches Anki, one refresh at a time, when to look at the clock, the error log, and two things that
can go wrong around an add-on.
"""

from __future__ import annotations

import contextlib
import functools
import os
import signal
import threading
import time
import traceback
from pathlib import Path
from typing import Any, Callable, Optional, Union


def guarded(method: Callable) -> Callable:
    """For methods that Anki or Qt calls: what goes wrong is logged with ``self.log``,
    and they return None."""

    @functools.wraps(method)
    def wrapper(self: Any, *args: Any) -> Any:
        try:
            return method(self, *args)
        except Exception as exc:
            self.log(method.__name__, exc)
            return None

    return wrapper


class Coalescer:
    """Runs a background job one at a time. However many requests arrive during
    a run, exactly one more follows it.

    ``start`` begins the job and returns True, or returns False if it cannot run
    now; that request is then dropped. Whoever runs the job calls ``finished``
    once it is over, however it ended. Main thread only.
    """

    def __init__(self, start: Callable[[], bool]) -> None:
        self._start = start
        self.running = False
        self._again = False

    def request(self) -> None:
        if self.running:
            self._again = True
            return
        self.running = True
        started = False
        try:
            started = bool(self._start())
        finally:
            if not started:
                self.running = self._again = False

    def finished(self) -> None:
        again = self._again
        self.running = self._again = False
        if again:
            self.request()


DAY_CHECK_MS = 60_000


def day_check_ms(now: float, day_ends: Optional[float]) -> int:
    """How long to wait before looking at the clock again: until two seconds
    after the Anki day ends, but never more than a minute. A timer does not
    count the time a computer sleeps; the clock does."""
    if day_ends is None or now >= day_ends:
        return DAY_CHECK_MS
    return int(min(DAY_CHECK_MS, (day_ends - now + 2) * 1000))


def ignore_broken_pipes() -> None:
    """Stop a cancelled page load from killing Anki.

    When a page goes away while Anki's local web server is still sending it a
    file, the system signals SIGPIPE, which ends the process on the spot.
    Python normally ignores that signal and gets an ordinary error instead, but
    the Mac app of Anki 26.08.1 starts Python in a mode that does not. Changing
    screens quickly could then end Anki, and the garden's scripts are more files
    to send. (Reproduced both ways: tools/anki_run/run.sh hurry.)

    This sets what Python sets everywhere else, and only where nobody has
    chosen otherwise. Main thread only.
    """
    pipe = getattr(signal, "SIGPIPE", None)  # Windows has none
    if pipe is not None and signal.getsignal(pipe) == signal.SIG_DFL:
        signal.signal(pipe, signal.SIG_IGN)


class ErrorLog:
    """``garden/garden.log`` in the profile folder, and one older file.

    JUDGMENT: not the ``logging`` module. When that cannot write it prints to
    stderr, and Anki shows whatever lands on stderr to the user in a dialog.
    """

    MAX_BYTES = 100_000

    def __init__(self, folder: Union[str, Path]) -> None:
        self.path = Path(folder) / "garden" / "garden.log"
        self._lock = threading.Lock()

    def error(self, where: str, exc: BaseException) -> None:
        """Never raises: there is nowhere left to report to."""
        try:
            trace = "".join(
                traceback.format_exception(type(exc), exc, exc.__traceback__)
            )
            stamp = time.strftime("%Y-%m-%d %H:%M:%S")
            with self._lock:
                self.path.parent.mkdir(parents=True, exist_ok=True)
                if self.path.exists() and self.path.stat().st_size > self.MAX_BYTES:
                    # Windows refuses while another program has it open. Then
                    # it grows until next time; the error is what matters.
                    with contextlib.suppress(OSError):
                        os.replace(self.path, self.path.with_name("garden.log.1"))
                with open(self.path, "a", encoding="utf-8", errors="replace") as f:
                    f.write(f"{stamp} {where}\n{trace}\n")
        except Exception:
            pass


def two_copies(running: str, other: str) -> str:
    """What to tell somebody who has this add-on in two folders.

    AnkiWeb's folder is a number. That copy is the one to keep, because Anki
    updates it. Which one is running now does not matter: both use the same
    garden, which is in the profile folder.
    """
    extra = running if other.isdigit() and not running.isdigit() else other
    return (
        "Two copies of this garden are installed, so only one of them is running. Glasshouse Garden is "
        "based on Anki Flower Garden, and the two cannot run together. "
        "Your garden is safe: both use the same one.\n\n"
        f"Please remove the copy in the folder \u201c{extra}\u201d. In Tools > Add-ons, "
        "select a garden and click View Files to see which folder it is in. "
        "Delete that one and restart Anki."
    )
