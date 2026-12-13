## World: the complete, serializable game state for one match.
## Everything the simulation needs lives here so save/load and multiplayer
## sync are just world.to_dict() / World.from_dict().
class_name World
extends RefCounted

const SCHEMA_VERSION := 1

var game_id: String = ""         ## Supabase games.id once synced ("" = local only)
var seed_value: int = 0
var turn: int = 1
var phase: int = TurnPhase.Phase.DAWN
var tick: int = 0
var state_version: int = 0        ## bumps every resolved turn (optimistic concurrency)
var map: HexMap
var colonies: Dictionary = {}     ## id -> Colony
var resource_nodes: Dictionary = {}  ## id -> ResourceNode
## Orders queued by players/AI this turn, applied in COLONY phase.
## Same dict shape is written to Supabase turn_actions for multiplayer:
## {"colony": id, "type": "queue_brood", "payload": {...}}
var pending_orders: Array = []
## Events from phases already resolved when the phone saves mid-turn.
var turn_report: Dictionary = {}

func colony_list() -> Array:
	return colonies.values()

func nodes_at(coord: Vector2i, layer: int) -> Array[ResourceNode]:
	var out: Array[ResourceNode] = []
	for n: ResourceNode in resource_nodes.values():
		if n.coord == coord and n.layer == layer:
			out.append(n)
	return out

func colony_at_entrance(coord: Vector2i) -> Colony:
	for c: Colony in colonies.values():
		if c.entrance == coord:
			return c
	return null

## Worker targeting stub: nearest non-empty surface node, preferring whichever
## food type the colony is shortest on. TODO: use trails/pathing + reservations.
func find_node_for(colony: Colony, worker: ColonyMember) -> ResourceNode:
	var want := ResourceLedger.SUGAR
	if colony.ledger.get_amount(ResourceLedger.PROTEIN) < colony.ledger.get_amount(ResourceLedger.SUGAR):
		want = ResourceLedger.PROTEIN
	var best: ResourceNode = null
	var best_score := INF
	for n: ResourceNode in resource_nodes.values():
		if n.amount <= 0.0:
			continue
		var score := float(HexGrid.distance(colony.entrance, n.coord))
		if n.type != want:
			score += 3.0
		if score < best_score:
			best_score = score
			best = n
	return best

func to_dict() -> Dictionary:
	var cols := []
	for c: Colony in colonies.values():
		cols.append(c.to_dict())
	var nodes := []
	for n: ResourceNode in resource_nodes.values():
		nodes.append(n.to_dict())
	return {
		"schema_version": SCHEMA_VERSION, "game_id": game_id, "seed": seed_value,
		"turn": turn, "phase": phase, "tick": tick, "state_version": state_version,
		"map": map.to_dict(), "colonies": cols, "resource_nodes": nodes,
		"pending_orders": pending_orders.duplicate(true), "turn_report": turn_report.duplicate(true),
	}

static func from_dict(d: Dictionary) -> World:
	# TODO: migrate older schema_version payloads here.
	var w := World.new()
	w.game_id = str(d.get("game_id", ""))
	w.seed_value = int(d.get("seed", 0))
	w.turn = int(d.get("turn", 1))
	w.phase = int(d.get("phase", 0))
	w.tick = int(d.get("tick", 0))
	w.state_version = int(d.get("state_version", 0))
	w.map = HexMap.from_dict(d.get("map", {}))
	for cd in d.get("colonies", []):
		var c := Colony.from_dict(cd)
		w.colonies[c.id] = c
	w.turn_report = d.get("turn_report", {}).duplicate(true)
	w.pending_orders = d.get("pending_orders", []).duplicate(true)
	for nd in d.get("resource_nodes", []):
		var n := ResourceNode.from_dict(nd)
		w.resource_nodes[n.id] = n
	return w
