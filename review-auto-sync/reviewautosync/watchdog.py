"""Stop a quiet sync which would freeze Anki or never finish.

A sync holds the collection until the network answers. If Anki's main thread
asks for the collection meanwhile, the window freezes. Keys and clicks already
stop the sync first. This also covers the Mac menu bar, timers, other add-ons
and a connection which stalls.
"""
import sys
from threading import Event, Lock, Thread, main_thread
from time import monotonic

CHECK_SECONDS = 0.1
WAITING_CHECKS = 3
LIMIT_SECONDS = 60


def main_is_waiting():
    """Is the main thread inside a call to Anki's backend right now?"""
    frame = sys._current_frames().get(main_thread().ident)
    return (frame is not None and frame.f_code.co_filename.endswith("_backend.py")
            and frame.f_code.co_name in ("_run_command", "_db_command"))


class Watchdog(Thread):
    def __init__(self, col, cancelled, others_waiting):
        super().__init__(daemon=True, name="reviewautosync-watchdog")
        self.col, self.cancelled, self.others_waiting = col, cancelled, others_waiting
        self.done, self.lock = Event(), Lock()
        self.timed_out = False

    def run(self):
        begun, waiting = monotonic(), 0
        while not self.done.wait(CHECK_SECONDS):
            try:
                waiting = waiting + 1 if main_is_waiting() or self.others_waiting() else 0
                late = monotonic() - begun > LIMIT_SECONDS
                if waiting >= WAITING_CHECKS or late:
                    # The lock means a later sync can never be stopped by mistake.
                    with self.lock:
                        if self.done.is_set():
                            return
                        self.timed_out |= late
                        self.cancelled.set()
                        self.col.abort_sync()
            except Exception:
                return

    def finish(self):
        with self.lock:
            self.done.set()
