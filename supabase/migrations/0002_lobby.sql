-- Colony: lobby / match-join (invite codes, seats, factions, ready, start).
-- Builds on 0001_init.sql. Lobby writes go through SECURITY DEFINER RPCs that
-- validate everything server-side; clients can no longer insert/update
-- game_players rows directly (that let anyone join any game by id).
--
-- Client calls (PostgREST):  POST /rest/v1/rpc/<name>  with the user's JWT.
--   create_lobby(p_faction, p_max_players, p_is_public, p_settings) -> games row
--   join_lobby(p_code, p_faction)                                   -> game_players row
--   set_ready(p_game, p_ready)                                      -> game_players row
--   pick_seat_faction(p_game, p_seat, p_faction)                    -> game_players row
--   leave_lobby(p_game)                                             -> void
--   start_game(p_game)                                              -> games row
--   list_open_lobbies(p_limit)                                      -> setof lobby rows
--   lobby_state(p_game)                                             -> jsonb {game, players}

-- ---------------------------------------------------------------------------
-- Schema additions
-- ---------------------------------------------------------------------------
-- Invite codes: 6 chars, no look-alikes (0/O, 1/I/L), easy to read aloud on a phone.
create or replace function public.gen_invite_code()
returns text language plpgsql volatile set search_path = public as $$
declare
  alphabet constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  code text;
begin
  loop
    code := '';
    for i in 1..6 loop
      code := code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from public.games where invite_code = code);
  end loop;
  return code;
end $$;

alter table public.games
  add column invite_code text,
  add column is_public   boolean not null default false,   -- listed in list_open_lobbies()
  add column started_at  timestamptz;
update public.games set invite_code = public.gen_invite_code() where invite_code is null;
alter table public.games
  alter column invite_code set default public.gen_invite_code(),
  alter column invite_code set not null,
  add constraint games_invite_code_fmt check (invite_code ~ '^[A-Z2-9]{6}$');
create unique index games_invite_code_idx on public.games (invite_code);

alter table public.game_players
  add constraint game_players_faction_fmt check (faction_id ~ '^[a-z][a-z0-9_]{1,31}$'),
  add constraint game_players_seat_range check (seat between 0 and 7);

-- ---------------------------------------------------------------------------
-- RLS tightening
-- ---------------------------------------------------------------------------
-- Private lobbies are found by invite code (via RPC), not by browsing.
drop policy games_read on public.games;
create policy games_read on public.games for select to authenticated
  using (public.is_game_member(id) or (status = 'lobby' and is_public));
-- Host may still edit settings, but only while in the lobby; status changes go
-- through start_game() (the RPC bypasses RLS as definer).
drop policy games_update on public.games;
create policy games_update on public.games for update to authenticated
  using (host_id = auth.uid() and status = 'lobby')
  with check (host_id = auth.uid() and status = 'lobby');

-- Roster writes only via RPCs below (no direct insert/update).
drop policy gp_join on public.game_players;
drop policy gp_update on public.game_players;
-- gp_leave (delete own row) and gp_read stay.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public._require_uid()
returns uuid language plpgsql stable set search_path = public as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'not signed in' using errcode = '28000'; end if;
  return u;
end $$;

-- Lock a game row and assert it's an open lobby.
create or replace function public._lobby_for_update(p_game uuid)
returns public.games language plpgsql set search_path = public as $$
declare g public.games;
begin
  select * into g from public.games where id = p_game for update;
  if not found then raise exception 'game not found' using errcode = 'P0002'; end if;
  if g.status <> 'lobby' then raise exception 'game is not in lobby (status %)', g.status using errcode = '55000'; end if;
  return g;
end $$;

create or replace function public._faction_taken(p_game uuid, p_faction text, p_except uuid)
returns boolean language sql stable set search_path = public as $$
  select exists (select 1 from public.game_players
                 where game_id = p_game and faction_id = p_faction and player_id <> coalesce(p_except, '00000000-0000-0000-0000-000000000000'::uuid));
$$;

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------
create or replace function public.create_lobby(
  p_faction text default 'red_ants',
  p_max_players int default 2,
  p_is_public boolean default false,
  p_settings jsonb default '{}'::jsonb)
returns public.games language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._require_uid();
  g public.games;
