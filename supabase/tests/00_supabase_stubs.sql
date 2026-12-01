-- Local-only Supabase stand-ins so 0001_init.sql can be smoke-tested on vanilla Postgres 17.
-- Do NOT run against a real Supabase project (it already has these).
create role authenticated; create role anon;
create schema auth;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create publication supabase_realtime;
grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated;
