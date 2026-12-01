-- Lobby RPC test. Run after 00_supabase_stubs.sql + 0001_init.sql + 0002_lobby.sql
-- on a scratch DB (see supabase/tests/run_local.sh). Fails loudly (ON_ERROR_STOP).
\set ON_ERROR_STOP on
\o /dev/null
grant usage on schema public to authenticated;
grant all on all tables in schema public to authenticated;

create function pg_temp.expect_error(stmt text, pattern text) returns void language plpgsql as $$
begin
  execute stmt;
  raise exception 'EXPECTED ERROR matching "%" but statement succeeded: %', pattern, stmt;
exception when others then
  if sqlerrm like 'EXPECTED ERROR%' then raise; end if;
  if sqlerrm !~* pattern then raise exception 'wrong error for %: got "%", wanted /%/', stmt, sqlerrm, pattern; end if;
end $$;
create function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'CHECK FAILED: %', what; end if;
  raise notice 'ok   %', what;
end $$;
create function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', u, false); end $$;
grant execute on all functions in schema pg_temp to authenticated;

insert into auth.users values
  ('aaaaaaaa-0000-0000-0000-000000000001'), ('aaaaaaaa-0000-0000-0000-000000000002'),
  ('aaaaaaaa-0000-0000-0000-000000000003'), ('aaaaaaaa-0000-0000-0000-000000000004');
create temp table t (k text primary key, v text);
grant all on t to authenticated;

set role authenticated;

-- signed-out callers are rejected
select pg_temp.as_user('');
select pg_temp.expect_error($$select public.create_lobby()$$, 'not signed in');

-- A (host) creates a private 2-player lobby as Red Ants
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
insert into t select 'game', id::text from public.create_lobby('red_ants', 2, false, '{}');
insert into t select 'code', invite_code from public.games where id = (select v::uuid from t where k = 'game');
select pg_temp.check((select v from t where k = 'code') ~ '^[A-Z2-9]{6}$', 'invite code is 6 readable chars');
select pg_temp.check((select count(*) = 1 from public.game_players), 'host seated at creation');
select pg_temp.expect_error($$insert into public.game_players(game_id, player_id, seat, faction_id)
  select v::uuid, auth.uid(), 1, 'leafcutters' from t where k = 'game'$$, 'row-level security');

-- B can't see the private lobby by browsing
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000002');
select pg_temp.check((select count(*) = 0 from public.games), 'private lobby hidden from non-members');
select pg_temp.check((select count(*) = 0 from public.list_open_lobbies()), 'private lobby not listed');
select pg_temp.expect_error($$select public.join_lobby('ZZZZZZ')$$, 'invalid invite code');
select pg_temp.expect_error($$select public.join_lobby((select v from t where k='code'), 'red_ants')$$, 'already taken');

-- B joins by code (lowercase + spaces tolerated); gets seat 1 + the free faction
select pg_temp.check((select seat = 1 and faction_id = 'leafcutters' from public.join_lobby(' ' || lower((select v from t where k='code')) || ' ')),
  'join by code -> seat 1, leafcutters');
select pg_temp.check((select seat = 1 from public.join_lobby((select v from t where k='code'))), 'join is idempotent');
select pg_temp.check((select count(*) = 1 from public.games), 'member now sees the game');
select pg_temp.check((select jsonb_array_length(public.lobby_state((select v::uuid from t where k='game'))->'players') = 2), 'lobby_state lists 2 players');

-- C can't join a full lobby
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000003');
select pg_temp.expect_error($$select public.join_lobby((select v from t where k='code'))$$, 'lobby is full');
select pg_temp.expect_error($$select public.lobby_state((select v::uuid from t where k='game'))$$, 'not a member');
select pg_temp.expect_error($$select public.set_ready((select v::uuid from t where k='game'), true)$$, 'not in this lobby');

-- Seat/faction rules
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000002');
select pg_temp.expect_error($$select public.pick_seat_faction((select v::uuid from t where k='game'), 0, null)$$, 'seat 0 taken');
select pg_temp.expect_error($$select public.pick_seat_faction((select v::uuid from t where k='game'), 5, null)$$, 'out of range');
select pg_temp.expect_error($$select public.pick_seat_faction((select v::uuid from t where k='game'), null, 'red_ants')$$, 'already taken');
select pg_temp.expect_error($$select public.pick_seat_faction((select v::uuid from t where k='game'), null, 'Bad Faction!')$$, 'check constraint');

-- Start rules: only host, everyone ready
select pg_temp.expect_error($$select public.start_game((select v::uuid from t where k='game'))$$, 'only the host');
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.expect_error($$select public.start_game((select v::uuid from t where k='game'))$$, 'not everyone is ready');
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000002');
select pg_temp.check((select is_ready from public.set_ready((select v::uuid from t where k='game'), true)), 'B ready');
select pg_temp.check((select not is_ready from public.pick_seat_faction((select v::uuid from t where k='game'), null, 'leafcutters')), 'changing pick resets ready');
select public.set_ready((select v::uuid from t where k='game'), true);
update public.games set status = 'active' where id = (select v::uuid from t where k='game');  -- silently 0 rows under RLS (not host)
select pg_temp.check((select status = 'lobby' from public.games where id = (select v::uuid from t where k='game')), 'non-host cannot flip status');

select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.check((select status = 'active' and started_at is not null from public.start_game((select v::uuid from t where k='game'))), 'host starts game');
select pg_temp.check((select count(*) = 2 from public.colonies where game_id = (select v::uuid from t where k='game')), 'one colony per seat');
select pg_temp.check((select string_agg(local_id || ':' || faction_id, ',' order by local_id) = 'col1:red_ants,col2:leafcutters'
  from public.colonies where game_id = (select v::uuid from t where k='game')), 'colonies col1/col2 match seats + factions');
select pg_temp.expect_error($$select public.join_lobby((select v from t where k='code'))$$, 'not in lobby');
select pg_temp.expect_error($$select public.set_ready((select v::uuid from t where k='game'), false)$$, 'not in lobby');

-- Public lobby browsing + host leaving abandons
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000003');
insert into t select 'pub', id::text from public.create_lobby('leafcutters', 4, true, '{"min_players": 2}');
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000004');
select pg_temp.check((select count(*) = 1 and bool_and(players = 1 and factions = '{leafcutters}') from public.list_open_lobbies()), 'public lobby listed with roster');
select pg_temp.check((select faction_id = 'red_ants' from public.join_lobby((select invite_code from public.games where id = (select v::uuid from t where k='pub')))), 'D joins public lobby, gets red_ants');
select public.leave_lobby((select v::uuid from t where k='pub'));
select pg_temp.check((select count(*) = 1 from public.list_open_lobbies()), 'D left; lobby still open');
select pg_temp.as_user('aaaaaaaa-0000-0000-0000-000000000003');
select public.leave_lobby((select v::uuid from t where k='pub'));
select pg_temp.check((select count(*) = 0 from public.list_open_lobbies()), 'host left -> lobby abandoned, unlisted');

reset role;
\o
\t on
select 'LOBBY TESTS PASSED';
