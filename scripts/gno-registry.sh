#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
cd /mnt/d/gnoport/contracts/gno/registry
gno test -root-dir "$HOME/gno-src" -v .
