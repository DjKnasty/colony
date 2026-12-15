# Colony

> **Active build: [`app/`](app/README.md), the Expo (React Native + TypeScript) port, which opens in Expo Go on iPhone.**
> The Godot 4.3 project below is the original prototype. It stays in the repo as a reference and is no longer the main target.
> The Safari/iPhone Godot export is still documented in [HANDOFF.md](HANDOFF.md).

Turn-based insect 4X ("Civilization, told from under a leaf"). This repo is the
**bare-bones backbone**: project structure, game loop, data model, resource
tracking, a phone-first hex map, and Supabase save/multiplayer plumbing. No art,
no real UI, no complete gameplay yet; every unfinished area is marked `TODO`.

Design source of truth: the GDD in `DjKnasty/colony` (`docs/GDD.md`, faction docs).

## Platform & engine decisions

- **Engine: Godot 4.3+ (GDScript).** The GDD (§12.1) lists Unity as the
  recommendation and Godot 4 as the free, royalty-free alternative; we chose
  Godot for no royalties, a light editor, first-class Android/iOS export, and
  a stylized art target. Console (Xbox etc.) remains possible later via Godot's
  console porting partners, so the sim core has no platform dependencies.
- **Target: phone first (Android + iOS)**, portrait, touch. PC/Steam Deck later.
- **Backend: Supabase** (Postgres + Auth + Realtime), anon key only on device; RLS is the security boundary.

## Run it

```bash
# Editor
godot -e --path .            # then F5 (desktop window emulates a phone; mouse = touch)

# Headless sim test (N turns, prints resource totals, exits non-zero on failure)
godot --headless --path . --import                     # first time: builds class cache
godot --headless --path . --script res://tests/test_sim.gd -- --turns=20

# Headless boot of the real main scene (End Turn, tap, drag, pinch, layer toggle)
godot --headless --path . --script res://tests/test_main_scene.gd
```

Desktop testing: mouse click/drag act as touch (`emulate_touch_from_mouse`), wheel zooms.

## Architecture

```
            ┌─────────── scenes/main.tscn ───────────┐
            │ GameManager (core/game_manager.gd)      │
  _process ─┤   TickSystem ──ticked──▶ Simulation ────┼──▶ World (pure data)
   (delta)  │        ▲                     │ signals  │      ├─ HexMap (surface + underground)
            │        │ request_end_turn    ▼          │      ├─ Colony[] ─ ResourceLedger, ColonyMember[]
            │   EventBus ◀── forwards sim/tick signals│      └─ ResourceNode[]
            │     ▲   │                               │
            │  HUD ◀─┘ └─▶ MapView (draw + touch)     │
            └─────────────────────────────────────────┘
  SaveService ── WorldSerializer(JSON) ── user://saves  +  SupabaseClient ── PostgREST/Auth/Realtime
```

- **Rendering-independent sim.** `Simulation`, `World`, entities and systems are
  `RefCounted` with no scene-tree or autoload access, so they run in headless
  tests and could later run server-side for authoritative multiplayer.
- **Turn = 5 ticks.** `TickSystem` emits one tick per GDD turn phase
  (DAWN → COLONY → FORAGE → CONFLICT → DUSK). `TURN` mode (default) idles until
  End Turn, then plays the phases at `tick_rate`×`speed`; `AUTO` mode runs
  continuously (AI-vs-AI, soak tests). Pause/speed supported; max 8 ticks/frame.
- **Orders are data.** UI/AI push `{"colony","type","payload"}` dicts to
  `world.pending_orders`; `OrderSystem` applies them in COLONY phase. The same
  dicts go to Supabase `turn_actions` → lockstep multiplayer / replays.
- **Deterministic.** Seeded worldgen; tests check that a reloaded save continues identically.
- **Everything serializes.** `to_dict()/from_dict()` on every entity; `World.SCHEMA_VERSION` for migrations.

## Rendering & art (Civ-style pass)

- **Map.** `MapView` = two `TerrainLayer`s (surface/underground) + `MapOverlay` + `Camera2D`.
  - `TerrainLayer` bakes each layer once into a few `ArrayMesh`es (one per texture): textured
    ground, noise-edged biome "blobs" that merge across same-biome neighbours, puddle shorelines,
    tunnels as curved concave channels, chambers as lit bowls, faded map edge, faint grid.
    Pan/zoom only moves the camera, nothing re-bakes. Call `MapView.rebuild_terrain()` after the map changes.
  - `MapOverlay` redraws only on phase/selection/layer change: food nodes (props sized by amount),
    nest mound/brood pile + Civ-style city banner (population badge), and **ant formations** —
    one column per colony per hex (GDD §6.2), 1-5 caste sprites in a wedge with shadows, a
    faction-colored unit flag (`Major 3`, `+` = mixed column) and a health pip bar.
