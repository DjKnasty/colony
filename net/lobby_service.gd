## LobbyService: online match lobby over Supabase (net layer only, no UI).
## Wraps the RPCs from supabase/migrations/0002_lobby.sql:
##     var lobby := LobbyService.new()          # uses the SupabaseClient autoload
##     add_child(lobby)
##     var res := await lobby.create_lobby("red_ants")   # -> res.data = games row
##     print(lobby.invite_code)                           # share this with a friend
##     # friend: await lobby.join_lobby("K7PQ2M")
##     await lobby.set_ready(true); await lobby.start_game()   # host
## Every call returns {"ok": bool, "code": int, "data": Variant, "error": String}
## ("error" is the server's message, e.g. "lobby is full"), and also emits
## `lobby_changed` / `lobby_started` / `lobby_error` for UI binding.
## The client is injectable (`client`) so tests can drive several players.
class_name LobbyService
extends Node

signal lobby_changed(state: Dictionary)      ## {"game": {...}, "players": [{seat, faction_id, is_ready, is_host, is_you, display_name}]}
signal lobby_started(game: Dictionary)
signal lobby_error(message: String)

const DEFAULT_FACTION := "red_ants"
const POLL_SEC := 3.0                         ## fallback refresh while subscribed

## Anything with SupabaseClient's API (call_rpc, is_signed_in, sign_in_anonymously,
## subscribe_game, realtime_message). Defaults to the autoload.
var client: Node
var game_id: String = ""
var invite_code: String = ""
var state: Dictionary = {}                    ## last lobby_state()
var subscribed := false
var _poll_accum := 0.0
var _busy_poll := false

func _ready() -> void:
	if client == null:
		client = get_node_or_null("/root/SupabaseClient")

func is_available() -> bool:
	return client != null and client.is_configured()

## Signs in anonymously if there is no session yet (phone default).
func ensure_signed_in() -> Dictionary:
	if client == null:
		return _fail("no Supabase client")
	if client.is_signed_in():
		return {"ok": true, "code": 200, "data": null, "error": ""}
	return await client.sign_in_anonymously()

# --- Lobby calls ---------------------------------------------------------------
func create_lobby(faction: String = DEFAULT_FACTION, max_players: int = 2, is_public: bool = false,
		settings: Dictionary = {}) -> Dictionary:
	var res := await _rpc("create_lobby", {"p_faction": faction, "p_max_players": max_players,
		"p_is_public": is_public, "p_settings": settings})
	if res.ok:
		_set_game(res.data)
		await refresh()
	return res

## Join by invite code (case/space-insensitive). faction "" = first free faction.
func join_lobby(code: String, faction: String = "") -> Dictionary:
	var args := {"p_code": code}
	if faction != "":
		args["p_faction"] = faction
	var res := await _rpc("join_lobby", args)
	if res.ok:
		game_id = str(_row(res.data).get("game_id", ""))
		invite_code = code.strip_edges().to_upper()
		await refresh()
	return res

func set_ready(p_ready: bool = true) -> Dictionary:
	return await _after(await _rpc("set_ready", {"p_game": game_id, "p_ready": p_ready}))

## seat -1 / faction "" = keep current. Resets your ready flag server-side.
func pick_seat_faction(seat: int = -1, faction: String = "") -> Dictionary:
	var args := {"p_game": game_id}
	if seat >= 0:
		args["p_seat"] = seat
	if faction != "":
		args["p_faction"] = faction
	return await _after(await _rpc("pick_seat_faction", args))

func leave() -> Dictionary:
	var res := await _rpc("leave_lobby", {"p_game": game_id})
	if res.ok:
		unsubscribe()
		game_id = ""
		invite_code = ""
		state = {}
		lobby_changed.emit(state)
	return res

## Host only. On success the game row is 'active' and colonies col1..colN exist;
## everyone (via subscription/poll) gets `lobby_started`.
func start_game() -> Dictionary:
	var res := await _rpc("start_game", {"p_game": game_id})
	if res.ok:
		_set_game(res.data)
		await refresh()
	return res

