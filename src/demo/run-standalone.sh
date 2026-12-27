#!/usr/bin/env bash
# Assemble an isolated working harness from the existing Stage 1 owners.
# No source files outside src/demo are changed in the checkout.
set -euo pipefail
root="$(git rev-parse --show-toplevel)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/src"
cp -R "$root/src/demo" "$tmp/src/demo"
extract() { git -C "$root" archive "$@" | tar -x -C "$tmp"; }
extract 3be5b2f0f7ba281144f87377ab68b7affd7c4a95 src/audio
extract a94544c8965aa9b27251105534cb64fb5569db68 src/outputs/virtual-lighting examples/virtual-lighting
# Experimental gallery is deliberately optional.
if git -C "$root" cat-file -e b5200705ea7b6857ed935d8cde9ebe37f5914272 2>/dev/null; then
  extract b5200705ea7b6857ed935d8cde9ebe37f5914272 src/outputs/native-art examples/native-art
fi
if [[ "${1:-}" == "--test" ]]; then
  node --test "$tmp/src/demo/runtime-port.test.mjs"
else
  echo "Lightworks demo: http://127.0.0.1:${PORT:-8765}/src/demo/"
  python3 -m http.server "${PORT:-8765}" --bind 127.0.0.1 --directory "$tmp"
fi
