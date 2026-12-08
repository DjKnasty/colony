## TickSystem: fixed-rate simulation clock, decoupled from rendering.
##
## Colony is turn-based (GDD §3.1), so the default mode is TURN:
##   - the clock is idle until request_end_turn(); then it emits one tick per
##     phase (DAWN..DUSK) at `tick_rate` ticks/sec (x speed) so phases can be
##     animated, and stops again after DUSK.
## AUTO mode keeps running turns continuously (AI-vs-AI, soak tests, spectating).
##
## Feed it frame deltas via advance(delta) from GameManager._process, or call
## step() directly (headless tests). Pure RefCounted: no scene tree needed.
class_name TickSystem
extends RefCounted

enum Mode { TURN, AUTO }

signal ticked(tick_index: int)         ## Simulation listens and runs the phase
signal turn_resolution_finished()      ## back to the player in TURN mode
signal paused_changed(paused: bool)
signal speed_changed(speed: float)

const MAX_TICKS_PER_FRAME := 8   ## spiral-of-death guard

var mode: Mode = Mode.TURN
var tick_rate: float = 4.0       ## ticks per second at speed 1.0 (phase pacing)
var speed: float = 1.0           ## multiplier: 0.5, 1, 2, 4 ...
var paused: bool = false
var tick_index: int = 0          ## total ticks since game start (persisted)

var _accum: float = 0.0
var _pending_ticks: int = 0      ## TURN mode: phases left to resolve this turn

func configure(p_mode: Mode, p_tick_rate: float = 4.0) -> void:
	mode = p_mode
	tick_rate = max(p_tick_rate, 0.01)

func set_paused(v: bool) -> void:
	if v == paused:
		return
	paused = v
	paused_changed.emit(paused)

func set_speed(v: float) -> void:
	speed = clampf(v, 0.1, 16.0)
	speed_changed.emit(speed)

## Player pressed End Turn. Ignored while a turn is already resolving.
func request_end_turn(from_phase: int = TurnPhase.Phase.DAWN) -> bool:
	if is_resolving():
		return false
	_pending_ticks = TurnPhase.COUNT - from_phase
	return true

func is_resolving() -> bool:
	return _pending_ticks > 0

## Call every frame with the frame delta. Returns how many ticks fired.
func advance(delta: float) -> int:
	if paused:
		return 0
	if mode == Mode.TURN and _pending_ticks <= 0:
		_accum = 0.0
		return 0
	_accum += delta * speed
	var interval := 1.0 / tick_rate
	var fired := 0
	while _accum >= interval and fired < MAX_TICKS_PER_FRAME:
		_accum -= interval
		step()
		fired += 1
		if mode == Mode.TURN and _pending_ticks <= 0:
			_accum = 0.0
			break
	return fired

## Fire exactly one tick, regardless of timing (used by tests / fast-forward).
func step() -> void:
	tick_index += 1
	ticked.emit(tick_index)
	if mode == Mode.TURN and _pending_ticks > 0:
		_pending_ticks -= 1
		if _pending_ticks == 0:
			turn_resolution_finished.emit()

## Resolve a whole turn instantly (tests, AI fast-forward, "skip animations").
func resolve_turn_now() -> void:
	if not is_resolving():
		request_end_turn()
	while _pending_ticks > 0:
		step()
