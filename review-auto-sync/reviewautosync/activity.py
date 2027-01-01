"""Watch for input while a review sync is waiting for a pause or running."""
from aqt.qt import QObject, QEvent

# These may make Anki touch the collection, which blocks the window while a
# sync is running. Shortcuts such as Space and 1-4 arrive as ShortcutOverride
# and Shortcut events. They never produce a KeyPress.
_ACTIONS = {
    QEvent.Type.ShortcutOverride, QEvent.Type.Shortcut, QEvent.Type.KeyPress,
    QEvent.Type.MouseButtonPress, QEvent.Type.TouchBegin,
}
# These postpone a sync which has not started, but do not interrupt one.
_MOTION = {
    QEvent.Type.KeyRelease, QEvent.Type.MouseMove, QEvent.Type.MouseButtonRelease,
    QEvent.Type.Wheel, QEvent.Type.TouchUpdate,
}


class ActivityFilter(QObject):
    def __init__(self, parent, on_activity):
        super().__init__(parent)
        self.on_activity = on_activity

    def eventFilter(self, watched, event):
        kind = event.type()
        if kind in _ACTIONS:
            self.on_activity()
        elif kind in _MOTION:
            self.on_activity(interrupt=False)
        return False
