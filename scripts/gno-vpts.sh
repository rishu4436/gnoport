#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
export GNO_ROOT="${GNO_ROOT:-$HOME/gno-src}"
cd /mnt/d/gnoport/contracts/gno/vpts
gno test -root-dir "$GNO_ROOT" -v .
