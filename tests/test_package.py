"""The package imports without Anki, and the built add-on holds what it should."""

import ast
import json
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

import build_addon
import pytest

from anki_garden import options, web_pages

ROOT = Path(__file__).resolve().parent.parent
PACKAGE = ROOT / "src" / "anki_garden"


def test_imports_in_a_clean_interpreter_without_anki_or_aqt():
    code = (
        "import sys\n"
        "class Block:\n"
        "    def find_spec(self, name, path=None, target=None):\n"
        "        if name.split('.')[0] in ('anki', 'aqt'): raise ImportError(name)\n"
        "sys.meta_path.insert(0, Block())\n"
        "import anki_garden\n"
        "import anki_garden.state, anki_garden.store, anki_garden.collect\n"
        "import anki_garden.service, anki_garden.display, anki_garden.messages, anki_garden.options\n"
        "import anki_garden.term_form, anki_garden.upkeep, anki_garden.web_pages\n"
        "assert not {'anki', 'aqt'} & set(sys.modules)\n"
        "assert 'anki_garden.ui' not in sys.modules\n"
        "print('ok')\n"
    )
    out = subprocess.run(
        [sys.executable, "-c", code],
        capture_output=True,
        encoding="utf-8",
        env={"PYTHONPATH": str(PACKAGE.parent)},
    )
    assert out.stdout.strip() == "ok", out.stderr


@pytest.fixture(scope="module")
def addon(tmp_path_factory):
    out = build_addon.build(tmp_path_factory.mktemp("dist") / "a.ankiaddon")
    with zipfile.ZipFile(out) as z:
        return {name: z.read(name) for name in z.namelist()}


def test_holds_exactly_what_ships(addon):
    assert set(addon) == {
        "LICENSE",
        "__init__.py",
        "catalog.py",
        "collect.py",
        "config.json",
        "config.md",
        "display.py",
        "manifest.json",
        "messages.py",
        "options.py",
        "page_link.py",
        "places.py",
        "seasons.py",
        "service.py",
        "settings.py",
        "settings_control.py",
        "state.py",
        "store.py",
        "term.py",
        "term_form.py",
        "ui.py",
        "upkeep.py",
        "web_pages.py",
        "widgets.py",
        "windowsill.py",
        "web/catalog.js",
        "web/garden.js",
        "web/gh-base.js",
        "web/gh-growth.js",
        "web/gh-light.js",
        "web/gh-pots.js",
        "web/gh-flowers.js",
        "web/gh-climbers.js",
        "web/gh-flora.js",
        "web/gh-items.js",
        "web/gh-life.js",
        "web/gh-moments.js",
        "web/gh-house.js",
        "web/gh-planted.js",
        "web/gh-can.js",
        "web/gh-strip.js",
        "web/gh-plants.js",
        "web/gh-company.js",
        "web/gh-sill.js",
        "web/px.js",
        "web/next.js",
        "web/shop.css",
        "web/shop.js",
    }
    assert all(addon.values())


def test_the_licence_ships(addon):
    assert addon["LICENSE"] == (ROOT / "LICENSE").read_bytes()
    assert b"GNU AFFERO GENERAL PUBLIC LICENSE" in addon["LICENSE"][:200]
    assert b"SPDX-License-Identifier: AGPL-3.0-or-later" in addon["__init__.py"]


def test_every_script_the_pages_load_is_there_and_may_be_served(addon):
    pages = (
        (web_pages.strip_head("pkg", {}), web_pages.STRIP_SCRIPTS), 
        (web_pages.sill_html("pkg"), web_pages.SILL_SCRIPTS), (web_pages.shop_html("pkg"), web_pages.SHOP_SCRIPTS),
    )
    for html, scripts in pages:
        sources = re.findall(r'<script src="([^"]+)"', html)
        assert len(sources) == len(scripts)
        for source in sources:
            assert source.startswith("/_addons/pkg/")
            name = source[len("/_addons/pkg/") :]
            assert name in addon
            assert re.fullmatch(web_pages.WEB_EXPORTS, name)
    for private in ("manifest.json", "service.py", "web/../state.py", "meta.json"):
        assert not re.fullmatch(web_pages.WEB_EXPORTS, private)


def test_the_filming_page_loads_the_same_art():
    page = (ROOT / "tools" / "clips" / "stage.html").read_text(encoding="utf-8")
    assert tuple(re.findall(r'/web/([a-z-]+\.js)"', page)) == web_pages.SCRIPTS[:-1]


def test_no_test_or_driver_code_and_no_absolute_self_imports(addon):
    for name, data in addon.items():
        if name.endswith(".py"):
            text = data.decode("utf-8")
            assert "GARDEN_RUN" not in text and "pytest" not in text
            # Anki may install the add-on under another folder name.
            assert not re.search(r"^\s*(from|import) anki_garden", text, re.M), name


