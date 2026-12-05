#!/bin/sh
set -eu
find "$HOME/gno-src/examples" -name '*_filetest.gno' | head -n 5
file=$(find "$HOME/gno-src/examples" -name '*_filetest.gno' | head -n 1)
echo "FILE $file"
sed -n '1,80p' "$file"
