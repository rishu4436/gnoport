#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
home="$HOME/.velport-keys"
remote=https://rpc.onyx.testnets.gno.land:443
chain=onyx-1
pass="${VELPORT_KEY_PASSPHRASE:?Set VELPORT_KEY_PASSPHRASE in the environment. Do not commit it.}"
founder=g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54
customer=g1e7539ukyrlqs955v7e4u7wg3tj6whkwarwvdex
token="gno.land/r/$founder/vpts.VPTS"
wugnot="gno.land/r/gnoland/wugnot.wugnot"
route="$wugnot:$token:3000"
router=g1vc883gshu5z7ytk5cdynhc8c2dh67pdp4cszkp
deadline=$(($(date +%s) + 600))

call() {
  label=$1
  shift
  echo "==== $label ===="
  sleep 2
  printf '%s\n' "$pass" | gnokey maketx call \
    -home "$home" -insecure-password-stdin -broadcast \
    -chainid "$chain" -remote "$remote" \
    -gas-fee 200000ugnot -gas-wanted 15000000 \
    -memo "VELPORT customer purchase" \
    "$@" velport-customer
}

call wrap -pkgpath gno.land/r/gnoland/wugnot -func Deposit -send 200000ugnot
call approve -pkgpath gno.land/r/gnoland/wugnot -func Approve -args "$router" -args 200000
call swap -pkgpath gno.land/r/gnoswap/router -func ExactInSingleSwapRoute \
  -args "$wugnot" -args "$token" -args 200000 -args "$route" \
  -args 186400 -args 0 -args "$deadline" -args ""
echo "customer $customer bought against $token"
