"""Build the add-on, put it in a throwaway Anki base, drive one scenario in the
real Anki, collect screenshots and a JSON report. Usage and rules: README.md.

The scenarios' data is here; what each one does inside Anki is in
garden_run_driver/__init__.py under the same name.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
sys.path.insert(0, str(REPO / "tools"))
import build_addon  # noqa: E402

# GARDEN_RUN_PYTHON: a Python that has the aqt package, to try another version.
PYTHON = os.environ.get("GARDEN_RUN_PYTHON")
ANKI = (
    [PYTHON, "-c", "import aqt; aqt.run()"]
    if PYTHON
    else ["/Applications/Anki.app/Contents/MacOS/Anki"]
)
ROOT = Path(os.environ.get("GARDEN_RUN_ROOT", "/private/tmp/anki-garden-run"))
MARKER = "garden-run-throwaway"  # only a folder holding this file is ever deleted
LIMIT_S = 110
AT_ONCE = 4  # with `all` or several names: so many Ankis side by side
# These measure how busy the processor is or how fast things come, which others beside them would change.
ALONE = {"partial", "rain", "motion-off", "strip-off", "hurry", "background", "play-gold", "doze"}
BESIDE = "GARDEN_RUN_BESIDE"  # set for the runs that `side_by_side` starts: the folder that all of them are in
PACKAGE = "anki_garden"  # the folder a file installs to; from AnkiWeb it is a number

# An established garden, about week 6, half of today done and already shown.
GROWN = {"full_days": 30, "left": 34, "done": 34, "new": 25, "settled": True}

DAY_ONE = {"full_days": 0, "left": 48, "new": 25}


# A start date in the settings that is today.
TODAY = {"start": 0}


def term(start: int | None = None, end: int | None = None) -> dict:
    """The dates in the settings, given in days from today's Anki day."""
    today = (datetime.now() - timedelta(hours=4)).date()
    return {key: (today + timedelta(days=days)).isoformat()
            for key, days in (("start", start), ("end", end)) if days is not None}


def play_seed(weeks: float, day_one: bool) -> dict:
    """The collection for trying the garden by hand: today is not started. Five days of study go with each garden week."""
    if day_one:
        return DAY_ONE
    days = max(1, round(weeks * 5))
    return {"full_days": days, "left": 40, "new": 10, "away": min(7, days - 1), "weeks": weeks}


def medical_seed(weeks: float) -> dict:
    """The same garden over the decks of a medical student (med.py): behind in some, and no day that is all done."""
    return {**play_seed(weeks, False), "left": 190, "medical": True}


