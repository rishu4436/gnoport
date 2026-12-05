#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
addr=g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p
keyhome="$HOME/.velport-keys"
rpc=127.0.0.1:26657
pass="${VELPORT_KEY_PASSPHRASE:?Set VELPORT_KEY_PASSPHRASE in the environment. Do not commit it.}"
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
base="gno.land/r/$addr"

deploy() {
  name=$1
  dir=$2
  path=$3
  echo "==== addpkg $name ===="
  sleep 2
  printf '%s\n' "$pass" | gnokey maketx addpkg \
    -home "$keyhome" -insecure-password-stdin -broadcast -chainid dev -remote "$rpc" \
    -pkgpath "$path" -pkgdir "$dir" \
    -gas-fee 1000000ugnot -gas-wanted 30000000 -max-deposit 50000000ugnot \
    -simulate skip \
    velport-dev || echo "addpkg $name returned non-zero"
}

deploy registry "$root/contracts/gno/registry" "$base/portregistry"
deploy campaign "$root/contracts/gno/campaign" "$base/portcampaign"
deploy receipts "$root/contracts/gno/receipts" "$base/portreceipts"
deploy vesting "$root/contracts/gno/vesting" "gno.land/p/$addr/vesting_math"
deploy distribution "$root/contracts/gno/distribution" "gno.land/p/$addr/distribution"

call() {
  label=$1
  path=$2
  fn=$3
  shift 3
  echo "==== call $label ===="
  sleep 2
  printf '%s\n' "$pass" | gnokey maketx call \
    -home "$keyhome" -insecure-password-stdin -broadcast -chainid dev -remote "$rpc" \
    -pkgpath "$path" -func "$fn" \
    -gas-fee 1000000ugnot -gas-wanted 10000000 -max-deposit 10000000ugnot \
    -simulate skip \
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
  curl -sf "http://$rpc/abci_query?path=%22vm/qeval%22&data=0x$data" | python3 -c 'import sys,json,base64; body=json.load(sys.stdin); base=body["result"]["response"]["ResponseBase"]; raw=base.get("Data"); print(base64.b64decode(raw).decode() if raw else ""); err=base.get("Error"); print(err if err else ""); print("height", body["result"]["response"].get("Height"))'
}
echo "==== queries ===="
q "$base/portregistry.ProjectOwner(\"harbor\")"
q "$base/portcampaign.Render(\"harbor\")"
q "$base/portreceipts.Render(\"ref-harbor\")"
q "$base/sampletoken.TotalSupply()"
q "$base/sampletoken.BalanceOf(\"$addr\")"
q "$base/sampletoken.GetSymbol()"
echo "==== account after ===="
gnokey query auth/accounts/$addr -remote "$rpc" || true
