"""DEV ONLY. Drives one scenario of the garden inside a throwaway Anki, writes
screenshots and a report, and closes Anki. Installed by tools/anki_run/run.py;
it stays idle unless Anki was started by that runner on its throwaway base.
For `run.sh play` it only turns the update checks off."""

from __future__ import annotations

import ctypes
import ctypes.util
import json
import os
import re
import subprocess
import sys
import threading
import time
import traceback
from datetime import date, timedelta
from pathlib import Path

from anki.buildinfo import version as anki_version
from aqt import gui_hooks, mw
from aqt.deckbrowser import DeckBrowser
from aqt.qt import (
    QAction,
    QApplication,
    QDialogButtonBox,
    QEvent,
    QImage,
    QKeyEvent,
    QMessageBox,
    QMouseEvent,
    QPointF,
    QPushButton,
    QRect,
    Qt,
    QTimer,
)
from PyQt6.QtCore import PYQT_VERSION_STR, qVersion
from PyQt6.QtWebEngineCore import qWebEngineChromiumVersion

BASE = os.environ.get("GARDEN_RUN_BASE", "")
OURS = (
    BASE.startswith("/private/tmp/")
    and os.path.realpath(mw.pm.base) == os.path.realpath(BASE)
)
NAME = os.environ.get("GARDEN_RUN_SCENARIO", "")
PHASE = os.environ.get("GARDEN_RUN_PHASE", "")
ADDON = os.environ.get("GARDEN_RUN_PACKAGE", "anki_garden")  # its folder
OUT = Path(os.environ.get("GARDEN_RUN_OUT", "/private/tmp"))
STARTED = time.time()
LIMIT_MS = 95000
BEAT_MS = 4000  # 48 ticks at 12 a second

ENGINE = f"Anki {anki_version}, Qt {qVersion()}, PyQt {PYQT_VERSION_STR}, Chromium {qWebEngineChromiumVersion()}"

def load() -> float:
    """How busy the machine is; nan where the system cannot say."""
    try:
        return round(os.getloadavg()[0], 1)
    except (AttributeError, OSError):
        return float("nan")


REPORT: dict = {"scenario": NAME, "phase": PHASE, "checks": [], "numbers": {},
                "load": [load()]}
MESSAGES: list = []  # what the garden's pages said
RENDERS: list = []  # when each deck screen began to be made
REFRESHES: list = []  # {"main": on the main thread?, "error": ...}
AGAIN: list = []  # pages that were sent a state again
STATES: list = []  # what Qt really said about Anki being in front
BRINGING: list = []  # not empty while bring() is at work
FRONT = [True]  # what the garden is told instead: these runs prove nothing
#                 about who else is using this Mac
WINDOWS: dict = {}  # every other window seen, by class: its text

# Dozing depends on when somebody last touched the page, and nobody does here.
PROBE = """<script>window.GARDEN_DOZE_MS=0;window.__run={errors:[],put:null,puts:0,moved:[]};(function(){
addEventListener('error',function(e){__run.errors.push(String(e.message)+' '+(e.filename||'')+':'+e.lineno)});
var error=console.error;console.error=function(){__run.errors.push(Array.from(arguments).map(String).join(' '));error.apply(console,arguments)};
var C=CanvasRenderingContext2D.prototype,put=C.putImageData;
C.putImageData=function(){put.apply(this,arguments);__run.puts++;__run.last=performance.timeOrigin+performance.now();if(__run.put===null)__run.put=performance.timeOrigin+performance.now()};
try{new PerformanceObserver(function(l){l.getEntries().forEach(function(e){(e.sources||[]).forEach(function(s){var n=s.node||{};
__run.moved.push([n.id||n.className||n.nodeName,[s.previousRect.x,s.previousRect.y,s.previousRect.width],[s.currentRect.x,s.currentRect.y,s.currentRect.width],Math.round(e.startTime)])})})}).observe({type:'layout-shift',buffered:true})}catch(e){}
var last='',log=__run.log=[];function look(){var d=document.documentElement,c=document.querySelector('canvas[data-garden]'),t=document.querySelector('center > table'),
h=document.getElementById('anki-garden-strip'),n=document.getElementById('studiedToday');if(!d||!document.body)return;function x(e){return e?e.getBoundingClientRect():{}}function mid(e){var r=x(e);return e?r.left+r.width/2:undefined}
var now={wide:innerWidth,view:innerHeight,page:d.scrollHeight,width:d.clientWidth,strip:mid(c),table:mid(t),stripHigh:x(h).height,tableHigh:x(t).height,studied:x(n).height,gears:Array.prototype.filter.call(document.images,function(i){return i.complete}).length};
var k=JSON.stringify(now);if(k!==last){last=k;now.at=Math.round(performance.now());log.push(now)}}
addEventListener('resize',look);var sampler=setInterval(look,4);setTimeout(function(){clearInterval(sampler);removeEventListener('resize',look);look();
var p=performance.getEntriesByName('first-contentful-paint')[0];__run.painted=p?Math.round(p.startTime):null},2500);
})();</script>"""
DEBUG = "window.Garden?JSON.stringify(Garden.debug()):null"
PAGE = "JSON.stringify(window.__run||null)"
# Without the deck list the page is short and has no scrollbar, as when the
# browser paints the strip before it has read the list.
SHORT = """(function(){var c=document.querySelector('canvas[data-garden]'),l=document.querySelector('center');
if(!c||!l)return null;function x(){return c.getBoundingClientRect().left}
var on=x();l.style.display='none';var off=x();l.style.display='';return JSON.stringify([on,off])})()"""
LAYOUT = """(function(){function b(q){var e=document.querySelector(q);if(!e)return null;
var r=e.getBoundingClientRect();return {left:r.left,top:r.top,right:r.right,bottom:r.bottom}}
var d=document.documentElement,h=document.getElementById('anki-garden-strip'),without=0;
if(h){h.style.display='none';without=d.scrollWidth;h.style.display='flex'}
return JSON.stringify({strip:b('canvas[data-garden]'),room:b('#anki-garden-strip'),gap:innerWidth-(h?h.getBoundingClientRect().right:0),table:b('center > table'),
rows:document.querySelectorAll('tr.deck').length,width:d.clientWidth,scroll:d.scrollWidth,without:without,
bg:getComputedStyle(document.body).backgroundColor,scripts:document.querySelectorAll('script[src*=_addons]').length})})()"""


# -- reporting ---------------------------------------------------------------


def check(what: str, ok, detail="") -> None:
    REPORT["checks"].append([what, bool(ok), detail])
    save()


def number(what: str, value) -> None:
    REPORT["numbers"][what] = value


def save() -> None:
    REPORT["engine"] = ENGINE
    REPORT["messages"] = MESSAGES
    REPORT["refreshes"] = REFRESHES
    REPORT["windows"] = WINDOWS
    REPORT["qt_states"] = STATES
    REPORT["load"][1:] = [load()]
    Path(os.environ["GARDEN_RUN_REPORT"]).write_text(
        json.dumps(REPORT, indent=1, default=str), encoding="utf-8")


def shot(widget, name: str) -> QImage:
    image = widget.grab()
    image.save(str(OUT / f"{NAME}-{name}.png"))
    return image.toImage()


# -- the garden, from outside ------------------------------------------------


def addon():
    return sys.modules[ADDON].garden


def garden_folder() -> Path:
    return Path(mw.pm.profileFolder()) / "garden"


def garden_file() -> dict:
    return json.loads((garden_folder() / "state.json").read_text(encoding="utf-8"))


def shown_before() -> dict:
    """What the garden window has shown so far, as the garden remembers it."""
    return addon().session.service.cached_state()["seen"]


def journal() -> list:
    text = (garden_folder() / "journal.jsonl").read_text(encoding="utf-8")
    return [json.loads(line) for line in text.splitlines()]


def said(kind: str) -> list:
    return [m for m in MESSAGES if m.startswith(f"garden:{kind}")]


def config(**changes) -> None:
    """Change the settings the way Anki's config editor does."""
    manager = mw.addonManager
    new = {**(manager.getConfig(ADDON) or {}), **changes}
    manager.writeConfig(ADDON, new)
    manager.configUpdatedAction(ADDON)(new)


def really() -> str:
    """The real state of the application, as Qt tells it."""
    return QApplication.applicationState().name


def on_state(state) -> None:
    if not BRINGING:  # Qt's own word, not ours
        STATES.append([round(time.time() - STARTED, 1), state.name])


def bring(front: bool) -> None:
    """Anki comes to the front, or goes behind, as far as the garden can tell.
    Qt's own signal carries it, so the garden's connection is tested too."""
    FRONT[0] = front
    state = Qt.ApplicationState
    BRINGING.append(1)
    mw.app.applicationStateChanged.emit(
        state.ApplicationActive if front else state.ApplicationInactive)
    BRINGING.clear()


# -- machine -----------------------------------------------------------------


def screen_locked() -> bool:
    out = subprocess.run(
        "ioreg -n Root -d1 -a | plutil -extract IOConsoleLocked raw -",
        shell=True, capture_output=True, encoding="utf-8",
    ).stdout
    return out.strip() == "true"


def no_app_nap() -> None:
    """With the screen locked macOS slows a program nobody can see. Ask it not
    to slow this one; the request ends with the process."""
    o = ctypes.CDLL(ctypes.util.find_library("objc"))
    o.objc_getClass.restype = o.sel_registerName.restype = ctypes.c_void_p
    o.objc_getClass.argtypes = o.sel_registerName.argtypes = [ctypes.c_char_p]

    def send(target, name, *args, types=()):
        kind = ctypes.CFUNCTYPE(ctypes.c_void_p, ctypes.c_void_p, ctypes.c_void_p, *types)
        return kind(("objc_msgSend", o))(target, o.sel_registerName(name), *args)

    info = send(o.objc_getClass(b"NSProcessInfo"), b"processInfo")
    why = send(o.objc_getClass(b"NSString"), b"stringWithUTF8String:", b"garden run",
               types=(ctypes.c_char_p,))
    token = send(info, b"beginActivityWithOptions:reason:", 0x00EFFFFF, why,
                 types=(ctypes.c_uint64, ctypes.c_void_p))
    send(token, b"retain")


def cpu_seconds() -> dict:
    """CPU time so far of this Anki and its web processes."""
    out = subprocess.run(["ps", "-axo", "pid=,ppid=,time=,comm="],
                         capture_output=True, encoding="utf-8").stdout
    rows = [line.split(None, 3) for line in out.splitlines()]
    mine, before = {str(os.getpid())}, 0
    while len(mine) != before:
        before = len(mine)
        mine |= {r[0] for r in rows if r[1] in mine and not r[3].endswith("ps")}

    def seconds(text):
        total = 0.0
        for part in text.split(":"):
            total = total * 60 + float(part)
        return total

    def kind(pid):  # which of Chromium's helpers it is
        args = subprocess.run(["ps", "-o", "args=", "-p", pid], capture_output=True,
                              encoding="utf-8").stdout
        found = re.search(r"--type=([a-z-]+)", args)
        return found.group(1) if found else "Anki"

    return {r[0]: (seconds(r[2]), kind(r[0])) for r in rows if r[0] in mine}


