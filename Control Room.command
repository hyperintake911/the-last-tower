#!/bin/zsh
# Double-click to open the Control Room. Close this window to stop it.
cd "$(dirname "$0")"
if ! curl -s -o /dev/null http://127.0.0.1:4190/api/overview; then
  node scripts/control.mjs 4190 &
  for i in {1..20}; do curl -s -o /dev/null http://127.0.0.1:4190/ && break; sleep 0.3; done
fi
open http://127.0.0.1:4190/
wait
