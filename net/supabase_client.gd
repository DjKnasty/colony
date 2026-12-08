## SupabaseClient (autoload "SupabaseClient")
## Minimal Supabase client over HTTPRequest: GoTrue auth + PostgREST.
## All calls are coroutines returning {"ok": bool, "code": int, "data": Variant, "error": String}:
##     var res = await SupabaseClient.sign_in_anonymously()
## Works on Android/iOS (Android export needs the INTERNET permission).
## No secrets in code: see SupabaseConfig / config/supabase.example.cfg.
extends Node

signal auth_changed(user_id: String)
signal realtime_message(topic: String, payload: Dictionary)

const SESSION_PATH := "user://supabase_session.cfg"
const TIMEOUT_SEC := 15.0

var config: SupabaseConfig
var access_token: String = ""
var refresh_token: String = ""
var user_id: String = ""

# Realtime (stub-level, see subscribe_game)
var _ws: WebSocketPeer
var _ws_ref: int = 0
var _heartbeat_accum: float = 0.0
var _pending_joins: Array[Dictionary] = []

func _ready() -> void:
	if OS.has_feature("offline_play"):
		return
	config = SupabaseConfig.load_config()
	_load_session()
	if not is_configured():
		print("[Supabase] not configured; running offline (local saves only).")

func is_configured() -> bool:
	return config != null and config.is_valid()

func is_signed_in() -> bool:
	return access_token != "" and user_id != ""

# --- Auth (GoTrue) -----------------------------------------------------------
## Requires "Anonymous sign-ins" enabled in the Supabase dashboard.
## Good phone default: play instantly, link email later.
func sign_in_anonymously() -> Dictionary:
	var res := await _request(HTTPClient.METHOD_POST, "/auth/v1/signup", {"data": {}}, false)
	_apply_session(res)
	return res

func sign_in_with_password(email: String, password: String) -> Dictionary:
	var res := await _request(HTTPClient.METHOD_POST, "/auth/v1/token?grant_type=password",
		{"email": email, "password": password}, false)
	_apply_session(res)
	return res

func refresh_session() -> Dictionary:
	if refresh_token == "":
		return {"ok": false, "code": 0, "data": null, "error": "no refresh token"}
	var res := await _request(HTTPClient.METHOD_POST, "/auth/v1/token?grant_type=refresh_token",
		{"refresh_token": refresh_token}, false)
	_apply_session(res)
	return res

func sign_out() -> void:
	access_token = ""
	refresh_token = ""
	user_id = ""
	DirAccess.remove_absolute(SESSION_PATH)
	auth_changed.emit("")

# --- PostgREST ---------------------------------------------------------------
## query example: "select=*&owner_id=eq.<uid>&order=created_at.desc&limit=1"
func rest_select(table: String, query: String = "select=*") -> Dictionary:
	return await _request(HTTPClient.METHOD_GET, "/rest/v1/%s?%s" % [table, query])

func rest_insert(table: String, rows: Variant) -> Dictionary:
	return await _request(HTTPClient.METHOD_POST, "/rest/v1/%s" % table, rows, true,
		["Prefer: return=representation"])

## Upsert on a unique constraint, e.g. on_conflict = "owner_id,slot".
func rest_upsert(table: String, rows: Variant, on_conflict: String) -> Dictionary:
	return await _request(HTTPClient.METHOD_POST, "/rest/v1/%s?on_conflict=%s" % [table, on_conflict],
		rows, true, ["Prefer: return=representation,resolution=merge-duplicates"])

func rest_update(table: String, filter: String, patch: Dictionary) -> Dictionary:
	return await _request(HTTPClient.METHOD_PATCH, "/rest/v1/%s?%s" % [table, filter], patch, true,
		["Prefer: return=representation"])

func call_rpc(fn: String, args: Dictionary = {}) -> Dictionary:
	return await _request(HTTPClient.METHOD_POST, "/rest/v1/rpc/%s" % fn, args)

# --- Game-level helpers --------------------------------------------------------
func save_game(slot: String, state: Dictionary, game_id: String = "") -> Dictionary:
	var row := {
		"owner_id": user_id, "slot": slot,
		"turn": int(state.get("turn", 0)), "tick": int(state.get("tick", 0)),
		"state_version": int(state.get("state_version", 0)),
		"schema_version": int(state.get("schema_version", 1)),
		"state": state,
	}
	if game_id != "":
		row["game_id"] = game_id
	return await rest_upsert("save_snapshots", row, "owner_id,slot")

## Returns {"ok":..., "data": <state Dictionary or null>}
func load_game(slot: String) -> Dictionary:
	var res := await rest_select("save_snapshots",
		"select=state&owner_id=eq.%s&slot=eq.%s&limit=1" % [user_id, slot.uri_encode()])
	if res.ok and res.data is Array and not res.data.is_empty():
		res.data = res.data[0].state
	elif res.ok:
		res.ok = false
		res.error = "no snapshot"
		res.data = null
	return res

