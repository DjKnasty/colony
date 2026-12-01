## Base class for any colony member (one individual of a caste).
## Named species-agnostically on purpose (GDD: "no class named Ant") so bees,
## termites etc. reuse it. Role subclasses live in entities/members/.
##
## Extension points: override on_phase() for role behavior; add per-caste
## abilities via CasteDef.raw tags rather than new subclasses where possible.
class_name ColonyMember
extends RefCounted

enum State { IDLE, FORAGING, GUARDING, MOVING, NURSING, FIGHTING, DEAD }

var id: String
var caste_id: String
var hp: float
var age_turns: int = 0
var state: State = State.IDLE
var coord: Vector2i = Vector2i.ZERO
var layer: int = HexGrid.Layer.UNDERGROUND
var target_node_id: String = ""   ## worker forage target
## Free-form per-member data for future systems (formation, xp, venom...).
var data: Dictionary = {}

var _def: CasteDef

func get_def() -> CasteDef:
	if _def == null:
		_def = DefRegistry.caste(caste_id)
	return _def

func role() -> String:
	return get_def().role

func is_alive() -> bool:
	return state != State.DEAD and hp > 0.0

## Per-turn upkeep cost (GDD: sugar = unit upkeep, protein for soldier castes).
func upkeep() -> Dictionary:
	return get_def().upkeep

## Called by Simulation once per phase for every living member.
## `ctx` = {"world": World, "colony": Colony, "turn": int}
func on_phase(phase: int, ctx: Dictionary) -> void:
	if phase == TurnPhase.Phase.DAWN:
		age_turns += 1
	# Subclasses add behavior; call super.on_phase(phase, ctx) first.

func take_damage(amount: float, damage_type: String = "bite") -> void:
	# TODO(combat): armor vs bite, spray vs armor, sting pierces (GDD §6.2).
	hp -= maxf(0.0, amount - get_def().defense * 0.5)
	if hp <= 0.0:
		state = State.DEAD

func to_dict() -> Dictionary:
	return {"id": id, "caste": caste_id, "hp": hp, "age": age_turns, "state": state,
		"q": coord.x, "r": coord.y, "layer": layer, "target": target_node_id, "data": data}

## Factory: picks the behavior subclass from the caste's role.
static func create(p_id: String, p_caste_id: String) -> ColonyMember:
	var def := DefRegistry.caste(p_caste_id)
	assert(def != null, "Unknown caste %s" % p_caste_id)
	var m: ColonyMember
	match def.role:
		"royal": m = Queen.new()
		"worker": m = Worker.new()
		"soldier", "specialist": m = Soldier.new()
		"scout": m = Scout.new()
		_: m = ColonyMember.new()   # TODO: flyer etc.
	m.id = p_id
	m.caste_id = p_caste_id
	m.hp = def.hp
	return m

static func from_dict(d: Dictionary) -> ColonyMember:
	var m := create(str(d.id), str(d.caste))
	m.hp = float(d.hp)
	m.age_turns = int(d.age)
	m.state = int(d.state) as State
	m.coord = Vector2i(int(d.q), int(d.r))
	m.layer = int(d.layer)
	m.target_node_id = str(d.get("target", ""))
	m.data = d.get("data", {})
	return m
