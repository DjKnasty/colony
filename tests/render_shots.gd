## Renders review screenshots of the real main scene (needs a display; e.g.
##   xvfb-run -a -s "-screen 0 720x1280x24" godot --path . --rendering-driver opengl3 \
##     --resolution 720x1280 --script res://tests/render_shots.gd -- --out=/workspace/colony-shots
extends SceneTree

var _f := 0
var _main: Node
var _map: Node2D
var _out := "/workspace/colony-shots"
var _shots: Array = []

func _initialize() -> void:
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--out="):
			_out = a.get_slice("=", 1)
	DirAccess.make_dir_recursive_absolute(_out)
	_main = (load("res://scenes/main.tscn") as PackedScene).instantiate()
	_main.continue_last_save = false
	root.add_child(_main)

func _process(_d: float) -> bool:
	_f += 1
	if _f == 1:
		DisplayServer.window_set_size(Vector2i(720, 1280))
		root.size = Vector2i(720, 1280)
	if _f == 2:
		_map = _main.get_node("MapView")
		# Play four turns so foragers fan out to food and soldiers muster.
		for i in 4:
			_main.ticks.resolve_turn_now()
		_map.overlay.queue_redraw()
		var home: Colony = _main.world.colonies["col1"]
		var rival: Colony = _main.world.colonies["col2"]
		var forage := _first_member_coord(home, "worker")
		_shots = [
			["surface", 0, home.entrance + Vector2i(-1, -1), 0.8],
			["surface_zoom", 0, home.entrance + Vector2i(1, -1), 2.2],
			["formations_zoom", 0, home.entrance + Vector2i(1, -1), 3.0],
			["surface_rival_zoom", 0, rival.entrance + Vector2i(0, -1), 2.0],
			["surface_forage_zoom", 0, forage, 2.4],
			["underground", 1, home.entrance, 1.0],
			["underground_zoom", 1, home.entrance, 2.2],
		]
	if _f >= 4 and not _shots.is_empty() and (_f - 4) % 4 == 0:
		var s: Array = _shots[0]
		if _map.layer != s[1]:
			_map.toggle_layer()
		_map.focus(s[2], s[3])
		if s[0] == "surface_zoom":
			_map.selected = s[2]
	if _f >= 6 and not _shots.is_empty() and (_f - 6) % 4 == 0:
		var s: Array = _shots.pop_front()
		var img := root.get_texture().get_image()
		img.save_png("%s/%s.png" % [_out, s[0]])
		print("saved ", s[0])
		if _shots.is_empty():
			quit()
	if _f > 200:
		quit()
	return false

func _first_member_coord(c: Colony, caste: String) -> Vector2i:
	for m in c.living_members():
		if m.caste_id == caste and m.layer == 0:
			return m.coord
	return c.entrance
