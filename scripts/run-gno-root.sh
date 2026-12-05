#!/bin/sh
set -eu
export PATH="$HOME/.gno/bin:$PATH"
export GNO_ROOT="$HOME/gno-src"
sh /mnt/d/gnoport/scripts/ci-gno.sh
