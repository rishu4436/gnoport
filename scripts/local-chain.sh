#!/bin/sh
# Deploy the VELPORT packages to an in-memory gnodev chain and run calls.
# The key is the disposable local account. It is not a founder key and it is not funded on a public network.
set -eu
export PATH="$HOME/go/bin:$PATH"
export GNOROOT="${GNOROOT:-$HOME/gno-src}"
root=$(CDPATH= cd -- "$(dirname "$0")/.." && pwd)
addr=g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p
keyhome="$HOME/.velport-keys"
rpc=127.0.0.1:26657
chain=dev
log=/tmp/velport-gnodev.log
empty=/tmp/velport-empty
pass="${VELPORT_KEY_PASSPHRASE:?Set VELPORT_KEY_PASSPHRASE in the environment. Do not commit it.}"

if ! gnokey list --home "$keyhome" | grep -q "$addr"; then
  echo "disposable key $addr is not in $keyhome"
  exit 1
fi

mkdir -p "$empty"
if [ -f /tmp/velport-gnodev.pid ] && kill -0 "$(cat /tmp/velport-gnodev.pid)" 2>/dev/null; then
  kill "$(cat /tmp/velport-gnodev.pid)" || true
  sleep 1
fi

cd "$empty"
nohup gnodev local \
  -no-watch \
  -no-web \
  -chain-id "$chain" \
  -home /tmp/velport-node \
  -node-rpc-listener "$rpc" \
  -add-account "$addr=100000000000ugnot" \
  >"$log" 2>&1 &
echo $! >/tmp/velport-gnodev.pid

ready=0
i=0
while [ "$i" -lt 60 ]; do
  if curl -sf "http://$rpc/status" >/tmp/velport-status.json; then
    ready=1
    break
  fi
  i=$((i + 1))
  sleep 1
done
if [ "$ready" -ne 1 ]; then
  echo "gnodev did not open $rpc"
  tail -n 40 "$log"
  exit 1
fi

deploy() {
  name=$1
  dir=$2
  path=$3
  echo "==== addpkg $name ===="
  sleep 1
  printf '%s\n' "$pass" | gnokey maketx addpkg \
    -home "$keyhome" \
    -insecure-password-stdin \
    -broadcast \
    -chainid "$chain" \
    -remote "$rpc" \
    -pkgpath "$path" \
    -pkgdir "$dir" \
    -gas-fee 1000000ugnot \
    -gas-wanted 30000000 \
    -max-deposit 50000000ugnot \
    -simulate skip \
    velport-dev
}

call() {
  label=$1
  path=$2
  fn=$3
  shift 3
  echo "==== call $label ===="
  sleep 1
  printf '%s\n' "$pass" | gnokey maketx call \
    -home "$keyhome" \
    -insecure-password-stdin \
    -broadcast \
    -chainid "$chain" \
    -remote "$rpc" \
    -pkgpath "$path" \
    -func "$fn" \
    -gas-fee 1000000ugnot \
    -gas-wanted 10000000 \
    -max-deposit 10000000ugnot \
    -simulate skip \
    "$@" \
    velport-dev
}

base="gno.land/r/$addr"
deploy registry "$root/contracts/gno/registry" "$base/portregistry"
deploy campaign "$root/contracts/gno/campaign" "$base/portcampaign"
deploy receipts "$root/contracts/gno/receipts" "$base/portreceipts"
deploy vesting "$root/contracts/gno/vesting" "gno.land/p/$addr/vesting_math"
deploy distribution "$root/contracts/gno/distribution" "gno.land/p/$addr/distribution"
deploy sampletoken "$root/contracts/gno/sampletoken" "$base/sampletoken"
call create-project "$base/portregistry" Create -args harbor -args meta-v1
call create-campaign "$base/portcampaign" Create -args harbor -args 0123456789abcdef
call record-receipt "$base/portreceipts" Record -args ref-harbor -args ABCDEF0123456789 -args swap
call mint "$base/sampletoken" Mint -args "$addr" -args 25

echo "==== queries ===="
q() {
  expr=$1
  data=$(printf '%s' "$expr" | od -An -tx1 | tr -d ' \n')
  echo "-- $expr"
  curl -sf "http://$rpc/abci_query?path=%22vm/qeval%22&data=0x$data" | python3 -c 'import sys,json,base64; body=json.load(sys.stdin); base=body["result"]["response"]["ResponseBase"]; raw=base.get("Data"); print(base64.b64decode(raw).decode() if raw else ""); print(base.get("Error") or base.get("Log") or "")'
}
q "$base/portregistry.ProjectOwner(\"harbor\")"
q "$base/sampletoken.TotalSupply()"
q "$base/sampletoken.BalanceOf(\"$addr\")"
echo "local chain left running at $rpc pid $(cat /tmp/velport-gnodev.pid)"