def measure_cpu(what: str, ms: int = 10000):
    """The CPU of all of Anki, and how many of the strip's pictures reached the
    canvas meanwhile."""
    before = yield from debug()
    a, t = cpu_seconds(), time.time()
    yield ms
    b, dt = cpu_seconds(), time.time() - t
    after = yield from debug()
    if before["items"] and after["items"]:
        written = after["items"][0]["written"] - before["items"][0]["written"]
        number(f"pictures written a second, {what}", round(written / dt, 1))
    used = {p: 100 * (b[p][0] - a[p][0]) / dt for p in b if p in a}
    each = ", ".join(f"{b[p][1]} {v:.1f}" for p, v in used.items())
    number(f"CPU, {what} (% of one core)", f"{sum(used.values()):.1f} ({each})")
    return sum(used.values())


# -- the script runner: yield milliseconds, or (web view, JavaScript) --------


class Runner:
    def __init__(self, steps) -> None:
        self.steps, self.calls = steps, 0

    def go(self, value=None) -> None:
        try:
            step = self.steps.send(value)
        except StopIteration:
            return finish()
        except Exception:
            REPORT["error"] = traceback.format_exc()
            check("the scenario ran without an error", False)
            return finish()
        if isinstance(step, int):
            QTimer.singleShot(step, lambda: self.go())  # PyQt holds methods weakly
            return
        self.calls += 1
        call, (web, js) = self.calls, step
        answered = []

        def answer(result) -> None:
            if answered or call != self.calls:
                return
            answered.append(1)
            if isinstance(result, str):
                try:
                    result = json.loads(result)
                except ValueError:
                    pass
            QTimer.singleShot(0, lambda: self.go(result))

        QTimer.singleShot(8000, lambda: answer({"no answer": js[:60]}))
        web.evalWithCallback(js, answer)


def finish() -> None:
    STATES.append([round(time.time() - STARTED, 1), f"{really()} at the end"])
    REPORT["finished"] = "error" not in REPORT
    save()
    QTimer.singleShot(200, mw.close)


def too_long() -> None:
    REPORT["error"] = f"still going after {LIMIT_MS // 1000} seconds"
    finish()


def until(test, seconds: float = 12):
    """Wait until test() is true; returns whether it became so."""
    end = time.time() + seconds
    while time.time() < end:
        if test():
            return True
        yield 40
    return False


def refreshed(since: int = 0):
    """Wait until more than ``since`` refreshes are over and pushed."""
    ok = yield from until(
        lambda: len(REFRESHES) > since
        and addon().session is not None
        and not addon().session.refresher.running
    )
    yield 200
    return ok


def debug(web=None):
    return (yield (web or mw.web, DEBUG)) or {"items": []}


def settled():
    """The deck screen, refreshed, with no beat playing."""
    check("the background refresh ran", (yield from refreshed()))
    for _ in range(60):
        d = yield from debug()
        if d["items"] and d["items"][0]["event"] is None:
            break
        yield 100
    yield from stands_still("at the start")
    return d


def rebuild():
    """Anki draws its deck screen again."""
    seen = len(REFRESHES)
    mw.deckBrowser.refresh()
    yield from refreshed(seen)


def click(web, x: float, y: float):
    """A real mouse click, through Qt."""
    target, at = web.focusProxy(), QPointF(x, y)
    for kind, buttons in (
        (QEvent.Type.MouseButtonPress, Qt.MouseButton.LeftButton),
        (QEvent.Type.MouseButtonRelease, Qt.MouseButton.NoButton),
    ):
        event = QMouseEvent(kind, at, QPointF(target.mapToGlobal(at.toPoint())),
                            Qt.MouseButton.LeftButton, buttons,
                            Qt.KeyboardModifier.NoModifier)
        QApplication.sendEvent(target, event)
        yield 60


def menu(label: str) -> QAction:
    return next(a for a in mw.form.menuTools.actions() if a.text().startswith(label))


def study(n: int):
    """Answer n cards in Anki's own review screen, as fast as a person could.
    (With no pauses at all Anki's own pages get stuck, with or without the
    garden: its web view mixes up which page has finished loading.)"""
    mw.moveToState("review")
    for i in range(n):
        ok = yield from until(lambda: mw.reviewer.card is not None
                              and mw.reviewer.state == "question", 5)
        if not ok:
            check(f"card {i + 1} of {n} came up", False, mw.state)
            return
        before = mw.reviewer.card.id
        yield 150
        mw.reviewer._showAnswer()
        yield from until(lambda: mw.reviewer.state == "answer", 5)
        yield 150
        mw.reviewer._answerCard(3)
        yield from until(lambda: mw.state != "review" or (
            mw.reviewer.card is not None and mw.reviewer.card.id != before
            and mw.reviewer.state == "question"), 5)
    yield 250


def strip_checks(d: dict, layout: dict, whole: bool = True) -> None:
    it = d["items"][0]
    strip, table = layout["strip"], layout["table"]
    check("the strip is drawn above the deck list", it["drawn"] > 0
          and strip["bottom"] <= table["top"] and layout["rows"] >= 5,
          f"strip {strip}, table top {table['top']}, {layout['rows']} decks")
    # The scrollbar's room at the right is kept, with or without a scrollbar.
    room = layout["room"]
    left, right = strip["left"] - room["left"], room["right"] - strip["right"]
    check("it is centred over the deck list's room, which is the window less a scrollbar",
          abs(left - right) <= 1 and room["left"] == 0 and layout["gap"] in (0, 15),
          f"{left} left, {right} right, {layout['gap']} for the scrollbar")
    check("it causes no sideways scrolling", layout["scroll"] <= max(
          layout["width"], layout["without"]),
          f"page {layout['width']}, content {layout['scroll']}, {layout['without']} without it")
    if whole:
        check("it is whole, two screen points per art pixel",
              it["width"] == 264 and it["scale"] == 2, f"{it['width']} at {it['scale']}")


def stands_still(when: str):
    """Nothing on the deck screen moved sideways from its first layout to now.

    Middles are compared, not left edges: in a narrow window garden.js crops the
    canvas evenly on both sides, and the picture in it stays where it was."""
    page = yield (mw.web, PAGE)
    log = [at for at in page["log"] if at.get("strip") is not None]
    # Where a point is not a whole number of pixels, garden.js lines the strip up
    # with the screen's pixels: less than one of them, which is not a move.
    dpr = yield (mw.web, "window.devicePixelRatio")
    slack = 0 if dpr == int(dpr) else 1 / dpr
    places = {}
    for at in log:
        places.setdefault(at["wide"], []).append(at["strip"])
    still = all(max(xs) - min(xs) <= slack for xs in places.values())
    lists = {}
    for at in log:
        if at.get("table") is not None:
            lists.setdefault(at["wide"], []).append(at["table"])
    # The middle of a list that is still being filled differs in the fifth decimal.
    lists_still = all(max(xs) - min(xs) < 0.01 for xs in lists.values())
    painted = [m for m in page["moved"]
               if abs(m[1][0] + m[1][2] / 2 - m[2][0] - m[2][2] / 2) > 0.5] if len(places) == 1 else []
    check(f"nothing moved sideways, {when}", log and not painted
          and still and lists_still,
          {"painted": painted, "log": log})
    heights = {round(at["stripHigh"], 1) for at in log}
    check(f"the strip had its height from the start, {when}", len(heights) == 1, sorted(heights))
    left = yield (mw.web, SHORT)
    check(f"the strip stands in the same place without the deck list, {when}",
          left and left[0] == left[1], left)


def page_checks(web=None, what: str = "the deck screen"):
    page = yield (web or mw.web, PAGE)
    check(f"no errors on {what}", page and page.get("errors") == [],
          page and page.get("errors"))
    if web is None and any(at.get("strip") is not None for at in page["log"]):
        yield from stands_still("at the end")
    return page


def first_paint(page: dict) -> None:
    """After the page was asked for, how long until the strip was drawn?"""
    number("from the deck screen being made to the first strip picture (ms)",
           round(page["put"] - RENDERS[-1] * 1000))


def quiet(*allowed: str) -> None:
    """Nothing was shown to the user, and nothing went wrong silently."""
    others = {k: v for k, v in WINDOWS.items() if k not in allowed}
    check("no other window ever appeared", not others, others or "")
    log = garden_folder() / "garden.log"
    check("the error log is empty", not log.exists(),
          log.read_text(encoding="utf-8")[-600:] if log.exists() else "")
    check("the collection was only read in the background",
          REFRESHES and not any(r["main"] for r in REFRESHES), f"{len(REFRESHES)} refreshes")


# -- scenarios ---------------------------------------------------------------


def light_shot(name: str):
    """The same picture on Anki's light theme."""
    from aqt.theme import Theme

    mw.set_theme(Theme.LIGHT)
    yield 700
    shot(mw, f"{name}-light-theme")
    mw.set_theme(Theme.DARK)
    yield 700


def day_one():
    check("there was no garden before", not REPORT["had_garden"])
    d = yield from settled()
    layout = yield (mw.web, LAYOUT)
    strip_checks(d, layout)
    page = yield from page_checks()
    first_paint(page)
    it = d["items"][0]
    check("week 0, nothing watered", journal()[-1]["week"] == 0 and it["shown"] == 0,
          journal()[-1])
    check("the garden file was made", garden_file()["epoch"] == garden_file()["day"])
    shot(mw, "deck")
    yield from light_shot("deck")
    quiet()


def partial():
    modified = mw.col.db.scalar("select mod from col")
    d = yield from settled()
    layout = yield (mw.web, LAYOUT)
    strip_checks(d, layout)
    first_paint((yield from page_checks()))
    line = journal()[-1]
    check("about half watered at about week 6",
          0.4 < line["c"] < 0.6 and 5.5 < line["week"] < 6.5, line)
    check("the strip shows that level", abs(d["items"][0]["shown"] - line["c"]) < 0.01)
    check("nothing is owed, so no beat", not said("beat"), MESSAGES)
    shot(mw, "deck")
    yield from light_shot("deck")
    d = yield from debug()
    yield from measure_cpu("deck screen, strip moving")
    later = yield from debug()
    a, b = d["items"][0], later["items"][0]
    seconds = (later["tick"] - d["tick"]) / 12
    number("pictures written a second when idle", round((b["written"] - a["written"]) / seconds, 1))
    number("ticks missed when idle", later["missed"] - d["missed"])

    # The day ends while Anki is open: the timer notices within seconds.
    seen, session = len(REFRESHES), addon().session
    session.day_ends = time.time() + 1
    addon()._aim_day_timer()
    ok = yield from refreshed(seen)
    check("a day ending while Anki is open refreshes the garden", ok)
    check("the collection was not modified",
          mw.col.db.scalar("select mod from col") == modified)
    quiet()


