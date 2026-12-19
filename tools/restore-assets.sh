#!/usr/bin/env bash
# Binary assets are stored base64-encoded (assets-b64/) so the repo can be
# published through text-only tooling. Large assets are split into
# <name>.b64.01, .02, ... chunks. Run once after cloning.
set -euo pipefail
cd "$(dirname "$0")/.."
find assets-b64 -name '*.b64' | while read -r f; do
  # Skip chunked originals when chunks exist (local checkout may have both)
  [ -f "$f.01" ] && continue
  dest="${f#assets-b64/}"; dest="${dest%.b64}"
  mkdir -p "$(dirname "$dest")"
  base64 -d "$f" > "$dest"
done
find assets-b64 -name '*.b64.01' | while read -r first; do
  base="${first%.01}"
  dest="${base#assets-b64/}"; dest="${dest%.b64}"
  mkdir -p "$(dirname "$dest")"
  cat "$base".[0-9][0-9] | base64 -d > "$dest"
done
echo "Assets restored."
