-- Lock lobby helpers so the anon role cannot call them, and pin search_path
-- on touch_updated_at (the Supabase linter flags a mutable search_path).
--
-- 0001 and 0002 are already applied on the Colony project. This file is the
-- next migration only. Do not run it from the app; apply it in the SQL editor
-- or with `supabase db push` when you mean to.
--
-- Postgres grants EXECUTE to PUBLIC by default, and PUBLIC includes anon, so
-- revoking anon alone would not block handle_new_user or is_game_member.
-- Those two are revoked from PUBLIC as well. is_game_member stays callable by
-- authenticated, because row level security policies call it. handle_new_user
-- is only a trigger. The eight lobby RPCs were already revoked from PUBLIC
-- and granted to authenticated in 0002; anon may still hold a direct grant
-- from Supabase default privileges, so that grant is removed here.

revoke execute on function public.create_lobby(text, int, boolean, jsonb) from anon;
revoke execute on function public.join_lobby(text, text) from anon;
revoke execute on function public.set_ready(uuid, boolean) from anon;
revoke execute on function public.pick_seat_faction(uuid, int, text) from anon;
revoke execute on function public.leave_lobby(uuid) from anon;
revoke execute on function public.start_game(uuid) from anon;
revoke execute on function public.list_open_lobbies(int) from anon;
revoke execute on function public.lobby_state(uuid) from anon;

revoke execute on function public.handle_new_user() from public, anon;
revoke execute on function public.is_game_member(uuid) from public, anon;
grant execute on function public.is_game_member(uuid) to authenticated;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end
$$;
