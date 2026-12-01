-- RLS smoke test (run after 00_supabase_stubs.sql + migrations/0001_init.sql on a scratch DB).
grant usage on schema public to authenticated;
grant all on all tables in schema public to authenticated;
insert into auth.users values ('11111111-1111-1111-1111-111111111111'),('22222222-2222-2222-2222-222222222222');
set role authenticated;
set request.jwt.claim.sub = '11111111-1111-1111-1111-111111111111';
insert into save_snapshots(slot, turn, state) values ('autosave', 3, '{"turn":3}');
insert into save_snapshots(slot, turn, state) values ('autosave', 4, '{"turn":4}') on conflict (owner_id, slot) do update set state = excluded.state, turn = excluded.turn;
insert into games(host_id) values ('11111111-1111-1111-1111-111111111111');
insert into game_players(game_id, player_id, seat, faction_id) select id, auth.uid(), 0, 'red_ants' from games;
insert into turn_actions(game_id, turn, action_type) select id, 1, 'end_turn' from games;
select 'user1 sees saves', count(*) from save_snapshots;
set request.jwt.claim.sub = '22222222-2222-2222-2222-222222222222';
select 'user2 sees saves (expect 0)', count(*) from save_snapshots;
select 'user2 sees actions (expect 0)', count(*) from turn_actions;
