## Builds a new match. M1 default: Red Ants vs. Leafcutters on a small map.
class_name WorldFactory
extends RefCounted

## seats: [{"faction": "red_ants", "owner": "<uid or ai:1>"}, ...]
static func new_match(p_seed: int = 1337, radius: int = 7, seats: Array = []) -> World:
	DefRegistry.ensure_loaded()
	if seats.is_empty():
		seats = [{"faction": "red_ants", "owner": "local"}, {"faction": "leafcutters", "owner": "ai:1"}]
	var w := World.new()
	w.seed_value = p_seed
	w.map = HexMap.new()
	w.map.generate(radius, p_seed)

	# Start positions: evenly spaced on a ring at ~60% radius. TODO: fair-start solver.
	var ring := maxi(2, int(radius * 0.6))
	for i in seats.size():
		var seat: Dictionary = seats[i]
		var dir := HexGrid.DIRECTIONS[(i * 3) % 6]   # opposite sides for 2 players
		var c := Colony.new()
		c.id = "col%d" % (i + 1)
		c.owner_id = str(seat.owner)
		c.faction_id = str(seat.faction)
		var f := c.get_faction()
		assert(f != null, "Unknown faction %s" % seat.faction)
		c.ledger = ResourceLedger.new(f.start_resources)
		c.government_id = f.default_government
		c.entrance = dir * ring
		w.map.set_entrance(c.entrance, c.id)
		for caste_id in f.start_members:
			for n in int(f.start_members[caste_id]):
				c.add_member(caste_id)
		w.colonies[c.id] = c

	# Scatter resource nodes on the surface (deterministic). TODO: biome-driven spawns.
	var rng := RandomNumberGenerator.new()
	rng.seed = p_seed + 1
	var types := [ResourceLedger.SUGAR, ResourceLedger.PROTEIN, ResourceLedger.MATERIAL]
	var coords := HexGrid.spiral(Vector2i.ZERO, radius)
	for i in maxi(6, coords.size() / 8):
		var coord: Vector2i = coords[rng.randi() % coords.size()]
		if w.colony_at_entrance(coord) != null:
			continue
		var t: String = types[i % types.size()]
		var regen := 1.0 if t == ResourceLedger.SUGAR else 0.0   # aphids regen; carcasses/soil don't
		var n := ResourceNode.create("node%d" % i, t, rng.randf_range(20.0, 60.0), regen, coord)
		w.resource_nodes[n.id] = n
	return w
