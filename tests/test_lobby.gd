## Headless lobby test: two players drive LobbyService through the real
## SupabaseClient HTTP path against a local PostgREST + Postgres stand-in.
##   supabase/tests/run_e2e.sh          (sets everything up and runs this)
## Without SUPABASE_URL + COLONY_TEST_JWT_SECRET it only runs offline checks.
extends SceneTree

var failures := 0

func check(cond: bool, what: String) -> void:
	if cond:
		print("  ok   ", what)
	else:
		failures += 1
		print("  FAIL ", what)

func _initialize() -> void:
	_run.call_deferred()

func _run() -> void:
	print("[lobby offline]")
	var off := LobbyService.new()
	off.client = null
	root.add_child(off)
	var r: Dictionary = await off.set_ready(true)
	check(not r.ok and r.error != "", "calls fail cleanly with no client / no lobby")
	check(LobbyService._server_message({"error": '{"code":"P0002","message":"invalid invite code"}'}) == "invalid invite code",
		"PostgREST error body -> readable message")
	check(LobbyService._row([{"id": "x"}]).get("id") == "x" and LobbyService._row({"id": "y"}).get("id") == "y",
		"composite RPC result unwrapped (array or object)")

	var secret := OS.get_environment("COLONY_TEST_JWT_SECRET")
	var users := OS.get_environment("COLONY_TEST_USERS").split(",", false)
	if OS.get_environment("SUPABASE_URL") == "" or secret == "" or users.size() < 2:
		print("[lobby online] SKIPPED (run supabase/tests/run_e2e.sh for the PostgREST round-trip)")
		_finish()
		return

	print("[lobby online] ", OS.get_environment("SUPABASE_URL"))
	var host := _player(users[0], secret)
	var guest := _player(users[1], secret)
	var started := [false]
	guest.lobby_started.connect(func(_g: Dictionary) -> void: started[0] = true)

	r = await host.create_lobby("red_ants", 2, false)
	check(r.ok, "host create_lobby (%s)" % r.error)
	check(host.invite_code.length() == 6, "got invite code %s" % host.invite_code)
	check(host.players().size() == 1 and host.is_host(), "host seated as host")

	r = await guest.join_lobby("NOPE22")
	check(not r.ok and r.error == "invalid invite code", "bad code rejected: '%s'" % r.error)
	r = await guest.join_lobby(host.invite_code.to_lower())
	check(r.ok and guest.game_id == host.game_id, "guest joins by code (%s)" % r.error)
	check(guest.me().get("seat", -1) == 1 and guest.me().get("faction_id", "") == "leafcutters",
		"guest got seat 1 + leafcutters")
	check(not guest.is_host(), "guest is not host")

	r = await guest.pick_seat_faction(-1, "red_ants")
	check(not r.ok and r.error.contains("already taken"), "faction clash rejected: '%s'" % r.error)
	r = await host.start_game()
	check(not r.ok and r.error.contains("not everyone is ready"), "start blocked until ready: '%s'" % r.error)

	guest.subscribe()
	r = await guest.set_ready(true)
	check(r.ok and guest.me().get("is_ready", false), "guest ready")
	await host.refresh()
	check(host.all_ready(), "host sees everyone ready")
	r = await guest.start_game()
	check(not r.ok and r.error.contains("only the host"), "guest cannot start: '%s'" % r.error)

	r = await host.start_game()
	check(r.ok and str(host.state.game.status) == "active", "host starts the match (%s)" % r.error)
	# Guest learns about the start via its poll/realtime subscription.
	var waited := 0.0
	while not started[0] and waited < 8.0:
		await process_frame
		waited += get_root().get_process_delta_time()
	check(started[0], "guest got lobby_started via subscription poll (%.1fs)" % waited)

	r = await host.list_open_lobbies()
	check(r.ok and r.data is Array, "list_open_lobbies works (%d public)" % (r.data.size() if r.data is Array else -1))
	_finish()

func _player(uid: String, secret: String) -> LobbyService:
	var c: Node = load("res://net/supabase_client.gd").new()
	root.add_child(c)
	c.access_token = _jwt(uid, secret)
	c.user_id = uid
	var l := LobbyService.new()
	l.client = c
	root.add_child(l)
	return l

## HS256 JWT like Supabase Auth issues (role=authenticated). Test-only.
static func _jwt(sub: String, secret: String) -> String:
	var head := _b64url(JSON.stringify({"alg": "HS256", "typ": "JWT"}).to_utf8_buffer())
	var body := _b64url(JSON.stringify({"sub": sub, "role": "authenticated", "aud": "authenticated",
		"exp": int(Time.get_unix_time_from_system()) + 3600}).to_utf8_buffer())
	var sig := Crypto.new().hmac_digest(HashingContext.HASH_SHA256, secret.to_utf8_buffer(), (head + "." + body).to_utf8_buffer())
	return head + "." + body + "." + _b64url(sig)

static func _b64url(b: PackedByteArray) -> String:
	return Marshalls.raw_to_base64(b).replace("+", "-").replace("/", "_").replace("=", "")

func _finish() -> void:
	print("LOBBY TESTS %s (%d failure(s))" % ["PASSED" if failures == 0 else "FAILED", failures])
	quit(1 if failures else 0)
