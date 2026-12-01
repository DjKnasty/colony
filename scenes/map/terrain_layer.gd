## TerrainLayer: renders ONE map layer (surface or underground) as textured,
## lit hex terrain. All geometry is baked once into a handful of ArrayMeshes
## (one per terrain texture) in build(); _draw() just submits them, and Godot
## caches the canvas commands, so pan/zoom never rebuilds anything.
##
## Look (Civ-style, insect scale):
##   - world-space UVs so textures flow across tiles (no per-hex stamp)
##   - soft biome transitions: each hex edge feathers the neighbor's texture in
##   - continuous elevation shading from noise + top-left hillshade, per-tile
##     tint only at the hex center (no seams)
##   - underground: lit tunnels and chambers carved into the soil
##   - faint grid, map edge fading into darkness
class_name TerrainLayer
extends Node2D

const TEX_WORLD := 300.0             ## world px covered by one texture repeat
const LIGHT_DIR := Vector2(-0.7, -0.7)
const FEATHER_IN := 0.5             ## how far a neighbor's texture bleeds in (0..1 of radius)
const FEATHER_ALPHA := 0.42
const EDGE_FADE := 0.55              ## map-border fade width (x hex size)

var grid: HexGrid
var world: World
var layer_id: int = HexGrid.Layer.SURFACE

var _base: Dictionary = {}           ## texture id -> ArrayMesh
var _feather: Dictionary = {}        ## texture id -> ArrayMesh
var _tunnel_rim: ArrayMesh
var _tunnel_floor: ArrayMesh
var _shore: ArrayMesh
var _glow: ArrayMesh
var _grid_lines: Array[PackedVector2Array] = []
var _bg_tex: Texture2D
var _bg_mod := Color(0.3, 0.3, 0.3)
var _bounds := Rect2()
var _noise: FastNoiseLite
var _brightness := 1.0

func build(p_world: World, p_grid: HexGrid, p_layer: int) -> void:
	world = p_world
	grid = p_grid
	layer_id = p_layer
	texture_repeat = CanvasItem.TEXTURE_REPEAT_ENABLED
	texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	_noise = FastNoiseLite.new()
	_noise.seed = world.map.seed_value + layer_id * 7
	_noise.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	_noise.frequency = 1.0 / 210.0
	_noise.fractal_octaves = 3
	var underground := layer_id == HexGrid.Layer.UNDERGROUND
	_brightness = 0.8 if underground else 1.0
	_bg_tex = ArtLibrary.terrain("bedrock" if underground else "soil")
	_bg_mod = Color(0.22, 0.22, 0.24) if underground else Color(0.3, 0.3, 0.26)
	_bake()
	queue_redraw()

# ----------------------------------------------------------------------------
var _uv_scale := TEX_WORLD   ## set per texture while baking

func _uv(p: Vector2) -> Vector2:
	return p / _uv_scale

func _biome(t: HexTile) -> Dictionary:
	return DefRegistry.biomes.get(t.biome, {})

func _tint(t: HexTile) -> Color:
	var a: Array = _biome(t).get("tint", [1, 1, 1])
	return Color(a[0], a[1], a[2])

func _scale_for(t: HexTile) -> float:
	return float(_biome(t).get("tex_world", TEX_WORLD))

func _shade(p: Vector2) -> float:
	var n := _noise.get_noise_2dv(p)
	var ahead := _noise.get_noise_2dv(p + LIGHT_DIR * 14.0)
	var hill := clampf((ahead - n) * 7.0, -0.14, 0.14)   # facing the light = brighter
	return _brightness * (0.98 + 0.1 * n - hill)

var _cur_tint := Color.WHITE

func _col(p: Vector2, center_mul: float, w_center: float, a: float = 1.0) -> Color:
	var b := _shade(p) * lerpf(1.0, center_mul, w_center)
	return Color(b * _cur_tint.r, b * _cur_tint.g, b * _cur_tint.b, a)

func _tex_id(t: HexTile) -> String:
	return str(DefRegistry.biomes.get(t.biome, {}).get("texture", t.biome))

