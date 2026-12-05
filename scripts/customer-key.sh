#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
home="$HOME/.velport-keys"
mkdir -p "$home"
pass="${VELPORT_KEY_PASSPHRASE:?Set VELPORT_KEY_PASSPHRASE in the environment. Do not commit it.}"
if ! gnokey list --home "$home" | grep -q velport-customer; then
  printf '%s\n%s\n' "$pass" "$pass" | gnokey add velport-customer --home "$home" --insecure-password-stdin --nobackup >/tmp/velport-customer-add.txt
fi
gnokey list --home "$home"
