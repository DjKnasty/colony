## GameManager: root of scenes/main.tscn. Owns the World, Simulation and
## TickSystem, drives the clock from _process (rendering-independent), and
## bridges sim signals onto the EventBus for view/HUD/net.
extends Node

@export var tick_mode: TickSystem.Mode = TickSystem.Mode.TURN
@export var tick_rate: float = 6.0          ## phases per second while a turn resolves
@export var map_radius: int = 7
@export var map_seed: int = 1337
@export var continue_last_save: bool = true
@export var autosave_every_turns: int = 1
## Which colony this device controls. TODO(MP): derive from game_players seat.
@export var local_colony_id: String = "col1"

var world: World
var sim: Simulation
var ticks: TickSystem

func _ready() -> void:
	DefRegistry.ensure_loaded()
	world = SaveService.load_local() if continue_last_save and SaveService.has_local() else null
	if world == null:
		world = WorldFactory.new_match(map_seed, map_radius)
	_start(world)

func _start(w: World) -> void:
	world = w
	sim = Simulation.new(world)
	ticks = TickSystem.new()
	ticks.configure(tick_mode, tick_rate)
	ticks.tick_index = world.tick
	if tick_mode == TickSystem.Mode.TURN and world.phase != TurnPhase.Phase.DAWN:
		ticks.request_end_turn(world.phase)

	ticks.ticked.connect(sim.on_tick)
	ticks.ticked.connect(func(i: int) -> void: EventBus.tick.emit(i))
	ticks.paused_changed.connect(func(p: bool) -> void: EventBus.sim_paused_changed.emit(p))
	ticks.speed_changed.connect(func(s: float) -> void: EventBus.sim_speed_changed.emit(s))
	sim.phase_resolved.connect(func(t: int, p: int) -> void: EventBus.phase_changed.emit(t, p))
	sim.turn_started.connect(func(t: int) -> void: EventBus.turn_started.emit(t))
	sim.turn_ended.connect(_on_turn_ended)
	sim.resources_changed.connect(func(id: String, tot: Dictionary) -> void: EventBus.resources_changed.emit(id, tot))
	sim.member_hatched.connect(func(id: String, c: String) -> void: EventBus.member_hatched.emit(id, c))
	sim.member_died.connect(func(id: String, c: String, why: String) -> void: EventBus.member_died.emit(id, c, why))

	if not EventBus.end_turn_requested.is_connected(_on_end_turn_requested):
		EventBus.end_turn_requested.connect(_on_end_turn_requested)

	EventBus.world_loaded.emit(world)
	for c: Colony in world.colony_list():
		EventBus.resources_changed.emit(c.id, c.ledger.totals())

func _process(delta: float) -> void:
	if ticks:
		ticks.advance(delta)

func local_colony() -> Colony:
	return world.colonies.get(local_colony_id)

func _on_end_turn_requested() -> void:
	# TODO(MP): instead of resolving locally, submit "end_turn" to Supabase
	# turn_actions and resolve when all seats have ended (or host/Edge Function).
	ticks.request_end_turn()

func _on_turn_ended(turn: int, report: Dictionary) -> void:
	EventBus.turn_ended.emit(turn, report)
	if autosave_every_turns > 0 and turn % autosave_every_turns == 0:
		SaveService.save_all(world)

func _notification(what: int) -> void:
	# Phones kill backgrounded apps: save when sent to background / closing.
	if what == NOTIFICATION_APPLICATION_PAUSED or what == NOTIFICATION_WM_CLOSE_REQUEST:
		if world:
			SaveService.save_local(world)
