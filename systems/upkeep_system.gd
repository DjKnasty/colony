## Dawn upkeep: every living member eats (GDD §3.1, §3.3).
## Sugar-upkeep is paid in sugar; protein-upkeep in protein; any shortfall is
## then covered by generic food. Two consecutive hungry turns -> one non-royal
## member starves per turn (placeholder rule, tune in M1).
class_name UpkeepSystem
extends RefCounted

const STARVE_AFTER_TURNS := 2

## Returns caste ids of members that died.
static func apply(c: Colony) -> Array[String]:
	var dead: Array[String] = []
	var need := c.upkeep_per_turn()
	var short := 0.0
	for res in need:
		short += c.ledger.drain(res, float(need[res]))
	if short > 0.0:
		short = c.ledger.consume_food(short)
	if short > 0.001:
		c.starving_turns += 1
	else:
		c.starving_turns = 0
	if c.starving_turns >= STARVE_AFTER_TURNS:
		# Weakest non-royal dies first. TODO: workers cannibalize brood first (real behavior).
		var victims := c.living_members().filter(func(m: ColonyMember) -> bool: return m.role() != "royal")
		if not victims.is_empty():
			victims.sort_custom(func(a: ColonyMember, b: ColonyMember) -> bool: return a.hp < b.hp)
			var v: ColonyMember = victims[0]
			v.state = ColonyMember.State.DEAD
			v.hp = 0.0
			dead.append(v.caste_id)
	return dead
