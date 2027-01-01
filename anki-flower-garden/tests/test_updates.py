"""The update check: what it believes, and that nobody is asked who did not switch it on."""

import json
import sys
import types

import pytest

from anki_garden import options, updates


def listed(version):
    return json.dumps({updates.ADDON: version, "another-add-on": "999.0.0"}).encode()


def test_it_is_off_until_switched_on():
    assert options.Settings().updates is False
    assert options.read_settings({"updates": "yes"}) == (options.Settings(), ["updates"])


def test_numbers_are_compared_as_numbers():
    assert updates.number("1.10.0") > updates.number("1.9.9") > updates.number("1.9.0")


@pytest.mark.parametrize("bad", ["", "1", "1.2", "1.2.3.4", "1.2.x", "<b>9.9.9</b>", "9.9.9\n", "99999.0.0", None, 2])
def test_anything_else_is_no_version(bad):
    with pytest.raises(ValueError):
        updates.number(bad)


def test_newer_the_same_and_older(monkeypatch):
    for version, found in (("99.0.0", "99.0.0"), (updates.mine(), ""), ("0.0.1", "")):
        monkeypatch.setattr(updates, "download", lambda version=version: listed(version))
        assert updates.newer() == found
    monkeypatch.setattr(updates, "download", lambda: b'{"another-add-on": "999.0.0"}')
    with pytest.raises(KeyError):
        updates.newer()


def test_it_reads_one_public_file_of_a_sensible_size(monkeypatch):
    asked = []

    class Client:
        def __enter__(self):
            return self

        def __exit__(self, *_):
            pass

        def get(self, url):
            asked.append((url, self.timeout))
            return types.SimpleNamespace(raise_for_status=lambda: None, iter_content=lambda chunk_size: iter(Client.body))

    monkeypatch.setitem(sys.modules, "anki.httpclient", types.SimpleNamespace(HttpClient=Client))
    monkeypatch.setitem(sys.modules, "anki", types.SimpleNamespace(httpclient=sys.modules["anki.httpclient"]))
    Client.body = [b"ab", b"c"]
    assert updates.download() == b"abc"
    assert asked == [(updates.NEWEST, updates.TIMEOUT)] and updates.NEWEST.startswith("https://") and "?" not in updates.NEWEST
    Client.body = [b"x" * updates.MAX_BYTES] * 2
    with pytest.raises(ValueError):
        updates.download()
