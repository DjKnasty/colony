## Immutable caste definition loaded from data/castes.json.
## Species-agnostic by design (GDD §2.3.7): "role" selects behavior, the rest is data.
class_name CasteDef
extends RefCounted

var id: String
var name: String
var role: String            ## royal | worker | soldier | scout | specialist | flyer
var faction: String = ""    ## "" = generic
var hp: float
var attack: float
var defense: float
var speed: float
var damage_type: String     ## bite | sting | spray (GDD §6.2)
var upkeep: Dictionary      ## per turn, e.g. {"sugar": 0.2}
var cost: Dictionary        ## to hatch from larvae
var mature_turns: int
var raw: Dictionary         ## full JSON row for role-specific extras (eggs_per_turn, gather_per_turn, ...)

static func from_dict(d: Dictionary) -> CasteDef:
	var c := CasteDef.new()
	c.id = str(d.id)
	c.name = str(d.get("name", c.id))
	c.role = str(d.get("role", "worker"))
	c.faction = "" if d.get("faction") == null else str(d.get("faction"))
	c.hp = float(d.get("hp", 1))
	c.attack = float(d.get("attack", 0))
	c.defense = float(d.get("defense", 0))
	c.speed = float(d.get("speed", 1))
	c.damage_type = str(d.get("damage_type", "bite"))
	c.upkeep = d.get("upkeep", {})
	c.cost = d.get("cost", {})
	c.mature_turns = int(d.get("mature_turns", 1))
	c.raw = d
	return c

func extra(key: String, default_value: Variant = null) -> Variant:
	return raw.get(key, default_value)
