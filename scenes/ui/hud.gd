## HUD: tiny phone-first overlay, built in code (no art/theme yet).
##   top:    turn/phase + sugar/protein/material/larvae readout
##   bottom: [Layer toggle] [selected-hex info] [End Turn]
## Large touch targets (>= 96 px tall at 720x1280 base). The full-rect root
## ignores input so map taps pass through to MapView.
## TODO(UI): theme, icons,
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
		_end_turn_button.disabled = w.phase != TurnPhase.Phase.DAWN
		var home: Colony = w.colonies.get(local_colony_id)
		if home:
			_apply_faction_style(home.get_faction().color)
		_refresh_turn())
	EventBus.resources_changed.connect(_on_resources_changed)
	EventBus.phase_changed.connect(func(_t: int, _p: int) -> void: _refresh_turn())
	EventBus.turn_ended.connect(func(_t: int, _r: Dictionary) -> void:
		_end_turn_button.disabled = false
		_refresh_turn())
	EventBus.layer_changed.connect(_on_layer_changed)
	EventBus.hex_selected.connect(_on_hex_selected)

const RES_ICONS := {
	"sugar": "node_sugar", "protein": "node_protein",
	"material": "node_material", "larvae": "brood_pile",
}
const PANEL_BG := Color(0.08, 0.06, 0.045, 0.9)
const GOLD := Color(0.93, 0.78, 0.45)

var _res_labels: Dictionary = {}
var _top: PanelContainer
var _bottom: PanelContainer
var _phase_label: Label

func _build() -> void:
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)
	if DisplayServer.get_name() == "iOS":
		get_viewport().size_changed.connect(_fit_safe_area.bind(root))
		_fit_safe_area.call_deferred(root)

	# --- top: turn + resources -------------------------------------------------
	_top = PanelContainer.new()
	_top.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	_top.mouse_filter = Control.MOUSE_FILTER_STOP
	root.add_child(_top)
	var top_box := VBoxContainer.new()
	top_box.add_theme_constant_override("separation", 6)
	_top.add_child(top_box)
	var title_row := HBoxContainer.new()
	top_box.add_child(title_row)
	_turn_label = _label("Turn 1", 30)
	_turn_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_turn_label.add_theme_color_override("font_color", GOLD)
	title_row.add_child(_turn_label)
	_phase_label = _label("DAWN", 22)
	_phase_label.add_theme_color_override("font_color", Color(1, 1, 1, 0.75))
	title_row.add_child(_phase_label)
	var res_row := HBoxContainer.new()
	res_row.add_theme_constant_override("separation", 10)
	top_box.add_child(res_row)
	for res in ["sugar", "protein", "material", "larvae"]:
		var chip := HBoxContainer.new()
		chip.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		chip.add_theme_constant_override("separation", 4)
		var icon := TextureRect.new()
		icon.texture = ArtLibrary.prop(RES_ICONS[res])
		icon.custom_minimum_size = Vector2(46, 46)
		icon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		icon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		icon.tooltip_text = res.capitalize()
		chip.add_child(icon)
		var v := _label("0", 28)
		chip.add_child(v)
		_res_labels[res] = v
		res_row.add_child(chip)
	_res_label = _label("", 1)   # kept for API compatibility; chips are the readout
	_res_label.visible = false
	top_box.add_child(_res_label)

	# --- bottom: layer toggle | hex info | End Turn ----------------------------
	_bottom = PanelContainer.new()
	_bottom.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	_bottom.grow_vertical = Control.GROW_DIRECTION_BEGIN
	root.add_child(_bottom)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	_bottom.add_child(row)

	_layer_button = _button("Surface")
	_layer_button.pressed.connect(func() -> void: EventBus.layer_toggle_requested.emit())
	row.add_child(_layer_button)

	_info_label = _label("Tap a hex", 22)
	_info_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_info_label.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_info_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_info_label.add_theme_color_override("font_color", Color(1, 0.96, 0.88, 0.9))
	row.add_child(_info_label)

	_end_turn_button = _button("End Turn")
	_end_turn_button.pressed.connect(func() -> void:
		_end_turn_button.disabled = true
		EventBus.end_turn_requested.emit())
	row.add_child(_end_turn_button)
	_apply_faction_style(Color(0.75, 0.22, 0.17))

