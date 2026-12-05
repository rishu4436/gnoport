#!/bin/sh
set -eu
if ! command -v gno >/dev/null 2>&1; then
  echo "gno is not on PATH"
  exit 1
fi
if [ -z "${GNO_ROOT:-}" ] || [ ! -d "$GNO_ROOT/gnovm/stdlibs" ]; then
  echo "GNO_ROOT must point at a gnolang/gno checkout with gnovm/stdlibs"
  exit 1
fi
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
fail=0
for dir in registry vesting distribution campaign receipts sampletoken vpts; do
  echo "==== $dir ===="
  (
    cd "$root/contracts/gno/$dir"
    gno test -root-dir "$GNO_ROOT" -v .
  ) || fail=1
done
exit "$fail"
