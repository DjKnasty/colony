## HexGrid: pure math for pointy-top axial hex coordinates (q, r).
## Reference: redblobgames.com/grids/hexagons. No scene-tree dependency.
##   - Vector2i(q, r) is an axial coord; cube s = -q - r.
##   - hex_size = distance from center to a corner, in pixels (world units).
class_name HexGrid
extends RefCounted

enum Layer { SURFACE, UNDERGROUND }   ## GDD §3.2 two-layer map

const SQRT3 := 1.7320508075688772

## Neighbor offsets in axial coords, starting east, counter-clockwise.
const DIRECTIONS: Array[Vector2i] = [
	Vector2i(1, 0), Vector2i(1, -1), Vector2i(0, -1),
	Vector2i(-1, 0), Vector2i(-1, 1), Vector2i(0, 1),
]

var hex_size: float = 48.0

func _init(p_hex_size: float = 48.0) -> void:
	hex_size = p_hex_size

func hex_to_pixel(h: Vector2i) -> Vector2:
	var x := hex_size * (SQRT3 * h.x + SQRT3 / 2.0 * h.y)
	var y := hex_size * (1.5 * h.y)
	return Vector2(x, y)

func pixel_to_hex(p: Vector2) -> Vector2i:
	var q := (SQRT3 / 3.0 * p.x - 1.0 / 3.0 * p.y) / hex_size
	var r := (2.0 / 3.0 * p.y) / hex_size
	return axial_round(Vector2(q, r))

## Six corner points (pixel space) around a hex center, for drawing/picking.
func corners(h: Vector2i) -> PackedVector2Array:
	var c := hex_to_pixel(h)
	var pts := PackedVector2Array()
	for i in 6:
		var ang := deg_to_rad(60.0 * i - 30.0)
		pts.append(c + Vector2(cos(ang), sin(ang)) * hex_size)
	return pts

static func axial_round(frac: Vector2) -> Vector2i:
	var x := frac.x
	var z := frac.y
	var y := -x - z
	var rx := roundf(x)
	var ry := roundf(y)
	var rz := roundf(z)
	var dx := absf(rx - x)
	var dy := absf(ry - y)
	var dz := absf(rz - z)
	if dx > dy and dx > dz:
		rx = -ry - rz
	elif dy > dz:
		ry = -rx - rz
	else:
		rz = -rx - ry
	return Vector2i(int(rx), int(rz))

static func neighbors(h: Vector2i) -> Array[Vector2i]:
	var out: Array[Vector2i] = []
	for d in DIRECTIONS:
		out.append(h + d)
	return out

static func distance(a: Vector2i, b: Vector2i) -> int:
	var d := a - b
	return (absi(d.x) + absi(d.y) + absi(d.x + d.y)) / 2

## All coords within `radius` of `center` (hexagon-shaped map).
static func spiral(center: Vector2i, radius: int) -> Array[Vector2i]:
	var out: Array[Vector2i] = []
	for q in range(-radius, radius + 1):
		for r in range(max(-radius, -q - radius), min(radius, -q + radius) + 1):
			out.append(center + Vector2i(q, r))
	return out

static func key(h: Vector2i) -> String:
	return "%d,%d" % [h.x, h.y]

static func from_key(k: String) -> Vector2i:
	var parts := k.split(",")
	return Vector2i(int(parts[0]), int(parts[1]))