## Multiplayer: append an order to the action log (lockstep-style).
func submit_action(game_id: String, turn: int, seq: int, action: Dictionary) -> Dictionary:
	return await rest_insert("turn_actions", {
		"game_id": game_id, "player_id": user_id, "turn": turn, "seq": seq,
		"action_type": str(action.get("type", "")), "payload": action,
	})

func fetch_actions(game_id: String, turn: int) -> Dictionary:
	return await rest_select("turn_actions",
		"select=*&game_id=eq.%s&turn=eq.%d&order=player_id,seq" % [game_id, turn])

# --- Realtime (STUB) ------------------------------------------------------------
## Opens the Supabase Realtime websocket and joins a postgres_changes channel
## for this game's turn_actions + games rows. Messages surface via
## `realtime_message`. TODO(multiplayer): reconnect/backoff, token refresh on
## the socket, presence for lobby, mapping to EventBus.remote_action_received.
## Untested against a live project.
func subscribe_game(game_id: String) -> void:
	if not is_configured():
		return
	if _ws == null:
		_ws = WebSocketPeer.new()
		var ws_url := config.url.replace("https://", "wss://").replace("http://", "ws://")
		_ws.connect_to_url("%s/realtime/v1/websocket?apikey=%s&vsn=1.0.0" % [ws_url, config.anon_key])
	var topic := "realtime:game:%s" % game_id
	_pending_joins.append({
		"topic": topic, "event": "phx_join",
		"payload": {
			"config": {"postgres_changes": [
				{"event": "INSERT", "schema": "public", "table": "turn_actions", "filter": "game_id=eq.%s" % game_id},
				{"event": "UPDATE", "schema": "public", "table": "games", "filter": "id=eq.%s" % game_id},
			]},
			"access_token": access_token,
		},
	})

func unsubscribe_all() -> void:
	if _ws:
		_ws.close()
	_ws = null
	_pending_joins.clear()

func _process(delta: float) -> void:
	if _ws == null:
		return
	_ws.poll()
	if _ws.get_ready_state() != WebSocketPeer.STATE_OPEN:
		return
	while not _pending_joins.is_empty():
		_ws_send(_pending_joins.pop_front())
	_heartbeat_accum += delta
	if _heartbeat_accum > 25.0:
		_heartbeat_accum = 0.0
		_ws_send({"topic": "phoenix", "event": "heartbeat", "payload": {}})
	while _ws.get_available_packet_count() > 0:
		var msg: Variant = JSON.parse_string(_ws.get_packet().get_string_from_utf8())
		if msg is Dictionary:
			realtime_message.emit(str(msg.get("topic", "")), msg.get("payload", {}))

func _ws_send(msg: Dictionary) -> void:
	_ws_ref += 1
	msg["ref"] = str(_ws_ref)
	_ws.send_text(JSON.stringify(msg))

# --- Internals -----------------------------------------------------------------
func _headers(with_auth: bool, extra: Array) -> PackedStringArray:
	var h := PackedStringArray(["apikey: " + config.anon_key, "Content-Type: application/json"])
	h.append("Authorization: Bearer " + (access_token if with_auth and access_token != "" else config.anon_key))
	for e in extra:
		h.append(str(e))
	return h

func _request(method: int, path: String, body: Variant = null, with_auth: bool = true, extra_headers: Array = []) -> Dictionary:
	if not is_configured():
		return {"ok": false, "code": 0, "data": null, "error": "Supabase not configured"}
	var http := HTTPRequest.new()
	http.timeout = TIMEOUT_SEC
	add_child(http)
	var payload := "" if body == null else JSON.stringify(body)
	var err := http.request(config.url + path, _headers(with_auth, extra_headers), method, payload)
	if err != OK:
		http.queue_free()
		return {"ok": false, "code": 0, "data": null, "error": "request failed: %d" % err}
	var result: Array = await http.request_completed
	http.queue_free()
	var code: int = result[1]
	var text: String = (result[3] as PackedByteArray).get_string_from_utf8()
	var data: Variant = JSON.parse_string(text) if text != "" else null
	var ok: bool = result[0] == HTTPRequest.RESULT_SUCCESS and code >= 200 and code < 300
	# TODO: on 401 with refresh_token, refresh once and retry.
	return {"ok": ok, "code": code, "data": data, "error": "" if ok else text}

func _apply_session(res: Dictionary) -> void:
	if not res.ok or not (res.data is Dictionary):
		return
	var d: Dictionary = res.data
	if d.has("access_token"):
		access_token = str(d.access_token)
		refresh_token = str(d.get("refresh_token", ""))
		user_id = str(d.get("user", {}).get("id", ""))
		_save_session()
		auth_changed.emit(user_id)

func _save_session() -> void:
	var cf := ConfigFile.new()
	cf.set_value("session", "access_token", access_token)
	cf.set_value("session", "refresh_token", refresh_token)
	cf.set_value("session", "user_id", user_id)
	cf.save(SESSION_PATH)

func _load_session() -> void:
	var cf := ConfigFile.new()
	if cf.load(SESSION_PATH) == OK:
		access_token = str(cf.get_value("session", "access_token", ""))
		refresh_token = str(cf.get_value("session", "refresh_token", ""))
		user_id = str(cf.get_value("session", "user_id", ""))
