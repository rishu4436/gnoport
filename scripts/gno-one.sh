#!/bin/sh
set -u
export PATH="$HOME/.gno/bin:$PATH"
cd /mnt/d/gnoport/contracts/gno/vesting
echo "running with root"
gno test -root-dir /home/rishu/gno-src -v . > /tmp/one.out 2>&1
echo exit:$?
head -n 30 /tmp/one.out
