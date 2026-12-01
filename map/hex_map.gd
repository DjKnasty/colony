## HexMap: both map layers (surface + underground) keyed by axial coord.
## Generation here is a deterministic placeholder; real biome/worldgen is TODO.
class_name HexMap
extends RefCounted

var radius: int = 0
var seed_value: int = 0
## layers[layer] = { "q,r": HexTile }
var layers: Dictionary = {
	HexGrid.Layer.SURFACE: {},
	HexGrid.Layer.UNDERGROUND: {},
}

const SURFACE_BIOMES := ["grass", "grass", "leaf_litter", "leaf_litter", "rock_flat", "flower_meadow", "puddle"]
const UNDERGROUND_BIOMES := ["soil", "soil", "soil", "clay", "sand", "root_tangle", "bedrock"]

## Placeholder generator. TODO(worldgen): noise-based biomes, giant structures,
## water bodies, symmetric start positions, aphid/prey spawns.
func generate(p_radius: int, p_seed: int) -> void:
	radius = p_radius
	seed_value = p_seed
	var rng := RandomNumberGenerator.new()
	rng.seed = p_seed
	for layer in [HexGrid.Layer.SURFACE, HexGrid.Layer.UNDERGROUND]:
		layers[layer] = {}
		var pool: Array = SURFACE_BIOMES if layer == HexGrid.Layer.SURFACE else UNDERGROUND_BIOMES
		for c in HexGrid.spiral(Vector2i.ZERO, radius):
			var biome: String = pool[rng.randi() % pool.size()]
			layers[layer][HexGrid.key(c)] = HexTile.new(c, layer, biome)

func get_tile(c: Vector2i, layer: int) -> HexTile:
	return layers[layer].get(HexGrid.key(c))

func has_tile(c: Vector2i, layer: int) -> bool:
	return layers[layer].has(HexGrid.key(c))

func tiles(layer: int) -> Array:
	return layers[layer].values()

## Mark a tunnel entrance on both layers (nests are dug below, forage above).
func set_entrance(c: Vector2i, colony_id: String) -> void:
	for layer in [HexGrid.Layer.SURFACE, HexGrid.Layer.UNDERGROUND]:
		var t := get_tile(c, layer)
		if t:
			t.is_entrance = true
			t.owner_colony_id = colony_id

func to_dict() -> Dictionary:
	var out := {"radius": radius, "seed": seed_value, "surface": [], "underground": []}
	for t in tiles(HexGrid.Layer.SURFACE):
		out.surface.append(t.to_dict())
	for t in tiles(HexGrid.Layer.UNDERGROUND):
		out.underground.append(t.to_dict())
	return out

static func from_dict(d: Dictionary) -> HexMap:
	var m := HexMap.new()
	m.radius = int(d.get("radius", 0))
	m.seed_value = int(d.get("seed", 0))
	for td in d.get("surface", []):
		var t := HexTile.from_dict(td)
		m.layers[HexGrid.Layer.SURFACE][HexGrid.key(t.coord)] = t
	for td in d.get("underground", []):
		var t := HexTile.from_dict(td)
		m.layers[HexGrid.Layer.UNDERGROUND][HexGrid.key(t.coord)] = t
	return m
