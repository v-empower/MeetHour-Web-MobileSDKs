#!/usr/bin/env bash
# Copies the shared Python core (Web/Python/_common) into each Python example, so every example runs alone after a
# clone. Run from anywhere after changing a file in _common, then commit the copies too.
#   _common/meethour_example/  -> page logic, SDK wrapper, webhook receiver
#   _common/templates/         -> Jinja2 templates (same markup as Web/_shared/layout.html)
#   _common/static/example.js  -> dialog helper used by the templates
#   _common/tests/             -> page tests (each example keeps its own tests/conftest.py)
# The UI kit itself (meethour-ui.css / .js) is copied by Web/_shared/sync.sh.
set -euo pipefail
cd "$(dirname "$0")"
copy() { # example, package dir, templates dir, static dir
  rm -rf "$1/$2/meethour_example" "$1/$3"
  mkdir -p "$1/$2" "$1/$3" "$1/$4"
  cp -R _common/meethour_example "$1/$2/"
  cp -R _common/templates/. "$1/$3/"
  cp _common/static/example.js "$1/$4/"
  mkdir -p "$1/tests"
  cp _common/tests/test_pages.py _common/tests/test_with_sdk.py _common/tests/fake_sdk.py "$1/tests/"
  find "$1/$2/meethour_example" -name '__pycache__' -prune -exec rm -rf {} +
  echo "updated $1"
}
copy CorePython . templates static
copy Django . meethour/templates meethour/static
copy FastAPI . templates static
