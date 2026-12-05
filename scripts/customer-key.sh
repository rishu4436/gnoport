#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
home="$HOME/.velport-keys"
mkdir -p "$home"
if ! gnokey list --home "$home" | grep -q velport-customer; then
  printf 'testtest\ntesttest\n' | gnokey add velport-customer --home "$home" --insecure-password-stdin --nobackup >/tmp/velport-customer-add.txt
fi
gnokey list --home "$home"
