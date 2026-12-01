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

## Worldgen: coherent biome regions from two noise fields (height + moisture).
## Deterministic per seed. TODO(worldgen): giant structures, rivers, symmetric starts.
const NOISE_FREQ := 0.11

func generate(p_radius: int, p_seed: int) -> void:
	radius = p_radius
	seed_value = p_seed
	var height := _noise(p_seed, NOISE_FREQ)
	var moist := _noise(p_seed + 101, NOISE_FREQ * 1.3)
	var detail := _noise(p_seed + 202, NOISE_FREQ * 2.6)
	var strata := _noise(p_seed + 303, NOISE_FREQ * 1.1)
	var unit := HexGrid.new(1.0)
	layers[HexGrid.Layer.SURFACE] = {}
	layers[HexGrid.Layer.UNDERGROUND] = {}
	for c in HexGrid.spiral(Vector2i.ZERO, radius):
		var p := unit.hex_to_pixel(c)
		var h := height.get_noise_2dv(p)
		var m := moist.get_noise_2dv(p)
		var dn := detail.get_noise_2dv(p)
		var surf := _surface_biome(h, m, dn)
		var top := HexTile.new(c, HexGrid.Layer.SURFACE, surf)
		top.height = clampf(h * 0.5 + 0.5, 0.0, 1.0)
		layers[HexGrid.Layer.SURFACE][HexGrid.key(c)] = top
		var under := _underground_biome(strata.get_noise_2dv(p), dn, surf)
		var bot := HexTile.new(c, HexGrid.Layer.UNDERGROUND, under)
		bot.height = clampf(strata.get_noise_2dv(p) * 0.5 + 0.5, 0.0, 1.0)
		layers[HexGrid.Layer.UNDERGROUND][HexGrid.key(c)] = bot

static func _noise(s: int, f: float) -> FastNoiseLite:
	var n := FastNoiseLite.new()
	n.seed = s
	n.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	n.frequency = f
	n.fractal_octaves = 3
	return n

static func _surface_biome(h: float, m: float, d: float) -> String:
	if h < -0.38 and m > -0.1:
		return "puddle"            # low and wet: rain puddles
	if h > 0.42:
		return "rock_flat"         # high, exposed: pebble flats
	if m < -0.28:
		return "leaf_litter"       # dry: fallen leaves
	if m < -0.12 and d > 0.15:
		return "bare_soil"
	if m > 0.22 and d > 0.05:
		return "flower_meadow"
	return "grass"

static func _underground_biome(s: float, d: float, surface: String) -> String:
	if s > 0.45:
		return "bedrock"
	if s > 0.2:
		return "clay"
	if s < -0.42:
		return "sand"
	if (surface == "grass" or surface == "flower_meadow") and d > 0.2:
		return "root_tangle"       # roots under vegetation
	return "soil"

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
			t.biome = "bare_soil" if layer == HexGrid.Layer.SURFACE else "soil"
	var below := get_tile(c, HexGrid.Layer.UNDERGROUND)
	if below:
		below.feature = "chamber"   # Royal Chamber

## Dig a tunnel network below `c`: a few branches ending in chambers.
## Placeholder for the real nest builder (GDD §3.4). Deterministic per seed.
func dig_nest(c: Vector2i, colony_id: String, rng: RandomNumberGenerator) -> void:
	var dirs := HexGrid.DIRECTIONS.duplicate()
	for i in 2:
		var d: Vector2i = dirs[rng.randi() % dirs.size()]
		dirs.erase(d)
		var cur := c
		var length := 2 + rng.randi() % 2
		for step in length:
			if step > 0 and rng.randf() < 0.4:
				d = HexGrid.DIRECTIONS[(HexGrid.DIRECTIONS.find(d) + (1 if rng.randf() < 0.5 else 5)) % 6]
			var nxt := cur + d
			var t := get_tile(nxt, HexGrid.Layer.UNDERGROUND)
			if t == null:
				break
			if t.biome == "bedrock":
				t.biome = "soil"
			t.feature = "chamber" if step == length - 1 else "tunnel"
			t.owner_colony_id = colony_id
			cur = nxt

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
