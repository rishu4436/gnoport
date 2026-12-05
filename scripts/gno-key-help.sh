#!/bin/sh
set -u
export PATH="$HOME/.gno/bin:$PATH"
gnokey add --help
echo "---- list help ----"
gnokey list --help | head -n 40