def review_return():
    d = yield from settled()
    check("no beat before studying", not said("beat"), MESSAGES)
    before = d["items"][0]["shown"]
    seen = len(REFRESHES)
    yield from study(8)
    mw.moveToState("deckBrowser")
    ok = yield from until(lambda: said("beat"))
    check("coming back from study starts a beat", ok)
    yield 700
    shot(mw, "beat-1")
    event = garden_file()["event"]
    check("the garden file knows when it began", event and event["since"] is not None, event)
    mid = (yield from debug())["items"][0]
    check("the beat is playing", mid["event"] and mid["event"]["from"] < mid["event"]["to"],
          mid["event"])
    mw.deckBrowser.refresh()  # in the middle of it
    yield 900
    again = (yield from debug())["items"][0]
    check("a rebuilt deck screen resumes the same beat",
          mid["event"] and again["event"] and again["event"]["since"] == mid["event"]["since"],
          again["event"])
    shot(mw, "beat-2")
    yield BEAT_MS
    after = (yield from debug())["items"][0]
    check("afterwards it is a plain picture at the new level",
          after["event"] is None and after["shown"] > before, after["shown"])
    check("exactly one beat was reported", len(said("beat")) == 1, said("beat"))
    shot(mw, "after")
    yield from light_shot("after")

    # A second return, left alone, for the numbers.
    yield from study(6)
    mw.moveToState("deckBrowser")
    yield from until(lambda: len(said("beat")) == 2)
    a = yield from debug()
    yield 3400
    b = yield from debug()
    seconds = (b["tick"] - a["tick"]) / 12
    number("pictures written a second during a beat",
           round((b["items"][0]["written"] - a["items"][0]["written"]) / seconds, 1))
    number("ticks missed during a beat", f"{b['missed'] - a['missed']} of {b['tick'] - a['tick']}")
    yield 1200
    yield from rebuild()
    check("one more study, one more beat", len(said("beat")) == 2, said("beat"))
    yield from page_checks()
    check("refreshes did not pile up", len(REFRESHES) - seen <= 8, len(REFRESHES) - seen)
    quiet()


def caught_up():
    yield from settled()
    left = sum(d.review_count + d.learn_count
               for d in mw.col.sched.deck_due_tree().children)
    yield from study(left)
    mw.moveToState("deckBrowser")
    check("finishing starts a beat", (yield from until(lambda: said("beat"))), MESSAGES)
    yield 2000
    shot(mw, "beat")
    yield BEAT_MS
    d = yield from debug()
    it = d["items"][0]
    check("everything is watered", journal()[-1]["c"] == 1 and it["shown"] == 1, journal()[-1])
    check("the light is gold", it["light"] == 2, it["light"])
    shot(mw, "gold")
    yield from light_shot("gold")
    yield from rebuild()
    it = (yield from debug())["items"][0]
    check("a rebuilt deck screen stays gold, with no new beat",
          it["light"] == 2 and it["event"] is None and len(said("beat")) == 1, said("beat"))
    yield from page_checks()
    quiet()


def light(expected: int):
    from aqt.theme import Theme

    yield from settled()
    colours = []
    for theme in (Theme.LIGHT, Theme.DARK):
        mw.set_theme(theme)
        yield 700
        it = (yield from debug())["items"][0]
        check(f"the hour's light, {theme.name.lower()} theme", it["light"] == expected,
              it["light"])
        layout = yield (mw.web, LAYOUT)
        colours.append(layout["bg"])
        shot(mw, f"{theme.name.lower()}-theme")
    check("the theme really changed", colours[0] != colours[1], colours)
    yield from page_checks()
    quiet()


def night():
    yield from light(6)


def evening():
    yield from light(5)


def overcast():
    """Yesterday was missed; the sky clears when today is half done."""
    d = yield from settled()
    strip_checks(d, (yield (mw.web, LAYOUT)))
    line = journal()[-1]
    check("yesterday was missed", journal()[-2]["due"] > 0 and journal()[-2]["c"] == 0)
    check("it is overcast and does not rain", line["overcast"] and not line["rain"], line)
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("the page was told", state["overcast"] is True and state["rain"] is False, state)
    yield (mw.web, """(() => { const strip = GH.strip, draw = strip.draw; window.gardenSky = [];
        strip.draw = function (g, f, o) { gardenSky.push(o.overcast); return draw.apply(strip, arguments); };
        Garden.setState({ ...GARDEN_STATE, hour: 13 });
    })()""")
    yield 1500
    sky = yield (mw.web, "JSON.stringify(gardenSky)")
    check("and so is the art", sky and all(o is True for o in sky), sky)
    shot(mw, "overcast")
    seen = len(REFRESHES)
    yield from study(6)
    mw.moveToState("deckBrowser")
    yield from refreshed(seen)
    line = journal()[-1]
    check("a few cards do not clear it", line["c"] < 0.5 and line["overcast"], line)
    seen = len(REFRESHES)
    yield from study(34)
    mw.moveToState("deckBrowser")
    yield from refreshed(seen)
    yield BEAT_MS + 500
    line = journal()[-1]
    check("half of today does", line["c"] >= 0.5 and not line["overcast"], line)
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("the page follows", state["overcast"] is False, state)
    shot(mw, "clear")
    yield from page_checks()
    quiet()


def rain():
    d = yield from settled()
    strip_checks(d, (yield (mw.web, LAYOUT)))
    check("it rains", journal()[-1]["rain"] is True, journal()[-1])
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("the page was told", state["rain"] is True, state)
    yield from measure_cpu("deck screen, rain")
    shot(mw, "deck")
    yield from light_shot("deck")
    yield from page_checks()
    quiet()


def wilt():
    """Nine missed days in winter, and then somebody studies."""
    yield from settled()
    thirst = journal()[-1]["thirst"]
    check("the missed days have added up", thirst >= 8, journal()[-1])
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("the page was told", state["thirst"] == thirst and state["season"] == "winter", state)
    words = yield (mw.web, "document.querySelector('canvas[data-garden]').getAttribute('aria-label')")
    check("it says so in words", "withered" in words and "winter" in words, words)
    shot(mw, "deck")
    menu("Garden").trigger()
    yield from until(lambda: said("seen"))
    yield 2500
    shot(addon().window, "window")
    addon().window.reject()
    week = journal()[-1]["week"]
    seen = len(REFRESHES)
    yield from study(30)
    mw.moveToState("deckBrowser")
    yield from refreshed(seen)
    yield BEAT_MS + 1500
    check("studying did not cost any growth", journal()[-1]["week"] == week)
    better = yield (mw.web, "JSON.stringify((() => { const s = GARDEN_STATE, t = GH.thirstLeft(s.thirst, s.watered);"
                            " return [GH.ailing(30, s.thirst), GH.ailing(30, t)]; })())")
    check("and plants have got up again", better[1]["dead"] < better[0]["dead"], better)
    shot(mw, "after-study")
    yield from page_checks()
    quiet("GardenWindow")


def bare():
    """Nothing is planted until somebody studies."""
    yield from settled()
    planted = "GH.strip.plan(GARDEN_STATE.week).length"
    check("no plants at first", (yield (mw.web, planted)) == 0)
    shot(mw, "deck")
    row = "[...document.querySelectorAll('#garden-next button')]"
    offered = yield (mw.web, f"JSON.stringify({row}.map(b => b.textContent))")
    check("it offers a first plant", offered == ["Peony", "Poppy", "Daisy", "Lavender", "Viola"],
          offered)
    yield (mw.web, f"{row}[1].click()")
    yield 600
    marked = yield (mw.web, f"JSON.stringify({row}.map(b => b.getAttribute('aria-pressed')))")
    check("the one that was picked is saved and marked", marked[1] == "true"
          and mw.addonManager.getConfig(ADDON)["spots"] == {"28": "poppy"}, marked)
    shot(mw, "picked")
    menu("Garden").trigger()
    yield from until(lambda: said("seen"))
    yield 1500
    shot(addon().window, "window")
    addon().window.reject()
    seen = len(REFRESHES)
    yield from study(6)
    shot(mw, "studying")
    mw.moveToState("deckBrowser")
    yield from refreshed(seen)
    yield BEAT_MS + 1500
    check("study earned the first", (yield (mw.web, planted)) > 0, journal()[-1])
    line = yield (mw.web, "JSON.stringify(document.getElementById('garden-next').textContent)")
    check("and the line below says what comes next", "study day" in line or "Finish" in line, line)
    shot(mw, "after-study")
    yield from page_checks()
    quiet("GardenWindow")


def bloom():
    """Every flower is shown, whatever was missed, and the garden itself goes on as it was."""
    yield from settled()
    line = journal()[-1]
    check("much was missed and lost", line["thirst"] == 10 and line["grown"] < 10, line)
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("and every flower is there", state["week"] == 16 and state["thirst"] == 0, state)
    shot(mw, "deck")
    menu("Garden").trigger()
    yield from until(lambda: said("seen"))
    yield 1500
    shot(addon().window, "window")
    check("the garden file keeps its own", garden_file()["seen_week"] < 15, garden_file())
    yield from page_checks()
    quiet("GardenWindow")


def shop():
    """The flower shop, the second page of the settings: places are planted, emptied and saved by OK."""
    yield from settled()
    config = lambda: mw.addonManager.getConfig(ADDON)
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("the usual flowers to begin with", "spots" not in state and config()["spots"] == {}, state)

    def opened():
        menu("Garden settings").trigger()
        yield from until(lambda: addon().settings_dialog is not None, 3)
        yield 500
        dialog = addon().settings_dialog
        size = dialog.size()
        dialog.tabs[1].click()
        yield 1500
        check("the shop is a page of the same window", dialog.pages.currentIndex() == 1
              and dialog.size() == size and dialog.shop is not None)
        return dialog

    def press(what: str) -> str:
        return f"(() => {{ {what}; return JSON.stringify(Shop.state()); }})()"

    tile = ("[...document.querySelectorAll('.tile')].find(t => t.querySelector('b').textContent === '%s').click();")
    spot = "document.querySelectorAll('.spot')[%d].click();"
    change = (tile % "White peony" + spot % 28 + spot % 26 + tile % "Yellow poppy" + spot % 30
              + tile % "Orange tree" + spot % 32
              + "[...document.querySelectorAll('.tool')].find(b => b.textContent === 'Take out').click();"
              + spot % 4 + spot % 5 + spot % 6)
    wanted = {"4": "none", "5": "none", "6": "none", "26": "white-peony", "28": "white-peony",
              "30": "yellow-poppy", "32": "orange"}
    dialog = yield from opened()
    shot(dialog, "usual")
    said_ = yield (dialog.shop, press(change))
    check("each click is planted", said_["spots"] == wanted, said_)
    yield 500
    shot(dialog, "chosen")
    dialog.reject()
    yield 300
    check("Cancel keeps the old garden", config()["spots"] == {}, config()["spots"])
    dialog = yield from opened()
    yield (dialog.shop, press(change))
    yield 300
    dialog.tabs[0].click()
    yield 500
    picture = yield (dialog.web, "JSON.stringify(Garden.items[0].state.spots)")
    check("the picture on the first page has them", picture == wanted, picture)
    shot(dialog, "first-page")
    dialog.findChild(QDialogButtonBox).button(QDialogButtonBox.StandardButton.Ok).click()
    yield 700
    check("OK saves them", config()["spots"] == wanted, config()["spots"])
    shown = yield (mw.web, "JSON.stringify(Garden.items[0].state.spots)")
    check("the glasshouse has them without a restart", shown == wanted, shown)
    shot(mw, "deck")
    menu("Garden").trigger()
    yield from until(lambda: said("seen"))
    yield 1500
    shot(addon().window, "window")
    addon().window.reject()
    dialog = yield from opened()
    usual = yield (dialog.shop, press("document.querySelector('.usual').click()"))
    yield 300
    dialog.findChild(QDialogButtonBox).button(QDialogButtonBox.StandardButton.Ok).click()
    yield 500
    check("the usual garden comes back at one click", usual == {"spots": {}, "pots": {}}
          and config()["spots"] == {}, usual)
    quiet("GardenWindow", "SettingsDialog")


