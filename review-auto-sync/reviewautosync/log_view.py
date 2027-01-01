"""Read-only snapshot of the current profile's last 200 sync attempts."""
from aqt.qt import (
    QAbstractItemView, QDialog, QDialogButtonBox, QHeaderView, QLabel,
    QTableWidget, QTableWidgetItem, QVBoxLayout, Qt,
)
from aqt.utils import qconnect
from .history import format_row


def show_log(parent, history, quit_note=""):
    dialog = QDialog(parent)
    dialog.setWindowTitle("Review Auto Sync — Sync Log")
    dialog.resize(1080, 460)
    layout = QVBoxLayout(dialog)

    def note(message):
        label = QLabel(message)
        label.setTextFormat(Qt.TextFormat.PlainText)
        label.setWordWrap(True)
        layout.addWidget(label)

    if history is None:
        note("Open a profile to view its sync log.")
    else:
        if history.notice:
            note(history.notice)
        if history.warning:
            note(history.warning)
        if quit_note:
            note(quit_note)
        if history.rows:
            table = QTableWidget(len(history.rows), 7, dialog)
            table.setHorizontalHeaderLabels(
                ["Started", "Ended", "Cards", "Answers", "Deck", "Trigger", "Result"]
            )
            table.setEditTriggers(QAbstractItemView.EditTrigger.NoEditTriggers)
            table.setSelectionBehavior(QAbstractItemView.SelectionBehavior.SelectRows)
            table.setAlternatingRowColors(True)
            table.verticalHeader().hide()
            for i, entry in enumerate(history.rows):
                values = format_row(entry, entry is history.current)
                for j, value in enumerate(values):
                    item = QTableWidgetItem(value)
                    item.setToolTip(value if j != 4 else "")
                    table.setItem(i, j, item)
            header = table.horizontalHeader()
            header.setSectionResizeMode(QHeaderView.ResizeMode.ResizeToContents)
            header.setSectionResizeMode(4, QHeaderView.ResizeMode.Stretch)
            table.verticalHeader().setSectionResizeMode(QHeaderView.ResizeMode.ResizeToContents)
            layout.addWidget(table)
            if any(row.get("status") in ("Not synced", "Failed", "Manual sync needed",
                                         "Sign in needed") for row in history.rows[:1]):
                note("Your latest changes may still be only on this computer. "
                     "Press Anki’s Sync button to send them.")
        else:
            note("No syncs yet.")
    buttons = QDialogButtonBox(QDialogButtonBox.StandardButton.Close, dialog)
    qconnect(buttons.rejected, dialog.reject)
    layout.addWidget(buttons)
    dialog.exec()
    dialog.deleteLater()
