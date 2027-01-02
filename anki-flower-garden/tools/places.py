"""Writes src/anki_garden/places.py: where on earth each time zone is, from the list that comes with
macOS and Linux (public domain). Only needed again when there are new time zones."""

import re
from pathlib import Path

ZONES = Path("/usr/share/zoneinfo")
OUT = Path(__file__).resolve().parent.parent / "src" / "anki_garden" / "places.py"
HEAD = '''"""Anki Flower Garden: where on earth each time zone is, in whole degrees north and east.

The place of its best known city. Made by tools/places.py; do not edit. Nothing asks for a
location: the computer's time zone says enough to know about when the sun goes down."""

PLACES = {
    name: (int(north), int(east))
    for name, north, east in (line.split() for line in """
'''


def degrees(text: str) -> int:
    """+4230 or -0533500 as whole degrees: two or three digits of them, then minutes."""
    digits = text[1:]
    whole = 2 if len(digits) in (4, 6) else 3
    value = int(digits[:whole]) + int(digits[whole:whole + 2]) / 60
    return round(-value if text[0] == "-" else value)


def main() -> None:
    places = {}
    for line in (ZONES / "zone.tab").read_text(encoding="utf-8").splitlines():
        if not line.startswith("#"):
            _country, where, name = line.split("\t")[:3]
            north, east = re.fullmatch(r"([+-]\d+)([+-]\d+)", where).groups()
            places[name] = (degrees(north), degrees(east))
    links = [line.split()[1:3] for line in (ZONES / "tzdata.zi").read_text(encoding="utf-8").splitlines()
             if line.startswith("L ")]
    for _ in range(3):  # an old name can stand for an old name
        for target, name in links:
            if target in places:
                places.setdefault(name, places[target])
    rows = "".join(f"{name} {north} {east}\n" for name, (north, east) in sorted(places.items()))
    OUT.write_text(HEAD + rows + '""".strip().splitlines())\n}\n', encoding="utf-8")
    print(len(places), "places")


if __name__ == "__main__":
    main()
