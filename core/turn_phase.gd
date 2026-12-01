## Turn phases from GDD §3.1. One TickSystem tick advances one phase,
## so a full turn = Phase.size() ticks.
class_name TurnPhase
extends RefCounted

enum Phase {
	DAWN,      ## upkeep: food eaten, larvae mature, scent spreads/decays, events roll
	COLONY,    ## management: apply queued orders (castes, brood, chambers, research, civics)
	FORAGE,    ## move units on both layers, lay trails, gather resources
	CONFLICT,  ## raids, battles, sieges, espionage
	DUSK,      ## turn summary / report
}

const COUNT := 5

static func name_of(p: int) -> String:
	return Phase.keys()[p]
