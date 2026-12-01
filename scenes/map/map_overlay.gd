## MapOverlay: dynamic things on the active layer, redrawn only when the
## world changes (phase/turn/selection/layer) - never on pan/zoom.
##   - resource props (honeydew, prey, material) sized by remaining amount
##   - nests: soil mound + Civ-style city banner on the surface; brood pile
##     + royal marker in the Royal Chamber underground
##   - unit stacks rendered as ant FORMATIONS (1-5 sprites in a wedge) with a
##     faction pennant (caste + count) and a health pip bar
##   - selection highlight
## TODO: unit selection/move orders, animated walk cycles, fog of war.
class_name MapOverlay
extends Node2D

const MAX_IN_FORMATION := 5
## Formation slots in hex-size units, back-to-front sorted at draw time.
const FORMATIONS := {
	1: [Vector2(0, 0)],
	2: [Vector2(-0.17, 0.06), Vector2(0.17, -0.06)],
	3: [Vector2(0.17, -0.13), Vector2(-0.19, -0.03), Vector2(0.04, 0.17)],
	4: [Vector2(0.2, -0.16), Vector2(-0.14, -0.14), Vector2(0.15, 0.15), Vector2(-0.2, 0.17)],
	5: [Vector2(0.23, -0.19), Vector2(-0.11, -0.21), Vector2(0.04, 0.0), Vector2(-0.24, 0.15), Vector2(0.2, 0.2)],
}
## Where up to 3 stacks sit inside one hex.
const STACK_SLOTS := {
	1: [Vector2(0.0, 0.12)],
	2: [Vector2(-0.36, 0.3), Vector2(0.36, -0.12)],
	3: [Vector2(-0.4, 0.32), Vector2(0.4, 0.22), Vector2(0.0, -0.3)],
}
const CASTE_PRIORITY := {"queen": 0, "soldier": 1, "ember_swarm": 2, "media_cutter": 3, "worker": 4, "scout": 5, "minim": 6}
const CASTE_LABEL := {
	"queen": "Queen", "worker": "Forager", "minim": "Minim", "soldier": "Major",
	"scout": "Scout", "ember_swarm": "Ember", "media_cutter": "Cutter",
}

var grid: HexGrid
var world: World
var layer_id: int = HexGrid.Layer.SURFACE
var selected := Vector2i.ZERO
var has_selection := false

var _font: Font
var _ellipse := PackedVector2Array()

func _ready() -> void:
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_font = ThemeDB.fallback_font
	for i in 20:
		var a := TAU * i / 20.0
		_ellipse.append(Vector2(cos(a), sin(a) * 0.5))

func setup(p_world: World, p_grid: HexGrid) -> void:
	world = p_world
	grid = p_grid
	queue_redraw()

func _draw() -> void:
	if world == null:
		return
	var s := grid.hex_size
	var stacks := _collect_stacks()
	var nodes_here := {}
	for n: ResourceNode in world.resource_nodes.values():
		if n.layer == layer_id and n.amount > 0.0:
			nodes_here[n.coord] = n
	# Draw row by row (top to bottom) so lower hexes overlap upper ones.
	var coords: Array = world.map.layers[layer_id].values().map(func(t: HexTile) -> Vector2i: return t.coord)
	coords.sort_custom(func(a: Vector2i, b: Vector2i) -> bool: return grid.hex_to_pixel(a).y < grid.hex_to_pixel(b).y)
	for coord: Vector2i in coords:
		var c := grid.hex_to_pixel(coord)
		var t := world.map.get_tile(coord, layer_id)
		var has_units := stacks.has(coord)
		if t.is_entrance:
			_draw_nest(t, c, s)
		if nodes_here.has(coord):
			_draw_node(nodes_here[coord], c + (Vector2(0, -0.3) * s if has_units or t.is_entrance else Vector2.ZERO), s)
	for coord: Vector2i in coords:
		if not stacks.has(coord):
			continue
		var c := grid.hex_to_pixel(coord)
		var list: Array = stacks[coord]
		var n := mini(list.size(), 3)
		for i in n:
			_draw_stack(list[i], c + STACK_SLOTS[n][i] * s, s)
	# City banners last so units never cover them (Civ convention).
	for coord: Vector2i in coords:
		var t := world.map.get_tile(coord, layer_id)
		var col: Colony = world.colonies.get(t.owner_colony_id) if t.is_entrance else null
		if col != null:
			var dy := 0.52 if layer_id == HexGrid.Layer.SURFACE else 0.8
			_city_banner(col, grid.hex_to_pixel(coord) + Vector2(0, s * dy), s, col.get_faction().color)
	if has_selection:
		_draw_selection(selected, s)

