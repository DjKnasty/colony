# Colony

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

## Extension points (search `TODO`)

Movement/columns and pathing on both layers · scent spread & trails · nest/chamber
building & climate · research tree (~10 M1 techs) · governments/Instincts · combat
(damage types, formations, sieges) & Domination victory · real AI · brood/caste UI ·
turn report sheet · fog of war · lobby + simultaneous-turn multiplayer via `turn_actions` ·
realtime reconnect · cloud/local save conflict resolution · art (TileMapLayer or 3D diorama).