## Ground biome per layer; every other biome is painted on top as an
## organic, noise-edged blob so regions merge and borders aren't hex-shaped.
const GROUND := {HexGrid.Layer.SURFACE: "grass", HexGrid.Layer.UNDERGROUND: "soil"}
const BLOB_ORDER := ["bare_soil", "leaf_litter", "flower_meadow", "rock_flat", "puddle",
	"root_tangle", "sand", "clay", "bedrock"]
const BLOB_SEG := 28

func _bake() -> void:
	DefRegistry.ensure_loaded()
	_edge_noise = FastNoiseLite.new()
	_edge_noise.seed = world.map.seed_value + 99 + layer_id
	_edge_noise.frequency = 1.0 / 46.0
	_edge_noise.fractal_octaves = 3
	var ground := HexTile.new(Vector2i.ZERO, layer_id, GROUND[layer_id])
	var ground_tid := _tex_id(ground)
	var base := _MeshBuilder.new()
	var blobs: Dictionary = {}      ## biome -> _MeshBuilder
	var rim := _MeshBuilder.new()
	var floor_b := _MeshBuilder.new()
	var shore := _MeshBuilder.new()
	var glow := _MeshBuilder.new()
	_grid_lines.clear()
	var min_p := Vector2(INF, INF)
	var max_p := -min_p
	for t: HexTile in world.map.tiles(layer_id):
		var c := grid.hex_to_pixel(t.coord)
		min_p = min_p.min(c)
		max_p = max_p.max(c)
		var k := grid.corners(t.coord)
		var h := absi(hash(t.coord)) % 1000 / 1000.0
		var center_mul := (0.95 + 0.1 * t.height) * (0.98 + 0.04 * h)
		# 1) ground everywhere: hex = 6 triangles split in 4 (smooth vertex lighting)
		_cur_tint = _tint(ground)
		_uv_scale = _scale_for(ground)
		for i in 6:
			var a := k[i]
			var b := k[(i + 1) % 6]
			var m1 := (c + a) * 0.5
			var m2 := (a + b) * 0.5
			var m3 := (c + b) * 0.5
			var cc := _col(c, center_mul, 1.0)
			var ca := _col(a, center_mul, 0.0)
			var cb := _col(b, center_mul, 0.0)
			var c1 := _col(m1, center_mul, 0.5)
			var c2 := _col(m2, center_mul, 0.0)
			var c3 := _col(m3, center_mul, 0.5)
			base.tri(c, m1, m3, cc, c1, c3, _uv(c), _uv(m1), _uv(m3))
			base.tri(m1, a, m2, c1, ca, c2, _uv(m1), _uv(a), _uv(m2))
			base.tri(m1, m2, m3, c1, c2, c3, _uv(m1), _uv(m2), _uv(m3))
			base.tri(m3, m2, b, c3, c2, cb, _uv(m3), _uv(m2), _uv(b))
			# map border: fade the ground out into the dark surround
			var mid := (a + b) * 0.5
			if world.map.get_tile(grid.pixel_to_hex(c + (mid - c) * 2.0), layer_id) == null:
				var oa := c + (a - c) * (1.0 + EDGE_FADE)
				var ob := c + (b - c) * (1.0 + EDGE_FADE)
				var e0 := _col(a, 1.0, 0.0, 1.0)
				var e1 := _col(b, 1.0, 0.0, 1.0)
				var z0 := _col(oa, 1.0, 0.0, 0.0)
				var z1 := _col(ob, 1.0, 0.0, 0.0)
				base.tri(a, b, ob, e0, e1, z1, _uv(a), _uv(b), _uv(ob))
				base.tri(a, ob, oa, e0, z1, z0, _uv(a), _uv(ob), _uv(oa))
		# 2) non-ground biome: organic blob
		if t.biome != GROUND[layer_id]:
			if not blobs.has(t.biome):
				blobs[t.biome] = _MeshBuilder.new()
			_cur_tint = _tint(t)
			_uv_scale = _scale_for(t)
			var water := t.biome == "puddle"
			if water:
				_blob(shore, c, 1.12, 0.3, 1.0, Color(0.13, 0.1, 0.06, 0.7), true, t.biome)
			_blob(blobs[t.biome], c, 0.98 if not water else 0.9, 0.34 if not water else 0.12, 1.06 if water else 1.0, Color(0, 0, 0, 0), false, t.biome)
		var outline := k.duplicate()
		outline.append(k[0])
		_grid_lines.append(outline)
		if t.feature != "":
			_cur_tint = Color.WHITE
			_uv_scale = 200.0
			_bake_feature(t, c, rim, floor_b, glow)
	_base.clear()
	_feather.clear()
	_base[ground_tid] = base.build()
	_blob_order.clear()
	for b in BLOB_ORDER:
		if blobs.has(b):
			_blob_order.append([(blobs[b] as _MeshBuilder).build(), _tex_id(HexTile.new(Vector2i.ZERO, layer_id, b))])
	_tunnel_rim = rim.build()
	_tunnel_floor = floor_b.build()
	_shore = shore.build()
	_glow = glow.build()
	var s := grid.hex_size
	_bounds = Rect2(min_p, max_p - min_p).grow(s * 30.0)

