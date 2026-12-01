## Applies queued orders during the COLONY phase. Orders are plain dicts so
## they can be logged to / replayed from Supabase turn_actions (lockstep MP).
## Add new order types to the match below.
class_name OrderSystem
extends RefCounted

static func apply_pending(world: World) -> void:
	var orders := world.pending_orders
	world.pending_orders = []
	for o: Dictionary in orders:
		var c: Colony = world.colonies.get(str(o.get("colony", "")))
		if c == null:
			push_warning("Order for unknown colony: %s" % o)
			continue
		var p: Dictionary = o.get("payload", {})
		match str(o.get("type", "")):
			"queue_brood":
				c.queue_brood(str(p.get("caste", "worker")))
			"set_research":
				c.research.current = str(p.get("tech", ""))
			# TODO: "build_chamber", "move_column", "lay_trail", "set_government",
			#       "assign_caste_role", "diplomacy_offer", "spy_action" ...
			_:
				push_warning("Unknown order type: %s" % o.get("type"))
