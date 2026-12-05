#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
home="$HOME/.velport-keys"
remote=https://rpc.onyx.testnets.gno.land:443
founder=g1wsvjgk5q9le7hmu6pfncde0x3ps9z5ssuxca54
token="gno.land/r/$founder/vpts.VPTS"
wugnot="gno.land/r/gnoland/wugnot.wugnot"
route="$wugnot:$token:3000"
deadline=$(($(date +%s) + 600))
echo "deadline $deadline"
pass="${VELPORT_KEY_PASSPHRASE:?Set VELPORT_KEY_PASSPHRASE in the environment. Do not commit it.}"
printf '%s\n' "$pass" | gnokey maketx call \
  -home "$home" -insecure-password-stdin -broadcast \
  -chainid onyx-1 -remote "$remote" \
  -gas-fee 300000ugnot -gas-wanted 140000000 \
  -memo "VELPORT customer purchase" \
  -pkgpath gno.land/r/gnoswap/router -func ExactInSingleSwapRoute \
  -args "$wugnot" -args "$token" -args 200000 -args "$route" \
  -args 186400 -args 0 -args "$deadline" -args "" \
  velport-customer
