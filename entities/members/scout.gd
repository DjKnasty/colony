## Scout castes: vision, trail-blazing, espionage.
## TODO(M1): reveal fog in `vision` radius, lay scent trails, tandem running.
class_name Scout
extends ColonyMember

func on_phase(phase: int, ctx: Dictionary) -> void:
	super.on_phase(phase, ctx)
	if phase == TurnPhase.Phase.FORAGE and is_alive():
		state = State.MOVING
