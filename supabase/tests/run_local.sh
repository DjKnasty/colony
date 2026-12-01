#!/usr/bin/env bash
# Run the SQL tests against a scratch database on a local vanilla Postgres
# (Supabase stand-ins from 00_supabase_stubs.sql). Never point this at a real project.
#   supabase/tests/run_local.sh            (uses sudo -u postgres psql)
#   PSQL="psql -h localhost -U postgres" supabase/tests/run_local.sh
set -euo pipefail
cd "$(dirname "$0")/.."
PSQL="${PSQL:-sudo -u postgres psql}"
DB="${DB:-colony_test_$$}"
$PSQL -q -c "create database $DB" >/dev/null
trap '$PSQL -q -c "drop database if exists $DB" >/dev/null' EXIT
run() { $PSQL -q -v ON_ERROR_STOP=1 -d "$DB" -f "$1"; }
# Roles are cluster-wide: create them once, then load the stubs without the role lines.
$PSQL -q -d "$DB" -c "do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if; end \$\$;"
grep -v '^create role' tests/00_supabase_stubs.sql | $PSQL -q -v ON_ERROR_STOP=1 -d "$DB"
run migrations/0001_init.sql
run tests/01_rls_smoke.sql
run migrations/0002_lobby.sql
run tests/02_lobby.sql
