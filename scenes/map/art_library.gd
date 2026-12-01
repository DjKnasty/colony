## ArtLibrary: one place that maps game data -> art assets (art/terrain, art/units, art/props).
## Textures are loaded once and given mipmaps at runtime so zoomed-out terrain
## doesn't shimmer on phones. Everything degrades to null (callers fall back
## to flat colors) so missing art never crashes the game.
## Phone budget: 11 terrain textures @512^2 + 8 unit sprites + 5 props @256^2.
## TODO(art): pack units/props into one atlas once the set stabilizes.
class_name ArtLibrary
extends RefCounted

const TERRAIN_DIR := "res://art/terrain/"
const UNIT_DIR := "res://art/units/"
const PROP_DIR := "res://art/props/"

## caste id -> [sprite caste, scale relative to a worker]
const CASTE_SPRITES := {
	"queen": ["queen", 1.8],
	"worker": ["worker", 1.0],
	"minim": ["worker", 0.72],
	"media_cutter": ["worker", 1.12],
	"soldier": ["soldier", 1.22],
	"ember_swarm": ["soldier", 0.95],
	"scout": ["scout", 0.95],
}

## Per-faction size overrides (real biology): fire ant workers vary only
## ~2-6 mm with no discrete soldier caste, while Atta runs from tiny minims
## to huge-headed majors (head width ~0.6 mm to >3 mm).
const FACTION_SCALE := {
	"red_ants": {"soldier": 1.15, "minim": 0.75},
	"leafcutters": {"soldier": 1.45, "minim": 0.6, "media_cutter": 1.1},
}

static var _cache: Dictionary = {}

static func terrain(texture_id: String) -> Texture2D:
	return _load(TERRAIN_DIR + texture_id + ".jpg", true)

static func terrain_for_biome(biome: String) -> Texture2D:
	DefRegistry.ensure_loaded()
	var id := str(DefRegistry.biomes.get(biome, {}).get("texture", ""))
	return terrain(id) if id != "" else null

static func unit(faction_id: String, caste_id: String) -> Texture2D:
	var sprite: String = CASTE_SPRITES.get(caste_id, ["worker", 1.0])[0]
	var tex := _load("%s%s_%s.png" % [UNIT_DIR, faction_id, sprite], true)
	if tex == null:   # unknown faction: borrow the baseline Red Ants art
		tex = _load("%sred_ants_%s.png" % [UNIT_DIR, sprite], true)
	return tex

static func unit_scale(caste_id: String, faction_id := "") -> float:
	var over: Dictionary = FACTION_SCALE.get(faction_id, {})
	if over.has(caste_id):
		return float(over[caste_id])
	return float(CASTE_SPRITES.get(caste_id, ["worker", 1.0])[1])

static func prop(name: String) -> Texture2D:
	return _load(PROP_DIR + name + ".png", true)

static func _load(path: String, mipmaps: bool) -> Texture2D:
	if _cache.has(path):
		return _cache[path]
	var tex: Texture2D = null
	if ResourceLoader.exists(path):
		var src := load(path) as Texture2D
		tex = src
		if src and mipmaps:
			var img := src.get_image()
			if img:
				if img.is_compressed():
					img.decompress()
				img.generate_mipmaps()
				tex = ImageTexture.create_from_image(img)
	_cache[path] = tex
	return tex
