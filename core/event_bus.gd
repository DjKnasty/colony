## EventBus (autoload "EventBus")
## Global signal hub so the simulation, view, HUD and net layers never hold
## direct references to each other. The simulation itself does NOT depend on
## this autoload (so it can run in headless tests); GameManager forwards
## Simulation/TickSystem signals here.
extends Node

# --- Time / turn flow --------------------------------------------------------
signal tick(tick_index: int)                       ## one simulation step (= one turn phase)
signal phase_changed(turn: int, phase: int)        ## TurnPhase.Phase value
signal turn_started(turn: int)
signal turn_ended(turn: int, report: Dictionary)   ## Dusk report
signal sim_paused_changed(paused: bool)
signal sim_speed_changed(speed: float)

# --- World state -------------------------------------------------------------
signal world_loaded(world: World)
signal resources_changed(colony_id: String, totals: Dictionary)
signal member_hatched(colony_id: String, caste_id: String)
signal member_died(colony_id: String, caste_id: String, cause: String)

# --- Map / input -------------------------------------------------------------
signal hex_selected(coord: Vector2i, layer: int)
signal layer_changed(layer: int)

# --- Requests from UI (UI never mutates the world directly) -------------------
signal end_turn_requested()
signal layer_toggle_requested()

# --- Persistence / network ---------------------------------------------------
signal game_saved(where: String, ok: bool)
signal game_loaded(where: String, ok: bool)
signal remote_action_received(action: Dictionary)  ## TODO(multiplayer): from realtime
