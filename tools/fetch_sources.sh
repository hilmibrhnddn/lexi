#!/usr/bin/env bash
# Prepares everything tools/build_words.py needs. Safe to run again.
set -euo pipefail
cd "$(dirname "$0")/.."
SRC=.cache/sources
mkdir -p "$SRC"
if [ ! -x .venv/bin/python ]; then python3 -m venv .venv; fi
.venv/bin/pip install -q -r tools/requirements.txt
OEWN="$SRC/english-wordnet-2024.xml.gz"
[ -s "$OEWN" ] || curl -sSfL -o "$OEWN" https://github.com/globalwordnet/english-wordnet/releases/download/2024-edition/english-wordnet-2024.xml.gz
BLOCK="$SRC/en"
[ -s "$BLOCK" ] || curl -sSfL -o "$BLOCK" https://raw.githubusercontent.com/LDNOOBW/List-of-Dirty-Naughty-Obscene-and-Otherwise-Bad-Words/master/en
# ety's own import fails on Python 3.13 (pkg_resources); only its data files are used.
.venv/bin/python -I -c "import importlib.util, os; print(os.path.join(importlib.util.find_spec('ety').submodule_search_locations[0], 'data'))"
