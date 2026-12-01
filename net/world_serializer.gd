## JSON <-> World helpers shared by SaveService and tests (no autoloads).
class_name WorldSerializer
extends RefCounted

static func to_json(world: World) -> String:
	return JSON.stringify(world.to_dict(), "\t")

static func from_json(text: String) -> World:
	var d: Variant = JSON.parse_string(text)
	if not (d is Dictionary):
		return null
	return World.from_dict(d)

static func write_file(world: World, path: String) -> bool:
	DirAccess.make_dir_recursive_absolute(path.get_base_dir())
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(to_json(world))
	return true

static func read_file(path: String) -> World:
	if not FileAccess.file_exists(path):
		return null
	return from_json(FileAccess.get_file_as_string(path))
