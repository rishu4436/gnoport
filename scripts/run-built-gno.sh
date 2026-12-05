#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
export GNO_ROOT="$HOME/gno-src"
echo "gno=$(command -v gno)"
gno version
sh /mnt/d/gnoport/scripts/ci-gno.sh
