#!/bin/sh
set -eu
export PATH="$HOME/.gno/bin:$PATH"
home="$HOME/.velport-keys"
mkdir -p "$home"
if ! gnokey list --home "$home" | grep -q velport-dev; then
  printf 'testtest\ntesttest\n' | gnokey add velport-dev --home "$home" --insecure-password-stdin --nobackup
fi
gnokey list --home "$home"
