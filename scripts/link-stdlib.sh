#!/bin/sh
set -eu
ls "$HOME/gno-src/gnovm/stdlibs/errors" | head
if sudo -n true; then
  sudo mkdir -p /__w/gno
  sudo ln -sfn "$HOME/gno-src" /__w/gno/gno
  echo linked
  ls /__w/gno/gno/gnovm/stdlibs/errors | head
else
  echo sudo_needs_password
fi
