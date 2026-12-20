#!/usr/bin/env bash
# Starts a throwaway local PostgreSQL 16 cluster for development and tests.
# Prints the DATABASE_URL to use. Data lives in .pgdata/ (git-ignored).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGDATA="$ROOT/.pgdata"
PORT="${WOS_LOCAL_PG_PORT:-54329}"
BIN="$(pg_config --bindir 2>/dev/null || echo /usr/lib/postgresql/16/bin)"
[ -x "$BIN/initdb" ] || BIN=/usr/lib/postgresql/16/bin

run() {
  if [ "$(id -u)" = "0" ]; then runuser -u postgres -- "$@"; else "$@"; fi
}

if [ ! -d "$PGDATA" ]; then
  mkdir -p "$PGDATA"
  [ "$(id -u)" = "0" ] && chown postgres "$PGDATA"
  run "$BIN/initdb" -D "$PGDATA" -U wos --auth=trust >/dev/null
fi
if ! run "$BIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
  run "$BIN/pg_ctl" -D "$PGDATA" -o "-p $PORT -k /tmp -c listen_addresses=localhost" -l "$PGDATA/server.log" start >/dev/null
  sleep 1
fi
for db in wos wos_test; do
  run "$BIN/psql" -h localhost -p "$PORT" -U wos -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$db'" | grep -q 1 \
    || run "$BIN/createdb" -h localhost -p "$PORT" -U wos "$db"
done
echo "DATABASE_URL=postgres://wos@localhost:$PORT/wos"
echo "TEST_DATABASE_URL=postgres://wos@localhost:$PORT/wos_test"
