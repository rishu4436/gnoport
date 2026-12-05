#!/bin/sh
set -u
export PATH="$HOME/.gno/bin:$PATH"
find /mnt/d/gnoport/contracts/gno -maxdepth 2 -type f -printf '%p\n'
echo "---- verbose registry ----"
gno test -v /mnt/d/gnoport/contracts/gno/registry
echo "exit registry $?"
echo "---- verbose vesting ----"
gno test -v /mnt/d/gnoport/contracts/gno/vesting
echo "exit vesting $?"