def lost():
    """Eighteen missed days: all withered, and the newest plants are gone."""
    yield from settled()
    line = journal()[-1]
    best = max(r.get("grown", 0) for r in journal())
    check("plants were lost, but not all", 0 < line["grown"] < best - 5, [best, line])
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("the strip shows it", line["grown"] < state["week"] < 16 and state["thirst"] == 10, state)
    shot(mw, "deck")
    yield from page_checks()
    quiet()


def play_through(win, name: str):
    """Watch the open garden window play what it owes, to the end."""
    first = (yield from debug(win.web))["items"][0]
    check("the window plays what is new", first["playing"], first)
    refreshes = len(REFRESHES)
    yield 1500
    mid = (yield from debug(win.web))["items"][0]
    check("it is still playing in the middle", mid["playing"], mid["play"])
    shot(win, f"{name}-middle")
    started = time.time()
    while time.time() < started + 30:
        now = (yield from debug(win.web))["items"][0]
        if not now["playing"]:
            break
        yield 200
    check("the sequence ends", not now["playing"], f"after about {time.time() - started + 1.5:.0f} s")
    yield 300
    shot(win, f"{name}-after")
    told = json.loads(said("seen")[-1].split(":", 2)[2])
    today = journal()[-1]
    check("the window told the garden what it showed",
          told["watered"] == today["c"] and told["week"] == today["week"]
          and shown_before() == {"watered": today["c"], "week": today["week"]},
          [said("seen"), shown_before()])
    check("telling it starts no refresh", len(REFRESHES) == refreshes, len(REFRESHES) - refreshes)
    return first["play"]


def no_replay(win):
    yield 600
    it = (yield from debug(win.web))["items"][0]
    today = journal()[-1]
    check("opened again, it shows the plain picture and replays nothing",
          not it["playing"] and it["play"] is None and it["shown"] == today["c"]
          and it["week"] == today["week"], it)


def window_grow():
    yield from settled()
    menu("Garden").trigger()
    yield from until(lambda: addon().window is not None and said("seen"))
    win = addon().window
    play = yield from play_through(win, "grow")
    check("it grew first and then watered", play["grow"] and play["event"]
          and play["event"]["to"] == 1, play)
    d = yield from debug(win.web)
    check("the light in the window is gold", d["items"][0]["light"] == 2, d["items"][0]["light"])
    yield from page_checks(win.web, "the garden window")
    win.close()
    yield 500
    menu("Garden").trigger()
    yield from until(lambda: addon().window is not None)
    yield 500
    yield from no_replay(addon().window)
    addon().window.close()
    yield 400
    quiet("GardenWindow")


def window():
    d = yield from settled()
    spot = (yield (mw.web, LAYOUT))["strip"]
    asked = time.time()
    yield from click(mw.web, spot["left"] + 200, spot["top"] + 90)
    ok = yield from until(lambda: addon().window is not None and said("seen"))
    check("a click on the strip opens the garden, which reports what it showed", ok, MESSAGES)
    win = addon().window
    page = yield from page_checks(win.web, "the garden window")
    number("from the click to the garden's first picture (ms)",
           round(page["put"] - asked * 1000))
    g = yield from debug(win.web)
    room = mw.screen().availableGeometry()
    number("garden window", f"{win.width()} x {win.height()} on {room.width()} x {room.height()}")
    check("it opens at a whole-number scale, filling the window",
          win.web.width() == 320 * g["items"][0]["scale"]
          and win.web.height() == 180 * g["items"][0]["scale"], g["items"][0]["scale"])
    check("it is a window of its own that blocks nothing",
          win.windowTitle() == "Garden" and not win.isModal())
    shot(mw, "deck-behind")
    play = yield from play_through(win, "settle")
    check("the new water is what plays", play["event"] and play["event"]["from"] == 0
          and play["event"]["to"] == journal()[-1]["c"], play)
    shot(win, "garden")

    menu("Garden").trigger()
    yield 600
    check("opening it again raises the same window",
          addon().window is win and WINDOWS_OPEN() == 1, WINDOWS_OPEN())
    win.resize(1000, 640)
    yield 500
    shot(win, "resized")
    main = yield from debug()
    check("the strip still has one loop", main["loops"] == 1, main["loops"])

    key = QKeyEvent(QEvent.Type.KeyPress, Qt.Key.Key_Escape, Qt.KeyboardModifier.NoModifier)
    QApplication.sendEvent(win.web.focusProxy(), key)
    ok = yield from until(lambda: addon().window is None, 3)
    check("Escape closes it", ok)
    if not ok:
        win.close()
        yield 400
    yield 500
    check("nothing of it is left open", WINDOWS_OPEN() == 0, WINDOWS_OPEN())
    seen = len(said("seen"))
    menu("Garden").trigger()
    yield from until(lambda: len(said("seen")) > seen)
    again = addon().window
    check("it opens again, as large as it was left",
          again is not None and again is not win and (again.width(), again.height()) == (1000, 640),
          f"{again.width()} x {again.height()}")
    yield from page_checks(again.web, "the garden opened again")
    yield from no_replay(again)
    again.close()  # the title bar's button
    yield 500
    check("the close button works too", addon().window is None and WINDOWS_OPEN() == 0)
    end = yield from debug()
    check("the strip carried on throughout",
          end["loops"] == 1 and end["items"][0]["drawn"] > d["items"][0]["drawn"])
    quiet("GardenWindow")


def WINDOWS_OPEN() -> int:
    return sum(type(w).__name__ == "GardenWindow" and w.isVisible()
               for w in QApplication.topLevelWidgets())


def question():
    return next((w for w in QApplication.topLevelWidgets()
                 if isinstance(w, QMessageBox) and w.isVisible()), None)


def reply(answer: str):
    """Answer the question that was asked; returns its text."""
    yield from until(question, 3)
    box = question()
    if box is None:
        return "no question"
    text = box.text()  # the box goes with its answer
    next(b for b in box.buttons() if b.text().replace("&", "") == answer).click()
    yield 400
    return text


def archives() -> list:
    return sorted(garden_folder().glob("archive-*"))


def day(days: int) -> date:
    """So many days from today's Anki day."""
    return date.fromisoformat(garden_file()["day"]) + timedelta(days=days)


def past_start():
    """A first garden whose start date is 60 days back, and not one review. ``year``
    is the same in a season of a year: the sixteen steps are then longer."""
    span = {"past-start": 111, "year": 364}[NAME]
    check("there was no garden before", not REPORT["had_garden"])
    check("and no study", mw.col.db.scalar("select count() from revlog") == 0)
    d = yield from settled()
    strip_checks(d, (yield (mw.web, LAYOUT)))
    garden, lines, week = garden_file(), journal(), 16 * 60 / span
    check("the dates are those of the settings",
          (garden["term_start"], garden["term_end"]) == (str(day(-60)), str(day(span - 60))), garden)
    check("the garden itself began today", garden["epoch"] == str(day(0)) and len(lines) == 1)
    check("today is in the right week", abs(lines[-1]["week"] - week) < 1e-9, lines[-1])
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("the strip shows it", state["week"] == lines[-1]["week"] and not state["rain"], state)
    check("nothing is watered yet", state["watered"] == 0 == lines[-1]["G"], state)
    shot(mw, "deck")
    seen = len(REFRESHES)
    yield from study(8)
    mw.moveToState("deckBrowser")
    yield from refreshed(seen)
    yield BEAT_MS + 500
    line = journal()[-1]
    check("study waters it and leaves the week alone",
          line["c"] > 0 and line["week"] == lines[-1]["week"], line)
    menu("Garden").trigger()
    ok = yield from until(lambda: said("seen"))
    check("the window opens on it", ok)
    shot(addon().window, "window")
    addon().window.close()
    yield 300
    yield from page_checks()
    quiet("GardenWindow")