SCENARIOS = {
    "background": {
        "seed": {"full_days": 30, "left": 24, "done": 12, "settled": True}
    },
    "day-one": {"seed": DAY_ONE, "term": TODAY},
    "partial": {"seed": GROWN},
    "review-return": {
        "seed": {"full_days": 30, "left": 24, "done": 12, "settled": True}
    },
    "caught-up": {"seed": {"full_days": 30, "left": 6, "done": 30, "settled": True}},
    "night": {"seed": GROWN, "config": {"hour": 23}},
    "evening": {"seed": GROWN, "config": {"hour": 20}},
    "overcast": {"seed": {"full_days": 30, "left": 40, "idle_days": 1, "new": 10}},
    "rain": {"seed": {"full_days": 30, "left": 70, "idle_days": 4, "new": 25}},
    "wilt": {"seed": {"full_days": 60, "left": 30, "idle_days": 9}, "config": {"season": "winter", "hour": 12}},
    "bare": {"seed": {**DAY_ONE, "before": 0}, "term": TODAY, "config": {"earn": True}},
    "shop": {"seed": GROWN},
    "session": {"seed": GROWN, "config": {"grow": "session", "house_in_bloom": False}},
    "bloom": {"seed": {"full_days": 60, "left": 30, "idle_days": 18}, "config": {"earn": True, "bloom": True, "grow": "weeks", "season": "autumn"}},
    "lost": {"seed": {"full_days": 60, "left": 30, "idle_days": 18}, "config": {"earn": True}},
    "new-garden": {"seed": GROWN},
    "sill": {"seed": {"full_days": 60, "left": 24, "done": 12, "settled": True}},
    "sill-gold": {"seed": {"full_days": 75, "left": 5, "done": 30, "settled": True}, "config": {"hour": 23}},
    "past-start": {"seed": {**DAY_ONE, "before": 0}, "term": {"start": -60, "end": 51}},
    "year": {"seed": {**DAY_ONE, "before": 0}, "term": {"start": -60, "end": 304}},
    "term-end": {"seed": GROWN},
    "settings": {"seed": GROWN},
    "reinstall": {"seed": GROWN, "phases": ["before", "after"]},
    "motion-off": {"seed": GROWN, "config": {"animate": False}},
    "narrow": {"seed": GROWN},
    "strip-off": {"seed": GROWN, "config": {"show_strip": False}},
    "errors": {"seed": {**GROWN, "corrupt": True}},
    "hurry": {"seed": GROWN},
    "play-gold": {"seed": play_seed(9, False)},
    "ankiweb": {"seed": GROWN, "package": "1234567890"},
    "scale-125": {"seed": GROWN, "config": {"animate": False}},
    "scale-150": {"seed": GROWN, "config": {"animate": False}},
    "scale-175": {"seed": GROWN, "config": {"animate": False}},
    "two-copies": {"seed": GROWN, "package": "1234567890", "also": PACKAGE},
    "doze": {"seed": GROWN},
    "read-only": {"seed": GROWN},
    "scale-ui": {"seed": GROWN, "config": {"animate": False}, "ui_scale": 1.4},
    "medical": {"seed": medical_seed(9), "config": {"grow": "session", "house_in_bloom": False}},
    "profile-switch": {"seed": GROWN, "second": {"full_days": 60, "left": 20}},
}


def is_anki(program: str, command: str) -> bool:
    """The app, an ``anki`` script, or a Python told to run aqt, as Anki's
    installer and this runner do. ``command`` is the program with its arguments."""
    if re.search(r"/Anki\.app/Contents/MacOS/[^/]+$|(^|/)anki$", program):
        return True
    return bool(re.search(r"(^|/)python[^/]*$", program, re.I) and re.search(
        r"\s-c\s+import aqt\b|\s-m\s+aqt\b|/bin/anki(\s|$)", command))

VISIBLE = bool(os.environ.get("GARDEN_RUN_VISIBLE"))  # with real windows, which come to the front


def other_anki() -> str:
    def ps(what: str) -> dict:
        out = subprocess.run(["ps", "-axo", f"pid=,{what}="],
                             capture_output=True, encoding="utf-8", check=True).stdout
        return dict(line.split(None, 1) for line in out.splitlines() if len(line.split()) > 1)

    programs, commands = ps("comm"), ps("args")
    return "\n".join(f"{pid} {commands.get(pid, program)[:400]}"
                     for pid, program in programs.items()
                     if is_anki(program.strip(), commands.get(pid, "")))


def refuse_if_running(beside_play: bool = False) -> None:
    """``beside_play``: an Anki that ``play`` opened may stay open. It has a folder
    and an instance key of its own, and somebody may be trying things in it. So may those
    that were started together with this one."""
    fine = [r" -b /private/tmp/\S+/play/base "] if beside_play else []
    if os.environ.get(BESIDE):
        fine.append(rf" -b {re.escape(os.environ[BESIDE])}/[a-z0-9-]+/base ")
    running = "\n".join(line for line in other_anki().splitlines()
                        if not any(re.search(f, line) for f in fine))
    if running:
        sys.exit(f"An Anki is already running, so none was started:\n{running}")


