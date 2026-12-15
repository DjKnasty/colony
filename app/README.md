# Colony (Expo)

Phone-first, turn-based ant 4X: Civilization-style, with ants instead of people.
This Expo (React Native + TypeScript) app is the **active build** and opens in
**Expo Go** on an iPhone. It replaces the Godot 4.3 prototype in the repo root,
which stays in place as a reference.

- Expo SDK 58 (matches the current Expo Go on the App Store and Play Store), React Native 0.88, TypeScript
- Map rendering with `@shopify/react-native-skia`. Gestures with `react-native-gesture-handler` v3 plus Reanimated 4.
- Backend is Supabase (`@supabase/supabase-js`). Without a config the game is fully offline, with saves in AsyncStorage.

## Run it

```bash
cd app
npm install            # also copies canvaskit.wasm into public/ for web
npx expo start --tunnel   # scan the QR code with the iPhone Camera, which opens Expo Go
npm test               # jest: 22 simulation checks (port of tests/test_sim.gd)
npm run typecheck      # tsc --noEmit
npx expo export --platform web   # static web build in dist/
```

Supabase is optional. Copy `.env.example` to `.env` and set
`EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`. Use the public
anon key only, and enable anonymous sign-ins in the dashboard. The schema lives
in `../supabase/migrations` (0001 init, 0002 lobby, 0003 anon revoke — not applied yet).
The project URL is commented in `.env.example`. Do not commit the anon key.

## Play a friend

Main menu → **Play a friend**. One player taps **Create invite** and reads the
6-character code. The other types it and taps **Join match**. Both give orders.
The turn advances only after both have ended it.

With both env vars set, the app signs in anonymously, creates or joins through
`LobbyService`, calls `start_game` when the guest is ready, and syncs orders
through `turn_actions` plus realtime. Without the env vars, two tabs in this
browser share the room through `localStorage`.

### Two phones

1. Copy `app/.env.example` to `app/.env`.
2. Uncomment `EXPO_PUBLIC_SUPABASE_URL` and set `EXPO_PUBLIC_SUPABASE_ANON_KEY`
   to the public anon key from the Supabase dashboard (Project Settings → API).
   Leave `.env` uncommitted.
3. Confirm anonymous sign-ins are enabled (Authentication → Providers).
4. From `app/`, run `npx expo start --tunnel` and open that project in Expo Go
   on both phones.
5. Create an invite on one phone and join with the code on the other. End the
   turn on both. The round stays put until the second end.

```bash
cd app
npx expo start --web
```

Without a `.env`, that same screen still works as two browser tabs.

## Layout

```
app/
  App.tsx                 root: gesture + safe-area providers; loads CanvasKit on web
  src/
    sim/                  PURE simulation, no React/Expo imports (runs in jest, could run in an Edge Function)
      hex.ts              axial hex math, HexLayout (pixel <-> hex)
      rng.ts, noise.ts    seeded PRNG (mulberry32), FNV hash, simplex fBm noise
      defs.ts             castes / factions / chambers / biomes from src/data/*.json
      ledger.ts           ResourceLedger: sugar, protein, material, larvae, knowledge; quantize()
      map.ts              HexTile + HexMap: two layers, worldgen, entrances, starter nest digging
      entities.ts         ResourceNode, ColonyMember, Colony (brood queue, upkeep, chambers, research stubs)
      world.ts            World: full serializable match state (toJSON/fromJSON)
      worldFactory.ts     newMatch(seed, radius, seats): Red Ants vs Leafcutters by default
      phases.ts           DAWN, COLONY, FORAGE, CONFLICT, DUSK
      behaviors.ts        per-role behavior (queen lays eggs, workers forage, soldiers guard, scouts wander)
      orders.ts           order registry (queue_brood, set_research); applied in the COLONY phase
      movement.ts         group movement: MP per caste, Dijkstra reach, entrance layer switch, `move_group` instant order
      simulation.ts       one tick = one phase; per-phase hooks; turn report; victory hook
      tick.ts             TickSystem: TURN/AUTO clock decoupled from rendering
      systems/            upkeep, ai (autopilot brood), scent decay, stubs (conflict, research, events, victory)
    data/                 castes.json, factions.json, chambers.json, biomes.json (the canonical copy for the app)
    render/
      art.ts              bundled textures/sprites/font + caste sprite/scale tables
      useArt.ts           loads every image/font once as Skia objects
      terrain.ts          bakes one layer's textured, lit terrain into an image ONCE
      overlay.ts          nests, resource props, ant formations, unit flags, city banners, selection (SkPicture)
      MapView.tsx         Skia canvas + pan / pinch / tap / double-tap; camera transform on the UI thread
    state/GameController.ts   owns World + Simulation + TickSystem, autosaves, end turn loop
    ui/Hud.tsx, Toast.tsx     top bar (turn, phase, resources, menu) + bottom bar (layer, info, End Turn)
    net/
      config.ts           EXPO_PUBLIC_SUPABASE_* (offline if absent)
      supabase.ts         client, anonymous auth, rpc(), save_snapshots, turn_actions, realtime
      saveService.ts      local AsyncStorage first, then cloud
      lobby.ts            LobbyService over the 0002 RPCs (create/join/ready/seat/start/list/state)
      friend.ts           Play a friend match: invite code, order log, both-must-end
      onlineFriend.ts     Supabase lobby + turn_actions, or the in-memory mock hub
  __tests__/sim.test.ts   the same 22 checks as tests/test_sim.gd, plus AsyncStorage save/load
  assets/art, assets/fonts   copied from ../art (the Godot import files are not needed)
```

