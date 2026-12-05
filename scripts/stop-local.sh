#!/bin/sh
if [ -f /tmp/velport-gnodev.pid ]; then
  kill "$(cat /tmp/velport-gnodev.pid)" 2>/dev/null || true
fi
echo stopped
