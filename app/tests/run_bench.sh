#!/bin/bash
# Yerel performans olcumu: PostgreSQL + PostgREST baslat -> DB sifirla -> bench.py
HERE="$(cd "$(dirname "$0")" && pwd)"; ROOT="$HERE/../.."; PGRST_BIN="${PGRST_BIN:-/tmp/postgrest}"
service postgresql start >/dev/null 2>&1 || true
for i in $(seq 1 20); do su postgres -c "psql -qc 'select 1'" >/dev/null 2>&1 && break; sleep 1; done
"$ROOT/db/reset_local.sh" >/dev/null 2>&1; pkill postgrest 2>/dev/null
"$PGRST_BIN" "$HERE/pgrst.local.conf" > /tmp/pgrst.log 2>&1 & P=$!
for i in $(seq 1 20); do curl -s -o /dev/null http://127.0.0.1:3001/ && break; sleep 1; done
python3 "$HERE/bench.py"; RC=$?; kill $P 2>/dev/null; exit $RC
