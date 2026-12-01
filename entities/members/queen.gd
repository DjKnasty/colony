## Royal caste: lays eggs each Dawn (adds larvae, costs protein).
## TODO(GDD §5): queen death -> nest chaos under Queen's Court; polygyne support.
class_name Queen
extends ColonyMember

func on_phase(phase: int, ctx: Dictionary) -> void:
	super.on_phase(phase, ctx)
	if phase == TurnPhase.Phase.DAWN and is_alive():
		lay_eggs(ctx.colony)

## Egg-laying stub: each egg costs `egg_cost`, becomes 1 larva immediately.
## TODO: brood care / climate modifiers, Brood Chamber larvae cap, eggs->larvae delay.
func lay_eggs(colony: Colony) -> int:
	var per_turn := int(get_def().extra("eggs_per_turn", 1))
	var egg_cost: Dictionary = get_def().extra("egg_cost", {})
	var laid := 0
	for i in per_turn:
		if colony.larvae_cap > 0 and colony.ledger.get_amount(ResourceLedger.LARVAE) >= colony.larvae_cap:
			break
		if not colony.ledger.spend(egg_cost, "eggs"):
			break
		colony.ledger.add(ResourceLedger.LARVAE, 1.0, "eggs")
		laid += 1
	return laid
