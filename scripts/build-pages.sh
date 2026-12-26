#!/usr/bin/env bash
set -euo pipefail

# The Windows server serves /, while GitHub Pages uses its repository prefix.
pages_path="${PAGES_BASE_PATH-/grape}"
if [[ -z "${WINDOWS_NODE_DIR:-}" ]]; then
  version="v24.24.0"
  package="node-$version-win-x64"
  work=$(mktemp -d)
  trap 'rm -rf "$work"' EXIT
  curl --fail --silent --show-error --location --retry 3 --max-time 180 \
    "https://nodejs.org/dist/$version/$package.zip" -o "$work/node.zip"
  (cd "$work" && echo "97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc  node.zip" | shasum -a 256 -c -)
  unzip -q "$work/node.zip" "$package/node.exe" "$package/LICENSE" -d "$work"
  WINDOWS_NODE_DIR="$work/$package"
fi

PAGES_BASE_PATH='' pnpm build
node scripts/pack-windows.mjs "$WINDOWS_NODE_DIR"
PAGES_BASE_PATH="$pages_path" pnpm build

# Copy only the public release after generating the offline cache. Avoid prefetching the ZIP.
mkdir -p out/downloads
cp build/OneGrape-Windows-x64.zip out/downloads/
cd out
shasum -a 256 downloads/OneGrape-Windows-x64.zip grape-check.shortcut > downloads/SHA256SUMS.txt
unzip -tq downloads/OneGrape-Windows-x64.zip
unzip -p downloads/OneGrape-Windows-x64.zip OneGrape/out/grape-check.shortcut | cmp - grape-check.shortcut
test -s index.html
grep -Fq "href=\"$pages_path/downloads/OneGrape-Windows-x64.zip\"" install/index.html
grep -Fq "href=\"$pages_path/grape-check.shortcut\"" install/index.html
if grep -q 'OneGrape-Windows-x64.zip' sw.js; then
  echo "Unexpected Windows installer in offline cache" >&2
  exit 1
fi
