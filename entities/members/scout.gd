## Scout castes: vision, trail-blazing, espionage.
## TODO(M1): reveal fog in `vision` radius, lay scent trails, tandem running.
class_name Scout
extends ColonyMember

func on_phase(phase: int, ctx: Dictionary) -> void:
	super.on_phase(phase, ctx)
	if phase == TurnPhase.Phase.FORAGE and is_alive():
		state = State.MOVING
		# Deterministic wander (same result on every client): one hex per turn.
		var world: World = ctx.world
		var h := hash("%s:%d" % [id, int(ctx.turn)])
		var nxt := coord + HexGrid.DIRECTIONS[absi(h) % 6]
		var t := world.map.get_tile(nxt, HexGrid.Layer.SURFACE)
		if t != null and t.biome != "puddle":
			coord = nxt
			layer = HexGrid.Layer.SURFACE