## Public lobbies only (private ones are join-by-code). data = Array of
## {game_id, invite_code, host_name, players, max_players, factions, created_at}.
func list_open_lobbies(limit: int = 20) -> Dictionary:
	return await _rpc("list_open_lobbies", {"p_limit": limit})

## Pull the current roster; emits lobby_changed, and lobby_started once active.
func refresh() -> Dictionary:
	if game_id == "":
		return _fail("not in a lobby")
	var res := await _rpc("lobby_state", {"p_game": game_id})
	if res.ok and res.data is Dictionary:
		var was_active := str(state.get("game", {}).get("status", "")) == "active"
		state = res.data
		invite_code = str(state.game.get("invite_code", invite_code))
		lobby_changed.emit(state)
		if not was_active and str(state.game.get("status", "")) == "active":
			lobby_started.emit(state.game)
	return res

# --- Convenience reads -----------------------------------------------------------
func players() -> Array:
	return state.get("players", [])

func me() -> Dictionary:
	for p: Dictionary in players():
		if p.get("is_you", false):
			return p
	return {}

func is_host() -> bool:
	return me().get("is_host", false)

func all_ready() -> bool:
	for p: Dictionary in players():
		if not p.get("is_ready", false) and not p.get("is_host", false):
			return false
	return players().size() >= 2

# --- Realtime (STUB) + polling fallback --------------------------------------------
## Listens for game row updates (start) through SupabaseClient's realtime socket and
## polls lobby_state every POLL_SEC as a fallback.
## TODO(realtime): add a postgres_changes join for public.game_players
## (filter game_id=eq.<id>; already in the supabase_realtime publication) and
## Presence for "who's connected"; untested against a live project.
func subscribe() -> void:
	if subscribed or game_id == "" or client == null:
		return
	subscribed = true
	_poll_accum = 0.0
	client.subscribe_game(game_id)
	if not client.realtime_message.is_connected(_on_realtime):
		client.realtime_message.connect(_on_realtime)

func unsubscribe() -> void:
	subscribed = false
	if client and client.realtime_message.is_connected(_on_realtime):
		client.realtime_message.disconnect(_on_realtime)

func _on_realtime(topic: String, _payload: Dictionary) -> void:
	if topic.ends_with(game_id):
		refresh()

func _process(delta: float) -> void:
	if not subscribed or _busy_poll:
		return
	_poll_accum += delta
	if _poll_accum >= POLL_SEC:
		_poll_accum = 0.0
		_busy_poll = true
		await refresh()
		_busy_poll = false

# --- Internals ---------------------------------------------------------------------
func _rpc(fn: String, args: Dictionary) -> Dictionary:
	if client == null:
		return _fail("no Supabase client")
	if fn != "list_open_lobbies" and fn != "create_lobby" and fn != "join_lobby" and game_id == "":
		return _fail("not in a lobby")
	var res: Dictionary = await client.call_rpc(fn, args)
	if not res.ok:
		res.error = _server_message(res)
		lobby_error.emit(res.error)
	return res

func _after(res: Dictionary) -> Dictionary:
	if res.ok:
		await refresh()
	return res

func _set_game(data: Variant) -> void:
	var row := _row(data)
	game_id = str(row.get("id", game_id))
	invite_code = str(row.get("invite_code", invite_code))

## PostgREST returns composite results as an object (or a 1-element array).
static func _row(data: Variant) -> Dictionary:
	if data is Array and not data.is_empty():
		return data[0]
	return data if data is Dictionary else {}

## PostgREST error body: {"code": "P0002", "message": "invalid invite code", ...}
static func _server_message(res: Dictionary) -> String:
	var parsed: Variant = JSON.parse_string(str(res.get("error", "")))
	if parsed is Dictionary and parsed.has("message"):
		return str(parsed.message)
	return str(res.get("error", "request failed"))

func _fail(msg: String) -> Dictionary:
	lobby_error.emit(msg)
	return {"ok": false, "code": 0, "data": null, "error": msg}
