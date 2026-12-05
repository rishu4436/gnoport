#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
addr=g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p
keyhome="$HOME/.velport-keys"
rpc=127.0.0.1:26657
chain=dev
pass="${VELPORT_KEY_PASSPHRASE:?Set VELPORT_KEY_PASSPHRASE in the environment. Do not commit it.}"
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
base="gno.land/r/$addr"

echo "==== status ===="
curl -sf "http://$rpc/status" | python3 -c 'import sys,json; b=json.load(sys.stdin); print(b["result"]["node_info"]["network"], b["result"]["sync_info"]["latest_block_height"])'
echo "==== account ===="
gnokey query auth/accounts/$addr -remote "$rpc" || true

echo "==== addpkg sampletoken ===="
printf '%s\n' "$pass" | gnokey maketx addpkg \
  -home "$keyhome" -insecure-password-stdin -broadcast -chainid "$chain" -remote "$rpc" \
  -pkgpath "$base/sampletoken" -pkgdir "$root/contracts/gno/sampletoken" \
  -gas-fee 1000000ugnot -gas-wanted 30000000 -max-deposit 50000000ugnot \
  velport-dev

call() {
  label=$1
  path=$2
  fn=$3
  shift 3
  echo "==== call $label ===="
  printf '%s\n' "$pass" | gnokey maketx call \
    -home "$keyhome" -insecure-password-stdin -broadcast -chainid "$chain" -remote "$rpc" \
    -pkgpath "$path" -func "$fn" \
    -gas-fee 1000000ugnot -gas-wanted 10000000 -max-deposit 10000000ugnot \
    "$@" velport-dev
}

call create-project "$base/portregistry" Create -args harbor -args meta-v1
call create-campaign "$base/portcampaign" Create -args harbor -args 0123456789abcdef
call record-receipt "$base/portreceipts" Record -args ref-harbor -args ABCDEF0123456789 -args swap
call mint "$base/sampletoken" Mint -args "$addr" -args 25

q() {
  expr=$1
  data=$(printf '%s' "$expr" | od -An -tx1 | tr -d ' \n')
  echo "-- $expr"
  curl -sf "http://$rpc/abci_query?path=%22vm/qeval%22&data=0x$data" | python3 -c 'import sys,json,base64; body=json.load(sys.stdin); base=body["result"]["response"]["ResponseBase"]; raw=base.get("Data"); print(base64.b64decode(raw).decode() if raw else ""); err=base.get("Error"); print(err if err else "")'
}
echo "==== queries ===="
q "$base/portregistry.ProjectOwner(\"harbor\")"
q "$base/portcampaign.Render(\"harbor\")"
q "$base/portreceipts.Render(\"ref-harbor\")"
q "$base/sampletoken.TotalSupply()"
q "$base/sampletoken.BalanceOf(\"$addr\")"
q "$base/sampletoken.GetSymbol()"