var _edge_noise: FastNoiseLite
var _blob_order: Array = []   ## [[mesh, texture id]] in paint order

## Noise-edged disc: solid core (radius ~r_mul * hex) + feathered rim.
## Rim radius is sampled from world-space noise so neighbors agree and merge.
func _blob(mb: _MeshBuilder, c: Vector2, r_mul: float, feather_mul: float, center_mul: float,
		flat := Color(0, 0, 0, 0), textureless := false, biome := "") -> void:
	var s := grid.hex_size
	var me := grid.pixel_to_hex(c)
	var core: Array[Vector2] = []
	var outer: Array[Vector2] = []
	for i in BLOB_SEG:
		var a := TAU * i / BLOB_SEG
		var dir := Vector2(cos(a), sin(a))
		var n := clampf(_edge_noise.get_noise_2dv(c + dir * s * 0.9) * 1.6, -1.0, 1.0)
		var r := s * r_mul * (0.88 + 0.42 * n)
		# Toward a same-biome neighbor, reach all the way over so regions fill
		# solid; only borders with other biomes get the ragged noisy edge.
		var toward := world.map.get_tile(grid.pixel_to_hex(c + dir * s * 1.45), layer_id)
		if biome != "" and toward != null and toward.biome == biome and toward.coord != me:
			r = s * 1.3
		core.append(c + dir * r)
		outer.append(c + dir * (r + s * feather_mul))
	var cc := flat if textureless else _col(c, center_mul, 0.5)
	for i in BLOB_SEG:
		var j := (i + 1) % BLOB_SEG
		var p0 := core[i]
		var p1 := core[j]
		var q0 := outer[i]
		var q1 := outer[j]
		var c0 := flat if textureless else _col(p0, center_mul, 0.35)
		var c1 := flat if textureless else _col(p1, center_mul, 0.35)
		var z0 := Color(c0, 0.0)
		var z1 := Color(c1, 0.0)
		mb.tri(c, p0, p1, cc, c0, c1, _uv(c), _uv(p0), _uv(p1))
		mb.tri(p0, q0, q1, c0, z0, z1, _uv(p0), _uv(q0), _uv(q1))
		mb.tri(p0, q1, p1, c0, z1, c1, _uv(p0), _uv(q1), _uv(p1))

func _fb(d: Dictionary, tid: String) -> _MeshBuilder:
	if not d.has(tid):
		d[tid] = _MeshBuilder.new()
	return d[tid]

