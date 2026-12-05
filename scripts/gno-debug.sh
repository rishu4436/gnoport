#!/bin/sh
set -u
export PATH="$HOME/.gno/bin:$PATH"
rm -rf "$HOME/velport-gno"
mkdir -p "$HOME/velport-gno"
cp -a /mnt/d/gnoport/contracts/gno/. "$HOME/velport-gno/"
echo "---- gnomod registry ----"
cat "$HOME/velport-gno/registry/gnomod.toml"
echo "---- test registry ----"
gno test -v "$HOME/velport-gno/registry" > "$HOME/reg.out" 2>&1
echo "registry exit $?"
cat "$HOME/reg.out"
echo "---- test vesting ----"
gno test -v "$HOME/velport-gno/vesting" > "$HOME/vest.out" 2>&1
echo "vesting exit $?"
cat "$HOME/vest.out"
