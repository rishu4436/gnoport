#!/bin/sh
set -eu
echo "arch=$(uname -m)"
ldd --version | head -n 1
mkdir -p "$HOME/.gno/bin"
cd /tmp
curl -fsSL -o CHECKSUMS.txt "https://github.com/gnolang/gno/releases/download/v1.8.1/CHECKSUMS.txt"
grep linux_amd64 CHECKSUMS.txt
for name in gno gnokey gnodev; do
  file="${name}_linux_amd64"
  curl -fL --retry 3 -o "$file" "https://github.com/gnolang/gno/releases/download/v1.8.1/${file}"
  expected=$(grep " ${file}$" CHECKSUMS.txt | awk '{print $1}')
  actual=$(sha256sum "$file" | awk '{print $1}')
  if [ "$expected" != "$actual" ]; then
    echo "checksum mismatch for $file"
    echo "expected $expected"
    echo "actual   $actual"
    exit 1
  fi
  install -m 0755 "$file" "$HOME/.gno/bin/$name"
  echo "installed $name"
done
export PATH="$HOME/.gno/bin:$PATH"
gno version
gnokey version
gnodev --help | head -n 5
