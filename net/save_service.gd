## SaveService (autoload "SaveService")
## Serializes the World to JSON; saves locally (user://saves/) and, when
## signed in, to Supabase save_snapshots. Local is always written first so
## phones can play offline. TODO: cloud/local conflict resolution by
## state_version + updated_at, autosave every N turns, slot list UI.
extends Node

const SAVE_DIR := "user://saves"

func local_path(slot: String) -> String:
	return "%s/%s.json" % [SAVE_DIR, slot.validate_filename()]

func save_local(world: World, slot: String = "autosave") -> bool:
	var ok := WorldSerializer.write_file(world, local_path(slot))
	EventBus.game_saved.emit("local", ok)
	return ok

func load_local(slot: String = "autosave") -> World:
	var w := WorldSerializer.read_file(local_path(slot))
	EventBus.game_loaded.emit("local", w != null)
	return w

func has_local(slot: String = "autosave") -> bool:
	return FileAccess.file_exists(local_path(slot))

## Coroutine. Returns true on success. No-op (false) when offline.
func save_remote(world: World, slot: String = "autosave") -> bool:
	if not (SupabaseClient.is_configured() and SupabaseClient.is_signed_in()):
		return false
	var res: Dictionary = await SupabaseClient.save_game(slot, world.to_dict(), world.game_id)
	EventBus.game_saved.emit("supabase", res.ok)
	if not res.ok:
		push_warning("Remote save failed: %s" % res.error)
	return res.ok

func load_remote(slot: String = "autosave") -> World:
	if not (SupabaseClient.is_configured() and SupabaseClient.is_signed_in()):
		return null
	var res: Dictionary = await SupabaseClient.load_game(slot)
	var w: World = World.from_dict(res.data) if res.ok and res.data is Dictionary else null
	EventBus.game_loaded.emit("supabase", w != null)
	return w

## Local first, then cloud in the background.
func save_all(world: World, slot: String = "autosave") -> void:
	save_local(world, slot)
	save_remote(world, slot)   # fire-and-forget coroutine