def term_end():
    """Another end date moves the week of the garden there is, either way."""
    yield from settled()
    before, line = garden_file(), journal()[-1]
    first = date.fromisoformat(before["term_start"])
    days = (date.fromisoformat(before["term_end"]) - first).days
    gone = (day(0) - first).days

    def ends(after: int):
        seen = len(REFRESHES)
        config(end=str(first + timedelta(days=after)))
        yield from refreshed(seen)
        state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
        return garden_file(), state

    for name, after in (("later", 2 * days), ("sooner", days // 2)):
        garden, state = yield from ends(after)
        check(f"a {name} end sets the week at once",
              abs(state["week"] - 16 * gone / after) < 1e-9
              and garden["term_end"] == str(first + timedelta(days=after)), state)
        shot(mw, name)
    last = garden["term_end"]
    garden, state = yield from ends(10)
    check("an end too soon after the start is not used",
          garden["term_end"] not in (last, str(first + timedelta(days=10)))
          and garden["term_end"] > str(first + timedelta(days=13)), garden)
    now = journal()[-1]
    check("the care of the day is as it was", {**now, "week": 0, "term": 0}
          == {**line, "week": 0, "term": 0}, now)
    check("it is the same garden all along",
          garden["epoch"] == before["epoch"] and not archives())
    yield from page_checks()
    quiet()


def settings():
    """The dialog, from the Tools menu and from Anki's list of add-ons."""
    from aqt import dialogs

    yield from settled()
    before, lines, manager = garden_file(), len(journal()), mw.addonManager

    def terms(garden: dict) -> tuple:
        return garden["term_start"], garden["term_end"]

    def ok(dialog):
        dialog.findChild(QDialogButtonBox).button(QDialogButtonBox.StandardButton.Ok).click()
        yield 400

    def button(dialog, label: str):
        return next(b for b in dialog.findChildren(QPushButton) if b.text().startswith(label))

    def opened():
        yield from until(lambda: addon().settings_dialog is not None, 3)
        yield 600
        return addon().settings_dialog

    menu("Garden settings").trigger()
    dialog = yield from opened()
    check("the Tools menu opens the settings", dialog is not None and dialog.isVisible())
    check("they show the garden's own dates",
          (str(dialog.form.start), str(dialog.end.date().toPyDate()))
          == terms(before), dialog.status.text())
    text = dialog.status.text()
    check("and where it is", text == "6 of 16 steps grown", text)
    check("the end is at least 14 days after the start",
          dialog.end.minimumDate().toPyDate() == dialog.form.start + timedelta(days=14))
    check("a length that is none of the three shows its date", dialog.other.isChecked()
          and dialog.end.isVisible())
    dialog.spans["16 weeks"].click()
    check("and one of the three does not", not dialog.other.isChecked()
          and not dialog.end.isVisible())
    check("the picture has the garden in it", dialog.web is not None)
    picture = yield (dialog.web, "JSON.stringify(GARDEN_STATE)")
    check("a full house in the early morning, whatever the dates and the hour",
          picture["week"] == 16 and picture["hour"] == 6, picture)
    shot(dialog, "dialog")
    from aqt.theme import Theme

    mw.set_theme(Theme.LIGHT)
    yield 700
    shot(dialog, "dialog-light-theme")
    mw.set_theme(Theme.DARK)
    yield 500
    dialog.form.pick_start(day(-3))
    dialog._show()
    dialog.hold.setChecked(False)
    dialog.hour.setValue(46)
    yield 300
    picture = yield (dialog.web, "JSON.stringify(GARDEN_STATE)")
    check("the slider holds the hour and shows its light, and the dates leave the picture",
          picture["hour"] == 23 and picture["week"] == 16 and dialog.hold.isChecked(), picture)
    dialog.reject()
    yield 300
    check("Cancel changes nothing", manager.getConfig(ADDON)["start"] is None
          and terms(garden_file()) == terms(before) and addon().settings_dialog is None)

    addons = dialogs.open("AddonsDialog", manager)
    yield 500
    names = [a.dir_name for a in addons.addons]
    addons.form.addonList.setCurrentRow(names.index(ADDON))
    addons.form.config.click()
    dialog = yield from opened()
    check("so does Config in the list of add-ons", dialog is not None and dialog.isVisible()
          and "ConfigEditor" not in WINDOWS)
    seen = len(REFRESHES)
    wanted = day(80)
    dialog.other.click()
    check("Pick a date shows it", dialog.end.isVisible())
    shot(dialog, "dialog-date")
    # Typed, and OK pressed with the cursor still in the field.
    dialog.end.lineEdit().setText(f"{wanted.day} {wanted:%b %Y}")
    dialog.hour.setValue(40)  # half hours
    yield from ok(dialog)
    yield from refreshed(seen)
    conf = manager.getConfig(ADDON)
    check("OK saves what was typed", garden_file()["chosen_end"] == str(wanted)
          and garden_file()["chosen_start"] is None and conf["hour"] == 20, conf)
    check("the dates stay out of the settings that all profiles share",
          conf["start"] is None and conf["end"] is None, conf)
    check("the garden has the new end date", garden_file()["term_end"] == str(wanted))
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("the page has the new hour without a restart", state["hour"] == 20, state)
    addons.close()
    yield 400

    for days, status in ((-20, "3 of 16 steps grown"), (8, "Starts in 8 days")):
        menu("Garden settings").trigger()
        dialog = yield from opened()
        dialog.form.pick_start(day(days))
        dialog._show()
        check(f"a start {days} days from today is shown for what it is",
              dialog.status.text().startswith(status), dialog.status.text())
        if days > 0:
            shot(dialog, "dialog-future")
        seen = len(REFRESHES)
        yield from ok(dialog)
        yield from refreshed(seen)
        state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
        check("and sets the week", abs(state["week"] - max(0, -days) * 16 / (80 - days)) < 1e-9
              and terms(garden_file()) == (str(day(days)), str(wanted)), state)
    check("all without a question and in the same garden",
          not {"MessageBox", "QMessageBox"} & set(WINDOWS) and not archives()
          and garden_file()["epoch"] == before["epoch"] and len(journal()) == lines)

    menu("Garden settings").trigger()
    dialog = yield from opened()
    dialog.form.pick_start(day(-181))
    dialog._show()
    button(dialog, "1 year").click()
    first, last = dialog.form.term
    check("a year at one click", 364 <= (last - first).days <= 365
          and dialog.spans["1 year"].isChecked() and dialog.end.date().toPyDate() == last,
          dialog.status.text())
    shot(dialog, "dialog-year")
    seen = len(REFRESHES)
    yield from ok(dialog)
    yield from refreshed(seen)
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("half way through it is step 8", abs(state["week"] - 8) < 0.1
          and terms(garden_file()) == (str(first), str(last)), state["week"])

    menu("Garden settings").trigger()
    dialog = yield from opened()
    seen = len(REFRESHES)
    button(dialog, "Reset progress").click()
    yield from until(question, 3)
    if question():
        shot(question(), "question")
        check("No is the default", question().defaultButton().text().replace("&", "") == "No")
    text = yield from reply("Yes")
    check("the button resets the garden", "archived, not deleted" in text, text)
    yield from refreshed(seen)
    garden = garden_file()
    check("the settings follow it", str(day(0)) == garden["term_start"] == garden["epoch"]
          and dialog.form.start == day(0) and len(archives()) == 1, garden)
    check("the last garden can be brought back now", dialog.back.isVisible())
    shot(dialog, "dialog-after-reset")
    seen = len(REFRESHES)
    dialog.back.click()
    text = yield from reply("Yes")
    check("it asks first", "archived, not deleted" in text, text)
    yield from refreshed(seen)
    check("the last garden is back with its dates", terms(garden_file()) == (str(first), str(last))
          and garden_file()["epoch"] == before["epoch"] and len(journal()) == lines
          and dialog.form.term == (first, last) and len(archives()) == 1, garden_file())
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("and on the strip", abs(state["week"] - 8) < 0.1, state["week"])
    number("the dates after it", f"{dialog.form.start} to {dialog.end.text()}, "
           f"{dialog.status.text()}")
    yield from ok(dialog)
    yield 500
    yield from rebuild()
    shot(mw, "deck")
    yield from page_checks()
    quiet("SettingsDialog", "AddonsDialog", "MessageBox", "QMessageBox")


def new_garden():
    d = yield from settled()
    old, lines = garden_file(), len(journal())

    for answer in ("No", "Yes"):
        seen = len(REFRESHES)
        addon().ask_new_garden()
        yield from until(question, 3)
        box = question()
        check(f"it asks first ({answer})", box is not None and box.text()
              == "Reset your progress and start again from today? "
              "The garden you have now is archived, not deleted.",
              box.text() if box else "no question")
        if answer == "No":
            shot(box, "question")
            check("No is the default", box.defaultButton().text().replace("&", "") == "No",
                  box.defaultButton().text())
        next(b for b in box.buttons() if b.text().replace("&", "") == answer).click()
        yield 400
        if answer == "No":
            check("No changes nothing", garden_file()["epoch"] == old["epoch"]
                  and len(journal()) == lines)
    yield from refreshed(seen)
    yield BEAT_MS + 500
    kept = archives()
    check("the old garden is kept whole", len(kept) == 1 and json.loads(
          (kept[0] / "state.json").read_text(encoding="utf-8"))["epoch"] == old["epoch"]
          and len((kept[0] / "journal.jsonl").read_text(encoding="utf-8").splitlines()) == lines,
          [a.name for a in kept])
    line = journal()[-1]
    check("the new one starts today", garden_file()["epoch"] == garden_file()["day"]
          and len(journal()) == 1 and line["week"] < 1, line)
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("the strip shows it", state["week"] < 1, state)
    check("the old strip was a grown one", d["items"][0]["drawn"] > 0)
    shot(mw, "deck")
    yield from page_checks()
    quiet("QMessageBox")


def sill():
    """The windowsill between the card and the answer buttons. ``sill-gold``
    finishes the day, at night."""
    yield from settled()
    check("there is none on the deck screen", addon().sill is None)
    messages, high = len(MESSAGES), mw.web.height()
    mw.moveToState("review")
    yield from until(lambda: mw.reviewer.card is not None and addon().sill is not None, 5)
    yield 1500
    web = addon().sill
    order = [mw.mainLayout.itemAt(i).widget() for i in range(mw.mainLayout.count())]
    check("it stands between the card and the buttons",
          order.index(mw.web) + 1 == order.index(web) == order.index(mw.bottomWeb) - 1)
    check("the card keeps most of the window", mw.web.height() > high * 0.6, [high, mw.web.height()])
    state = yield (web, "JSON.stringify(Garden.debug())")
    first = state["items"][0]
    check("it shows today", first["kind"] == "sill" and first["shown"] > 0, first)
    shot(mw, "before")
    focus = QApplication.focusWidget()
    yield from click(mw.web, 20, 20)
    at = web.mapTo(mw, web.rect().center())
    check("a click goes through it", mw.childAt(at) is not web
          and not web.isAncestorOf(mw.childAt(at) or mw), str(mw.childAt(at)))
    seen = len(REFRESHES)
    yield from study(5 if NAME == "sill-gold" else 8)
    check("it is still there", addon().sill is web, mw.state)
    for n in range(40):
        state = yield (web, "JSON.stringify(Garden.debug())")
        if state["items"][0]["event"]:
            break
        yield 250
    yield 1200
    shot(mw, "watering")
    quiet_for = 0
    while quiet_for < 8:  # one pot after another, until all that were earned have theirs
        yield 500
        state = yield (web, "JSON.stringify(Garden.debug())")
        quiet_for = 0 if state["items"][0]["event"] else quiet_for + 1
    check("the answers watered it", state["items"][0]["shown"] > first["shown"],
          [first["shown"], state["items"][0]["shown"]])
    if NAME == "sill-gold":
        check("the last card turns it gold", mw.state == "overview"
              and state["items"][0]["shown"] == 1 and state["items"][0]["light"] == 2, state["items"])
    shot(mw, "after")
    had = state["items"][0]["written"]
    yield 3000
    state = yield (web, "JSON.stringify(Garden.debug())")
    check("then it stands still", state["items"][0]["written"] == had,
          [had, state["items"][0]["written"]])
    check("it said nothing, so the strip still has its moment", len(MESSAGES) == messages,
          MESSAGES[messages:])
    check("no refresh was on the main thread, and none failed",
          not any(r["main"] or r["error"] for r in REFRESHES[seen:]))
    mw.moveToState("deckBrowser")
    yield BEAT_MS + 1500
    check("it goes with the cards", addon().sill is None and mw.mainLayout.count() == len(order) - 1)
    check("and the strip has its moment", said("beat"), said("beat"))
    shot(mw, "deck")
    quiet()


def study_beside():
    """The garden window stays open while cards are answered in Anki's own."""
    yield from settled()
    menu("Garden").trigger()
    yield from until(lambda: said("seen"))
    win = addon().window
    yield 1500
    before = yield (win.web, "JSON.stringify(Garden.debug())")
    shot(win, "before")
    seen = len(REFRESHES)
    started = time.time()
    yield from study(10)
    ran = len(REFRESHES) - seen
    check("still in the review screen", mw.state == "review", mw.state)
    check("the answers have refreshed the garden, but not one by one",
          0 < ran <= 1 + (time.time() - started) / 1.5, ran)
    for _ in range(40):  # what was playing when they came plays to its end first
        state = yield (win.web, "JSON.stringify(Garden.debug())")
        item = state["items"][0]
        if item["shown"] > before["items"][0]["shown"]:
            break
        yield 500
    check("the open window is being watered", item["shown"] > before["items"][0]["shown"],
          [before["items"][0]["shown"], item["shown"]])
    check("no refresh was on the main thread, and none failed",
          not any(r["main"] or r["error"] for r in REFRESHES), REFRESHES[-3:])
    number("refreshes while studying", ran)
    number("their time in ms", [r["ms"] for r in REFRESHES[seen:]])
    yield from until(lambda: False, 6)
    shot(win, "after")
    win.reject()
    yield 300
    mw.moveToState("deckBrowser")
    yield BEAT_MS + 1500
    check("and the strip still has its own moment", said("beat"), said("beat"))
    shot(mw, "deck")
    quiet("GardenWindow")


def reinstall():
    d = yield from settled()
    strip_checks(d, (yield (mw.web, LAYOUT)))
    yield from page_checks()
    record = OUT / "before.json"
    now = {"epoch": garden_file()["epoch"], "journal": journal()}
    if PHASE == "before":
        record.write_text(json.dumps(now), encoding="utf-8")
    else:
        check("the garden is where it was", json.loads(record.read_text(encoding="utf-8")) == now,
              f"epoch {now['epoch']}, {len(now['journal'])} days, week {now['journal'][-1]['week']}")
        check("no beat for what was already shown", not said("beat"), MESSAGES)
    shot(mw, f"deck-{PHASE}")
    quiet()


def motion_off():
    yield from refreshed()
    a = yield from debug()
    strip_checks(a, (yield (mw.web, LAYOUT)))
    yield 3000
    b = yield from debug()
    # One picture a minute keeps the light right; it may fall in these seconds.
    check("no loop, and the picture stands still",
          a["loops"] == b["loops"] == 0 and b["items"][0]["drawn"] - a["items"][0]["drawn"] <= 1,
          f"{b['items'][0]['drawn'] - a['items'][0]['drawn']} drawn in 3 s")
    shot(mw, "deck")
    layout = yield (mw.web, LAYOUT)
    yield from sharp("every screen pixel is the art's pixel", mw.web, "strip-page",
                     layout["strip"], a["dpr"])
    yield from measure_cpu("deck screen, motion off")
    menu("Garden").trigger()
    yield from until(lambda: said("seen"))
    g = yield from debug(addon().window.web)
    check("the garden window stands still too", g["loops"] == 0 and g["items"][0]["drawn"] > 0)
    yield 300
    shot(addon().window, "garden")
    addon().window.close()
    yield 300
    config(animate=True)
    yield 1200
    c = yield from debug()
    check("turning motion on works without a restart", c["loops"] == 1)
    yield from page_checks()
    quiet("GardenWindow")


def crisp(grab: QImage, strip: dict, url: str, dpr: float) -> tuple:
    """Compare the screen with the art, pixel by pixel. ``dpr``: screen pixels
    for one of the page's."""
    import base64

    art = QImage.fromData(base64.b64decode(url.split(",", 1)[1]))
    x, y = strip["left"] * dpr, strip["top"] * dpr
    w, h = round((strip["right"] - strip["left"]) * dpr), round((strip["bottom"] - strip["top"]) * dpr)
    # Chromium lays out in 64ths of a point, which shows only at odd scales.
    near = 0.01 if dpr == int(dpr) else dpr / 64 + 0.01
    if abs(x - round(x)) > near or abs(y - round(y)) > near:
        return False, f"the strip starts between two screen pixels: {x}, {y}"
    rgb = QImage.Format.Format_RGB32
    part = grab.copy(QRect(round(x), round(y), w, h)).convertToFormat(rgb)
    part.setDevicePixelRatio(1)
    want = art.scaled(w, h, Qt.AspectRatioMode.IgnoreAspectRatio,
                      Qt.TransformationMode.FastTransformation)
    want = want.convertToFormat(QImage.Format.Format_ARGB32)
    a, b = (bytes(i.constBits().asarray(i.sizeInBytes())) for i in (part, want))
    # Around the house the art is clear and the page shows.
    drawn = [i for i in range(0, min(len(a), len(b)), 4) if b[i + 3] == 255]
    wrong = [i // 4 for i in drawn if a[i:i + 3] != b[i:i + 3]]
    # At an odd scale the picture's outermost line may share a pixel with the page.
    inside = [i for i in wrong if 0 < i % w < w - 1 and 0 < i // w < h - 1]
    whole = dpr == int(dpr)
    return drawn and not (wrong if whole else inside), (
        f"{len(wrong)} of {len(drawn)} differ, {len(inside)} not on the edge, "
        f"{w / art.width():g} screen pixels per art pixel")


def sharp(what: str, web, name: str, spot: dict, dpr: float):
    """A screenshot shows the art, pixel for pixel.

    What the page writes is on the screen a little later, and a picture that stands
    still is written once. So the art has a second, counted from the first shot,
    and the report says how old it was whenever a shot came too early. If it needs
    longer, or needs to be written again, the check fails and the report says which."""
    canvas = "document.querySelector('canvas[data-garden]')"
    url = None
    seen, began = [], time.time()
    for ms in (0, 30, 60, 110, 200, 400, 1200, 2000):
        yield ms
        # The age first: the shot is never older than it says.
        age = yield (web, "Math.round(performance.timeOrigin+performance.now()-__run.last)")
        took = time.time() - began
        grab = shot(web, name if not seen else f"{name}-{len(seen) + 1}")
        url = url or (yield (web, f"{canvas}.toDataURL()"))
        ok, text = crisp(grab, spot, url, dpr)
        if ok:
            break
        seen.append(f"{text}, {age} ms after it was written")
    check(what, ok and took < 1, [text, *seen] if seen else text)
    if seen and ok:
        number(f"too early for: {what}", [*seen, f"there {age} ms after it was written"])
    if not ok:
        yield (web, f"(function(c){{const x=c.getContext('2d');"
                    f"x.putImageData(x.getImageData(0,0,c.width,c.height),0,0);return 1}})({canvas})")
        yield 400
        ok, text = crisp(shot(web, f"{name}-rewritten"), spot, url, dpr)
        number(f"written again, {what}", "there" if ok else text)


def narrow():
    yield from settled()
    for width in (560, 420):
        mw.resize(width, 700)
        yield 900
        yield from rebuild()
        layout = yield (mw.web, LAYOUT)
        d = yield from debug()
        it = d["items"][0]
        number(f"window asked {width} wide", f"is {mw.width()}, page {layout['width']}, "
               f"strip {it['width']} of 264 art pixels")
        strip_checks(d, layout, whole=layout["width"] >= 528)
        if layout["width"] < 528:
            check("cropped to the page, evenly", it["width"] % 2 == 0
                  and layout["strip"]["left"] >= 0 and layout["strip"]["right"] <= layout["width"],
                  layout["strip"])
        shot(mw, f"{width}")
    yield from page_checks()
    quiet()


def strip_off():
    yield from refreshed()
    layout = yield (mw.web, LAYOUT)
    check("the deck screen has nothing of ours", layout["strip"] is None
          and layout["scripts"] == 0 and layout["rows"] >= 5, layout)
    check("the garden is still kept", journal()[-1]["date"] == garden_file()["day"])
    shot(mw, "deck")
    yield from measure_cpu("deck screen, no strip")
    menu("Garden").trigger()
    ok = yield from until(lambda: addon().window is not None and said("seen"))
    check("the menu still opens the garden", ok)
    yield from page_checks(addon().window.web, "the garden window")
    addon().window.close()
    yield 300
    config(show_strip=True)
    yield 1500
    strip_checks((yield from debug()), (yield (mw.web, LAYOUT)))
    yield from stands_still("once it is back")
    config(show_strip=False)
    yield 1500
    layout = yield (mw.web, LAYOUT)
    check("switching it on and off works without a restart", layout["strip"] is None)
    quiet("GardenWindow")


def errors():
    # The seed cut state.json off in the middle.
    d = yield from settled()
    strip_checks(d, (yield (mw.web, LAYOUT)))
    bad = [p.name for p in garden_folder().glob("*bad*")]
    check("a damaged garden file is set aside, and the garden comes back from its journal",
          len(bad) == 1 and 5.5 < journal()[-1]["week"] < 6.5, f"{bad}, {journal()[-1]}")
    shot(mw, "after-damage")

    service = sys.modules[f"{ADDON}.service"].GardenService
    kept = {n: getattr(service, n) for n in ("cached_state", "refresh", "beat_started")}

    def broken(*_args, **_kwargs):
        raise RuntimeError("broken on purpose")

    for name in kept:
        setattr(service, name, broken)
    mw.deckBrowser.refresh()
    yield 1500
    layout = yield (mw.web, LAYOUT)
    check("with everything failing the deck screen is Anki's own",
          layout["strip"] is None and layout["rows"] >= 5, layout)
    menu("Garden").trigger()
    yield 800
    check("the garden window does not open broken", addon().window is None)
    mw.moveToState("overview")
    yield 600
    mw.moveToState("deckBrowser")
    yield 800
    shot(mw, "all-failing")
    log = garden_folder() / "garden.log"
    text = log.read_text(encoding="utf-8") if log.exists() else ""
    check("the log has the errors", "broken on purpose" in text and "Traceback" in text,
          f"{text.count('broken on purpose')} times")
    check("nothing was shown to the user", not WINDOWS, WINDOWS or "")

    for name, method in kept.items():
        setattr(service, name, method)
    yield from rebuild()
    strip_checks((yield from debug()), (yield (mw.web, LAYOUT)))
    yield from stands_still("once it is back")


def hurry():
    """The deck screen drawn again and again before it has finished loading.
    Without shell.ignore_broken_pipes this ends Anki 26.08.1 in most runs
    (exit code -13); without the garden, in some."""
    yield from settled()
    for i in range(150):
        mw.deckBrowser.refresh()
        if i % 5 == 0:
            bring(not FRONT[0])
        yield 20 + (i * 37) % 130
    for front in (False, True):  # and right after the last drawing, both ways
        for wait in (0, 60, 100, 140):
            bring(not front)
            yield 400
            mw.deckBrowser.refresh()
            yield wait
            bring(front)
            yield 1500
            d = yield from debug()
            check(f"told {front} {wait} ms after a new deck screen, it is so",
                  d["awake"] is front and d["loops"] == front, [d["awake"], d["loops"]])
    strip_checks(d, (yield (mw.web, LAYOUT)))
    check("one loop, not many", d["loops"] == 1, d["loops"])
    check("refreshes did not pile up", len(REFRESHES) <= 160, len(REFRESHES))
    number("states sent again because the page did not answer", len(AGAIN))

    # A state sent while the page has no garden, as in a page that is going.
    yield (mw.web, """(window.__got=0,window.__garden=window.Garden,window.Garden=undefined,1)""")
    sent = len(AGAIN)
    addon().show_known()
    yield 450
    yield (mw.web, """(window.Garden=Object.assign({},__garden,{setState:function(s){__got++;return __garden.setState(s)}}),1)""")
    yield 900
    got = yield (mw.web, "__got")
    check("a state the page missed is sent again, once it can take it",
          got == 1 and len(AGAIN) > sent, f"arrived {got}, sent again {len(AGAIN) - sent}")
    yield from page_checks()
    quiet()


def profile_switch():
    yield from settled()
    first, week = garden_folder(), journal()[-1]["week"]
    before = (first / "journal.jsonl").read_text(encoding="utf-8")
    shot(mw, "first")
    menu("Garden").trigger()
    yield from until(lambda: said("seen"))
    addon().session.service.choose(day(-20), day(200))  # for this profile only
    kept, seen = (first / "state.json").read_text(encoding="utf-8"), len(REFRESHES)
    gone = []
    mw.unloadProfile(lambda: gone.append(1))
    yield from until(lambda: gone)
    check("closing the profile closes the garden window",
          addon().window is None and WINDOWS_OPEN() == 0)
    yield 300
    mw.pm.load("Second")
    mw.loadProfile()
    yield from refreshed(seen)
    yield BEAT_MS + 500
    d = yield from debug()
    strip_checks(d, (yield (mw.web, LAYOUT)))
    second = journal()[-1]["week"]
    state = yield (mw.web, "JSON.stringify(GARDEN_STATE)")
    check("the second profile has its own garden", garden_folder() != first
          and second > week + 3 and abs(state["week"] - second) < 0.01, f"{week}, then {second}")
    check("dates chosen in the first are not the second's",
          garden_file()["term_start"] != json.loads(kept)["chosen_start"]
          and not garden_file()["chose"], garden_file())
    check("the first garden was not touched", (first / "journal.jsonl").read_text(encoding="utf-8") == before
          and (first / "state.json").read_text(encoding="utf-8") == kept)
    shot(mw, "second")
    yield from page_checks()
    quiet("GardenWindow")


def answer_cards(n: int) -> int:
    """Study without leaving the deck screen, as a sync from a phone would.
    Up to n cards; returns how many there were."""
    for i in range(n):
        card = mw.col.sched.getCard()
        if card is None:
            return i
        mw.col.sched.answerCard(card, 3)
    return n


def awake_as(web, flag: bool):
    """Wait until a page has heard that it is awake, or asleep."""
    for _ in range(50):
        d = yield from debug(web)
        if d.get("awake") is flag:
            break
        yield 60
    return d


def background():
    """Anki is not the program in front: the garden stands still, and keeps
    what is new until somebody is there to see it."""
    d = yield from settled()
    old = d["items"][0]["shown"]
    check("awake, it has its one loop", d["awake"] and d["loops"] == 1, d["loops"])
    awake = yield from measure_cpu("deck screen, Anki in front")

    sent, send = [], addon()._send

    def count(name, what, js, tries):
        sent.append((name, what))
        send(name, what, js, tries)

    addon()._send = count
    for front in (False, True, False, True, False):
        bring(front)
    d = yield from awake_as(mw.web, False)
    check("a burst of focus changes puts it to sleep with one message",
          d["awake"] is False and sent == [("strip", "awake")], sent)
    addon()._send = send

    a, page = (yield from debug()), (yield (mw.web, PAGE))
    asleep = yield from measure_cpu("deck screen, Anki behind")
    b, later = (yield from debug()), (yield (mw.web, PAGE))
    check("asleep: no loop, and nothing painted in ten seconds",
          a["loops"] == b["loops"] == 0 and b["items"][0]["drawn"] == a["items"][0]["drawn"]
          and later["puts"] == page["puts"], f"{later['puts'] - page['puts']} pictures")
    check("asleep it costs what a garden without motion does", asleep < 2 and asleep < awake,
          f"{asleep:.1f}% of a core, awake {awake:.1f}%")

    seen = len(REFRESHES)
    answer_cards(8)
    addon().refresh()
    check("the garden is still kept in the background", (yield from refreshed(seen)))
    yield 1500
    d = yield from debug()
    it = d["items"][0]
    owed = garden_file()["event"]
    check("new water waits: owed, not shown and not reported", owed and owed["since"] is None
          and it["pending"] and it["shown"] == old and d["loops"] == 0 and not said("beat"),
          [owed, it["shown"], list(MESSAGES)])
    yield from rebuild()
    yield 1000
    d = yield from debug()
    it = d["items"][0]
    check("a deck screen drawn meanwhile starts asleep, with the old level", d["awake"] is False
          and d["loops"] == 0 and it["drawn"] > 0 and it["shown"] == old and not said("beat"),
          [d["awake"], it["shown"], list(MESSAGES)])
    shot(mw, "asleep")

    bring(True)
    ok = yield from until(lambda: said("beat"))
    check("in front again, the beat plays", ok)
    yield 1500
    mid = (yield from debug())["items"][0]
    check("from the old level to the new one", mid["event"] and mid["event"]["from"] == old
          and mid["event"]["to"] == journal()[-1]["c"], mid["event"])
    shot(mw, "beat")
    yield BEAT_MS
    d = yield from debug()
    it = d["items"][0]
    check("then it is the plain picture", it["event"] is None and not it["pending"]
          and it["shown"] == journal()[-1]["c"] and d["loops"] == 1, it)
    bring(False)
    yield from awake_as(mw.web, False)
    bring(True)
    yield from awake_as(mw.web, True)
    yield 700
    check("once only", len(said("beat")) == 1
          and (yield from debug())["items"][0]["event"] is None, said("beat"))

    # The garden window, opened while Anki is behind.
    bring(False)
    menu("Garden").trigger()
    yield from until(lambda: addon().window is not None)
    yield 1200
    win = addon().window
    d = yield from debug(win.web)
    check("the garden window starts asleep too, and says nothing", d["awake"] is False
          and d["loops"] == 0 and d["items"][0]["drawn"] > 0 and not said("seen"), said("seen"))
    bring(True)
    check("and wakes", (yield from until(lambda: said("seen"))))

    # Nothing forced: what Qt says now, read by the garden's own code.
    forced = addon().__dict__.pop("_app_active")
    real = QApplication.applicationState() == Qt.ApplicationState.ApplicationActive
    told = addon()._app_active()
    yield from rebuild()
    d = yield from debug()
    still = QApplication.applicationState() == Qt.ApplicationState.ApplicationActive
    check("unforced, the garden reads Qt's real state and a new deck screen has it",
          told is real and d["awake"] is still, f"Qt says {really()}, awake {d['awake']}")
    addon()._app_active = forced
    bring(True)
    yield from awake_as(mw.web, True)

    # The main window minimised, for real; the garden window stays.
    mw.showMinimized()
    yield from until(lambda: mw.isMinimized(), 4)
    strip = yield from awake_as(mw.web, False)
    window = yield from debug(win.web)
    check("minimising Anki's window stops the strip and not the garden window",
          mw.isMinimized() and strip["awake"] is False and window["awake"] is True,
          [mw.isMinimized(), strip["awake"], window["awake"]])
    mw.showNormal()
    strip = yield from awake_as(mw.web, True)
    check("bringing it back starts it again", strip["awake"] is True)
    yield from page_checks(win.web, "the garden window")
    win.close()
    yield 300
    yield from page_checks()
    quiet("GardenWindow")


def play_gold():
    """What run.sh play offers, played to the end: a day that is not started,
    studied in four sittings until the light is gold, then the garden window."""
    d = yield from settled()
    line, last = journal()[-1], d["items"][0]["shown"]
    check("week 9, and nothing is done today", line["week"] == 9 and line["done"] == 0
          and last == 0 and not said("beat"), line)
    check("the window last showed a week from more than a week ago",
          7 < shown_before()["week"] < 8, shown_before())
    yield from measure_cpu("deck screen, all dry")
    answered, turned, pots, levels = 0, 0, 0, [last]
    for sitting in range(1, 5):
        mw.moveToState("overview")
        yield 400
        n = answer_cards(16 if sitting < 4 else 200)
        answered += n
        beats, seen = len(said("beat")), len(REFRESHES)
        mw.moveToState("deckBrowser")
        yield from refreshed(seen)
        yield from until(lambda: len(said("beat")) > beats, 3)
        now = journal()[-1]["c"]
        earned = yield (mw.web, f"Garden._.earns({line['week']},{last},{now},GH.strip.wet)")
        it = (yield from debug())["items"][0]
        if earned:
            check(f"sitting {sitting}, {n} answers: it earned a pot, and the can comes",
                  it["event"] and it["event"]["from"] == last
                  and it["event"]["to"] == now, [last, now, it["event"]])
        else:
            check(f"sitting {sitting}, {n} answers: no pot, and no can", it["event"] is None,
                  [last, now, it["event"]])
        pots += bool(earned)
        # The strip asks this for its light while it turns to gold.
        yield (mw.web, "window.__lights=[];(function(was){GH.turnToGold=function(){var l="
                       "was.apply(this,arguments);__lights.push(l);return l}})(GH.turnToGold)")
        check("it is not gold while the can is out", it["light"] != 2, it["light"])
        for part in ("middle", "late"):
            yield 1600
            shot(mw, f"sitting-{sitting}-{part}")
        yield BEAT_MS - 2200
        it = (yield from debug())["items"][0]
        lights = yield (mw.web, "JSON.stringify(__lights.filter(function(l,i){return l!==__lights[i-1]}))")
        check("the light turned to gold in steps, and only when all is done",
              (len(lights) > 1 and lights[-1] == 2) if now == 1 else 2 not in lights, lights)
        # The page also says so when a rise was too small for a can.
        check("one beat, then the plain picture", len(said("beat")) == beats + 1
              and it["event"] is None and it["shown"] == now, said("beat")[beats:])
        levels.append(it["shown"])
        turned += it["light"] == 2
        check("gold when all is done, and not before", (it["light"] == 2) == (now == 1),
              f"{now}, light {it['light']}")
        shot(mw, f"sitting-{sitting}-after")
        last = now
    line = journal()[-1]
    check("everything due and every new card was answered", line["c"] == 1 and line["due"] == 40
          and line["done"] == 50 and mw.col.sched.getCard() is None, [answered, line])
    check("most sittings earned a pot, the last one too", pots >= 3 and earned, pots)
    yield from measure_cpu("deck screen, gold")
    check("the water never fell", levels == sorted(levels) and turned == 1, levels)
    yield from page_checks()

    menu("Garden").trigger()
    yield from until(lambda: addon().window is not None and said("seen"))
    win = addon().window
    play = yield from play_through(win, "window")
    check("the window shows the growth since then, then today's water", play["grow"]
          and 7 < play["grow"]["from"] < 8 and play["event"] and play["event"]["from"] == 0
          and play["event"]["to"] == 1, play)
    it = (yield from debug(win.web))["items"][0]
    check("then it is watered and gold", it["shown"] == 1 and it["light"] == 2
          and it["week"] == line["week"], it)
    yield from page_checks(win.web, "the garden window")
    win.close()
    yield 500
    menu("Garden").trigger()
    yield from until(lambda: addon().window is not None)
    yield from no_replay(addon().window)
    addon().window.close()
    yield 300
    quiet("GardenWindow")


def ankiweb():
    """Installed as from AnkiWeb: the folder is a number, not anki_garden."""
    d = yield from settled()
    check("the folder is a number", addon().package == ADDON and ADDON.isdigit(), ADDON)
    strip_checks(d, (yield (mw.web, LAYOUT)))
    menu("Garden").trigger()
    check("the window opens", (yield from until(lambda: said("seen"))))
    yield from page_checks(addon().window.web, "the garden window")
    addon().window.close()
    yield 300
    config(animate=False)
    yield 900
    check("the settings reach it", (yield from debug())["loops"] == 0)
    yield from page_checks()
    quiet("GardenWindow")


ZOOMS = {"scale-125": 1.25, "scale-150": 1.5, "scale-175": 1.75}


def scaled():
    """Screens where a point is not a whole number of pixels, as Windows has at
    125%, 150% and 175%. The art must stay sharp, and nothing may move when it is
    drawn. A Mac has no such screen, so the page is zoomed until one of its
    pixels covers as many real ones; scale-ui is Anki's own interface scale."""
    yield from settled()
    screen = mw.devicePixelRatioF()
    if NAME != "scale-ui":
        mw.web.setZoomFactor(ZOOMS[NAME] / screen)
        yield 300
        yield from rebuild()
        yield 2600  # until the page has been watched as long as the first one
    d, layout = (yield from debug()), (yield (mw.web, LAYOUT))
    ratio, it = d["dpr"], d["items"][0]
    want = ZOOMS.get(NAME, screen)
    check("the page has the scale to try", abs(ratio - want) < 0.001 and ratio != 2, ratio)
    pixels = it["scale"] * ratio
    check("one art pixel is a whole number of screen pixels", abs(pixels - round(pixels)) < 0.001,
          f"{pixels:g} screen pixels, {it['scale']:g} points")
    # The log of the page can start too late to see the size before the script ran.
    # An empty box with the same style has the size the strip was laid out with.
    before = yield (mw.web, """(function () {
      const box = document.createElement('div');
      box.style.cssText = 'position:absolute;visibility:hidden;height:calc(88*var(--garden-px,2px))';
      document.body.appendChild(box);
      const high = box.getBoundingClientRect().height;
      box.remove();
      return high;
    })()""")
    high = layout["strip"]["bottom"] - layout["strip"]["top"]
    check("the deck list was laid out below a strip of the final height",
          abs(before - high) < 0.1, [before, high])
    yield from sharp("every screen pixel is the art's pixel", mw.web, "strip-page",
                     layout["strip"], ratio)
    yield from page_checks()
    if NAME == "scale-ui":
        menu("Garden").trigger()
        yield from until(lambda: said("seen"))
        win = addon().window
        g = (yield from debug(win.web))["items"][0]
        # The page's own scale is a hair off (2.0999999 for 2.1), and so is this one.
        spare = [win.web.width() - 320 * g["scale"], win.web.height() - 180 * g["scale"]]
        check("the garden fills its window", all(-0.01 < left < 1 for left in spare),
              f"{win.web.width()} x {win.web.height()}, {g['scale']:g} points per art pixel")
        yield 300
        spot = yield (win.web, "(function(r){return JSON.stringify({left:r.left,top:r.top,right:r.right,"
                      "bottom:r.bottom})})(document.querySelector('canvas').getBoundingClientRect())")
        yield from sharp("and is as sharp", win.web, "garden", spot, ratio)
        win.close()
        yield 300
    quiet("GardenWindow")


def two_copies():
    """Installed from the file and from AnkiWeb: one garden, and it says so."""
    d = yield from settled()
    strip_checks(d, (yield (mw.web, LAYOUT)))
    count = yield (mw.web, "document.querySelectorAll('canvas[data-garden]').length")
    check("there is one strip", count == 1, count)
    ours = ("Garden",)
    labels = [a.text() for a in mw.form.menuTools.actions() if a.text().startswith(ours)]
    check("the Tools menu has each item once", len(labels) == len(set(labels)) == 3, labels)
    check("the copy that loaded first is running", sys.modules[ADDON].garden is not None
          and sys.modules["anki_garden"].garden is None, ADDON)
    boxes = [w for w in QApplication.topLevelWidgets()
             if isinstance(w, QMessageBox) and w.isVisible()]
    check("it says which copy to remove", len(boxes) == 1
          and "\u201canki_garden\u201d" in boxes[0].text(), [b.text() for b in boxes])
    for box in boxes:
        shot(box, "message")
        box.close()
    yield 300
    yield from rebuild()
    boxes = [w for w in QApplication.topLevelWidgets()
             if isinstance(w, QMessageBox) and w.isVisible()]
    check("and says it once", not boxes)
    yield from page_checks()
    quiet("MessageBox")


def doze():
    """Nobody touches the page for a while: the strip stands still, and moves
    again when the pointer does."""
    yield from settled()
    puts = "window.__run.puts"

    def ticks(d):  # it is awake on these, whether or not the picture changed
        return d["items"][0]["drawn"] + d["items"][0]["skipped"]

    yield (mw.web, "window.GARDEN_DOZE_MS=2000")
    # It waits for a moment with no bee in the air, for a minute at most.
    dozing = False
    for _ in range(140):
        dozing = (yield from debug()).get("dozing")
        if dozing:
            break
        yield 500
    d = yield from debug()
    check("untouched, the strip dozes", dozing and d["loops"] == 0, {
        k: d.get(k) for k in ("dozing", "loops", "awake", "hidden")})
    a = yield (mw.web, puts)
    yield 2500
    b = yield (mw.web, puts)
    still = yield from debug()
    check("and does and paints nothing", a == b and ticks(still) == ticks(d),
          [a, b, ticks(d), ticks(still)])
    yield from measure_cpu("deck screen, dozing")
    yield (mw.web, "window.GARDEN_DOZE_MS=0")
    target, at = mw.web.focusProxy(), QPointF(30, mw.web.height() - 30)
    for dx in (0, 5):
        there = at + QPointF(dx, 0)
        QApplication.sendEvent(target, QMouseEvent(
            QEvent.Type.MouseMove, there, target.mapToGlobal(there),
            Qt.MouseButton.NoButton, Qt.MouseButton.NoButton, Qt.KeyboardModifier.NoModifier))
    yield 2500
    d = yield from debug()
    check("the pointer moves, and so does the garden", not d["dozing"] and d["loops"] == 1
          and ticks(d) > ticks(still) + 15, [ticks(still), ticks(d)])
    yield from page_checks()
    quiet()


def read_only():
    """The garden's folder cannot be written: the garden goes on and says so."""
    yield from settled()
    before = journal()[-1]["done"]
    level = (yield from debug())["items"][0]["shown"]
    tips = lambda: [w for w in QApplication.topLevelWidgets()
                    if type(w).__name__ == "CustomLabel" and w.isVisible()]
    files = [garden_folder(), *garden_folder().iterdir()]
    modes = [f.stat().st_mode for f in files]
    for f in reversed(files):
        f.chmod(0o555 if f.is_dir() else 0o444)
    try:
        for again in (False, True):
            answer_cards(12)
            yield from rebuild()
            yield 400
            if not again:
                said_so = [w.text() for w in tips()]
                check("it says that it cannot save, and where", len(said_so) == 1
                      and "cannot save" in said_so[0] and str(garden_folder()) in said_so[0], said_so)
                for tip in tips():
                    shot(tip, "message")
                    tip.hide()
            else:
                check("it says it once", not tips())
        yield BEAT_MS
        it = (yield from debug())["items"][0]
        check("the strip shows the new work all the same", it["shown"] > level, [level, it["shown"]])
        check("nothing was written", journal()[-1]["done"] == before)
    finally:
        for f, mode in zip(files, modes):
            f.chmod(mode)
    yield from rebuild()
    yield 300
    check("once it can, it saves everything", journal()[-1]["done"] > before
          and addon().session.service.file_error is None, [before, journal()[-1]["done"]])
    yield from page_checks()
    quiet("CustomLabel")


SCENARIOS = {
    "read-only": read_only,
    "two-copies": two_copies, "doze": doze,
    "play-gold": play_gold, "ankiweb": ankiweb, "scale-125": scaled, "scale-150": scaled,
    "scale-175": scaled,
    "scale-ui": scaled,
    "background": background,
    "day-one": day_one, "partial": partial, "review-return": review_return,
    "caught-up": caught_up, "wilt": wilt, "bare": bare, "shop": shop, "bloom": bloom, "lost": lost, "night": night, "evening": evening,
    "overcast": overcast, "rain": rain,
    "window": window, "window-grow": window_grow, "new-garden": new_garden,
    "sill": sill, "sill-gold": sill, "study-beside": study_beside, "reinstall": reinstall,
    "past-start": past_start, "year": past_start, "term-end": term_end, "settings": settings,
    "motion-off": motion_off, "narrow": narrow, "strip-off": strip_off,
    "errors": errors, "hurry": hurry, "profile-switch": profile_switch,
}


# -- start -------------------------------------------------------------------


def on_content(content, context) -> None:
    ours = type(context).__name__ == "GardenWindow"
    if isinstance(context, DeckBrowser) or ours:
        content.head = PROBE + content.head
        if not ours:
            RENDERS.append(time.time())


def on_message(handled, message, context):
    if message.startswith("garden:"):
        MESSAGES.append(message)
    return handled


def watch_windows() -> None:
    for w in QApplication.topLevelWidgets():
        if w is not mw and w.isVisible():
            text = w.text() if hasattr(w, "text") else w.windowTitle()
            WINDOWS.setdefault(type(w).__name__, str(text)[:200])


def watch_refreshes() -> None:
    service = sys.modules[f"{ADDON}.service"].GardenService
    real = service.refresh

    def refresh(self, *args, **kwargs):
        note = {"main": threading.current_thread() is threading.main_thread(), "error": None}
        started = time.time()
        try:
            return real(self, *args, **kwargs)
        except Exception as exc:
            note["error"] = repr(exc)
            raise
        finally:
            note["ms"] = round((time.time() - started) * 1000, 1)
            REFRESHES.append(note)

    service.refresh = refresh


def begin(*_args) -> None:
    gui_hooks.deck_browser_did_render.remove(begin)
    REPORT["screen_locked"] = screen_locked()
    STATES.append([round(time.time() - STARTED, 1), f"{really()} when the first deck screen was drawn"])
    if REPORT["screen_locked"]:
        no_app_nap()
    QTimer.singleShot(LIMIT_MS, too_long)
    timer = QTimer(mw)
    timer.timeout.connect(watch_windows)
    timer.start(200)
    Runner(SCENARIOS[NAME]()).go()


if OURS:
    # No update checks. Newer versions have a preference for this, 23.10 has
    # none; add-ons load before the profile opens, which is when Anki checks.
    mw.maybe_check_for_addon_updates = lambda *_args, **_kwargs: None
    mw.setup_auto_update = lambda *_args, **_kwargs: None

if OURS and NAME != "play":
    REPORT["had_garden"] = (Path(BASE) / "Garden" / "garden").exists()
    watch_refreshes()
    addon()._app_active = lambda: FRONT[0]
    mw.app.applicationStateChanged.connect(on_state)
    garden, send_again = addon(), addon()._send_again
    garden._send_again = lambda *args: (AGAIN.append(args[0]), send_again(*args))
    gui_hooks.webview_will_set_content.append(on_content)
    gui_hooks.webview_did_receive_js_message.append(on_message)
    gui_hooks.deck_browser_did_render.append(begin)
