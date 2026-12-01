# Status

- 2026-11-30: **Phone-first skeleton landed** (Godot 4.3 + Supabase). Target is now Android/iOS (Thomas is away from his PC); PC/Steam/console exports stay possible later.
  - Turn loop (TickSystem drives the 5 GDD turn phases), species-agnostic castes/factions as JSON data, Red Ants vs. Leafcutters seeded.
  - Resource ledger (sugar, protein, material, larvae, knowledge) with upkeep, queen egg-laying, brood maturation.
  - Two-layer hex map (surface + underground) with placeholder draw, tap-select, drag-pan, pinch-zoom, tiny HUD (layer toggle, End Turn, readout, hex info).
  - Supabase: migration with RLS (verified on local Postgres 17 with auth stubs), GDScript client (auth/PostgREST/realtime stub), SaveService (user:// + cloud).
  - Verified: `tests/test_sim.gd` (22 checks) and `tests/test_main_scene.gd` (boot + input) pass headless on Godot 4.3.
- 2026-11-30: **Civ-style art pass.** Painterly seamless terrain for both layers (generated, processed to 512px), noise worldgen (puddles, pebbles, leaf litter, meadow; clay/sand/bedrock/roots underground), dug nests with curved tunnels + chambers, caste sprites for Red Ants and Leafcutters (rembg cutouts), ant formations with faction flags + health pips, city banners, faction-styled HUD. Ledger balances are quantized each turn so reloaded saves stay bit-identical. Both headless tests pass; screenshots in /workspace/colony-shots/.
- 2026-11-30: **Android debug APK + lobby plumbing** (branch agent/android-lobby). `scripts/build_android.sh` builds a signed arm64 debug APK headless (Godot 4.3 templates, JDK 17, SDK 34). Supabase `0002_lobby.sql` (invite codes, join, seat/faction, ready, start, public browse; RPC-only roster writes) + `net/lobby_service.gd`; verified by SQL tests on local Postgres and a Godot→PostgREST round-trip (`supabase/tests/run_e2e.sh`). No lobby UI yet; no real Supabase project yet.
- Next (M1 vertical slice): unit columns + movement on both layers, scent trails, chambers/nest builder, ~10 techs, basic combat + Domination victory, basic AI, brood/caste UI, real Supabase project hookup + lobby.
