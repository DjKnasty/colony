## HUD: tiny phone-first overlay, built in code (no art/theme yet).
##   top:    turn/phase + sugar/protein/material/larvae readout
##   bottom: [Layer toggle] [selected-hex info] [End Turn]
## Large touch targets (>= 96 px tall at 720x1280 base). The full-rect root
## ignores input so map taps pass through to MapView.
## TODO(UI): theme, icons, safe-area insets (DisplayServer.get_display_safe_area),
## colony/brood/research panels, turn report sheet.
extends CanvasLayer

const FONT_SIZE := 28
const BUTTON_SIZE := Vector2(190, 104)

@export var local_colony_id: String = "col1"

var world: World
var _turn_label: Label
var _res_label: Label
var _info_label: Label
var _layer_button: Button
var _end_turn_button: Button

func _ready() -> void:
	_build()
	EventBus.world_loaded.connect(func(w: World) -> void:
		world = w
		_refresh_turn())
	EventBus.resources_changed.connect(_on_resources_changed)
	EventBus.phase_changed.connect(func(_t: int, _p: int) -> void: _refresh_turn())
	EventBus.turn_ended.connect(func(_t: int, _r: Dictionary) -> void:
		_end_turn_button.disabled = false
		_refresh_turn())
	EventBus.layer_changed.connect(_on_layer_changed)
	EventBus.hex_selected.connect(_on_hex_selected)

func _build() -> void:
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)

	var top := PanelContainer.new()
	top.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	top.mouse_filter = Control.MOUSE_FILTER_STOP
	root.add_child(top)
	var top_box := VBoxContainer.new()
	top.add_child(top_box)
	_turn_label = _label("Turn 1")
	_res_label = _label("Sugar 0  Protein 0  Material 0  Larvae 0")
	top_box.add_child(_turn_label)
	top_box.add_child(_res_label)

	var bottom := PanelContainer.new()
	bottom.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	bottom.grow_vertical = Control.GROW_DIRECTION_BEGIN
	root.add_child(bottom)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	bottom.add_child(row)

	_layer_button = _button("Surface")
	_layer_button.pressed.connect(func() -> void: EventBus.layer_toggle_requested.emit())
	row.add_child(_layer_button)

	_info_label = _label("Tap a hex")
	_info_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_info_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_info_label.add_theme_font_size_override("font_size", 22)
	row.add_child(_info_label)

	_end_turn_button = _button("End Turn")
	_end_turn_button.pressed.connect(func() -> void:
		_end_turn_button.disabled = true
		EventBus.end_turn_requested.emit())
	row.add_child(_end_turn_button)

func _label(text: String) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", FONT_SIZE)
	return l

func _button(text: String) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = BUTTON_SIZE
	b.add_theme_font_size_override("font_size", FONT_SIZE)
	return b

func _refresh_turn() -> void:
	if world:
		_turn_label.text = "Turn %d  ·  %s" % [world.turn, TurnPhase.name_of(world.phase)]

func _on_resources_changed(colony_id: String, t: Dictionary) -> void:
	if colony_id != local_colony_id:
		return
	_res_label.text = "Sugar %d  Protein %d  Material %d  Larvae %d" % [
		int(t.get("sugar", 0)), int(t.get("protein", 0)), int(t.get("material", 0)), int(t.get("larvae", 0))]

func _on_layer_changed(layer: int) -> void:
	_layer_button.text = "Surface" if layer == HexGrid.Layer.SURFACE else "Under"

func _on_hex_selected(coord: Vector2i, layer: int) -> void:
	if world == null:
		return
	var t := world.map.get_tile(coord, layer)
	if t == null:
		return
	var lines := ["(%d,%d) %s" % [coord.x, coord.y, t.biome.replace("_", " ")]]
	if t.is_entrance:
		var c: Colony = world.colonies.get(t.owner_colony_id)
		if c:
			lines.append("%s nest · %d ants" % [c.get_faction().name, c.living_members().size()])
	for n in world.nodes_at(coord, layer):
		lines.append("%s %d/%d" % [n.type, int(n.amount), int(n.max_amount)])
	_info_label.text = "\n".join(lines)