def fresh(folder: Path) -> Path:
    """An empty folder of ours under /private/tmp."""
    folder = folder.resolve()
    if not str(folder).startswith("/private/tmp/"):
        sys.exit(f"refusing: {folder} is not under /private/tmp")
    if folder.exists():
        if not (folder / MARKER).exists():
            sys.exit(f"refusing to replace {folder}: this runner did not make it")
        for inside, _, _ in os.walk(folder):  # `read-only` may have been cut short
            os.chmod(inside, 0o755)
        shutil.rmtree(folder)
    folder.mkdir(parents=True)
    (folder / MARKER).touch()
    return folder


def seed(what: str, quiet: bool = False, **args: object) -> None:
    subprocess.run(
        # It needs Anki's packages: those of the Python given, or of the app.
        [PYTHON or sys.executable, "-B", str(HERE / "seed.py"), what, json.dumps(args)],
        check=True, stdout=subprocess.DEVNULL if quiet else None,
    )


def alone(env: dict) -> None:
    """Keep the Anki we start apart from any other, and off the network."""
    env["ANKI_SINGLE_INSTANCE_KEY"] = f"garden-run-{os.getpid()}"
    # Nothing here should use the network. Should Anki try, it finds a dead end.
    for key in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"):
        env[key] = env[key.lower()] = "http://127.0.0.1:9"
    env["NO_PROXY"] = env["no_proxy"] = "127.0.0.1,localhost"


def launch(base: Path, out: Path, name: str, phase: str, package: str) -> dict:
    """One Anki, from start to exit. Only its own process is ever stopped."""
    if not str(base.resolve()).startswith("/private/tmp/"):
        sys.exit(f"refusing base {base}")
    refuse_if_running(beside_play=True)
    tag = f"-{phase}" if phase else ""
    report = out / f"report{tag}.json"
    env = {
        **os.environ,
        "GARDEN_RUN_PACKAGE": package,
        "GARDEN_RUN_BASE": str(base),
        "GARDEN_RUN_SCENARIO": name,
        "GARDEN_RUN_PHASE": phase,
        "GARDEN_RUN_OUT": str(out),
        "GARDEN_RUN_REPORT": str(report),
        # Somebody may be working on this Mac: a run must not take the keyboard from
        # them or cover their windows. Without a screen of its own Anki draws everything
        # all the same, and pictures of it are taken from inside.
        **({} if VISIBLE else {
            "QT_QPA_PLATFORM": f"offscreen:configfile={HERE / 'screen.json'}",
            "QT_SCREEN_SCALE_FACTORS": "2",  # as sharp as a Mac's own screen
            # Without these the pages are missing from the pictures.
            "QT_QUICK_BACKEND": "software",
            "QTWEBENGINE_CHROMIUM_FLAGS": "--disable-gpu",
        }),
    }
    alone(env)
    started = time.time()
    with open(out / f"anki{tag}.log", "w", encoding="utf-8") as log:
        anki = subprocess.Popen(
            [*ANKI, "-b", str(base), "-p", "Garden", "-l", "en"],
            env=env,
            stdout=log,
            stderr=subprocess.STDOUT,
        )
        timed_out = False
        try:
            anki.wait(LIMIT_S)
        except subprocess.TimeoutExpired:
            timed_out = True
        finally:
            if anki.poll() is None:
                anki.terminate()
                try:
                    anki.wait(8)
                except subprocess.TimeoutExpired:
                    anki.kill()
                    anki.wait()
    data = json.loads(report.read_text(encoding="utf-8")) if report.exists() else {"checks": []}
    checks = data["checks"]
    checks.append(["Anki closed by itself", not timed_out and anki.returncode == 0,
                   f"exit code {anki.returncode} after {time.time() - started:.0f} s"])
    if not data.get("finished"):
        checks.append(["the scenario ran to its end", False, data.get("error", "")])
    report.write_text(json.dumps(data, indent=1), encoding="utf-8")
    return data


def install(base: Path, addon: Path, config: dict, package: str) -> None:
    seed("install", base=str(base), addon=str(addon), config=config, package=package)
    driver = base / "addons21" / "garden_run_driver"
    if not driver.exists():
        shutil.copytree(HERE / "garden_run_driver", driver)


