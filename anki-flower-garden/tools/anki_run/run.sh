#!/bin/bash
# Run the built add-on inside the installed Anki, on a throwaway base folder.
#   tools/anki_run/run.sh <scenario>... | all | list   [--web-from-git REV]
#   tools/anki_run/run.sh play [--weeks N] [--hour H] [--day-one]   try it by hand
# See README.md, which also has the safety rules.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
exec uv run --quiet --no-project --python 3.13 python -B "$HERE/run.py" "$@"
