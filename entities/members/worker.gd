## Worker castes (forager, minim, media cutter...): gather during FORAGE.
## Current stub: pick the nearest non-empty node of the colony's wanted type on
## the surface and harvest instantly (no pathing). TODO(M1): real movement along
## trails, carry capacity round-trips, scent laying, Total Mobilization militia.
class_name Worker
extends ColonyMember

func on_phase(phase: int, ctx: Dictionary) -> void:
	super.on_phase(phase, ctx)
	if phase != TurnPhase.Phase.FORAGE or not is_alive():
		return
	if state == State.NURSING or state == State.GUARDING:
		return
	var world: World = ctx.world
	var colony: Colony = ctx.colony
	var node := world.find_node_for(colony, self)
	if node == null:
		state = State.IDLE
		return
	state = State.FORAGING
	target_node_id = node.id
	coord = node.coord          # visual stand-in for a forage trip (no pathing yet)
	layer = node.layer
	var rate := float(get_def().extra("gather_per_turn", 1))
	var got := node.harvest(rate)
	colony.ledger.add(node.type, got, "forage")