begin
  insert into public.profiles (id) values (u) on conflict do nothing;
  insert into public.games (host_id, mode, max_players, is_public, settings)
    values (u, 'online', p_max_players, p_is_public, coalesce(p_settings, '{}'::jsonb))
    returning * into g;
  insert into public.game_players (game_id, player_id, seat, faction_id) values (g.id, u, 0, p_faction);
  return g;
end $$;

create or replace function public.join_lobby(p_code text, p_faction text default null)
returns public.game_players language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._require_uid();
  gid uuid;
  g public.games;
  me public.game_players;
  free_seat int;
  fac text := p_faction;
begin
  select id into gid from public.games where invite_code = upper(trim(p_code));
  if gid is null then raise exception 'invalid invite code' using errcode = 'P0002'; end if;
  g := public._lobby_for_update(gid);
  select * into me from public.game_players where game_id = g.id and player_id = u;
  if found then return me; end if;                               -- idempotent re-join
  if (select count(*) from public.game_players where game_id = g.id) >= g.max_players then
    raise exception 'lobby is full' using errcode = '53400';
  end if;
  select s into free_seat from generate_series(0, g.max_players - 1) s
    where not exists (select 1 from public.game_players where game_id = g.id and seat = s) order by s limit 1;
  if fac is null then                                             -- default: first faction nobody has
    select f into fac from unnest(array['red_ants', 'leafcutters']) f
      where not public._faction_taken(g.id, f, null) limit 1;
    fac := coalesce(fac, 'red_ants');
  elsif public._faction_taken(g.id, fac, null) then
    raise exception 'faction % already taken', fac using errcode = '23505';
  end if;
  insert into public.profiles (id) values (u) on conflict do nothing;
  insert into public.game_players (game_id, player_id, seat, faction_id)
    values (g.id, u, free_seat, fac) returning * into me;
  return me;
end $$;

create or replace function public.set_ready(p_game uuid, p_ready boolean default true)
returns public.game_players language plpgsql security definer set search_path = public as $$
declare u uuid := public._require_uid(); g public.games; me public.game_players;
begin
  g := public._lobby_for_update(p_game);
  update public.game_players set is_ready = p_ready where game_id = g.id and player_id = u returning * into me;
  if not found then raise exception 'not in this lobby' using errcode = '42501'; end if;
  return me;
end $$;

-- Change seat and/or faction (null = keep). Resets your ready flag.
create or replace function public.pick_seat_faction(p_game uuid, p_seat int default null, p_faction text default null)
returns public.game_players language plpgsql security definer set search_path = public as $$
declare u uuid := public._require_uid(); g public.games; me public.game_players;
begin
  g := public._lobby_for_update(p_game);
  select * into me from public.game_players where game_id = g.id and player_id = u;
  if not found then raise exception 'not in this lobby' using errcode = '42501'; end if;
  if p_seat is not null then
    if p_seat < 0 or p_seat >= g.max_players then raise exception 'seat out of range' using errcode = '22003'; end if;
    if exists (select 1 from public.game_players where game_id = g.id and seat = p_seat and player_id <> u) then
      raise exception 'seat % taken', p_seat using errcode = '23505';
    end if;
  end if;
  if p_faction is not null and public._faction_taken(g.id, p_faction, u) then
    raise exception 'faction % already taken', p_faction using errcode = '23505';
  end if;
  update public.game_players
     set seat = coalesce(p_seat, seat), faction_id = coalesce(p_faction, faction_id), is_ready = false
   where game_id = g.id and player_id = u returning * into me;
  return me;
end $$;

-- Leave a lobby. If the host leaves, the lobby is abandoned.
create or replace function public.leave_lobby(p_game uuid)
returns void language plpgsql security definer set search_path = public as $$
declare u uuid := public._require_uid(); g public.games;
begin
  g := public._lobby_for_update(p_game);
  delete from public.game_players where game_id = g.id and player_id = u;
  if g.host_id = u then
    update public.games set status = 'abandoned' where id = g.id;
  end if;
end $$;

-- Host starts the match: everyone ready, at least settings.min_players (default 2).
-- Creates one colonies row per seat (local_id col1..colN, matching WorldFactory).
create or replace function public.start_game(p_game uuid)
returns public.games language plpgsql security definer set search_path = public as $$
declare
  u uuid := public._require_uid();
  g public.games;
  n int;
  min_players int;
