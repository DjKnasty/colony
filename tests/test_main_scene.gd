## Headless boot test of the real main scene (autoloads + GameManager + MapView + HUD):
##   godot --headless --path . --script res://tests/test_main_scene.gd
## Presses End Turn via the EventBus, simulates a tap / drag / pinch / layer toggle.
extends SceneTree

var _frames := 0
var _main: Node
var _bus: Node
var _turns_ended := 0
var _selected := false
var _fail := 0
var _expected_resume := ""

func _initialize() -> void:
	_bus = root.get_node("EventBus")
	_main = (load("res://scenes/main.tscn") as PackedScene).instantiate()
	_main.continue_last_save = false
	root.add_child(_main)
	_bus.turn_ended.connect(func(t: int, _r: Dictionary) -> void:
		_turns_ended += 1
		print("  turn %d ended (phase ticks driven by _process)" % t))
	_bus.hex_selected.connect(func(c: Vector2i, l: int) -> void:
		_selected = true
		print("  hex_selected %s layer %d" % [c, l]))

func _touch(idx: int, pos: Vector2, pressed: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = idx
	e.position = _w(pos)
	e.pressed = pressed
	root.push_input(e)

func _drag(idx: int, pos: Vector2, rel: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = idx
	e.position = _w(pos)
	e.relative = root.get_final_transform().basis_xform(rel)
	root.push_input(e)

## Test coords are in 720x1280 viewport space; headless window is tiny,
## so map them into window space like a real touchscreen would deliver.
func _w(p: Vector2) -> Vector2:
	return root.get_final_transform() * p

func _process(_delta: float) -> bool:
	_frames += 1
	var map: Node2D = _main.get_node("MapView")
	match _frames:
		2:
			_bus.end_turn_requested.emit()
		3:
			var center := root.get_visible_rect().size * 0.5  # map origin hex is centered
			_touch(0, center, true)
			_touch(0, center, false)
		4:
			var cam: Camera2D = map.camera
			var p0 := cam.position
			_touch(0, Vector2(300, 600), true)
			_drag(0, Vector2(360, 640), Vector2(60, 40))
			_touch(0, Vector2(360, 640), false)
			print("  pan: camera moved %s" % (cam.position - p0))
			_check(cam.position != p0, "one-finger drag pans")
			var z0 := cam.zoom.x
			_touch(0, Vector2(300, 600), true)
			_touch(1, Vector2(420, 600), true)
			_drag(1, Vector2(540, 600), Vector2(120, 0))
			_touch(1, Vector2(540, 600), false)
			_touch(0, Vector2(300, 600), false)
			print("  pinch: zoom %.2f -> %.2f" % [z0, cam.zoom.x])
			_check(cam.zoom.x > z0, "two-finger pinch zooms")
			_bus.layer_toggle_requested.emit()
			_check(map.layer == 1, "layer toggles to underground")
	if _turns_ended == 1 and _expected_resume.is_empty():
		_check(_main.world.turn == 2, "End Turn resolved one turn through the real game loop")
		_bus.end_turn_requested.emit()
		for i in 3:
			_main.ticks.step()
		var uninterrupted := Simulation.new(WorldFactory.new_match(_main.map_seed, _main.map_radius))
		for turn in 2:
			uninterrupted.run_turn()
		_expected_resume = WorldSerializer.to_json(uninterrupted.world)
		_main.notification(Node.NOTIFICATION_APPLICATION_PAUSED)
		_main.free()
		_main = (load(ProjectSettings.get_setting("application/run/main_scene")) as PackedScene).instantiate()
		root.add_child(_main)
		_check(_main.world.phase == TurnPhase.Phase.CONFLICT, "relaunch reads the background save")
	elif _turns_ended >= 2 or _frames > 240:
		_check(_turns_ended == 2 and WorldSerializer.to_json(_main.world) == _expected_resume,
			"relaunch finishes the interrupted turn once and stops at Dawn")
		if "--offline-build" in OS.get_cmdline_user_args():
			_check(OS.has_feature("offline_play"), "loaded the offline export")
			_check(not root.get_node("SupabaseClient").is_configured(), "backend disabled even with config present")
			_check(not FileAccess.file_exists("res://config/supabase.cfg"), "private config excluded")
			_check(ResourceLoader.exists("res://art/units/red_ants_worker.png"), "packed unit art available")
		_check(_selected, "tap selected a hex")
		var gm := _main
		print("  world turn=%d tick=%d  local sugar=%.1f" % [gm.world.turn, gm.world.tick, gm.local_colony().ledger.get_amount("sugar")])
		print("MAIN SCENE OK" if _fail == 0 else "MAIN SCENE FAILED")
		quit(1 if _fail else 0)
	return false

func _check(c: bool, msg: String) -> void:
	if not c:
		_fail += 1
	print("  %s %s" % ["ok  " if c else "FAIL", msg])
