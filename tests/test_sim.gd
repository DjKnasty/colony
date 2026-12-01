## Headless smoke test: runs the sim for N turns and prints resource totals.
##   godot --headless --path . --script res://tests/test_sim.gd -- --turns=20
## Exit code 0 = all checks passed. No scene tree / autoloads required.
extends SceneTree

var _failures := 0

func _init() -> void:
	var turns := 20
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--turns="):
			turns = int(a.get_slice("=", 1))
	_test_hex_grid()
	_test_ledger()
	_test_tick_system()
	var world := _test_run_sim(turns)
	_test_serialization(world)
	print("\n%s (%d failure(s))" % ["ALL TESTS PASSED" if _failures == 0 else "TESTS FAILED", _failures])
	quit(1 if _failures > 0 else 0)

func check(cond: bool, msg: String) -> void:
	if cond:
		print("  ok   ", msg)
	else:
		_failures += 1
		printerr("  FAIL ", msg)

func _test_hex_grid() -> void:
	print("[hex_grid]")
	var g := HexGrid.new(48.0)
	var all_ok := true
	for h in HexGrid.spiral(Vector2i.ZERO, 6):
		if g.pixel_to_hex(g.hex_to_pixel(h)) != h:
			all_ok = false
		# point near a corner-ish offset still maps back
		if g.pixel_to_hex(g.hex_to_pixel(h) + Vector2(10, -12)) != h:
			all_ok = false
	check(all_ok, "pixel<->hex round-trips for 127 hexes")
	check(HexGrid.distance(Vector2i(0, 0), Vector2i(3, -1)) == 3, "hex distance")
	check(HexGrid.spiral(Vector2i.ZERO, 2).size() == 19, "spiral radius 2 = 19 hexes")

func _test_ledger() -> void:
	print("[ledger]")
	var l := ResourceLedger.new({"sugar": 5, "protein": 2})
	check(l.can_afford({"sugar": 5}), "can_afford exact")
	check(not l.spend({"sugar": 3, "protein": 9}), "spend is atomic on failure")
	check(l.get_amount("sugar") == 5.0, "nothing spent after failed spend")
	check(is_equal_approx(l.consume_food(6.0), 0.0) and is_equal_approx(l.food_total(), 1.0), "consume_food eats sugar then protein")

func _test_tick_system() -> void:
	print("[tick_system]")
	var ts := TickSystem.new()
	ts.configure(TickSystem.Mode.TURN, 10.0)
	var count := [0]
	ts.ticked.connect(func(_i: int) -> void: count[0] += 1)
	check(ts.advance(1.0) == 0, "TURN mode idles until End Turn")
	ts.request_end_turn()
	for i in 20:
		ts.advance(0.1)
	check(count[0] == TurnPhase.COUNT, "one End Turn = %d phase ticks (got %d)" % [TurnPhase.COUNT, count[0]])
	ts.configure(TickSystem.Mode.AUTO, 10.0)
	ts.set_speed(2.0)
	check(ts.advance(0.5) == 8, "AUTO mode: 0.5s at 10 tps x2 speed -> capped at 8/frame")
	ts.set_paused(true)
	check(ts.advance(1.0) == 0, "paused clock fires nothing")

func _fmt(t: Dictionary) -> String:
	return "sugar %6.1f  protein %6.1f  material %5.1f  larvae %4.1f" % [
		t.get("sugar", 0.0), t.get("protein", 0.0), t.get("material", 0.0), t.get("larvae", 0.0)]

func _test_run_sim(turns: int) -> World:
	print("[simulation] Red Ants vs. Leafcutters, %d turns" % turns)
	var world := WorldFactory.new_match(1337, 7)
	var sim := Simulation.new(world)
	var ts := TickSystem.new()
	ts.ticked.connect(sim.on_tick)
	var start_pop := {}
	for c: Colony in world.colony_list():
		start_pop[c.id] = c.living_members().size()
		print("  start %-12s pop %2d  %s" % [c.get_faction().name, start_pop[c.id], _fmt(c.ledger.totals())])
	var ended := [0]
	sim.turn_ended.connect(func(t: int, report: Dictionary) -> void:
		ended[0] += 1
		if t % 5 == 0 or t == 1:
			for cid in report.colonies:
				var r: Dictionary = report.colonies[cid]
				print("  turn %2d %-5s pop %2d  %s" % [t, cid, r.population, _fmt(r.totals)]))
	for i in turns:
		ts.resolve_turn_now()
	check(ended[0] == turns, "%d turns resolved via TickSystem" % turns)
	check(world.turn == turns + 1 and world.state_version == turns, "turn counter + state_version advanced")
	for c: Colony in world.colony_list():
		print("  end   %-12s pop %2d  castes %s" % [c.get_faction().name, c.living_members().size(), c.count_by_caste()])
		check(c.queen() != null, "%s queen alive" % c.id)
		check(c.living_members().size() > start_pop[c.id], "%s population grew" % c.id)
	return world

func _test_serialization(world: World) -> void:
	print("[serialization]")
	var a := WorldSerializer.to_json(world)
	var w2 := WorldSerializer.from_json(a)
	check(w2 != null, "World parses back from JSON (%d bytes)" % a.length())
	check(WorldSerializer.to_json(w2) == a, "to_dict -> from_dict -> to_dict is stable")
	# Determinism: continuing both copies must give identical state (lockstep MP prerequisite).
	var s1 := Simulation.new(world)
	var s2 := Simulation.new(w2)
	for i in 3:
		s1.run_turn()
		s2.run_turn()
	var ja := WorldSerializer.to_json(world)
	var jb := WorldSerializer.to_json(w2)
	if ja != jb and OS.has_environment("COLONY_DUMP"):
		FileAccess.open("/tmp/ja.json", FileAccess.WRITE).store_string(ja)
		FileAccess.open("/tmp/jb.json", FileAccess.WRITE).store_string(jb)
	check(ja == jb, "loaded save continues deterministically")
	var path := "user://test_saves/test.json"
	check(WorldSerializer.write_file(world, path), "write user:// save")
	check(WorldSerializer.read_file(path) != null, "read user:// save")
