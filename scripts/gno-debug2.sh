#!/bin/sh
set -u
export PATH="$HOME/.gno/bin:$PATH"
cd "$HOME/velport-gno/registry"
pwd
ls -la
echo "---- gno test . ----"
gno test -v . > "$HOME/reg2.out" 2>&1
echo "exit $?"
cat "$HOME/reg2.out"
