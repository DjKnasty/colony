## One hex on one layer. Plain data + serialization.
class_name HexTile
extends RefCounted

var coord: Vector2i
var layer: int = HexGrid.Layer.SURFACE
var biome: String = "grass"          ## id into data/biomes.json
var is_entrance: bool = false        ## tunnel entrance linking both layers (GDD §3.2)
var height: float = 0.5              ## 0..1 terrain elevation from worldgen noise (drives shading)
## Underground excavation: "" | "tunnel" | "chamber" (chambers hold Colony.chambers later).
var feature: String = ""
var owner_colony_id: String = ""     ## territory owner ("" = none)
## Scent strength per colony id. Spread/decay is TODO in systems/scent_system.gd.
var scent: Dictionary = {}
## TODO(M1): fog-of-war visibility per player, movement cost cache, chamber id.

func _init(p_coord := Vector2i.ZERO, p_layer := HexGrid.Layer.SURFACE, p_biome := "grass") -> void:
	coord = p_coord
	layer = p_layer
	biome = p_biome

func to_dict() -> Dictionary:
	return {
		"q": coord.x, "r": coord.y, "layer": layer, "biome": biome,
		"entrance": is_entrance, "owner": owner_colony_id, "scent": scent.duplicate(),
		"h": snappedf(height, 0.001), "f": feature,
	}

static func from_dict(d: Dictionary) -> HexTile:
	var t := HexTile.new(Vector2i(int(d.q), int(d.r)), int(d.layer), str(d.biome))
	t.is_entrance = bool(d.get("entrance", false))
	t.owner_colony_id = str(d.get("owner", ""))
	t.scent = d.get("scent", {}).duplicate()
	t.height = float(d.get("h", 0.5))
	t.feature = str(d.get("f", ""))
	return t