## Rules the code follows

1. **The simulation is pure.** `src/sim` never imports React, Expo or
   React Native. The UI reads the world and sends orders; it never mutates
   game state directly.
2. **It's deterministic.** All randomness goes through `Rng` or `hashString`, and
   ledgers are quantized each turn. A loaded save continues bit-identically
   (tested). Lockstep multiplayer needs this.
3. **Orders are plain JSON** (`{colony, type, payload}`), queued on
   `world.pendingOrders`, applied in the COLONY phase, and shaped like Supabase
   `turn_actions.payload`.
4. **Rendering is cached.** Terrain is baked once per layer and the overlay is
   rebuilt only when the world version changes. Pan and zoom only touch shared
   values, so they never re-render React.

## Extension points for gameplay (movement, orders, combat, research, AI)

| Feature | Where to plug in |
|---|---|
| New order types (`move_column`, `lay_trail`, `build_chamber`, `attack`, ...) | `registerOrder(type, handler)` in `src/sim/orders.ts`. UI: `game.submitOrder(type, payload)` |
| Unit movement / pathing | Basic version in `src/sim/movement.ts`: tap a group, then tap a lit hex. Movement points come from caste `move_points` (falling back to `speed`), cost is `biomes[*].move_cost`, entrances switch layer, and points reset in `beginTurn`. A moved unit holds its hex (`data.hold`) for the turn. Extend it there (multi-turn paths, ZOC, trails). |
| Combat | `resolveConflict` in `src/sim/systems/stubs.ts` (CONFLICT phase); `takeDamage()` in entities.ts; the caste tag `swarm_sting_bonus` |
| Research | `advanceResearch` (COLONY phase), `colony.research {current, progress, known}`, order `set_research`; add `src/data/techs.json` |
| AI | `planAI` in `src/sim/systems/ai.ts` (it currently runs a brood autopilot for every colony, including the player's). Emit orders only |
| Chambers / nest building | `HexTile.f` (`tunnel`/`chamber`), `HexTile.chamber`, `colony.chambers`, `chambers.json` effects |
| World events | `rollWorldEvents` (DAWN): flood vs `raft_chamber`, parasitic flies vs `hitchhiker_minim` |
| Victory | `checkVictory` (DUSK) returns the winner's colony id; GameController emits `victory` |
| Map highlights (reachable hexes, paths, combat preview) | `src/render/overlay.ts` (`drawOverlay`); pass extra props through `MapView` |
| Unit panel / brood / tech UI | `src/ui/Hud.tsx` (`describeHex` + BottomBar info area) |
| Multiplayer turns | `GameController.endTurn()` (submit `end_turn` to `turn_actions` instead of resolving locally); `net/supabase.ts` `submitAction/fetchActions/subscribeGame`; `net/lobby.ts` |

## Gameplay (M1 slice)

Single-player, 2-5 colonies (you + AI rivals), picked on the New Game screen (default 4).
Win by capturing every rival Royal Chamber (kill each queen; her killer takes the nest). Lose if
your queen dies. Turn 80 falls back to a score victory.

- **Orders** (plain JSON through `ORDER_HANDLERS`): `move_group`, `attack`, `set_job` (forage / guard),
  `set_trail`, `queue_brood`, `dig`, `build_chamber`, `set_research`. The AI uses the same orders.
- **Nest**: chambers (Royal, Granary, Nursery, Guard Post + faction chambers), digging, brood.
- **Combat**: deterministic pool-soak, exact preview, frontline order, tunnel width 8, Queen's Court.
- **Research**: 12 Founding/Expansion techs (`data/techs.json`), knowledge income, prerequisites.
- **Events**: rain, floods (Raft Chamber / Living Structures immune), parasitic flies (minim escorts), blight.
- **Factions** (`data/factions.json`, rule-bends in `sim/systems/traits.ts`, AI playbook in each faction's `ai` block):

| Faction | Signature |
|---|---|
| Red Ants | Ember Swarm +1 attack per adjacent friendly group; Raft Chamber |
| Leafcutters | Fungus Garden economy (blight risk); Atta major heavy wall; minim escorts vs flies |
| Sugar Ants | Persistent Trail (half decay, trails known at start); Crumb Scouts raid rival pantries; Pantry Satellite |
| Army Ants | No chambers; kills give protein (plunder); Fanged Soldier +50% vs nests; 5-turn Statary/Nomadic cycle |
| Bullet Ants | Bullet Striker (needs Venom Gallery): +50% vs light stacks, -30% per consecutive attack turn |

New faction sprites are recolors of the Red Ant art (`scripts/recolor_units.py`).

Tests: `npx jest` (rules, saves, AI-vs-AI match length for 2-5 colonies). Web screenshots:
`/workspace/colony-tools/m1d.mjs` against `npx expo export --platform web` served on :8099.

## Differences from the Godot prototype

- Same rules, data, and checks. The 20-turn run ends with the same populations (Red Ants 10 to 19,
  Leafcutters 11 to 20), but maps differ for the same seed, because Godot's
  FastNoiseLite and RNG were replaced by portable TS versions.
- Scent decay is quantized for determinism.
- The data JSON is copied into `app/src/data`, and the app's copy is now canonical.
