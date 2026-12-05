#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
addr=g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p
keyhome="$HOME/.velport-keys"
rpc=127.0.0.1:26657
pass="${VELPORT_KEY_PASSPHRASE:?Set VELPORT_KEY_PASSPHRASE in the environment. Do not commit it.}"
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
echo "==== status ===="
curl -sf "http://$rpc/status" | python3 -c 'import sys,json; b=json.load(sys.stdin); print(b["result"]["sync_info"]["latest_block_height"])'
echo "==== account ===="
gnokey query auth/accounts/$addr -remote "$rpc" || true
sleep 2
echo "==== sampletoken ===="
printf '%s\n' "$pass" | gnokey maketx addpkg \
  -home "$keyhome" -insecure-password-stdin -broadcast -chainid dev -remote "$rpc" \
  -pkgpath "gno.land/r/$addr/sampletoken" -pkgdir "$root/contracts/gno/sampletoken" \
  -gas-fee 1000000ugnot -gas-wanted 30000000 -max-deposit 50000000ugnot \
  -simulate skip \
  velport-dev