## Tunnels: carved channels between excavated neighbors; chambers: carved ovals.
## Layers: warm glow (light from the colony) -> dark wall shadow -> floor whose
## edges fall off into shadow, with the top wall darker (light from top-left).
func _bake_feature(t: HexTile, c: Vector2, rim: _MeshBuilder, fl: _MeshBuilder, glow: _MeshBuilder) -> void:
	var s := grid.hex_size
	var chamber := t.feature == "chamber"
	var r := s * ((0.86 if t.is_entrance else 0.62) if chamber else 0.2)
	if chamber:
		_disc(glow, c, s * 1.45, Color(1.0, 0.7, 0.38, 0.16), Color(1.0, 0.7, 0.38, 0.0), false)
	# lighter ring of excavated soil around the hollow, then the dark hollow
	# whose lower-right wall catches the light (reads as a dug-out bowl)
	_disc(rim, c, r + s * 0.24, LIP, LIP0, chamber)
	if chamber:
		_disc(fl, c, r, Color(0.62, 0.5, 0.38), Color(0.16, 0.11, 0.08), chamber, Vector2(0.3, 0.34) * r)
	else:
		_disc(fl, c, r, Color(0.36, 0.28, 0.21), Color(0.36, 0.28, 0.21), false)
	for nb in HexGrid.neighbors(t.coord):
		var n := world.map.get_tile(nb, layer_id)
		if n == null or n.feature == "" or not _less(t.coord, nb):
			continue
		var d := grid.hex_to_pixel(nb)
		# Smooth curved tunnel: quadratic Bezier bent by noise (not ruler-straight).
		var perp := (d - c).normalized().orthogonal()
		var bend := _edge_noise.get_noise_2dv((c + d) * 0.5) * s * 1.1
		var ctrl := (c + d) * 0.5 + perp * bend
		var pts := PackedVector2Array()
		for i in 11:
			var u := i / 10.0
			pts.append(c.lerp(ctrl, u).lerp(ctrl.lerp(d, u), u))
		_curve(rim, pts, s * 0.62, true)
		_curve(fl, pts, s * 0.4, false)

## Strip along a polyline. Rim = soft dark shadow; floor = concave channel lit
## from the top-left (wall facing the light in shadow, far wall lit).
const LIP := Color(0.85, 0.72, 0.55, 0.38)
const LIP0 := Color(0.85, 0.72, 0.55, 0.0)

func _curve(mb: _MeshBuilder, pts: PackedVector2Array, w: float, is_rim: bool) -> void:
	var wall := LIP
	var wall0 := LIP0
	var dark := Color(0.12, 0.08, 0.06)
	var mid := Color(0.36, 0.28, 0.21)
	var lit := Color(0.66, 0.54, 0.4)
	var h := w * 0.5
	for i in pts.size() - 1:
		var a := pts[i]
		var b := pts[i + 1]
		var ta := (pts[mini(i + 1, pts.size() - 1)] - pts[maxi(i - 1, 0)]).normalized()
		var tb := (pts[mini(i + 2, pts.size() - 1)] - pts[i]).normalized()
		var na := ta.orthogonal()
		var nb := tb.orthogonal()
		if na.dot(LIGHT_DIR) < 0.0:
			na = -na
		if nb.dot(LIGHT_DIR) < 0.0:
			nb = -nb
		var A0 := a + na * h
		var B0 := b + nb * h
		var A1 := a
		var B1 := b
		var A2 := a - na * h
		var B2 := b - nb * h
		if is_rim:
			mb.tri(A0, B0, B1, wall0, wall0, wall, _uv(A0), _uv(B0), _uv(B1))
			mb.tri(A0, B1, A1, wall0, wall, wall, _uv(A0), _uv(B1), _uv(A1))
			mb.tri(A1, B1, B2, wall, wall, wall0, _uv(A1), _uv(B1), _uv(B2))
			mb.tri(A1, B2, A2, wall, wall0, wall0, _uv(A1), _uv(B2), _uv(A2))
		else:
			mb.tri(A0, B0, B1, dark, dark, mid, _uv(A0), _uv(B0), _uv(B1))
			mb.tri(A0, B1, A1, dark, mid, mid, _uv(A0), _uv(B1), _uv(A1))
			mb.tri(A1, B1, B2, mid, mid, lit, _uv(A1), _uv(B1), _uv(B2))
			mb.tri(A1, B2, A2, mid, lit, lit, _uv(A1), _uv(B2), _uv(A2))

## Concave channel lit from the top-left: the wall facing the light is in
## shadow, the far wall catches light, floor in between.
func _channel(mb: _MeshBuilder, a: Vector2, b: Vector2, w: float) -> void:
	var n := (b - a).normalized().orthogonal()
	if n.dot(LIGHT_DIR) < 0.0:
		n = -n                       # n now points toward the light
	var dark := Color(0.3, 0.24, 0.19)
	var mid := Color(0.74, 0.65, 0.53)
	var lit := Color(0.95, 0.85, 0.7)
	var h := w * 0.5
	var pts := [a + n * h, b + n * h, b + n * h * 0.1, a + n * h * 0.1, a - n * h, b - n * h]
	mb.tri(pts[0], pts[1], pts[2], dark, dark, mid, _uv(pts[0]), _uv(pts[1]), _uv(pts[2]))
	mb.tri(pts[0], pts[2], pts[3], dark, mid, mid, _uv(pts[0]), _uv(pts[2]), _uv(pts[3]))
	mb.tri(pts[3], pts[2], pts[5], mid, mid, lit, _uv(pts[3]), _uv(pts[2]), _uv(pts[5]))
	mb.tri(pts[3], pts[5], pts[4], mid, lit, lit, _uv(pts[3]), _uv(pts[5]), _uv(pts[4]))

