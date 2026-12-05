#!/bin/sh
set -u
export PATH="$HOME/.gno/bin:$PATH"
rm -rf "$HOME/velport-gno"
mkdir -p "$HOME/velport-gno"
cp -a /mnt/d/gnoport/contracts/gno/. "$HOME/velport-gno/"
fail=0
for dir in registry vesting distribution campaign receipts; do
  echo "==== $dir ===="
  (
    cd "$HOME/velport-gno/$dir"
    gno test -v .
  ) || fail=1
done
exit "$fail"
