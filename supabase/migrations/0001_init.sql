-- Colony: initial schema (save/load + multiplayer-ready match state).
-- Apply with the Supabase CLI:  supabase db push   (or paste into SQL editor).
-- Security model: the game ships only the anon key; every table has RLS keyed
-- to auth.uid(). Authoritative turn resolution (later) should run in an Edge
-- Function / server with the service_role key, which bypasses RLS.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Profiles (1:1 with auth.users; anonymous users get one too)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  display_name  text not null default 'Queen',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Games / matches
-- ---------------------------------------------------------------------------
create type public.game_status as enum ('lobby', 'active', 'finished', 'abandoned');

create table public.games (
  id              uuid primary key default gen_random_uuid(),
  host_id         uuid not null references public.profiles(id) on delete cascade,
  status          public.game_status not null default 'lobby',
  mode            text not null default 'skirmish',      -- skirmish | hotseat | online
  map_seed        bigint not null default (floor(random() * 2147483647))::bigint,
  map_radius      int not null default 7,
  settings        jsonb not null default '{}'::jsonb,
  schema_version  int not null default 1,                -- World.SCHEMA_VERSION
  state_version   int not null default 0,                -- bumps per resolved turn (optimistic concurrency)
  current_turn    int not null default 1,
  current_phase   smallint not null default 0,           -- TurnPhase.Phase
  current_tick    bigint not null default 0,
  max_players     smallint not null default 2 check (max_players between 1 and 8),
  winner_id       uuid references public.profiles(id),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index games_host_idx   on public.games (host_id);
create index games_status_idx on public.games (status) where status in ('lobby', 'active');

create table public.game_players (
  game_id     uuid not null references public.games(id) on delete cascade,
  player_id   uuid not null references public.profiles(id) on delete cascade,
  seat        smallint not null,
  faction_id  text not null,                              -- data/factions.json id
  is_ready    boolean not null default false,
  ended_turn  int not null default 0,                     -- last turn this player ended (simultaneous turns)
  joined_at   timestamptz not null default now(),
  primary key (game_id, player_id),
  unique (game_id, seat)
);
create index game_players_player_idx on public.game_players (player_id);

-- Membership helper used by RLS (security definer avoids recursive RLS).
create or replace function public.is_game_member(g uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.game_players gp where gp.game_id = g and gp.player_id = auth.uid())
      or exists (select 1 from public.games ga where ga.id = g and ga.host_id = auth.uid());
$$;

-- ---------------------------------------------------------------------------
-- Colonies (one per seat; AI colonies have owner_id null)
-- ---------------------------------------------------------------------------
create table public.colonies (
  id            uuid primary key default gen_random_uuid(),
  game_id       uuid not null references public.games(id) on delete cascade,
  local_id      text not null,                            -- World colony id, e.g. 'col1'
  owner_id      uuid references public.profiles(id) on delete set null,
  faction_id    text not null,
  resources     jsonb not null default '{}'::jsonb,       -- {"sugar":..,"protein":..,"material":..,"larvae":..,"knowledge":..}
  entrance_q    int not null default 0,
  entrance_r    int not null default 0,
  government_id text,
  research      jsonb not null default '{}'::jsonb,
  state         jsonb not null default '{}'::jsonb,       -- chambers, brood_queue, diplomacy... (Colony.to_dict extras)
  updated_turn  int not null default 0,
  updated_at    timestamptz not null default now(),
  unique (game_id, local_id)
);
create index colonies_game_idx  on public.colonies (game_id);
create index colonies_owner_idx on public.colonies (owner_id);

-- Members stored aggregated per caste (individuals live in snapshots/state jsonb).
create table public.colony_castes (
  colony_id  uuid not null references public.colonies(id) on delete cascade,
  caste_id   text not null,                               -- data/castes.json id
  count      int not null default 0 check (count >= 0),
  data       jsonb not null default '{}'::jsonb,          -- e.g. per-member hp/positions if needed
  primary key (colony_id, caste_id)
);

-- ---------------------------------------------------------------------------
-- Resource nodes on the hex map
-- ---------------------------------------------------------------------------
create table public.resource_nodes (
  id          uuid primary key default gen_random_uuid(),
  game_id     uuid not null references public.games(id) on delete cascade,
  local_id    text not null,
  type        text not null check (type in ('sugar', 'protein', 'material')),
  q           int not null,
  r           int not null,
  layer       smallint not null default 0,               -- 0 surface, 1 underground
  amount      real not null default 0,
  max_amount  real not null default 0,
  regen       real not null default 0,
  unique (game_id, local_id)
);
create index resource_nodes_game_idx on public.resource_nodes (game_id);
create index resource_nodes_pos_idx  on public.resource_nodes (game_id, layer, q, r);

-- ---------------------------------------------------------------------------
-- Save snapshots: full World.to_dict() JSON (single-player + MP checkpoints)
-- ---------------------------------------------------------------------------
create table public.save_snapshots (
  id              uuid primary key default gen_random_uuid(),
  owner_id        uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  game_id         uuid references public.games(id) on delete set null,
  slot            text not null default 'autosave',
  turn            int not null default 0,
  tick            bigint not null default 0,
  state_version   int not null default 0,
  schema_version  int not null default 1,
  state           jsonb not null,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (owner_id, slot)                                  -- client upserts on this
);
create index save_snapshots_game_idx on public.save_snapshots (game_id);

-- ---------------------------------------------------------------------------
-- Turn / action log (lockstep-style multiplayer, replays, anti-cheat audit)
-- ---------------------------------------------------------------------------
create table public.turn_actions (
  id           bigint generated always as identity primary key,
  game_id      uuid not null references public.games(id) on delete cascade,
  player_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  turn         int not null,
  seq          int not null default 0,
  action_type  text not null,                              -- 'queue_brood', 'move_column', 'end_turn', ...
  payload      jsonb not null default '{}'::jsonb,
  created_at   timestamptz not null default now(),
  unique (game_id, turn, player_id, seq)
);
create index turn_actions_game_turn_idx on public.turn_actions (game_id, turn);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

create trigger profiles_touch       before update on public.profiles       for each row execute function public.touch_updated_at();
create trigger games_touch          before update on public.games          for each row execute function public.touch_updated_at();
create trigger colonies_touch       before update on public.colonies       for each row execute function public.touch_updated_at();
create trigger save_snapshots_touch before update on public.save_snapshots for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.games          enable row level security;
alter table public.game_players   enable row level security;
alter table public.colonies       enable row level security;
alter table public.colony_castes  enable row level security;
alter table public.resource_nodes enable row level security;
alter table public.save_snapshots enable row level security;
alter table public.turn_actions   enable row level security;

-- profiles: anyone signed in can read names; you edit only yourself.
create policy profiles_read   on public.profiles for select to authenticated using (true);
create policy profiles_update on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- games: members read; host creates/updates; open lobbies are discoverable.
create policy games_read   on public.games for select to authenticated
  using (public.is_game_member(id) or status = 'lobby');
create policy games_insert on public.games for insert to authenticated with check (host_id = auth.uid());
create policy games_update on public.games for update to authenticated
  using (host_id = auth.uid()) with check (host_id = auth.uid());
create policy games_delete on public.games for delete to authenticated using (host_id = auth.uid());

-- game_players: members see the roster; you join/leave/ready only as yourself.
create policy gp_read   on public.game_players for select to authenticated using (public.is_game_member(game_id));
create policy gp_join   on public.game_players for insert to authenticated with check (player_id = auth.uid());
create policy gp_update on public.game_players for update to authenticated using (player_id = auth.uid()) with check (player_id = auth.uid());
create policy gp_leave  on public.game_players for delete to authenticated using (player_id = auth.uid());

-- colonies: members read all colonies in their game (TODO: fog-of-war view/RPC);
-- you write only your own; the host may write AI colonies (owner_id null).
create policy colonies_read  on public.colonies for select to authenticated using (public.is_game_member(game_id));
create policy colonies_write on public.colonies for all to authenticated
  using (owner_id = auth.uid() or (owner_id is null and exists (select 1 from public.games g where g.id = game_id and g.host_id = auth.uid())))
  with check (owner_id = auth.uid() or (owner_id is null and exists (select 1 from public.games g where g.id = game_id and g.host_id = auth.uid())));

create policy castes_read  on public.colony_castes for select to authenticated
  using (exists (select 1 from public.colonies c where c.id = colony_id and public.is_game_member(c.game_id)));
create policy castes_write on public.colony_castes for all to authenticated
  using (exists (select 1 from public.colonies c where c.id = colony_id and c.owner_id = auth.uid()))
  with check (exists (select 1 from public.colonies c where c.id = colony_id and c.owner_id = auth.uid()));

-- resource nodes: members read; host writes (until server-authoritative sim).
create policy nodes_read  on public.resource_nodes for select to authenticated using (public.is_game_member(game_id));
create policy nodes_write on public.resource_nodes for all to authenticated
  using (exists (select 1 from public.games g where g.id = game_id and g.host_id = auth.uid()))
  with check (exists (select 1 from public.games g where g.id = game_id and g.host_id = auth.uid()));

-- save snapshots: strictly private to the owner.
create policy saves_owner on public.save_snapshots for all to authenticated
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- turn actions: members read the game's log; you append only your own actions
-- to games you're in. No update/delete (append-only log).
create policy actions_read   on public.turn_actions for select to authenticated using (public.is_game_member(game_id));
create policy actions_insert on public.turn_actions for insert to authenticated
  with check (player_id = auth.uid() and public.is_game_member(game_id));

-- ---------------------------------------------------------------------------
-- Realtime: clients subscribe to their game's action log + game row.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table public.turn_actions;
alter publication supabase_realtime add table public.games;
