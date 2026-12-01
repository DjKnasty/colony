#!/usr/bin/env bash
# End-to-end lobby test: Godot LobbyService -> SupabaseClient (HTTP) -> PostgREST -> Postgres,
# all local (no Supabase project needed). Requires: local Postgres 17 (sudo -u postgres),
# PostgREST binary (POSTGREST, default: postgrest on PATH), python3, godot.
#   supabase/tests/run_e2e.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
PSQL="${PSQL:-sudo -u postgres psql}"
POSTGREST="${POSTGREST:-postgrest}"
GODOT="${GODOT:-godot}"
DB="colony_e2e_$$"
PG_PORT="${PG_PORT:-5432}"; REST_PORT="${REST_PORT:-3911}"; GW_PORT="${GW_PORT:-3912}"
SECRET="local-test-jwt-secret-$(head -c 16 /dev/urandom | od -An -tx1 | tr -d ' \n')"
AUTH_PW="authpw$$"
PIDS=()
cleanup() { for p in "${PIDS[@]:-}"; do kill "$p" 2>/dev/null || true; done
  $PSQL -q -c "drop database if exists $DB" >/dev/null 2>&1 || true; }
trap cleanup EXIT

$PSQL -q -c "create database $DB" >/dev/null
$PSQL -q -d "$DB" >/dev/null <<SQL
do \$\$ begin
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'colony_authenticator') then create role colony_authenticator noinherit login; end if;
end \$\$;
alter role colony_authenticator password '$AUTH_PW';
grant anon, authenticated to colony_authenticator;
SQL
grep -v '^create role' supabase/tests/00_supabase_stubs.sql | $PSQL -q -v ON_ERROR_STOP=1 -d "$DB" >/dev/null
$PSQL -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0001_init.sql >/dev/null 2>&1
$PSQL -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/migrations/0002_lobby.sql >/dev/null 2>&1
# Supabase's default grants (RLS is the real gate) + two test users.
$PSQL -q -v ON_ERROR_STOP=1 -d "$DB" >/dev/null <<SQL
grant usage on schema public to anon, authenticated;
grant all on all tables in schema public to authenticated;
grant all on all sequences in schema public to authenticated;
insert into auth.users values ('bbbbbbbb-0000-0000-0000-000000000001'), ('bbbbbbbb-0000-0000-0000-000000000002');
SQL

PGRST_DB_URI="postgres://colony_authenticator:$AUTH_PW@127.0.0.1:$PG_PORT/$DB" PGRST_DB_SCHEMAS=public \
  PGRST_DB_ANON_ROLE=anon PGRST_JWT_SECRET="$SECRET" PGRST_SERVER_PORT=$REST_PORT PGRST_LOG_LEVEL=warn \
  "$POSTGREST" > /tmp/colony_postgrest.log 2>&1 & PIDS+=($!)
python3 supabase/tests/rest_v1_proxy.py $GW_PORT $REST_PORT & PIDS+=($!)
for i in $(seq 50); do curl -sf "http://127.0.0.1:$REST_PORT/" >/dev/null 2>&1 && break; sleep 0.2; done

SUPABASE_URL="http://127.0.0.1:$GW_PORT" SUPABASE_ANON_KEY="local-anon" COLONY_TEST_JWT_SECRET="$SECRET" \
  COLONY_TEST_USERS="bbbbbbbb-0000-0000-0000-000000000001,bbbbbbbb-0000-0000-0000-000000000002" \
  "$GODOT" --headless --path . --script res://tests/test_lobby.gd
