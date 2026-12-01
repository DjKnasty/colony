## A harvestable resource on a hex (aphid herd, prey carcass, leaf pile, soil seam...).
class_name ResourceNode
extends RefCounted

var id: String
var type: String = ResourceLedger.SUGAR   ## sugar | protein | material
var amount: float = 0.0
var max_amount: float = 0.0
var regen_per_turn: float = 0.0           ## e.g. aphids regenerate, carcasses don't
var coord: Vector2i
var layer: int = HexGrid.Layer.SURFACE
## TODO(M2): symbiosis owner (befriended aphids), wildlife guard, depletion events.

static func create(p_id: String, p_type: String, p_amount: float, p_regen: float, p_coord: Vector2i, p_layer := HexGrid.Layer.SURFACE) -> ResourceNode:
	var n := ResourceNode.new()
	n.id = p_id
	n.type = p_type
	n.amount = p_amount
	n.max_amount = p_amount
	n.regen_per_turn = p_regen
	n.coord = p_coord
	n.layer = p_layer
	return n

## Take up to `want`; returns what was actually harvested.
func harvest(want: float) -> float:
	var got := minf(want, amount)
	amount -= got
	return got

func regen() -> void:
	amount = minf(max_amount, amount + regen_per_turn)

func is_depleted() -> bool:
	return amount <= 0.0 and regen_per_turn <= 0.0

func to_dict() -> Dictionary:
	return {"id": id, "type": type, "amount": amount, "max": max_amount,
		"regen": regen_per_turn, "q": coord.x, "r": coord.y, "layer": layer}

static func from_dict(d: Dictionary) -> ResourceNode:
	var n := create(str(d.id), str(d.type), float(d.max), float(d.regen),
		Vector2i(int(d.q), int(d.r)), int(d.get("layer", 0)))
	n.amount = float(d.amount)
	return n
