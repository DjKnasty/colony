## DefRegistry: lazily loads all JSON game data once (static cache).
## Static so it works both in-game and in headless `--script` tests.
## TODO: mod/DLC support = merge extra JSON packs here (GDD expansion roadmap).
class_name DefRegistry
extends RefCounted

const CASTES_PATH := "res://data/castes.json"
const FACTIONS_PATH := "res://data/factions.json"
const CHAMBERS_PATH := "res://data/chambers.json"
const BIOMES_PATH := "res://data/biomes.json"

static var _loaded := false
static var castes: Dictionary = {}     ## id -> CasteDef
static var factions: Dictionary = {}   ## id -> FactionDef
static var chambers: Dictionary = {}   ## id -> Dictionary (stub)
static var biomes: Dictionary = {}     ## id -> Dictionary

static func ensure_loaded() -> void:
	if _loaded:
		return
	for row in _read_json(CASTES_PATH).get("castes", []):
		var c := CasteDef.from_dict(row)
		castes[c.id] = c
	for row in _read_json(FACTIONS_PATH).get("factions", []):
		var f := FactionDef.from_dict(row)
		factions[f.id] = f
	for row in _read_json(CHAMBERS_PATH).get("chambers", []):
		chambers[str(row.id)] = row
	biomes = _read_json(BIOMES_PATH).get("biomes", {})
	_loaded = true

static func caste(id: String) -> CasteDef:
	ensure_loaded()
	return castes.get(id)

static func faction(id: String) -> FactionDef:
	ensure_loaded()
	return factions.get(id)

static func biome_color(id: String) -> Color:
	ensure_loaded()
	return Color.html(str(biomes.get(id, {}).get("color", "#ff00ff")))

static func _read_json(path: String) -> Dictionary:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		push_error("DefRegistry: cannot open %s" % path)
		return {}
	var parsed: Variant = JSON.parse_string(f.get_as_text())
	if typeof(parsed) != TYPE_DICTIONARY:
		push_error("DefRegistry: bad JSON in %s" % path)
		return {}
	return parsed
