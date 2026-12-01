## Placeholder AI / autopilot: keeps every colony's brood queue fed so the sim
## grows on its own. Applies to ALL colonies until player UI for brood exists.
## TODO(M1 basic AI): per-faction priorities, expansion, attacks.
class_name AiSystem
extends RefCounted

static func plan(world: World) -> void:
	for c: Colony in world.colony_list():
		if not c.brood_queue.is_empty():
			continue
		if c.ledger.get_amount(ResourceLedger.LARVAE) < 1.0:
			continue
		var counts := c.count_by_caste()
		var f := c.get_faction()
		var pick := "worker"
		var soldiers := int(counts.get("soldier", 0)) + int(counts.get(f.unique_unit, 0))
		if soldiers * 4 < c.living_members().size():
			pick = f.unique_unit if DefRegistry.caste(f.unique_unit).role == "soldier" else "soldier"
		elif f.unique_unit != "" and DefRegistry.caste(f.unique_unit).role == "worker":
			pick = f.unique_unit
		world.pending_orders.append({"colony": c.id, "type": "queue_brood", "payload": {"caste": pick}})