## iOS reports physical screen pixels. The HUD uses stretched canvas coordinates.
func _fit_safe_area(root: Control) -> void:
	var safe := DisplayServer.get_display_safe_area()
	var screen := DisplayServer.screen_get_size()
	if safe.has_area() and screen.x > 0 and screen.y > 0:
		var scale := get_viewport().get_visible_rect().size / Vector2(screen)
		var inset_start := Vector2(safe.position) * scale
		var inset_end := Vector2(screen - safe.end) * scale
		root.offset_left = inset_start.x
		root.offset_top = inset_start.y
		root.offset_right = -inset_end.x
		root.offset_bottom = -inset_end.y

## Faction-tinted chrome (Civ-style): dark panels with a faction-color edge,
## gold-trimmed buttons, End Turn filled with the faction color.
func _apply_faction_style(fcol: Color) -> void:
	_top.add_theme_stylebox_override("panel", _panel_style(fcol, true))
	_bottom.add_theme_stylebox_override("panel", _panel_style(fcol, false))
	_style_button(_layer_button, Color(0.16, 0.12, 0.09), GOLD.darkened(0.2))
	_style_button(_end_turn_button, fcol.darkened(0.15), GOLD)

func _panel_style(fcol: Color, top: bool) -> StyleBoxFlat:
	var sb := StyleBoxFlat.new()
	sb.bg_color = PANEL_BG
	sb.border_color = fcol
	if top:
		sb.border_width_bottom = 4
		sb.corner_radius_bottom_left = 22
		sb.corner_radius_bottom_right = 22
	else:
		sb.border_width_top = 4
		sb.corner_radius_top_left = 22
		sb.corner_radius_top_right = 22
	sb.shadow_color = Color(0, 0, 0, 0.5)
	sb.shadow_size = 8
	sb.set_content_margin_all(14)
	sb.content_margin_left = 18
	sb.content_margin_right = 18
	return sb

func _style_button(b: Button, bg: Color, border: Color) -> void:
	for state in ["normal", "hover", "pressed", "disabled", "focus"]:
		var sb := StyleBoxFlat.new()
		sb.bg_color = bg.lightened(0.12) if state == "hover" else (bg.darkened(0.2) if state == "pressed" else bg)
		if state == "disabled":
			sb.bg_color = bg.darkened(0.45)
		if state == "focus":
			sb.draw_center = false
		sb.border_color = border
		sb.set_border_width_all(3)
		sb.set_corner_radius_all(16)
		sb.shadow_color = Color(0, 0, 0, 0.4)
		sb.shadow_size = 4
		sb.set_content_margin_all(10)
		b.add_theme_stylebox_override(state, sb)
	b.add_theme_color_override("font_color", Color(1, 0.97, 0.9))
	b.add_theme_color_override("font_disabled_color", Color(1, 1, 1, 0.45))

func _label(text: String, size: int = FONT_SIZE) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_constant_override("outline_size", 4)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.6))
	return l

func _button(text: String) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = BUTTON_SIZE
	b.add_theme_font_size_override("font_size", FONT_SIZE)
	return b

func _refresh_turn() -> void:
	if world:
		_turn_label.text = "Turn %d" % world.turn
		_phase_label.text = TurnPhase.name_of(world.phase).capitalize()

func _on_resources_changed(colony_id: String, t: Dictionary) -> void:
	if colony_id != local_colony_id:
		return
	for res in _res_labels:
		_res_labels[res].text = str(int(t.get(res, 0)))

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