def web_files(base: Path, package: str) -> dict:
    """What art this run really had."""
    web = base / "addons21" / package / "web"
    return {f.name: hashlib.sha256(f.read_bytes()).hexdigest()[:12] for f in sorted(web.glob("*.js"))}


def run(name: str) -> bool:
    spec = SCENARIOS[name]
    package = spec.get("package", PACKAGE)
    place = fresh(ROOT / name)
    base, out = place / "base", place / "out"
    base.mkdir()
    out.mkdir()
    addon = build_addon.build(place / "anki-garden.ankiaddon")
    # A fixed hour keeps the light the same whenever this runs.
    config = {"hour": 14, "season": "spring", "earn": False, "grow": "weeks", **spec.get("config", {}), **term(**spec.get("term", {}))}
    seed("profile", base=str(base), names=["Garden"] + ["Second"] * ("second" in spec),
         ui_scale=spec.get("ui_scale", 1))
    install(base, addon, config, package)
    if "also" in spec:
        install(base, addon, config, spec["also"])
    seed("collection", base=str(base), name="Garden", **spec["seed"])
    if "second" in spec:
        seed("collection", base=str(base), name="Second", **spec["second"])

    checks = []
    for i, phase in enumerate(spec.get("phases", [""])):
        if i:  # reinstall: the add-on's folder goes, and comes back
            shutil.rmtree(base / "addons21" / package)
            install(base, addon, config, package)
        data = launch(base, out, name, phase, package)
        data["web"] = {"files": web_files(base, package)}
        report = out / (f"report-{phase}.json" if phase else "report.json")
        report.write_text(json.dumps(data, indent=1), encoding="utf-8")
        checks += [[f"{phase}: {c[0]}" if phase else c[0], *c[1:]] for c in data["checks"]]
        if data.get("error"):
            print(data["error"])
    ok = all(c[1] for c in checks)
    print(f"\n{'PASS' if ok else 'FAIL'}  {name}   {out}")
    for what, good, detail in checks:
        print(f"  {'ok  ' if good else 'FAIL'}  {what}" + (f"   [{detail}]" if detail != "" else ""))
    for key, value in data.get("numbers", {}).items():
        print(f"        {key}: {value}")
    print(f"        engine: {data.get('engine')}")
    print("        Qt's real application state: " + "; ".join(
        f"{at} s {what}" for at, what in data.get("qt_states", [])))
    print(f"        load of this Mac, at the start and the end: {data.get('load')}")
    print(f"        screen locked: {data.get('screen_locked')}", flush=True)
    return ok


def side_by_side(names: list) -> dict:
    """Each scenario in a runner of its own, so that they share nothing but the Mac. What one has to say comes in one piece."""
    def one(name: str) -> bool:
        done = subprocess.run([sys.executable, "-B", str(HERE / "run.py"), name], stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT, encoding="utf-8", env={**os.environ, BESIDE: str(ROOT.resolve())})
        print(done.stdout, flush=True)
        return done.returncode == 0

    results = {}
    with ThreadPoolExecutor(AT_ONCE) as pool:
        together = [n for n in names if n not in ALONE]
        results.update(zip(together, pool.map(one, together)))
    results.update((n, one(n)) for n in names if n in ALONE)
    return {n: results[n] for n in names}


PLAY = """
This is a throwaway Anki profile with made-up cards. Your own Anki and your own
cards are not touched. Everything is in
    {place}
and the next `play` replaces it.

{garden}

Things to try:
  - Click a small deck, such as "UWorld Missed" or "Renal exam Friday", study a few
    cards, and go back to Decks: the can waters what you have earned.
  - Click the glasshouse to choose your flowers.
  - Finish that deck for full bloom, petals and butterflies. Every deck: gold light. A new card you have started counts too,
    until it is learned.
  - Click another app: the garden stands still. Click Anki: it moves again.
  - Tools > Garden settings: choose 23 for the time of day for night, or change the dates
    and see the garden move to another week.

Do not use Sync or log in to AnkiWeb here: these cards are not yours.

Quit this Anki when you are done, and before you open your own.
"""


