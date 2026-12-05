#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
remote=https://rpc.onyx.testnets.gno.land:443
addr=g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p
echo "==== account ===="
gnokey query auth/accounts/$addr -remote "$remote"
echo "==== bank ===="
gnokey query bank/balances/$addr -remote "$remote" || true