- **HUD** (`scenes/ui/hud.gd`): dark panels trimmed in the player's faction color, turn/phase,
  4 resource chips with prop icons, layer toggle, End Turn in faction color.
- **Art** (`art/`, loaded through `scenes/map/art_library.gd`, mipmaps generated at runtime):
  - `art/terrain/*.jpg` — 11 seamless 512px painterly textures (grass, meadow, leaf litter, pebbles,
    water, soil, clay, sand, bedrock, roots, tunnel). Biome → texture/tint/scale lives in `data/biomes.json`.
  - `art/units/<faction>_<caste>.png` — 256px transparent 3/4 top-down sprites, worker/soldier/scout/queen
    for `red_ants` and `leafcutters` (Leafcutter worker carries a leaf). Missing faction → falls back to red_ants;
    caste→sprite+scale map in `ArtLibrary.CASTE_SPRITES`.
  - `art/props/*.png` — food nodes (sugar/protein/material), nest mound, brood pile.
  - `art/_source/` — raw generated images (`.gdignore`d, not imported). Re-process with
    `/home/box/venvs/art/bin/python tools/process_art.py` (seamless cross-fade tiling for terrain;
    rembg `isnet-general-use` + alpha matting cutouts for sprites). `tools/contact_sheet.py` builds the sprite sheet.
- **Faction read.** `process_art.py` regrades Leafcutter sprites to matte rust (greens/leaf untouched); `ArtLibrary.FACTION_SCALE` sets per-faction caste sizes (Leafcutter majors 1.45×, minims 0.6×; fire-ant majors only 1.15×). Biology rationale: `docs/biology-brief.md`.
- **Phone budget.** ~1.9 MB of runtime art, textures ≤512px, sprites 256px, ~15 terrain draw calls per layer.
  TODO: pack units/props into one atlas, ETC2/ASTC VRAM compression per export preset, LOD flags at low zoom.
- **Screenshots.** `xvfb-run -a -s "-screen 0 720x1280x24" godot --path . --rendering-driver opengl3 --resolution 720x1280 --script res://tests/render_shots.gd`
  writes to `/workspace/colony-shots/`. They use the Compatibility/OpenGL driver because the box has no Vulkan;
  the project still targets the Mobile renderer (only 2D canvas features are used, so output matches).

## Layout

| Path | Purpose |
|---|---|
| `project.godot` | Mobile renderer, 720×1280 portrait, `canvas_items`/`expand`, touch-from-mouse, autoloads |
| `core/event_bus.gd` | Autoload `EventBus`: global signals (ticks, phases, turns, selection, saves) |
| `core/tick_system.gd` | Fixed-rate clock: TURN/AUTO modes, pause, speed, end-turn |
| `core/turn_phase.gd` | GDD §3.1 phase enum |
| `core/game_manager.gd` | Main-scene root: owns World/Simulation/TickSystem, autosave, phone pause-save |
| `map/hex_grid.gd` | Axial pointy-top hex math: hex↔pixel, rounding, neighbors, distance, spiral |
| `map/hex_tile.gd`, `map/hex_map.gd` | Tiles per layer (biome, entrance, owner, scent) + placeholder generator |
| `entities/world.gd` | Whole match state; `world_factory.gd` builds Red Ants vs. Leafcutters |
| `entities/colony.gd` | Colony: owner, faction, ledger, members, brood queue, nest/chamber + research/gov stubs |
| `entities/colony_member.gd` | Species-agnostic member base + role factory |
| `entities/members/{queen,worker,soldier,scout}.gd` | Role behaviors (per-phase hooks); queen lays eggs |
| `entities/resource_ledger.gd` | sugar/protein/material/larvae/knowledge: add/spend/can_afford, food helpers |
| `entities/resource_node.gd` | Harvestable node (type, amount, regen) |
| `systems/simulation.gd` | Runs one phase per tick, builds the Dusk turn report |
| `systems/upkeep_system.gd` | Dawn upkeep + starvation |
| `systems/order_system.gd`, `systems/ai_system.gd` | Order application; placeholder brood autopilot |
| `systems/{scent,conflict,research,world_event}_system.gd` | Stubs / extension points |
| `data/*.json` | Castes, factions, chambers, biomes (data-driven, DLC-friendly) |
| `data/defs/*.gd` | `CasteDef`, `FactionDef`, `DefRegistry` (static JSON loader) |
| `net/supabase_config.gd` | URL/anon key from env or gitignored cfg (never hardcoded) |
| `net/supabase_client.gd` | Autoload: auth (anonymous/password/refresh), PostgREST CRUD/upsert/RPC, save/load, action log, realtime stub |
| `net/save_service.gd`, `net/world_serializer.gd` | Local `user://saves` + cloud snapshots |
| `scenes/main.tscn` | GameManager + MapView + HUD |
| `scenes/map/map_view.*` | Placeholder hex drawing, tap select, drag pan, pinch/wheel zoom |
| `scenes/ui/hud.*` | Compact HUD: layer toggle, End Turn, resource readout, selected-hex info |
| `supabase/migrations/0001_init.sql` | Schema + RLS + indexes + realtime publication |
| `supabase/tests/*.sql` | Local Postgres smoke test of the migration + RLS |
| `tests/test_sim.gd`, `tests/test_main_scene.gd` | Headless tests |

