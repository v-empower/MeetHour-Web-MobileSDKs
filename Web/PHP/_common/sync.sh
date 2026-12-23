#!/usr/bin/env bash
# Copies the shared PHP pages (src/ and views/) into every PHP example, so each one runs on its own after a clone.
# Run from anywhere after changing Web/PHP/_common. The CSS/JS kit is copied by Web/_shared/sync.sh.
set -euo pipefail
cd "$(dirname "$0")/.."
for example in CorePHP Laravel CodeIgniter; do
  if [ -d "$example" ]; then
    rm -rf "$example/meethour"
    mkdir -p "$example/meethour"
    cp -R _common/src _common/views "$example/meethour/"
    echo "updated $example/meethour"
  fi
done
