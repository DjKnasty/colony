## Soldier / specialist castes. Default stance: guard the nest entrance.
## TODO(combat, GDD §6): columns/stacking, formations, raids, sieges,
## Ember Swarm adjacency sting bonus (tag "swarm_sting_bonus").
class_name Soldier
extends ColonyMember

func on_phase(phase: int, ctx: Dictionary) -> void:
	super.on_phase(phase, ctx)
	if phase == TurnPhase.Phase.COLONY and state == State.IDLE:
		state = State.GUARDING
	# CONFLICT phase hooks go through systems/conflict_system.gd.
