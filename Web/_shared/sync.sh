#!/usr/bin/env bash
# Copies the shared UI kit into every web example's static folder. Run from the repository root after changing
# Web/_shared/meethour-ui.css or meethour-ui.js.
set -euo pipefail
cd "$(dirname "$0")/../.."
SRC=Web/_shared
while IFS='|' read -r example target; do
  [ -z "$example" ] && continue
  if [ -d "$example" ]; then
    mkdir -p "$example/$target"
    cp "$SRC/meethour-ui.css" "$SRC/meethour-ui.js" "$example/$target/"
    echo "updated $example/$target"
  fi
done < "$SRC/targets.txt"
