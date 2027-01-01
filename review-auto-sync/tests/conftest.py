"""Anki's real collection and its own sync server on this computer. Never AnkiWeb."""

import importlib
import os
import socket
import subprocess
import sys
import time
import types
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent.parent))
NAME = "reviewautosync"
# Should a test ever ask for an address outside this computer, it finds a dead end.
for key in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"):
    os.environ[key] = os.environ[key.lower()] = "http://127.0.0.1:9"
os.environ["NO_PROXY"] = os.environ["no_proxy"] = "127.0.0.1"


@pytest.fixture(scope="session")
def quiet():
    """The module that syncs, without the rest of the add-on, which needs Anki's window."""
    saved = sys.modules.get(NAME)
    package = types.ModuleType(NAME)
    package.__path__ = [str(Path(__file__).parent.parent / NAME)]
    sys.modules[NAME] = package
    module = importlib.import_module(NAME + ".quiet")
    sys.modules.pop(NAME)
    if saved:
        sys.modules[NAME] = saved
    return module


@pytest.fixture(scope="session")
def server(tmp_path_factory):
    with socket.socket() as free:
        free.bind(("127.0.0.1", 0))
        port = free.getsockname()[1]
    env = {**os.environ, "SYNC_USER1": "test:test", "SYNC_HOST": "127.0.0.1", "SYNC_PORT": str(port),
           "SYNC_BASE": str(tmp_path_factory.mktemp("server"))}
    process = subprocess.Popen([sys.executable, "-c", "from anki.syncserver import run_sync_server as r; r()"],
                               env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    for _ in range(100):
        try:
            socket.create_connection(("127.0.0.1", port), 0.2).close()
            break
        except OSError:
            time.sleep(0.1)
    yield f"http://127.0.0.1:{port}/"
    process.kill()
    process.wait()