def test_nothing_touches_the_network_and_nothing_writes_to_stderr(addon):
    for name, data in addon.items():
        text = data.decode("utf-8")
        if name.endswith(".py"):
            network = r"^\s*(import|from) (requests|urllib|socket|http|ssl)\b"
            assert not re.search(network, text, re.M), name
            assert "httpclient" not in text, name
            assert "stderr." not in text and "print_exc" not in text
        elif name.endswith(".js"):
            assert not re.search(r"\b(fetch\(|XMLHttpRequest|WebSocket|sendBeacon)", text)


def test_manifest(addon):
    manifest = json.loads(addon["manifest.json"])
    # The package is the folder an installed copy and its settings are in. It keeps
    # its first name, so that installing over an older copy updates that one.
    assert manifest["package"] == "anki_garden"
    assert manifest["name"] == "Glasshouse Garden"
    # Anki compares with int_version(): YYMMPP, so 23.10 is 231000.
    assert manifest["min_point_version"] == 231000
    # Positive: the version it was tested on. A negative one would be a limit.
    assert manifest["max_point_version"] > 0
    project = (ROOT / "pyproject.toml").read_text(encoding="utf-8")
    assert f'version = "{manifest["human_version"]}"' in project


def test_config_defaults_are_the_ones_in_the_code_and_documented(addon):
    config = json.loads(addon["config.json"])
    assert options.read_settings(config) == (options.Settings(), [])
    assert set(config) == set(options.Settings._fields)
    for key in config:
        assert f"**{key}**" in addon["config.md"].decode("utf-8")


def test_the_same_files_give_the_same_bytes(tmp_path):
    a = build_addon.build(tmp_path / "a.ankiaddon").read_bytes()
    b = build_addon.build(tmp_path / "b.ankiaddon").read_bytes()
    assert a == b


def test_code_parses_as_python_3_9(addon):
    for name, data in addon.items():
        if name.endswith(".py"):
            ast.parse(data.decode("utf-8"), name, feature_version=(3, 9))


def test_a_failed_start_that_cannot_be_printed_either():
    """The console of a Windows computer, and a path it has no letters for."""
    code = (
        "import sys, types; aqt = types.ModuleType('aqt')\n"
        "class Window:\n"
        "    def __getattr__(self, name): raise OSError('C:/\\u0410\\u043d\\u043d\\u0430')\n"
        "aqt.mw = Window(); sys.modules['aqt'] = aqt; import anki_garden\n"
        "assert anki_garden.garden is None\n"
        "class Gone:\n"
        "    def write(self, _): raise OSError('no console')\n"
        "    flush = write\n"
        "real, sys.stdout = sys.stdout, Gone(); del sys.modules['anki_garden']\n"
        "import anki_garden; sys.stdout = real; print('ok')"
    )
    done = subprocess.run(
        [sys.executable, "-c", code], cwd=ROOT / "src", capture_output=True,
        encoding="cp1252", env={**os.environ, "PYTHONIOENCODING": "cp1252"},
    )
    assert (done.returncode, done.stderr) == (0, "")
    assert "could not start" in done.stdout and done.stdout.endswith("ok\n")


def test_a_failed_start_leaves_anki_alone():
    """Anki shows a dialog for an add-on that raises while loading, and for
    anything written to stderr."""
    code = (
        "import sys, types; aqt = types.ModuleType('aqt'); aqt.mw = object();"
        "sys.modules['aqt'] = aqt; import anki_garden; print(anki_garden.garden)"
    )
    done = subprocess.run(
        [sys.executable, "-c", code], cwd=ROOT / "src", capture_output=True, encoding="utf-8"
    )
    assert done.returncode == 0 and done.stderr == ""
    assert "could not start" in done.stdout and done.stdout.endswith("None\n")


def test_what_a_class_uses_of_its_own_is_there():
    """The dialog needs a real Anki, so a name that was taken out is not missed anywhere else."""
    import ast

    source = Path(__file__).resolve().parents[1] / "src" / "anki_garden"
    for path in sorted(source.glob("*.py")):
        for cls in (n for n in ast.parse(path.read_text(encoding="utf-8")).body if isinstance(n, ast.ClassDef)):
            own = [n for n in ast.walk(cls) if isinstance(n, ast.Attribute)
                   and isinstance(n.value, ast.Name) and n.value.id == "self" and n.attr.startswith("_")]
            there = {n.attr for n in own if isinstance(n.ctx, ast.Store)}
            there |= {n.name for n in ast.walk(cls) if isinstance(n, ast.FunctionDef)}
            there |= {t.id for n in cls.body if isinstance(n, (ast.Assign, ast.AnnAssign))
                      for t in (n.targets if isinstance(n, ast.Assign) else [n.target]) if isinstance(t, ast.Name)}
            assert not {n.attr for n in own} - there, f"{path.name}: {cls.name}"