## GDD mapping

| GDD | Skeleton |
|---|---|
| §3.1 turn phases | `TurnPhase` + `Simulation` (one tick per phase) |
| §3.2 two-layer hex map | `HexMap` surface/underground, entrance tiles; `MapView` layer toggle |
| §3.3 resources | Ledger: sugar, protein, material, larvae, knowledge; scent lives on tiles. "Food" = sugar + protein (`food_total`, `consume_food`) |
| §3.4 nests & chambers | `Colony.chambers` + `data/chambers.json` (stub, no building yet) |
| §4 factions | `data/factions.json`: Red Ants (baseline) & Leafcutters (`rule_bends`) for the M1 slice |
| §6.1 castes | `data/castes.json` (queen, forager, minim, major soldier, pathfinder scout, Ember Swarm, Media Cutter); role → behavior class; no class named "Ant" (§2.3.7) |
| §5 governments, §8 research | `government_id`, `research` fields + `ResearchSystem` stub |
| Scent / pheromones | `HexTile.scent` + `ScentSystem` (decay only) |
| §6 combat, §10 wildlife/events | `ConflictSystem`, `WorldEventSystem` stubs |

## Supabase setup

1. Create a project; enable **Anonymous sign-ins** (Auth → Providers) for instant phone play.
2. `supabase db push` (or paste `supabase/migrations/0001_init.sql` into the SQL editor).
3. `cp config/supabase.example.cfg config/supabase.cfg` and fill in URL + **anon** key
   (or set `SUPABASE_URL` / `SUPABASE_ANON_KEY`). `config/supabase.cfg` is gitignored.
   Never ship the service_role key.
4. In game: `await SupabaseClient.sign_in_anonymously()`, then `SaveService.save_all(world)` /
   `await SaveService.load_remote()`. Without config the game runs offline with local saves.

Tables: `profiles`, `games` (state_version, current_turn/phase/tick), `game_players`,
`colonies`, `colony_castes` (aggregated counts + jsonb), `resource_nodes`,
`save_snapshots` (full World JSON, unique per owner+slot), `turn_actions`
(append-only action log, realtime-published).

## Mobile export notes (no builds yet)

Install export templates (Editor → Manage Export Templates), then Project → Export:

- **Android:** Android SDK + JDK 17 configured in Editor Settings; add an *Android* preset;
  enable **INTERNET** permission (required for Supabase); orientation portrait (already set
  in project); arm64-v8a; debug keystore for testing, upload keystore for Play (keep out of git;
  `export_credentials.cfg` is gitignored). Gradle build only if plugins are needed.
- **iOS:** macOS + Xcode required; add an *iOS* preset with Team ID + bundle id
  (e.g. `com.djknasty.colony`); export the Xcode project and build/sign there.
- Renderer is **Mobile** (Vulkan/Metal); the Compatibility renderer is a fallback for old Android devices.
- TODO: safe-area insets (notches), app icons/splash, `NOTIFICATION_APPLICATION_PAUSED` autosave is already in.

## Android test build (debug APK)

