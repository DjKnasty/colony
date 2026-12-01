## MapView: debug-draws the active hex layer with placeholder shapes (no art)
## and handles phone input:
##   - tap: select hex          - one-finger drag: pan
##   - two-finger pinch: zoom    - mouse wheel: zoom (desktop testing)
## Mouse clicks/drags arrive as touch events via
## input_devices/pointing/emulate_touch_from_mouse=true.
## TODO(art): replace _draw with TileMapLayer / 3D diorama; fog of war; units.
extends Node2D

const TAP_SLOP_PX := 14.0
const MIN_ZOOM := 0.35
const MAX_ZOOM := 3.0

@export var hex_size: float = 48.0

var grid: HexGrid
var world: World
var layer: int = HexGrid.Layer.SURFACE
var selected: Vector2i = Vector2i(999999, 999999)
var has_selection := false

var camera: Camera2D
var _touches: Dictionary = {}      ## index -> current screen position
var _touch_start: Dictionary = {}  ## index -> start screen position
var _pinch_start_dist := 0.0
var _pinch_start_zoom := 1.0
var _dragged := false

func _ready() -> void:
	grid = HexGrid.new(hex_size)
	camera = Camera2D.new()
	camera.name = "Camera"
	add_child(camera)
	camera.make_current()
	EventBus.world_loaded.connect(_on_world_loaded)
	EventBus.layer_toggle_requested.connect(toggle_layer)
	EventBus.phase_changed.connect(func(_t: int, _p: int) -> void: queue_redraw())

func _on_world_loaded(w: World) -> void:
	world = w
	queue_redraw()

func toggle_layer() -> void:
	layer = HexGrid.Layer.UNDERGROUND if layer == HexGrid.Layer.SURFACE else HexGrid.Layer.SURFACE
	EventBus.layer_changed.emit(layer)
	if has_selection:
		EventBus.hex_selected.emit(selected, layer)
	queue_redraw()

# --- Drawing (placeholder shapes) ----------------------------------------------
func _draw() -> void:
	if world == null:
		return
	var dim := 1.0 if layer == HexGrid.Layer.SURFACE else 0.85
	for t: HexTile in world.map.tiles(layer):
		var pts := grid.corners(t.coord)
		draw_colored_polygon(pts, DefRegistry.biome_color(t.biome) * Color(dim, dim, dim, 1.0))
		var outline := pts.duplicate()
		outline.append(pts[0])
		draw_polyline(outline, Color(0, 0, 0, 0.35), 2.0)
		if t.is_entrance:
			var c: Colony = world.colonies.get(t.owner_colony_id)
			var col := c.get_faction().color if c else Color.WHITE
			draw_circle(grid.hex_to_pixel(t.coord), hex_size * 0.45, col)
			draw_arc(grid.hex_to_pixel(t.coord), hex_size * 0.45, 0, TAU, 24, Color.BLACK, 3.0)
	for n: ResourceNode in world.resource_nodes.values():
		if n.layer != layer or n.amount <= 0.0:
			continue
		var p := grid.hex_to_pixel(n.coord)
		var r := hex_size * (0.15 + 0.2 * n.amount / maxf(n.max_amount, 1.0))
		draw_circle(p, r, _node_color(n.type))
	if has_selection:
		var sel := grid.corners(selected)
		sel.append(sel[0])
		draw_polyline(sel, Color(1, 0.9, 0.2), 5.0)

func _node_color(t: String) -> Color:
	match t:
		ResourceLedger.SUGAR: return Color(1.0, 0.85, 0.3)
		ResourceLedger.PROTEIN: return Color(0.85, 0.3, 0.3)
		_: return Color(0.55, 0.45, 0.35)

# --- Input -------------------------------------------------------------------
func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		_on_touch(event)
	elif event is InputEventScreenDrag:
		_on_drag(event)
	elif event is InputEventMouseButton and event.pressed:
		# Desktop fallback: wheel zoom around cursor.
		if event.button_index == MOUSE_BUTTON_WHEEL_UP:
			_zoom_at(event.position, 1.1)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			_zoom_at(event.position, 1.0 / 1.1)
	elif event is InputEventMagnifyGesture:   # trackpads / some Android builds
		_zoom_at(event.position, event.factor)

func _on_touch(e: InputEventScreenTouch) -> void:
	if e.pressed:
		_touches[e.index] = e.position
		_touch_start[e.index] = e.position
		if _touches.size() == 1:
			_dragged = false
		elif _touches.size() == 2:
			_dragged = true   # a pinch is never a tap
			_pinch_start_dist = _pinch_distance()
			_pinch_start_zoom = camera.zoom.x
	else:
		var was_single := _touches.size() == 1
		_touches.erase(e.index)
		var start: Vector2 = _touch_start.get(e.index, e.position)
		_touch_start.erase(e.index)
		if was_single and not _dragged and start.distance_to(e.position) < TAP_SLOP_PX:
			_select_at_screen(e.position)
		if _touches.size() == 2:
			_pinch_start_dist = _pinch_distance()
			_pinch_start_zoom = camera.zoom.x

func _on_drag(e: InputEventScreenDrag) -> void:
	_touches[e.index] = e.position
	if _touches.size() == 1:
		var start: Vector2 = _touch_start.get(e.index, e.position)
		if start.distance_to(e.position) >= TAP_SLOP_PX:
			_dragged = true
		if _dragged:
			camera.position -= e.relative / camera.zoom
	elif _touches.size() == 2 and _pinch_start_dist > 0.0:
		var z := clampf(_pinch_start_zoom * _pinch_distance() / _pinch_start_dist, MIN_ZOOM, MAX_ZOOM)
		var mid := _pinch_midpoint()
		_zoom_at(mid, z / camera.zoom.x)

func _pinch_distance() -> float:
	var p: Array = _touches.values()
	return (p[0] as Vector2).distance_to(p[1]) if p.size() >= 2 else 0.0

func _pinch_midpoint() -> Vector2:
	var p: Array = _touches.values()
	return ((p[0] as Vector2) + (p[1] as Vector2)) * 0.5

## Zoom by `factor` keeping the world point under `screen_pos` fixed.
func _zoom_at(screen_pos: Vector2, factor: float) -> void:
	var before := screen_to_map(screen_pos)
	var z := clampf(camera.zoom.x * factor, MIN_ZOOM, MAX_ZOOM)
	camera.zoom = Vector2(z, z)
	var after := screen_to_map(screen_pos)
	camera.position += before - after

func screen_to_map(screen_pos: Vector2) -> Vector2:
	return to_local(get_canvas_transform().affine_inverse() * screen_pos)

func _select_at_screen(screen_pos: Vector2) -> void:
	if world == null:
		return
	var h := grid.pixel_to_hex(screen_to_map(screen_pos))
	if not world.map.has_tile(h, layer):
		return
	selected = h
	has_selection = true
	EventBus.hex_selected.emit(h, layer)
	queue_redraw()