# --- Data -------------------------------------------------------------------
## coord -> [ {colony, caste, members:[...]} ], grouped per colony+caste.
func _collect_stacks() -> Dictionary:
	var by_key := {}
	for col: Colony in world.colony_list():
		for m in col.living_members():
			if m.layer != layer_id:
				continue
			# One column per colony per hex (GDD §6.2: a hex holds one army column).
			var key := "%s|%d|%d" % [col.id, m.coord.x, m.coord.y]
			if not by_key.has(key):
				by_key[key] = {"colony": col, "caste": m.caste_id, "coord": m.coord, "members": []}
			by_key[key].members.append(m)
	var out := {}
	for st in by_key.values():
		# Lead caste = highest display priority; members sorted so the
		# formation shows the column's heavy hitters first.
		st.members.sort_custom(func(a: ColonyMember, b: ColonyMember) -> bool:
			return CASTE_PRIORITY.get(a.caste_id, 9) < CASTE_PRIORITY.get(b.caste_id, 9))
		var lead: String = st.members[0].caste_id
		var mixed := false
		for m: ColonyMember in st.members:
			if m.caste_id != lead:
				mixed = true
		st["caste"] = lead
		st["mixed"] = mixed
		if not out.has(st.coord):
			out[st.coord] = []
		out[st.coord].append(st)
	for coord in out:   # royals first, then biggest stacks
		out[coord].sort_custom(func(a: Dictionary, b: Dictionary) -> bool:
			if (a.caste == "queen") != (b.caste == "queen"):
				return a.caste == "queen"
			return a.members.size() > b.members.size())
	return out

# --- Pieces -------------------------------------------------------------------
func _shadow(c: Vector2, w: float, alpha: float = 0.38) -> void:
	var pts := PackedVector2Array()
	for p in _ellipse:
		pts.append(c + p * w)
	draw_colored_polygon(pts, Color(0, 0, 0, alpha))

func _sprite(tex: Texture2D, c: Vector2, size: float, rot: float = 0.0, mod := Color.WHITE) -> void:
	if tex == null:
		draw_circle(c, size * 0.3, mod)
		return
	draw_set_transform(c, rot, Vector2.ONE)
	draw_texture_rect(tex, Rect2(Vector2(-size, -size) * 0.5, Vector2(size, size)), false, mod)
	draw_set_transform(Vector2.ZERO, 0.0, Vector2.ONE)

func _draw_node(n: ResourceNode, c: Vector2, s: float) -> void:
	var frac := clampf(n.amount / maxf(n.max_amount, 1.0), 0.0, 1.0)
	var size := s * (0.75 + 0.35 * frac)
	_shadow(c + Vector2(s * 0.05, size * 0.28), size * 0.42, 0.35)
	_sprite(ArtLibrary.prop("node_" + n.type), c, size)

func _draw_nest(t: HexTile, c: Vector2, s: float) -> void:
	var col: Colony = world.colonies.get(t.owner_colony_id)
	if col == null:
		return
	var fcol := col.get_faction().color
	if layer_id == HexGrid.Layer.SURFACE:
		_shadow(c + Vector2(s * 0.06, s * 0.3), s * 0.78, 0.4)
		_sprite(ArtLibrary.prop("nest_mound"), c, s * 1.55)
	else:
		_sprite(ArtLibrary.prop("brood_pile"), c + Vector2(-s * 0.32, s * 0.1), s * 0.5)