def play(weeks: float, hour: float | None, day_one: bool, session: bool) -> int:
    """Open Anki on a seeded throwaway garden and leave it to the user."""
    refuse_if_running()  # before the last one's folder is replaced
    place = fresh(ROOT / "play")
    base = place / "base"
    base.mkdir()
    print("Building the add-on and some weeks of study. This takes a moment.", flush=True)
    addon = build_addon.build(place / "anki-garden.ankiaddon")
    seed("profile", base=str(base), names=["Garden"])
    config = {"hour": hour, **(term(**TODAY) if day_one else {})}
    config["grow"] = "session" if session else "weeks"
    seed("install", base=str(base), addon=str(addon), config=config, package=PACKAGE)
    seed("collection", quiet=True, base=str(base), name="Garden", **(DAY_ONE if day_one else medical_seed(weeks)))
    env = {**os.environ, "GARDEN_RUN_BASE": str(base)}
    if PYTHON:  # 23.10 has no preference against update checks
        shutil.copytree(HERE / "garden_run_driver", base / "addons21" / "garden_run_driver")
        env["GARDEN_RUN_SCENARIO"] = "play"  # only that, and no driving
    alone(env)
    print(PLAY.format(
        place=place,
        garden="The garden starts today, as after a fresh install." if day_one else
        f"The garden is about {weeks:g} weeks old, over the decks of a second-year medical student. Nothing is done today.",
    ), flush=True)
    refuse_if_running()
    with open(place / "anki.log", "w", encoding="utf-8") as log:
        anki = subprocess.Popen([*ANKI, "-b", str(base), "-p", "Garden", "-l", "en"],
                                env=env, stdout=log, stderr=subprocess.STDOUT)
        try:
            code = anki.wait()
        except KeyboardInterrupt:  # Ctrl-C here: Anki was told as well
            anki.terminate()
            code = anki.wait()
    print(f"Anki has closed (exit code {code}).")
    errors = base / "Garden" / "garden" / "garden.log"
    if errors.exists():
        print(f"The garden logged an error: {errors}")
    return 0 if code == 0 else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("scenario", nargs="+", help="names, or all, or list, or play")
    by_hand = parser.add_argument_group("play", "try the garden yourself; Anki stays open")
    by_hand.add_argument("--weeks", type=float, help="how old the garden is, 1 to 16 (9)")
    by_hand.add_argument("--hour", type=float, help="the hour of its light, 0 to 24 (the real one)")
    by_hand.add_argument("--day-one", action="store_true", help="a fresh install instead")
    args = parser.parse_args()
    if args.scenario == ["list"]:
        print("\n".join(SCENARIOS))
        return 0
    names = list(SCENARIOS) if args.scenario == ["all"] else args.scenario
    if names != ["play"] and (args.weeks is not None or args.hour is not None or args.day_one):
        parser.error("--weeks, --hour and --day-one go with play alone")
    if args.day_one and args.weeks is not None:
        parser.error("a garden on its first day has no weeks")
    weeks = 9 if args.weeks is None else args.weeks
    if not 1 <= weeks <= 16:
        parser.error("--weeks is 1 to 16")
    if args.hour is not None and not 0 <= args.hour < 24:
        parser.error("--hour is from 0 up to 24")
    unknown = set(names) - set(SCENARIOS) - ({"play"} if names == ["play"] else set())
    if unknown:
        parser.error(f"no such scenario: {', '.join(sorted(unknown))}")
    if names == ["play"]:
        return play(weeks, args.hour, args.day_one, args.weeks is None and not args.day_one)
    if len(names) > 1:
        refuse_if_running(beside_play=True)
        results = side_by_side(names)
    else:
        results = {name: run(name) for name in names}
    print("\n" + "\n".join(f"{'PASS' if ok else 'FAIL'}  {n}" for n, ok in results.items()))
    return 0 if all(results.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
