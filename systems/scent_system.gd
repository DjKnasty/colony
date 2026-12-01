## Scent / pheromone system (GDD §3.3 "signature system"). STUB.
## TODO(M1): trails laid by foragers/scouts on HexTile.scent[colony_id];
## each Dawn spread a fraction to neighbors and decay; rain wipes trails;
## trails give move bonus, mark borders (territory), feed Supercolony victory;
## spies can fake trails (alarm spoofing).
class_name ScentSystem
extends RefCounted

const DECAY := 0.8

static func spread_and_decay(world: World) -> void:
	# Minimal working decay so saved scent doesn't grow unbounded.
	for layer in [HexGrid.Layer.SURFACE, HexGrid.Layer.UNDERGROUND]:
		for t: HexTile in world.map.tiles(layer):
			for cid in t.scent.keys():
				t.scent[cid] = float(t.scent[cid]) * DECAY
				if t.scent[cid] < 0.01:
					t.scent.erase(cid)
	# TODO: spread to neighbors (HexGrid.neighbors) before decay.
