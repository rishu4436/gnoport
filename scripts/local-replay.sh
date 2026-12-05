#!/bin/sh
set -eu
export PATH="$HOME/go/bin:$PATH"
addr=g1ujz6dlefcntgt9r8hp98676tgk6894n9z3sf5p
rpc=127.0.0.1:26657
if [ -f /tmp/velport-gnodev.pid ]; then
  kill "$(cat /tmp/velport-gnodev.pid)" 2>/dev/null || true
  sleep 2
fi
cd /tmp/velport-empty
nohup gnodev local -no-watch -no-web -chain-id dev -home /tmp/velport-node -node-rpc-listener "$rpc" -add-account "$addr=100000000000ugnot" >/tmp/velport-gnodev.log 2>&1 &
echo $! >/tmp/velport-gnodev.pid
i=0
while [ "$i" -lt 40 ]; do
  if curl -sf "http://$rpc/status" >/tmp/velport-status.json; then
    break
  fi
  i=$((i + 1))
  sleep 1
done
q() {
  expr=$1
  data=$(printf '%s' "$expr" | od -An -tx1 | tr -d ' \n')
  echo "-- $expr"
  curl -sf "http://$rpc/abci_query?path=%22vm/qeval%22&data=0x$data" | python3 -c 'import sys,json,base64; body=json.load(sys.stdin); base=body["result"]["response"]["ResponseBase"]; raw=base.get("Data"); print(base64.b64decode(raw).decode() if raw else "NO DATA"); err=base.get("Error"); print(err if err else "")'
}
q "gno.land/r/$addr/sampletoken.TotalSupply()"
q "gno.land/r/$addr/portregistry.ProjectOwner(\"harbor\")"
python3 -c 'import json; print("height", json.load(open("/tmp/velport-status.json"))["result"]["sync_info"]["latest_block_height"])'
