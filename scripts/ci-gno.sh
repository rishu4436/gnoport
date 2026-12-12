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
# Resolve imports from the pinned release. Public RPC availability must not
# determine whether a generated package can be compiled and initialized.
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp -R "$GNO_ROOT/examples/gno.land" "$work/"
touch "$work/gnowork.toml"
cp -R "$root/contracts/gno" "$work/packages"
export GNOHOME="$work/home"
node --import tsx "$root/scripts/test-generated.mjs" "$work/packages"
fail=0
for dir in registry vesting distribution campaign receipts sampletoken vpts fixed mintable; do
  echo "==== $dir ===="
  (
    cd "$work/packages/$dir"
    gno test -root-dir "$GNO_ROOT" -v .
  ) || fail=1
done
exit "$fail"
