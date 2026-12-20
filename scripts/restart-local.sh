#!/usr/bin/env bash
# Rebuilds and restarts the local site on port 3100 (development helper).
# Stops only the server this script started (tracked in .next-local.pid).
set -euo pipefail
cd "$(dirname "$0")/.."
PIDFILE=.next-local.pid
if [ -f "$PIDFILE" ]; then kill "$(cat "$PIDFILE")" 2>/dev/null || true; rm -f "$PIDFILE"; sleep 1; fi
npm run -s build >/tmp/next-build.log 2>&1 || { tail -30 /tmp/next-build.log; exit 1; }
nohup npx next start frontend -p 3100 >/tmp/next.log 2>&1 &
echo $! > "$PIDFILE"
for _ in $(seq 1 40); do curl -sf -o /dev/null http://localhost:3100/ && exit 0; sleep 0.5; done
echo "server did not start"; tail -20 /tmp/next.log; exit 1
