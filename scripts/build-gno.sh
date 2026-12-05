#!/bin/sh
set -eu
if [ ! -x "$HOME/sdk/go/bin/go" ]; then
  mkdir -p "$HOME/sdk"
  curl -fsSL -o /tmp/go.tgz https://go.dev/dl/go1.26.11.linux-amd64.tar.gz
  echo "9849f4e04ee35303714e34fbc3ac8ab44ea3e448a95aa182f91e3b9b79c710ec  /tmp/go.tgz" | sha256sum -c
  rm -rf "$HOME/sdk/go"
  tar -C "$HOME/sdk" -xzf /tmp/go.tgz
fi
export PATH="$HOME/sdk/go/bin:$PATH"
go version
cd "$HOME/gno-src"
make install.gno install.gnokey install.gnodev
export PATH="$(go env GOPATH)/bin:$PATH"
command -v gno
gno version
