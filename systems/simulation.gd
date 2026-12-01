## Simulation: pure game-rules driver. One call to on_tick() resolves ONE turn
## phase (GDD §3.1) and advances world.phase; after DUSK the turn number bumps.
## No scene tree / autoload dependencies -> runs in headless tests and could run
## server-side (e.g. a Supabase Edge Function port) later for authoritative MP.
class_name Simulation
extends RefCounted

signal phase_resolved(turn: int, phase: int)
signal turn_started(turn: int)
signal turn_ended(turn: int, report: Dictionary)
signal resources_changed(colony_id: String, totals: Dictionary)
signal member_hatched(colony_id: String, caste_id: String)
signal member_died(colony_id: String, caste_id: String, cause: String)

var world: World
## Per-turn report being assembled; emitted at DUSK.
var _report: Dictionary = {}

func _init(p_world: World) -> void:
	world = p_world

## Connect this to TickSystem.ticked.
func on_tick(tick_index: int) -> void:
	world.tick = tick_index
	var phase := world.phase
	if phase == TurnPhase.Phase.DAWN:
		_begin_turn()
	match phase:
		TurnPhase.Phase.DAWN: _phase_dawn()
		TurnPhase.Phase.COLONY: _phase_colony()
		TurnPhase.Phase.FORAGE: _phase_forage()
		TurnPhase.Phase.CONFLICT: _phase_conflict()
		TurnPhase.Phase.DUSK: _phase_dusk()
	phase_resolved.emit(world.turn, phase)
	if phase == TurnPhase.Phase.DUSK:
		var finished := world.turn
		world.turn += 1
		world.state_version += 1
		world.phase = TurnPhase.Phase.DAWN
		turn_ended.emit(finished, _report)
	else:
		world.phase = phase + 1

## Convenience for tests/AI: resolve phases until the current turn ends.
func run_turn() -> void:
	var start := world.turn
	while world.turn == start:
		on_tick(world.tick + 1)

## Queue an order (local player, AI, or replayed from Supabase turn_actions).
func submit_order(order: Dictionary) -> void:
	world.pending_orders.append(order)

# ---------------------------------------------------------------------------
func _begin_turn() -> void:
	_report = {"turn": world.turn, "colonies": {}}
	for c: Colony in world.colony_list():
		c.ledger.quantize()
		c.ledger.reset_turn_flow()
		_report.colonies[c.id] = {"hatched": [], "died": [], "laid": 0}
	turn_started.emit(world.turn)

func _ctx(c: Colony) -> Dictionary:
	return {"world": world, "colony": c, "turn": world.turn}

func _members_phase(phase: int) -> void:
	for c: Colony in world.colony_list():
		var ctx := _ctx(c)
		for m in c.living_members():
			m.on_phase(phase, ctx)

func _phase_dawn() -> void:
	for c: Colony in world.colony_list():
		var before := c.ledger.get_amount(ResourceLedger.LARVAE)
		# Upkeep first (stored food is siege endurance), then brood.
		for dead in UpkeepSystem.apply(c):
			member_died.emit(c.id, dead, "starvation")
			_report.colonies[c.id].died.append(dead)
		for caste_id in c.mature_brood():
			member_hatched.emit(c.id, caste_id)
			_report.colonies[c.id].hatched.append(caste_id)
	_members_phase(TurnPhase.Phase.DAWN)   # queen lays eggs here
	for c: Colony in world.colony_list():
		_report.colonies[c.id].laid = int(c.ledger.turn_flow.income.get(ResourceLedger.LARVAE, 0.0))
	ScentSystem.spread_and_decay(world)
	WorldEventSystem.roll(world)
	for n: ResourceNode in world.resource_nodes.values():
		n.regen()

func _phase_colony() -> void:
	OrderSystem.apply_pending(world)
	AiSystem.plan(world)          # AI + autopilot for empty brood queues
	OrderSystem.apply_pending(world)
	_members_phase(TurnPhase.Phase.COLONY)
	ResearchSystem.advance(world)

func _phase_forage() -> void:
	_members_phase(TurnPhase.Phase.FORAGE)
	# TODO(movement): unit columns move on both layers; trails laid here.

func _phase_conflict() -> void:
	_members_phase(TurnPhase.Phase.CONFLICT)
	ConflictSystem.resolve(world)

func _phase_dusk() -> void:
	_members_phase(TurnPhase.Phase.DUSK)
	for c: Colony in world.colony_list():
		var r: Dictionary = _report.colonies[c.id]
		r.totals = c.ledger.totals()
		r.flow = c.ledger.turn_flow.duplicate(true)
		r.population = c.living_members().size()
		r.castes = c.count_by_caste()
		resources_changed.emit(c.id, r.totals)
	# TODO: victory checks (Domination for M1), score.
