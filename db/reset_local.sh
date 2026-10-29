#!/bin/bash
# Yerel test veritabanini sifirdan kurar (shim + sema + seed). Linux + yerel PostgreSQL (postgres kullanicisi) gerektirir.
D="$(cd "$(dirname "$0")" && pwd)"
su postgres -c "psql -q -c 'drop database if exists depo' -c 'create database depo'" 2>/dev/null
for f in 00_local_supabase_shim.sql 01_schema.sql 02_seed.sql; do
  su postgres -c "psql -q -v ON_ERROR_STOP=1 -d depo -f $D/$f" || { echo "HATA: $f"; exit 1; }
done
echo "Veritabani hazir."
