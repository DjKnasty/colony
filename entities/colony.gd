## Colony: one player's (or AI's) superorganism. GDD: "the colony is one body".
## Owns the resource ledger, members, brood queue and nest. Phase-1 has one nest
## per colony; Sugar Ants' satellite nests need `nests: Array` later (TODO).
class_name Colony
extends RefCounted

var id: String
var owner_id: String            ## Supabase auth uid, or "ai:<n>" for AI seats
var faction_id: String
var ledger: ResourceLedger
var members: Array[ColonyMember] = []
## Larvae being raised into castes: [{"caste": id, "turns_left": n}]
var brood_queue: Array = []
var larvae_cap: int = 12        ## TODO: derive from Brood Chambers
var starving_turns: int = 0
var _seq: int = 0

# --- Nest (GDD §3.4). Stubbed: chambers are just ids for now. ---------------
var entrance: Vector2i = Vector2i.ZERO
var chambers: Array[String] = ["royal_chamber"]   ## TODO(nest_system): build queue, effects, climate

# --- Extension points (stubs, persisted so saves stay forward-compatible) ----
var government_id: String = ""                  ## TODO(M2): civics / Instinct slots (GDD §5)
var research: Dictionary = {"current": "", "progress": 0.0, "known": []}  ## TODO(research_system)
var diplomacy: Dictionary = {}                  ## TODO(M2): agreements, grievances

func get_faction() -> FactionDef:
	return DefRegistry.faction(faction_id)

func next_member_id() -> String:
	_seq += 1
	return "%s-m%d" % [id, _seq]

func add_member(caste_id: String) -> ColonyMember:
	var m := ColonyMember.create(next_member_id(), caste_id)
	m.coord = entrance
	m.layer = HexGrid.Layer.UNDERGROUND
	members.append(m)
	return m

func living_members() -> Array[ColonyMember]:
	return members.filter(func(m: ColonyMember) -> bool: return m.is_alive())

func count_by_caste() -> Dictionary:
	var out := {}
	for m in living_members():
		out[m.caste_id] = int(out.get(m.caste_id, 0)) + 1
	return out

func queen() -> ColonyMember:
	for m in living_members():
		if m.role() == "royal":
			return m
	return null

## Total per-turn upkeep across all living members, e.g. {"sugar": 3.2, "protein": 1.0}.
func upkeep_per_turn() -> Dictionary:
	var total := {}
	for m in living_members():
		var u := m.upkeep()
		for res in u:
			total[res] = float(total.get(res, 0.0)) + float(u[res])
	return total

## Player/AI order: raise one larva into `caste_id`. Spends cost now, hatches later.
func queue_brood(caste_id: String) -> bool:
	var def := DefRegistry.caste(caste_id)
	if def == null or not get_faction().castes.has(caste_id):
		return false
	if not ledger.spend(def.cost, "brood:" + caste_id):
		return false
	brood_queue.append({"caste": caste_id, "turns_left": max(def.mature_turns, 1)})
	return true

## Advance brood one turn; returns caste ids that hatched.
func mature_brood() -> Array[String]:
	var hatched: Array[String] = []
	var still: Array = []
	for b in brood_queue:
		b.turns_left = int(b.turns_left) - 1
		if b.turns_left <= 0:
			add_member(str(b.caste))
			hatched.append(str(b.caste))
		else:
			still.append(b)
	brood_queue = still
	return hatched

func to_dict() -> Dictionary:
	var ms := []
	for m in members:
		if m.is_alive():
			ms.append(m.to_dict())
	return {
		"id": id, "owner_id": owner_id, "faction_id": faction_id,
		"ledger": ledger.to_dict(), "members": ms, "brood_queue": brood_queue.duplicate(true),
		"larvae_cap": larvae_cap, "starving_turns": starving_turns, "seq": _seq,
		"entrance": {"q": entrance.x, "r": entrance.y}, "chambers": Array(chambers),
		"government_id": government_id, "research": research.duplicate(true),
		"diplomacy": diplomacy.duplicate(true),
	}

static func from_dict(d: Dictionary) -> Colony:
	var c := Colony.new()
	c.id = str(d.id)
	c.owner_id = str(d.owner_id)
	c.faction_id = str(d.faction_id)
	c.ledger = ResourceLedger.from_dict(d.ledger)
	for md in d.get("members", []):
		c.members.append(ColonyMember.from_dict(md))
	c.brood_queue = d.get("brood_queue", []).duplicate(true)
	c.larvae_cap = int(d.get("larvae_cap", 12))
	c.starving_turns = int(d.get("starving_turns", 0))
	c._seq = int(d.get("seq", 0))
	c.entrance = Vector2i(int(d.entrance.q), int(d.entrance.r))
	c.chambers.assign(d.get("chambers", ["royal_chamber"]))
	c.government_id = str(d.get("government_id", ""))
	c.research = d.get("research", c.research)
	c.diplomacy = d.get("diplomacy", {})
	return c