`scripts/build_android.sh` exports a signed **debug** APK headless to
`../colony-builds/colony-debug.apk` (outside the repo; `*.apk`, `*.keystore`, `*.jks`,
`export_credentials.cfg` are gitignored). Preset: `export_presets.cfg` → *Android*
(arm64-v8a, portrait, immersive, `INTERNET` + `ACCESS_NETWORK_STATE`, app id
`com.djknasty.colony`, name *Colony*, launcher + adaptive icons in `art/icon/`, no Gradle).

One-time toolchain (what the build box uses; override paths with env vars):

| Need | Where | Env |
|---|---|---|
| Godot 4.3 editor + export templates | `~/.local/share/godot/export_templates/4.3.stable/` | `GODOT` |
| OpenJDK 17 (Temurin tarball) | `/home/box/opt/jdk17` | `JAVA_HOME` |
| Android SDK cmdline-tools → `platform-tools`, `build-tools;34.0.0`, `platforms;android-34` | `/home/box/android-sdk` | `ANDROID_HOME` |
| Debug keystore (auto-created, standard `androiddebugkey`/`android`) | `~/.android/debug.keystore` | `DEBUG_KEYSTORE` |

The script points Godot's editor settings at the JDK/SDK/keystore, imports, exports and
runs `apksigner verify`. **Install on a phone:** enable *Install unknown apps* for your
browser/files app and open the APK, or `adb install -r colony-debug.apk`. A Supabase config
is bundled only if `config/supabase.cfg` exists at build time (anon key only, it is public);
otherwise the app runs offline. Release/Play builds need an upload keystore
(`GODOT_ANDROID_KEYSTORE_RELEASE_PATH/USER/PASSWORD`, `--export-release`) and an AAB (Gradle build); not set up yet.

## Online lobby (net layer)

`supabase/migrations/0002_lobby.sql` adds invite codes and lobby RPCs; `net/lobby_service.gd`
(`class_name LobbyService`) wraps them. No UI yet.

- **Flow:** host `create_lobby(faction, max_players, is_public)` → share the 6-char
  `invite_code` (no 0/O/1/I/L) → friends `join_lobby(code)` (gets the next seat + first free
  faction) → `pick_seat_faction(seat, faction)` / `set_ready(true)` → host `start_game()`
  (needs everyone ready and ≥2 players; creates `colonies` col1..colN per seat, game → `active`).
  Also `leave()` (host leaving abandons the lobby), `list_open_lobbies()` (public ones only),
  `refresh()` → `lobby_state` roster.
- **Security:** roster writes only via `SECURITY DEFINER` RPCs that validate auth, lobby
  status, seat range, faction clashes, capacity, host-only start; direct `game_players`
  insert/update policies are dropped; private lobbies are invisible except by code.
- **Signals:** `lobby_changed(state)`, `lobby_started(game)`, `lobby_error(msg)`.
  `subscribe()` joins the realtime channel (stub) and polls `lobby_state` every 3 s as a fallback.
- **Tests (no Supabase project needed):**
  - `supabase/tests/run_local.sh`: SQL tests (0001 RLS smoke + 33 lobby assertions) on a scratch local Postgres.
  - `supabase/tests/run_e2e.sh`: local **PostgREST** + a `/rest/v1` proxy + test JWTs; runs
    `tests/test_lobby.gd`, where two players go create → join → clash → ready → start through the real `SupabaseClient` HTTP path.
    Expect one harmless websocket handshake error (no realtime server locally).
  - `godot --headless --path . --script res://tests/test_lobby.gd` alone runs only the offline checks.
- **To go live:** create the Supabase project, enable Anonymous sign-ins, apply 0001 + 0002
  (`supabase db push`), put URL + anon key in `config/supabase.cfg` (or env), rebuild the APK.

## Extension points (search `TODO`)

Movement/columns and pathing on both layers · scent spread & trails · nest/chamber
building & climate · research tree (~10 M1 techs) · governments/Instincts · combat
(damage types, formations, sieges) & Domination victory · real AI · brood/caste UI ·
turn report sheet · fog of war · lobby + simultaneous-turn multiplayer via `turn_actions` ·
realtime reconnect · cloud/local save conflict resolution · art (TileMapLayer or 3D diorama).

## Design docs

Game design doc: [docs/GDD.md](docs/GDD.md). Faction spotlights: [Sugar Ants](docs/faction-sugar-ants.md), [Bullet Ants](docs/faction-bullet-ants.md). Biology brief: [docs/biology-brief.md](docs/biology-brief.md).
