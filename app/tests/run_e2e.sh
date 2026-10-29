#!/bin/bash
# Yerel uctan uca test: PostgreSQL + PostgREST baslat -> DB sifirla -> testleri calistir
# Gereksinim: PostgREST ikilisi (https://github.com/PostgREST/postgrest/releases, v16.5 ile denendi). Yolu: PGRST_BIN
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."
PGRST_BIN="${PGRST_BIN:-/tmp/postgrest}"
service postgresql start >/dev/null 2>&1 || true
for i in $(seq 1 20); do su postgres -c "psql -qc 'select 1'" >/dev/null 2>&1 && break; sleep 1; done
su postgres -c "psql -qc \"alter user postgres password 'localtest'\"" >/dev/null 2>&1 || true
"$ROOT/db/reset_local.sh" 2>/dev/null
pkill postgrest 2>/dev/null || true
"$PGRST_BIN" "$HERE/pgrst.local.conf" > /tmp/pgrst.log 2>&1 &
PGRST=$!
for i in $(seq 1 20); do curl -s -o /dev/null http://127.0.0.1:3001/ && break; sleep 1; done
cd "$ROOT/app"
set +e; npx tsx tests/api_e2e.ts; RC=$?
kill $PGRST 2>/dev/null
exit $RC