## Civ-style city banner: faction plate, population badge, name.
func _city_banner(col: Colony, at: Vector2, s: float, fcol: Color) -> void:
	var name := col.get_faction().name
	var fs := int(s * 0.26)
	var tw := _font.get_string_size(name, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var h := s * 0.36
	var w := tw + h * 2.0
	var r := Rect2(at - Vector2(w * 0.5, h * 0.5), Vector2(w, h))
	var sb := StyleBoxFlat.new()
	sb.bg_color = fcol.darkened(0.35)
	sb.border_color = fcol.lightened(0.35)
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(int(h * 0.5))
	sb.shadow_color = Color(0, 0, 0, 0.45)
	sb.shadow_size = 3
	draw_style_box(sb, r)
	var badge_c := r.position + Vector2(h * 0.5, h * 0.5)
	draw_circle(badge_c, h * 0.62, Color(0.1, 0.08, 0.06))
	draw_arc(badge_c, h * 0.62, 0, TAU, 24, fcol.lightened(0.4), 2.0, true)
	var pop := str(col.living_members().size())
	_text(pop, badge_c, fs, Color.WHITE)
	_text(name, r.position + Vector2(h * 1.4 + tw * 0.5, h * 0.5), fs, Color(1, 0.97, 0.9))

func _draw_stack(st: Dictionary, c: Vector2, s: float) -> void:
	var col: Colony = st.colony
	var caste: String = st.caste
	var members: Array = st.members
	var count := members.size()
	var shown := mini(count, MAX_IN_FORMATION)
	if caste == "queen":
		shown = 1
	var slots: Array = FORMATIONS[shown].duplicate()
	slots.sort_custom(func(a: Vector2, b: Vector2) -> bool: return a.y < b.y)
	var spread := 1.0 if count > 1 else 0.0
	# slots are sorted back-to-front; lead caste takes the front (lowest) slot
	for i in shown:
		var m: ColonyMember = members[shown - 1 - i]
		var tex := ArtLibrary.unit(col.faction_id, m.caste_id)
		var size := s * 0.95 * ArtLibrary.unit_scale(m.caste_id, col.faction_id)
		var p: Vector2 = c + slots[i] * s * spread * 1.35
		var jitter := (absi(hash(m.id)) % 100 / 100.0 - 0.5) * 0.35
		_shadow(p + Vector2(size * 0.08, size * 0.22), size * 0.36, 0.33)
		_sprite(tex, p, size, jitter)
	var label: String = CASTE_LABEL.get(caste, caste.capitalize()) + ("+" if st.get("mixed", false) else "")
	_unit_flag(col, caste, count, members, c + Vector2(0, -s * 0.56), s, label)

## Civ-style unit pennant: faction color, caste + count, health pips below.
func _unit_flag(col: Colony, caste: String, count: int, members: Array, at: Vector2, s: float, override := "") -> void:
	var fcol := col.get_faction().color
	var name: String = override if override != "" else CASTE_LABEL.get(caste, caste.capitalize())
	var label := "%s %d" % [name, count] if not (caste == "queen" and count == 1) else "Queen"
	var fs := int(s * 0.24)
	var tw := _font.get_string_size(label, HORIZONTAL_ALIGNMENT_LEFT, -1, fs).x
	var h := s * 0.3
	var r := Rect2(at - Vector2(tw * 0.5 + h * 0.4, h * 0.5), Vector2(tw + h * 0.8, h))
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(fcol.r, fcol.g, fcol.b, 0.92).darkened(0.2)
	sb.border_color = Color(0.08, 0.06, 0.04, 0.9)
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(4)
	sb.corner_radius_bottom_left = int(h * 0.5)
	sb.corner_radius_bottom_right = int(h * 0.5)
	draw_style_box(sb, r)
	_text(label, r.get_center(), fs, Color.WHITE)
	# health pips
	var hp := 0.0
	var mx := 0.0
	for m: ColonyMember in members:
		hp += m.hp
		mx += m.get_def().hp
	var frac := clampf(hp / maxf(mx, 0.001), 0.0, 1.0)
	var pw := r.size.x * 0.8
	var pr := Rect2(Vector2(at.x - pw * 0.5, r.end.y + 2.0), Vector2(pw, maxf(3.0, s * 0.06)))
	draw_rect(pr.grow(1.0), Color(0, 0, 0, 0.7))
	var hc := Color(0.35, 0.85, 0.3) if frac > 0.6 else (Color(0.95, 0.8, 0.2) if frac > 0.3 else Color(0.9, 0.25, 0.2))
	draw_rect(Rect2(pr.position, Vector2(pr.size.x * frac, pr.size.y)), hc)

func _text(t: String, center: Vector2, fs: int, col: Color) -> void:
	var sz := _font.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs)
	var pos := center + Vector2(-sz.x * 0.5, fs * 0.35)
	draw_string_outline(_font, pos, t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, 3, Color(0, 0, 0, 0.75))
	draw_string(_font, pos, t, HORIZONTAL_ALIGNMENT_LEFT, -1, fs, col)

func _draw_selection(coord: Vector2i, s: float) -> void:
	var k := grid.corners(coord)
	draw_colored_polygon(k, Color(1.0, 0.85, 0.3, 0.12))
	var loop := k.duplicate()
	loop.append(k[0])
	draw_polyline(loop, Color(1.0, 0.8, 0.2, 0.35), 9.0, true)
	draw_polyline(loop, Color(1.0, 0.93, 0.55), 3.0, true)
