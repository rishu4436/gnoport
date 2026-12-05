#!/bin/sh
set -eu
if [ ! -d "$HOME/gno-src/.git" ]; then
  git clone --depth 1 --branch v1.8.1 https://github.com/gnolang/gno.git "$HOME/gno-src"
fi
test -d "$HOME/gno-src/gnovm/stdlibs/errors"
echo "stdlib ok"
