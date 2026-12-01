## Faction definition loaded from data/factions.json (GDD §4).
class_name FactionDef
extends RefCounted

var id: String
var name: String
var leader: String
var color: Color
var castes: PackedStringArray
var unique_unit: String
var unique_chamber: String
var default_government: String
var start_resources: Dictionary
var start_members: Dictionary
var rule_bends: Dictionary   ## flags consumed by systems, e.g. {"food_from_gardens": true}

static func from_dict(d: Dictionary) -> FactionDef:
	var f := FactionDef.new()
	f.id = str(d.id)
	f.name = str(d.get("name", f.id))
	f.leader = str(d.get("leader", ""))
	f.color = Color.html(str(d.get("color", "#ffffff")))
	f.castes = PackedStringArray(d.get("castes", []))
	f.unique_unit = str(d.get("unique_unit", ""))
	f.unique_chamber = str(d.get("unique_chamber", ""))
	f.default_government = str(d.get("default_government", ""))
	f.start_resources = d.get("start_resources", {})
	f.start_members = d.get("start_members", {})
	f.rule_bends = d.get("rule_bends", {})
	return f

func has_rule(flag: String) -> bool:
	return bool(rule_bends.get(flag, false))
