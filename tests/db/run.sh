#!/usr/bin/env bash
# Spins up a throwaway Postgres 16, applies stubs + migration, runs rls_test.sql.
set -euo pipefail
if [ "$(id -u)" = 0 ]; then exec runuser -u "${PG_RUN_AS:-claude}" -- bash "$0" "$@"; fi
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
PGBIN=/usr/lib/postgresql/16/bin
TMP="$(mktemp -d)"
trap '$PGBIN/pg_ctl -D "$TMP/data" stop -m fast >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
$PGBIN/initdb -D "$TMP/data" -U postgres -A trust >/dev/null
$PGBIN/pg_ctl -D "$TMP/data" -o "-k $TMP -p 55432 -c listen_addresses=''" -l "$TMP/log" start >/dev/null
PSQL="psql -h $TMP -p 55432 -U postgres -d postgres -v ON_ERROR_STOP=1 -q"
$PSQL -f "$HERE/stubs.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do $PSQL -f "$f"; done
$PSQL -f "$HERE/rls_test.sql"