begin
  g := public._lobby_for_update(p_game);
  if g.host_id <> u then raise exception 'only the host can start' using errcode = '42501'; end if;
  select count(*) into n from public.game_players where game_id = g.id;
  min_players := coalesce((g.settings ->> 'min_players')::int, least(2, g.max_players));
  if n < min_players then raise exception 'need at least % players (have %)', min_players, n using errcode = '55000'; end if;
  if exists (select 1 from public.game_players where game_id = g.id and not is_ready and player_id <> g.host_id) then
    raise exception 'not everyone is ready' using errcode = '55000';
  end if;
  insert into public.colonies (game_id, local_id, owner_id, faction_id)
    select g.id, 'col' || (seat + 1), player_id, faction_id from public.game_players where game_id = g.id
    on conflict (game_id, local_id) do nothing;
  update public.games set status = 'active', started_at = now(), current_turn = 1, current_phase = 0
   where id = g.id returning * into g;
  return g;
end $$;

-- Public lobby browser (private lobbies are join-by-code only).
create or replace function public.list_open_lobbies(p_limit int default 20)
returns table (game_id uuid, invite_code text, host_name text, players int, max_players smallint,
               factions text[], created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select g.id, g.invite_code, p.display_name,
         (select count(*)::int from public.game_players gp where gp.game_id = g.id),
         g.max_players,
         array(select gp.faction_id from public.game_players gp where gp.game_id = g.id order by gp.seat),
         g.created_at
    from public.games g join public.profiles p on p.id = g.host_id
   where g.status = 'lobby' and g.is_public and auth.uid() is not null
     and (select count(*) from public.game_players gp where gp.game_id = g.id) < g.max_players
   order by g.created_at desc
   limit least(greatest(p_limit, 1), 100);
$$;

-- One-call lobby snapshot for the lobby screen (members only).
create or replace function public.lobby_state(p_game uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := public._require_uid();
begin
  if not public.is_game_member(p_game) then raise exception 'not a member' using errcode = '42501'; end if;
  return (
    select jsonb_build_object(
      'game', to_jsonb(g) - 'settings' || jsonb_build_object('settings', g.settings),
      'players', coalesce((select jsonb_agg(jsonb_build_object(
          'player_id', gp.player_id, 'display_name', p.display_name, 'seat', gp.seat,
          'faction_id', gp.faction_id, 'is_ready', gp.is_ready, 'is_host', gp.player_id = g.host_id,
          'is_you', gp.player_id = u) order by gp.seat)
        from public.game_players gp join public.profiles p on p.id = gp.player_id
        where gp.game_id = g.id), '[]'::jsonb))
    from public.games g where g.id = p_game);
end $$;

-- ---------------------------------------------------------------------------
-- Grants: RPCs callable by signed-in users only (anonymous sign-in counts).
-- ---------------------------------------------------------------------------
revoke all on function public.create_lobby(text, int, boolean, jsonb) from public;
revoke all on function public.join_lobby(text, text) from public;
revoke all on function public.set_ready(uuid, boolean) from public;
revoke all on function public.pick_seat_faction(uuid, int, text) from public;
revoke all on function public.leave_lobby(uuid) from public;
revoke all on function public.start_game(uuid) from public;
revoke all on function public.list_open_lobbies(int) from public;
revoke all on function public.lobby_state(uuid) from public;
revoke all on function public._lobby_for_update(uuid) from public;
revoke all on function public._faction_taken(uuid, text, uuid) from public;
revoke all on function public._require_uid() from public;
grant execute on function public.create_lobby(text, int, boolean, jsonb) to authenticated;
grant execute on function public.join_lobby(text, text) to authenticated;
grant execute on function public.set_ready(uuid, boolean) to authenticated;
grant execute on function public.pick_seat_faction(uuid, int, text) to authenticated;
grant execute on function public.leave_lobby(uuid) to authenticated;
grant execute on function public.start_game(uuid) to authenticated;
grant execute on function public.list_open_lobbies(int) to authenticated;
grant execute on function public.lobby_state(uuid) to authenticated;

-- Realtime: lobby screen listens for roster/ready changes.
alter publication supabase_realtime add table public.game_players;
