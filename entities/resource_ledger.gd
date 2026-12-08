## Per-colony resource ledger (GDD §3.3).
## Stockpiled resources: sugar, protein, material, larvae, knowledge.
## Scent is NOT here: it lives on map tiles (see HexTile.scent / ScentSystem).
## "Food" is the umbrella for sugar + protein; use the food helpers when a rule
## doesn't care which (e.g. generic upkeep, siege endurance).
class_name ResourceLedger
extends RefCounted

signal changed(totals: Dictionary)

const SUGAR := "sugar"
const PROTEIN := "protein"
const MATERIAL := "material"
const LARVAE := "larvae"
const KNOWLEDGE := "knowledge"
const ALL: Array[String] = [SUGAR, PROTEIN, MATERIAL, LARVAE, KNOWLEDGE]
const FOOD: Array[String] = [SUGAR, PROTEIN]

var amounts: Dictionary = {}
## Per-turn flow for the Dusk report: {"income": {res: n}, "expense": {res: n}}
var turn_flow: Dictionary = {}
## TODO(chambers): storage caps from Granary; overflow spoils.
var caps: Dictionary = {}

func _init(start: Dictionary = {}) -> void:
	for r in ALL:
		amounts[r] = float(start.get(r, 0.0))
	reset_turn_flow()

func get_amount(res: String) -> float:
	return float(amounts.get(res, 0.0))

func add(res: String, amount: float, reason: String = "") -> void:
	if amount <= 0.0:
		return
	amounts[res] = get_amount(res) + amount
	if caps.has(res):
		amounts[res] = minf(amounts[res], float(caps[res]))
	_flow("income", res, amount)
	changed.emit(totals())

func can_afford(cost: Dictionary) -> bool:
	for res in cost:
		if get_amount(res) + 0.0001 < float(cost[res]):
			return false
	return true

## Atomic: spends everything or nothing.
func spend(cost: Dictionary, reason: String = "") -> bool:
	if not can_afford(cost):
		return false
	for res in cost:
		var amt := float(cost[res])
		amounts[res] = maxf(0.0, get_amount(res) - amt)
		_flow("expense", res, amt)
	changed.emit(totals())
	return true

## Spend as much as possible of one resource; returns the unpaid shortfall.
func drain(res: String, amount: float) -> float:
	var have := get_amount(res)
	var paid := minf(have, amount)
	amounts[res] = have - paid
	_flow("expense", res, paid)
	if paid > 0.0:
		changed.emit(totals())
	return amount - paid

# --- Food helpers (food = sugar + protein) ------------------------------------
func food_total() -> float:
	return get_amount(SUGAR) + get_amount(PROTEIN)

## Eat `amount` generic food, sugar first then protein. Returns shortfall.
func consume_food(amount: float) -> float:
	var short := drain(SUGAR, amount)
	if short > 0.0:
		short = drain(PROTEIN, short)
	return short

## Rough siege endurance in turns (GDD §2.1 "stored food is siege endurance").
func turns_of_food(upkeep_per_turn: float) -> float:
	return INF if upkeep_per_turn <= 0.0 else food_total() / upkeep_per_turn

func totals() -> Dictionary:
	return amounts.duplicate()

## Snap balances to a fixed grid so JSON round-trips (saves, MP replays) and
## in-memory state stay bit-identical. Called once per turn by Simulation.
const QUANTUM := 0.0001
func quantize() -> void:
	for r in amounts:
		amounts[r] = snappedf(float(amounts[r]), QUANTUM)

func reset_turn_flow() -> void:
	turn_flow = {"income": {}, "expense": {}}

func _flow(kind: String, res: String, amt: float) -> void:
	turn_flow[kind][res] = float(turn_flow[kind].get(res, 0.0)) + amt

func to_dict() -> Dictionary:
	return {"amounts": amounts.duplicate(), "caps": caps.duplicate(), "turn_flow": turn_flow.duplicate(true)}

static func from_dict(d: Dictionary) -> ResourceLedger:
	var l := ResourceLedger.new(d.get("amounts", {}))
	l.turn_flow = d.get("turn_flow", l.turn_flow).duplicate(true)
	l.caps = d.get("caps", {}).duplicate()
	return l
