#!/bin/sh
set -u
export PATH="$HOME/.gno/bin:$PATH"
cd /mnt/d/gnoport
fail=0
for dir in contracts/gno/registry contracts/gno/vesting contracts/gno/distribution contracts/gno/campaign contracts/gno/receipts; do
  echo "==== $dir ===="
  if ! gno test "./$dir"; then
    fail=1
  fi
done
exit "$fail"