static func _less(a: Vector2i, b: Vector2i) -> bool:
	return a.x < b.x or (a.x == b.x and a.y < b.y)

func _disc(mb: _MeshBuilder, c: Vector2, r: float, inner: Color, outer: Color, oval: bool, hot := Vector2.ZERO) -> void:
	var seg := 24
	var sy := 0.82 if oval else 1.0
	var hc := c + hot   # off-center highlight: a bowl lit from the top-left glows on its lower-right wall
	for i in seg:
		var a0 := TAU * i / seg
		var a1 := TAU * (i + 1) / seg
		var p0 := c + Vector2(cos(a0), sin(a0) * sy) * r
		var p1 := c + Vector2(cos(a1), sin(a1) * sy) * r
		mb.tri(hc, p0, p1, inner, outer, outer, _uv(hc), _uv(p0), _uv(p1))

func _strip(mb: _MeshBuilder, a: Vector2, b: Vector2, w: float, center: Color, edge: Color) -> void:
	var n := (b - a).normalized().orthogonal() * w * 0.5
	var pts := [a + n, b + n, b, a, a - n, b - n]
	# two halves: edge -> centerline -> edge
	mb.tri(pts[0], pts[1], pts[2], edge, edge, center, _uv(pts[0]), _uv(pts[1]), _uv(pts[2]))
	mb.tri(pts[0], pts[2], pts[3], edge, center, center, _uv(pts[0]), _uv(pts[2]), _uv(pts[3]))
	mb.tri(pts[3], pts[2], pts[5], center, center, edge, _uv(pts[3]), _uv(pts[2]), _uv(pts[5]))
	mb.tri(pts[3], pts[5], pts[4], center, edge, edge, _uv(pts[3]), _uv(pts[5]), _uv(pts[4]))

# ----------------------------------------------------------------------------
func _draw() -> void:
	if world == null:
		return
	if _bg_tex:
		draw_texture_rect(_bg_tex, _bounds, true, _bg_mod)
	else:
		draw_rect(_bounds, _bg_mod)
	for tid in _base:
		draw_mesh(_base[tid], ArtLibrary.terrain(tid))
	for entry in _blob_order:
		if entry[1] == "water" and _shore:
			draw_mesh(_shore, null)
		draw_mesh(entry[0], ArtLibrary.terrain(entry[1]))
	if _glow:
		draw_mesh(_glow, null)
	if _tunnel_rim:
		draw_mesh(_tunnel_rim, null)
		draw_mesh(_tunnel_floor, ArtLibrary.terrain("tunnel"))
	var line := Color(0, 0, 0, 0.13) if layer_id == HexGrid.Layer.SURFACE else Color(1, 0.9, 0.7, 0.05)
	for pl in _grid_lines:
		draw_polyline(pl, line, 1.2, true)

# ----------------------------------------------------------------------------
class _MeshBuilder:
	var v := PackedVector2Array()
	var uv := PackedVector2Array()
	var col := PackedColorArray()

	func tri(a: Vector2, b: Vector2, c: Vector2, ca: Color, cb: Color, cc: Color,
			ua := Vector2.ZERO, ub := Vector2.ZERO, uc := Vector2.ZERO) -> void:
		v.append_array([a, b, c])
		col.append_array([ca, cb, cc])
		uv.append_array([ua, ub, uc])

	func build() -> ArrayMesh:
		if v.is_empty():
			return null
		var arrays := []
		arrays.resize(Mesh.ARRAY_MAX)
		arrays[Mesh.ARRAY_VERTEX] = v
		arrays[Mesh.ARRAY_TEX_UV] = uv
		arrays[Mesh.ARRAY_COLOR] = col
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		return m
