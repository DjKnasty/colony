# Colony — implementation spec

**Status:** design only; nothing in this document is implemented unless a "Code today" note says it already exists in `app/`.
**Source of truth:** latest decisions in `docs/design/dec1-design-cards.md` (branch `design/dec1-cards`). This spec restates those rules for an implementation agent. If the two files ever drift, the cards file plus later Thomas decisions win, and this spec MUST be updated.
**All numbers marked PLACEHOLDER, proposed, or TBD are for tuning.** Do not treat them as final balance.
**Today's date context:** 1 December 2026.

---

## Start here

You are implementing the playable Expo game from the existing codebase on **`agent/expo-port`**. Do not start a new engine. Keep the deterministic, React-free simulation in `app/src/sim` and keep its tests green.

The current playable slice already has a hex map with two layers, five factions, chambers, a sugar/protein/material/larvae/knowledge ledger, group movement, a simple combat resolver, and **Domination plus a turn-80 score fallback**. The design adds:

1. A **capital / satellite** nest model and **three** victory paths: **Domination** (capture all rival capital queens), **Pheromone** (hold **50%+** / more than 50% influence, centered on the Great Tree, for a 10-turn **fuse**), **Knowledge / Evolution** (complete the evolution tree, then survive a 10-turn **fuse**). The Great Tree is a central node and side-reward hub, not a win. Culture tools fold into Pheromone.
2. A **fixed, hand-crafted map** — the documented asset is `docs/design/map/colony_map_v2.json` (41×37, Tree at center, published 3/4/5 starts, meandering rivers, springs, ponds; v1 is history only) — with **seeded** protein / honeydew / lab-input nodes under the **resource-lane** rule (§3.2, §4.1); a **resource loop** (trips, secretion conversion, **PROPOSED water control** in §3.7); **essential trade routes**; and a **Labor** production system (Civ-style nest queues, cocoons instead of silent `mature_turns`).
3. The **Rome model**, **simultaneous combat** (no attacker-first advantage; parting shot at half strength on melee disengage), and a 12-species roster (five exist in `factions.json`; seven are design-only).

**Build these first:** (1) data-model refactor for species, roles, lines, and the new ledger resources; (2) the resource loop; (3) Labor / production queues. Larvae, the War Chamber, and research all depend on Labor. The resource loop goes **before** Labor.

Work on a **new branch** off `agent/expo-port`. Keep PRs focused. Do **not** merge to `main` or to `agent/expo-port` without owner approval. No secrets in the repo.

---

## 0. Purpose and how to use this document

0.1 This is a **handoff-ready implementation spec** for an outside AI coding agent. It is not a pitch, a history, or a review essay.

0.2 Language:

- **MUST** — required rule. Shipping without it is incomplete.
- **SHOULD** — required unless a listed OPEN question is decided otherwise, or a later owner decision overrides it.
- **MAY** — optional, or a proposal awaiting approval.
- **PLACEHOLDER** — a number that MUST be data-driven and easy to retune; MUST NOT be hard-coded in scattered literals if a data file or named constant will do.
- **OPEN** — unresolved. MUST NOT invent a silent default that contradicts this spec. If a default is given, implement the default and keep it flagged.
- **Code today** — what `app/` already does, including where it differs. The design wins where they conflict, except when this spec says to keep a current-code value until retuned.

0.3 Superseded ideas MUST NOT be implemented: Guard Post / Guard Gallery and any chamber-granted combat stat buff; one-unit-per-hex stacking; "larva grows N turns" as the production clock; "upgrade takes 1 turn"; Bullet Ant instant upgrades; a stand-alone culture / Supercolony win; a Great Tree economic win; a majority-hold-of-Royal-Chambers win; four victory paths; Diggers founding nests.

0.4 Read this spec, then confirm behavior against the current code under `app/src/sim` before changing it. Prefer extending existing systems (`ledger.ts`, `nest.ts`, `jobs.ts`, `movement.ts`, `combat.ts`, `systems/victory.ts`, `worldFactory.ts`) over rewriting them.

---

## 1. Tech baseline and the existing codebase

**MUST** implement in the existing Expo app at `app/`, not the Godot prototype in the repo root (the Godot tree is reference only).

### 1.1 Stack (confirmed in `app/package.json` and `app/README.md`)

| Item | Value |
|---|---|
| Expo | SDK **58** (`expo` ~58.1.0) |
| React Native | 0.88.1 |
| React | 19.3.0 |
| TypeScript | yes (`npm run typecheck`) |
| Rendering | `@shopify/react-native-skia` 2.14.0 |
| Gestures | `react-native-gesture-handler` ~3.3 + Reanimated 4 |
| Backend | `@supabase/supabase-js` — optional; offline without config |
| Tests | Jest + `jest-expo` (`npm test`); simulation benches under `app/bench` |

**MUST** use `npx expo install` for Expo-compatible packages. **MUST** follow `app/AGENTS.md` for Expo API versions (do not trust memorized Expo APIs). **MUST NOT** hand-edit generated `ios/` or `android/` dirs.

### 1.2 Architecture rules the code already follows (MUST keep)

1. **`app/src/sim` is pure.** It MUST NOT import React, Expo, or React Native. The UI reads the world and dispatches orders; it MUST NOT mutate sim state directly.
2. **Deterministic.** All randomness MUST go through `Rng` or `hashString`. Ledgers MUST remain quantized (`QUANTUM = 0.0001`). A loaded save MUST continue bit-identically (already tested).
3. **Orders are plain JSON** `{ colony, type, payload }`, queued on `world.pendingOrders`, applied in the COLONY phase.
4. Rendering is cached (terrain baked per layer; overlay rebuilt when the world version changes).

Phases today: DAWN, COLONY, FORAGE, CONFLICT, DUSK.

### 1.3 Map, radius, turn cap (code today)

- Hex map, axial coords, two layers: `Layer.SURFACE = 0`, `Layer.UNDERGROUND = 1` in `app/src/sim/hex.ts`.
- Layer switches **only** at tiles marked `entrance`, and the switch costs **1 MP** (`LAYER_SWITCH_COST` in `movement.ts`). **MUST** keep this rule.
- `TURN_LIMIT = 80` in `app/src/sim/systems/victory.ts`. **MUST** keep the hard cap. Whether score decides a still-contested game is **OPEN** (§11, §14).
- Map radius **in code today:** `radiusFor(colonies) = 5 + Math.max(2, colonies)` in `worldFactory.ts` (2 colonies → 7, 4 → 9, 5 → 10). The design is the **fixed map** in §4.1 (`docs/design/map/colony_map_v2.json`, **41×37** odd-q, Tree at `(20, 18)`; v1 is history only). This formula **MUST NOT** keep generating a new landform size each match. A later coding pass loads the v2 asset and the published 3/4/5 start seats instead.
- `MIN_COLONIES = 2`, `MAX_COLONIES = 5`, `DEFAULT_COLONIES = 4` in code. Design **MUST** present **3–5 colonies, default 4**. **SHOULD** raise the default match to 3–5 / default 4 in the UI and `makeSeats` (code's `DEFAULT_SEATS` is still a 2-player Red Ants vs Leafcutters pair).

### 1.4 Data that exists today

| File | What is in it | Design difference |
|---|---|---|
| `app/src/data/factions.json` | Five factions: `red_ants` (display name still **"Red Ants"**), `leafcutters`, `sugar_ants`, `army_ants`, `bullet_ants` | Display name **MUST** become **Fire Ants**; id `red_ants` MUST stay until a dedicated migration. Seven further species are design-only. |
| `app/src/data/castes.json` | Shared queen / worker / minim / soldier / scout plus unique units (Ember Swarm, Media Cutter, Atta Major, Crumb Scout, Fanged Soldier, Bullet Striker) | **MUST** be restructured into signature + standard role lines (Rome model). Worker speed is **3** in data; design speed is **2** (3 on own trail) — see §3. |
| `app/src/data/chambers.json` | Royal Chamber, Granary, Nursery, Fungus Garden, Raft Chamber, **Guard Post**, Pantry Satellite, Venom Gallery | **MUST** remove Guard Post. **MUST** add War Chamber, Scent Gallery, Living Lab, Food Chamber (Fungus Garden is a species skin of Food Chamber). |
| `app/src/data/techs.json` | Founding / Expansion **eras** (era 1–2) and faction techs | Tech groups are research groupings, **not** eras. **MUST NOT** introduce mid-game age changes. |
| `app/src/sim/ledger.ts` | `sugar`, `protein`, `material`, `larvae`, `knowledge` | **MUST** add `secretions` and `genome`. Honeydew **SHOULD** be the display name for `sugar` unless a split is approved. |

Other important code today:

- No fog of war (either player can flip to underground and see every nest).
- Flat egg rate in `nest.ts` (`eggsPerTurn`, cap `BASE_LARVAE_CAP = 6`, Nursery adds cap and `eggs`).
- Brood is a silent queue (`mature_turns`); larvae are a ledger number.
- Combat allows stacks; underground fights use `TUNNEL_WIDTH = 8` (eight strongest each side) plus a +10% defender bonus — **not** the design's **2 attackers per tunnel hex**.
- Victory is queen-death elimination, last colony standing, score at turn 80, `SPOILS_SHARE = 0.75`.
- Jobs (`jobs.ts`): `forage`, `muster`, `explore`, `guard`, `nurse`, `hold`. There is no `tend` job.

---

## 2. Match structure and pacing

2.1 A match **MUST** be **one continuous age**. There **MUST NOT** be era transitions, mid-game rule resets, or age changes. "Founding" and "Expansion" in `techs.json` **MUST** be treated as research groupings, not eras.

2.2 Length **MUST** be **50–80 turns**.

| Marker | Rule |
|---|---|
| Turn 50 | Earliest expected victories. All **three** paths MUST be tunable to complete from here. The Great Tree SHOULD be a major influence and economy prize by around turn 50. It is **not** a fruit-and-win. |
| Turn 80 | Hard cap (`TURN_LIMIT`). **OPEN:** if more than one colony is alive, is highest score still the winner? Until decided, the cap MUST still end the match; **SHOULD** keep the current score fallback and expose it as a flagged default. |

2.3 Rhythm (targets, not phases, PLACEHOLDER feel):

| Turns | Target |
|---|---|
| 1–15 | Scout; Nursery and Food Chamber; first workers. |
| 15–35 | First Young Queen / second nest (a satellite); War Chamber or Living Lab; first trade. |
| 35–50 | Tier 2; influence push; contest the Great Tree; first wars. |
| 50–80 | Victory pushes. Pheromone or Knowledge 10-turn fuses (timers) can start from turn 50. |

2.4 Labor pacing targets (PLACEHOLDER, see §6): expected Labor per nest about **3** at start, **8** by turn 20, **14** by turn 40. Nursery about turn 5, War Chamber about 10–12, T2 about 20, T3 about 35. Tuning rule: no single project more than **8 turns** at the Labor expected for that stage; T1 units about **2 turns** early and **1 turn** mid-game. More nests = more queues.

2.5 Balance target: most matches SHOULD end between turns 50 and 80. Current 5-colony sims in the existing slice have a median around turn 57 (today's rules, not this design).

---

## 3. Resources

**Design intent:** protein is war fuel; honeydew keeps the colony running; secretions are the planned bottleneck. Material stays as it is in today's slice (leaf / material nodes and digging). **All new node and trip numbers are PLACEHOLDERS.**

### 3.1 Ledger

| Resource | Role | In code today? |
|---|---|---|
| Honeydew (sugar) | Colony running: Feed the Brood, unit honeydew costs, upkeep (see OPEN), Living Lab inputs, trade, budding | Yes, as `sugar`. **SHOULD** display as honeydew / sugar. **MUST NOT** split into two ledgers unless approved. |
| Protein | War fuel: eggs, T1 unit protein, tier research, upgrades, secretion conversion, hunts | Yes, `protein` |
| Material | Chambers and digging | Yes, `material` |
| Larvae | Every new ant costs a larva. Visible on-map entities, not only a top-bar number | Yes as a ledger count only |
| Knowledge | Ordinary research and one of two Knowledge / Evolution currencies | Yes, `knowledge` |
| Secretions | Caste Evolution, War Chamber, Scent Gallery, abilities such as Sticky Venom; converted, never gathered | **No** — MUST add |
| Genome points | Knowledge / Evolution victory only | **No** — MUST add |
| Scent / influence | On tiles, not a stockpile. Pheromone win and trails | Scent already lives on tiles (`t.scent`); influence share, Bearers, and the fuse are in §11.2 |
| Labor | Per-nest flow into the current project; not a global stockpile | **No** — see §6 |

### 3.2 Resource loop — sources (PLACEHOLDER)

**Protein**

- Prey nodes (insect carcasses) **MUST** hold **12**, then despawn and **respawn elsewhere after 8 turns**.
- Hunts: fighters or scouts that kill neutral bugs **MUST** grant **+3** protein.
- Enemy bodies after fights **MUST** grant protein (amount PLACEHOLDER; Army Ants already have a species `plunder` of 1.5 protein per casualty in `combat.ts` — keep that as a species bonus on top of, or instead of, the global grant only after an explicit choice; default SHOULD be a small global grant plus the Army Ant bonus until review).

**Honeydew**

- Aphid herds on plant tiles: renewable **2/turn**, max **10** stored on the tile.
- Nectar flowers: hold **8**, return after **6 turns**.
- Great Tree sap (also a Knowledge-track lab input).

**Secretions MUST NOT be gathered.** Each nest **MUST** be able to convert **1 protein + 1 honeydew → 1 secretion per turn** (toggleable). A War Chamber **MUST** add a **second** conversion slot for that nest.

Protein and honeydew nodes (prey, aphids, nectar) and non-fixed lab-input nodes **MUST** be **seeded each match** from the match seed into the zones on the **fixed map** (§4.1). Material nodes and the Great Tree stay fixed. Seeding **MUST** follow the **resource-lane** rule: spread evenly but randomized in richness; **every used start gets the same total resource value** and a **different mix**; at least one **RICH** resource nearby, but **not all types**; trade covers what you lack (§3.5). That richness **MUST** nudge a strategy lane. Pairings are **PROPOSED:** rich protein → military / Caste Evolution; rich honeydew → economy, trade, and Pheromone; rich fungus / sap / lab inputs → Knowledge / Evolution. **OPEN:** exact unit values (including the wet-hex bump in §3.7), and the 3/4/5 lane-assignment table (proposed: 3 colonies get one of each lane; 4 and 5 repeat a lane but keep equal totals). Nodes seeded on **wet** hexes **SHOULD** take the moisture richness bonus (§3.7).

**Code today:** there is no fixed map and no Great Tree. `HexMap.generate` in `app/src/sim/map.ts` builds a new noise landform per seed; `worldFactory.ts` then places starts on a ring, digs nests procedurally, and plants nodes with `Rng(seed + 1)` (fair set of each basic type near every nest, amounts ~25–50, regenerate **in place**; 2-player is mirrored). That near-nest "one of each type" layout **conflicts** with essential trade and **MUST** change. There are no prey / aphid / nectar types with the new caps, and no secretion conversion.

### 3.3 Gathering and trips (PLACEHOLDER)

- A worker **MUST** carry **2**.
- A replete **MUST** carry **6 honeydew** at **half speed**.
- Efficient Foragers (proposed Knowledge side reward) **SHOULD** grant **+1 per trip** if that side reward is implemented.
- A trip **MUST** be: travel to the node, **1 turn to load**, return to **any nest entrance**. Trip turns ≈ **(2 × distance ÷ speed) + 1**.
- Workers **MUST** move **2 hexes/turn**, or **3 on their own scent trail**.
- Foraging workers **MUST NOT** add Labor. Tending workers do (§6).
- Raiders **MUST** be able to kill a loaded worker and **steal its cargo**.

**Code today (MUST be replaced for this loop):**

- `jobs.ts` has `forage`, not a trip state machine. In the FORAGE phase, a gatherer standing on a node (Media Cutters: adjacent) harvests immediately. Forager `gather_per_turn` is already **2**, which matches carry 2.
- Worker `speed` in `castes.json` is **3**, not 2. In `movement.ts`, own-trail hexes cost **half MP** if the colony has the `trails` effect — a speed-3 worker is closer to 6 hexes on a trail, not 3. **MUST** retune worker speed and trail bonus to the design (2, 3 on trail) rather than keep half-MP on a speed-3 worker.
- Entrance layer switch already costs 1 MP — keep.
- Underground workers (`homeWorkers` in `nest.ts`, job `nurse` and any worker underground) already dig and build from the nest panel. **Tend** is new (§6) and **MUST** be a distinct job: Tend adds Labor and MUST NOT forage.

### 3.4 Sinks (PLACEHOLDER)

| Resource | Spent on |
|---|---|
| Protein | Eggs (**1**); T1 units (**2**); tier research (**10 / 20**); upgrades (**2**); secretion conversion (1 per tick). |
| Honeydew | Feed the Brood (**2** for +1 Labor); workers (**1**) — **OPEN** vs §6's worker cost of 1 larva + 1 protein with no honeydew; units (**1**); fighter upkeep **0.25 / 0.5 / 1** by tier; Living Lab / Genome; trade; budding. |
| Secretions | War Chamber (**4**); tier research (**6 / 12**); upgrades (**1**); Scent Gallery; abilities such as Sticky Venom (**2**). |

Until the worker-cost OPEN is closed, **SHOULD** charge workers **1 larva + 1 protein + 1 honeydew** (union of §6 and this sink table) and keep the extra honeydew flagged.

**Upkeep:** the older "upkeep in food" rule is now specified as **honeydew**. **OPEN:** or the species' main food. Until decided, **SHOULD** charge fighter upkeep in honeydew (sugar). Code today uses typed upkeep plus `consumeFood` (sugar first, then protein) — change only as needed to match the decision.

Queen eggs already cost **1 protein** in `castes.json`. Keep that sink.

### 3.5 Trade routes (essential)

Trade is **essential**, not optional flavor. Because each start is missing at least one resource type (§3.2, §4), players **MUST** trade for what they lack.

3.5.1 A trade route between two nests **MUST** open only when a **fully explored path** connects them. There **MUST NOT** be an unexplored or fogged gap. Until fog ships, **SHOULD** treat a path as explored only if the colony has visited those tiles (OPEN: or treat the surface as fully visible in the no-fog slice). Routes **MAY** run on the surface or on a quiet underground path, but the explored-path rule still applies.

3.5.2 Carriers **MUST** be **Trail Runners** (fast workers) and **Repletes** (living storage; 6 honeydew at half speed). A loaded carrier on a route is a legal ambush target. Raiders that kill a loaded worker **MUST** be able to **steal its cargo** (already required in §3.3).

3.5.3 **Raiding or blocking** a rival's supply line **MUST** damage their economy: cargo is interrupted or stolen, and **route income is lost while the path is blocked**. What "route income" is (flat bonus, shipped resources per turn, or both) is **OPEN**. Defending a route is a unit job (soldiers, Tremor Sentries, Forager Escort). Each **open** trade route **SHOULD** still grant the Tree-hub side reward of **+1 favor**. **PROPOSED:** whoever holds a ford or leaf-bridge on the path **MAY tax or block** that crossing (§3.7).

3.5.4 The Great Tree **economic win is gone**. Trade still **feeds Pheromone** (resources converted to secretions / Scent Gallery work) and **Knowledge** (lab inputs: honeydew, fungus, sap) and those side rewards. Trade volume **MUST NOT** itself complete a win.

**Code today:** no trade-route object, no explored-path check, no route income, no favor.

### 3.6 Suggested data shape (extend, don't invent a second defs system)

```ts
// ledger.ts — add to ALL_RESOURCES
'secretions' | 'genome'   // sugar remains the honeydew id

// A surface node after the loop ships
type ResourceNode = {
  id: string
  kind: 'prey' | 'aphids' | 'nectar' | 'material' | 'tree_sap' | 'generic'
  resource: 'protein' | 'sugar' | 'material'
  amount: number
  max: number
  // prey / nectar: no in-place regen; respawnAfterTurns + respawn elsewhere
  // aphids: regenPerTurn, tileCap
  regenPerTurn?: number
  respawnAfterTurns?: number
  q: number; r: number; layer: 0
}

// Carriage on a member
member.data.cargo?: { resource: string; amount: number }
member.data.trip?: 'outbound' | 'loading' | 'inbound'
```

### 3.7 Water control (PROPOSED; every number is a PLACEHOLDER)

Water is a **control resource**, not something the colony stockpiles and carries. Implementation **SHOULD** stay simple: `wet` flags already on the v2 hexes, the `water_features` site list, one Labor project, and a hook on trade routes. All of the following is **PROPOSED**.

3.7.1 **Moisture.** A passable hex **MUST** be treated as **wet** if it is a `spring` or is adjacent to `water`, `spring`, `pond`, `ford`, or `leaf_bridge` (the v2 JSON already tags `wet`). Nodes on wet hexes **SHOULD** be richer: **PLACEHOLDER +50%** for **aphid herds** and **fungus**. Whether other node types also bump is **OPEN**.

3.7.2 **Control sites.** The loader **MUST** read `water_features` (springs, ponds, fords, leaf-bridges).

- A **spring** is passable (cost 2). Control: a unit on the hex, **or** a Scent majority on that hex (PROPOSED; same style as §11.2).
- A **pond** is impassable. Control: holding adjacent passable hexes, or a Scent majority on those hexes.
- A **ford** or **leaf-bridge** is passable (cost 2). Control: like a spring.
- The controller **SHOULD** get a per-turn bonus, **PLACEHOLDER +1 honeydew**, or **+1 Labor** at a nest linked to that water (via an Irrigation Tunnel; OPEN: or any nest within N hexes). Contested sites grant nothing. Losing the site ends the bonus at the end of the turn.

3.7.3 **Irrigation Tunnel (bringing water around).** A nest Labor project, dug by **Diggers**, from a river or spring the colony controls to the nest. **PLACEHOLDER Labor cost per hex**. A completed channel makes the nest **watered**: **PLACEHOLDER +1 Labor per turn**, and/or a small **fungus / Knowledge lab input**, and/or a **brood-meter boost** (the coding pass **SHOULD** pick one default and flag the others). Enemies **MUST** be able to **cut** a channel hex (destroy or occupy it); the watered bonus stops until repaired. **OPEN:** surface ditch vs underground tunnel; default a surface ditch on open/litter hexes, cost 2 to cross.

3.7.4 **Ford tolls.** The holder of a ford or leaf-bridge **MAY tax or block** a trade route that crosses it (§3.5). **PLACEHOLDER:** *open*, *toll* (a cut of the goods or a flat honeydew fee; OPEN which), or *closed* (the path is blocked at that hex). Own / allied routes **SHOULD** stay open.

3.7.5 **Flooding (limited, OPEN).** Breaching an Irrigation Tunnel **MAY** flood an adjacent enemy underground tunnel section for a few turns (PLACEHOLDER 2–3 turns, a short run only). This is a **big effect** and **MUST** stay limited (once per channel, not map-wide, not through the Tree or a capital Royal Chamber until decided). **Default:** do **not** ship flooding in the first water slice.

3.7.6 **Lanes and victories.** Water **MUST NOT** be a fourth win path. Wet fungus and a watered-nest lab input feed **Knowledge / Evolution**. Wet aphids and the honeydew control bonus feed **economy, trade, and Pheromone**. Ford tolls are a trade-map and choke lever.

3.7.7 **Species (PROPOSED, biology-grounded, flagged).**

- **Fire Ants** (*Solenopsis invicta*): **raft**. **PLACEHOLDER:** a Fire Ant stack may enter a water hex and cross at cost 2 (one hex of open water, not a swim across the whole river). Real flood-rafting biology.
- **Leafcutters:** watered nests / wet fungus **SHOULD** grant a slightly larger Knowledge / fungus input.
- **Sugar Ants:** wet aphid herds **SHOULD** grant their extra honeydew more clearly.
- **Army Ants:** temporary body-bridge across 1 water hex is **PROPOSED / OPEN** (only if it does not collide with their bivouac kit).
- Other species use the shared rules until a kit says otherwise.

3.7.8 **Coder build order (MUST follow in a later coding pass; do not change game code in a docs pass):**

1. Load `docs/design/map/colony_map_v2.json` (M2): odd-q → axial, `spring` / `pond` terrain, `wet`, `water_features`, 3/4/5 starts.
2. Seed nodes into zones; apply the wet richness bonus.
3. Control check (unit on site, or adjacent for ponds; Scent majority may wait until Pheromone) and the per-turn bonus.
4. Irrigation Tunnel as a Digger Labor project (M3+): path, per-hex Labor, watered-nest flag, cut/repair.
5. Ford tolls on trade routes (with the essential-trade slice).
6. Fire Ant raft as a species special.
7. Flooding last, only if §14 approves it, and keep it limited.

**Code today:** no wet flags, no water control, no irrigation, no ford tolls, no rafting.

---

## 4. Map, layers, nests, center hex, fog of war

4.1 **One fixed, hand-crafted map (MUST).** **v2 is the documented map**; v1 is kept in the same folder for history and **MUST NOT** be loaded.

- `docs/design/map/colony_map_v2.json` — width, height, coordinate system, per-hex terrain (including `wet`), start slots, starts per player count, Great Tree hex, seeding zones, lane rules, `water_features`, measured fairness.
- `docs/design/map/generate_colony_map_v2.py` — deterministic generator + validator. It **MUST** keep asserting equal unweighted BFS from each start to the Tree and full passable connectivity, and it prints each start's tree distance and nearest-rival distance.
- `docs/design/map/colony_map_v2.png` — preview (terrain colors, wet-bank tint, Tree, starts labeled by player-count use, meandering rivers, springs, ponds, fords / leaf-bridges).

**Size and coordinates.** The board **MUST** be the **41×37** rectangle of **pointy-top odd-q** hexes in the JSON (around the requested ~40×32; taller so north/south starts have the same pad room as east/west). Origin: col 0, row 0 is the north-west corner. The **Great Tree** **MUST** stay fixed at the center hex `(col 20, row 18)`. Axial conversion **MUST** be `q = col`; `r = row - (col - (col & 1)) // 2`. The live sim uses axial (`app/src/sim/hex.ts`); a loader **MUST** convert. Fairness BFS is unweighted on passable tiles; in play, movement cost is 1 on `open` / `tree` and 2 on `leaf_litter`, `roots`, `ford`, `leaf_bridge`, and `spring`. `rock`, `water`, and `pond` are impassable; water is crossable only at `ford` / `leaf_bridge` (Fire Ant rafting is a species exception, §3.7).

**What v2 adds over v1.** Six 6-fold **meandering** river arms, mostly **1–2 hexes wide**, with **tributaries**; a few **springs** and **ponds**; more **rock** and **root** clusters; **narrow** (1–2 hex) ford and leaf-bridge chokepoints. Water-control rules are in §3.7.

**Identical every match:** landform, rivers, springs, ponds, rock, movement-cost terrain, the 12 start slots, the Tree, the seeding zones, and the listed water-control sites. Pre-placed starter chamber shells and exact material-node hexes are **not in v2** (OPEN; they **MUST** stay identical every match once placed on this landform). Unused start slots **MUST** stay empty.

**Varies each match:** protein / honeydew / non-fixed lab-input nodes **MUST** be seeded from the match seed into the JSON zones, under the lane rule in this section and §3.2. Wet hexes **SHOULD** take the moisture bonus (§3.7).

**Starts.** Twelve slots sit on the cube ring of radius 14. Validator-measured distances on v2 (unweighted BFS):

| Colonies | Slots used | Tree BFS | Nearest-rival BFS |
|---|---|---|---|
| 3 | S0, S4, S8 (every 120°) | 14, equal | 23, equal (both rivals) |
| 4 | S0, S3, S6, S9 (every 90°) | 14, equal | 21, equal (both adjacent rivals) |
| 5 | S0, S2, S5, S7, S10 | 14, equal | 14, equal nearest |

**5-colony imbalance (documented):** 72° spacing cannot land on this 12-slot / 6-fold ring. Nearest-rival BFS is equal, but **S0 has two rivals at 14**; the other four have one at 14 and a second at 21. The layout is 6-fold, so each start has a comparable meandering river, comparable springs/ponds, and comparable obstacles.

**Resource lanes (MUST).** Spread evenly but randomized in richness. Every used start **MUST** get the **same total resource value** and a **different mix**; at least one **RICH** resource in its `rich_S*` zone; **not all types** nearby (lesser mix in `near_S*`). Trade covers what you lack. Richness nudges a strategy lane; pairings are **PROPOSED** (protein → military; honeydew → economy, trade, and Pheromone, helped by water / wet aphids; fungus/sap/lab inputs → Knowledge, helped by wet fungus and irrigation). `mid_belt` and `tree_sap` are shared. **OPEN:** exact unit values and the 3/4/5 lane-assignment table (proposed: 3 colonies get one of each lane; 4 and 5 repeat a lane but keep equal totals).

**Code today (`app/src/sim/map.ts`, `worldFactory.ts`) — do not change game code in a docs pass:** `HexMap.generate(radius, seed)` procedurally fills both layers with simplex-noise biomes. Radius is `radiusFor(n) = 5 + max(2, n)`. Starts are computed on a ring; each nest is dug with `digNest`; nearby puddles become grass. There is no Great Tree and no hand-crafted river or chamber layout. Nodes are a fair set of **every type** near each nest (`Rng(seed + 1)`), which **conflicts** with the lane / trade rule. **What must change in a later coding pass:** load `docs/design/map/colony_map_v2.json`, convert odd-q to axial, place the Tree, use the listed starts for the player count, and map or add the v2 terrain ids (`spring`, `pond`, `wet`, `water_features`). Stop generating a new landform or a new radius. Keep `digNest` (or a later fixed shell) on the chosen starts. Seed nodes from the match seed **into the JSON zones** under the lane rule, applying the wet bonus. Do not plant every type next to every nest.

4.2 The map **MUST** remain a hex grid with **SURFACE** and **UNDERGROUND** layers. Units **MUST** switch layers only on **entrance** tiles.

4.3 Each nest **MUST** have:

- A **Royal Chamber** underground (the capital queen's home on the capital nest).
- A **center hex**: the nest's **surface exit**. It is the only way up from that nest. It is a choke. Every attacker entering the nest from the surface MUST come through it.
- In today's code the nest entrance already links both layers; **SHOULD** treat that entrance as the center hex unless a later pass splits "entrance" from "center."

4.4 **Capital vs satellites.** The nest founded by the original (or current main) queen is the **capital**, the strongest base. Later nests founded by a Young Queen (Nuptial Flight) or, for Sugar Ants, by budding, are **satellites**. Each nest has its own Labor queue (§6). Only a Young Queen founds a nest; Diggers **MUST NOT** found nests. **OPEN:** what happens to satellites when their capital falls (§14).

4.5 **Fog of war is design, not code.** **MUST** implement:

- Surface: you see terrain, your units, and whatever your ants have vision on. Rival interiors stay hidden until scouted.
- Underground: **rival tunnels are fully hidden from the surface by default.** Flipping layers MUST NOT reveal another player's nest.
- Detection: Tremor Sentry, dirt piles (3 turns at the surface hex while digging), nest vibration (1 hex around your own tunnels). Listen / signal rules are in the cards file §7.2 and **MUST** be followed when fog ships.
- Scent Masking makes rival reads faint, never clear.
- Trade routes depend on fog: a route opens only on a **fully explored** path (§3.5).

4.6 **Code today:** no fog. Either player can inspect every underground tile. `TUNNEL_WIDTH` and open stacks are in §9. Map generation is still procedural in code; the design asset and the required loader change are in §4.1.

---

## 5. Colony growth and larvae

5.1 Growth **MUST** be **food-driven**. A better-fed nest fills a **brood meter**; each fill lays **one visible larva** underground. Exact food-to-egg numbers are **OPEN**. If the queen is dead, no new larvae. The larvae cap still applies (`BASE_LARVAE_CAP = 6` in code today, Nursery can raise it — keep as a starting cap until the curve is designed).

5.2 **Laying.** On the queen's turn she lays visible larvae **underground** in the **Royal Chamber**, or in the **Nursery** once it is built.

5.3 **Choosing a caste.** Each larva is a clickable underground entity. Tapping it (while the view is underground) selects the unit, pays resources, and starts a **Labor project** (§6). The larva **is** the project.

5.4 **Cocoon.** The larva stays in that chamber as a **cocoon with a progress ring**. This **MUST** replace `mature_turns` / "grows N turns." A Nursery does not "subtract a turn"; it adds Labor to unit projects.

5.5 **Pop-out.** When Labor fills, the unit **MUST** pop out **instantly in that same chamber**. It MUST NOT spawn on a rally hex.

5.6 **Stay hidden or go up.** The player MAY keep the unit underground (surface enemies cannot see what is being built, once fog exists) or move it up via the route to the **center hex**. If a War Chamber **rally point** is set, the unit **MUST** auto-march there after pop-out; if unset, it **MUST** stay hidden in the chamber. Rally is a standing setting, optional.

5.7 There **MUST NOT** be a top-bar larvae counter or a decorative brood-pile prop (no x4 badges).

5.8 **Brood raiding.** An enemy that reaches the underground brood chamber **MUST** be able to carry off **1 larva or 1 cocoon per turn**. A stolen larva hatches for the raider. A stolen cocoon **loses progress** and hatches for the raider.

5.9 **Code today:** `layEggs` is a silent Dawn tick that adds ledger larvae; `queueBrood` spends costs and pushes `{ caste, turns_left }`. **MUST** replace this with visible entities + Labor projects. Keep the sim deterministic.

---

## 6. Production (Labor)

**All Labor numbers are PLACEHOLDERS.** **MUST** store them in data, not scattered magic numbers.

6.1 **Model.** Each nest generates Labor points (LP) each turn. The player queues a project (max **5** per nest). Resource costs **MUST** be paid when the project starts. Labor is the build time. Leftover Labor **MUST** roll into the next project in that nest's queue. Unit projects use a larva: the tapped larva is the project (cocoon + progress ring); the unit pops out in the chamber when Labor fills.

6.2 **Sources per nest per turn (PLACEHOLDER):**

| Source | LP | Rule |
|---|---|---|
| Royal Chamber | +2 | Queen must be alive. |
| Each worker with job **Tend**, inside the nest | +1 | Foraging workers bring resources instead. |
| Nursery | +1 | **Unit projects only.** |
| War Chamber | +2 | **Military projects only** (units, tier research, upgrades). |
| Feed the Brood | +1 | Spend **2 honeydew**, once per turn per nest. |
| Species passives | TBD | Kits may add more. |

6.3 **Costs (PLACEHOLDER).** Labor column is required on every production table in this spec.

| Project | Labor | Resources |
|---|---|---|
| Worker, scout, or replete | 4 | 1 larva + 1 protein (+ 1 honeydew SHOULD, see §3.4 OPEN) |
| Signature or standard T1 warrior; proposed also the Nursery generic Soldier | 6 | 1 larva + 2 protein + 1 honeydew |
| T2 unit | 10 | 1 larva + resources TBD |
| T3 unit | 16 | 1 larva + resources TBD |
| Upgrade existing ant one tier | 4 | 2 protein + 1 secretion (replaces "1 turn") |
| Research T2 (per line) | 20 | 10 protein + 6 secretions |
| Research T3 (per line) | 35 | 20 protein + 12 secretions |
| Nursery | 15 | 8 material |
| War Chamber | 20 | 10 material + 4 secretions |
| Living Lab | 25 | resource cost OPEN |
| Scent Gallery | 20 | secretions cost OPEN |
| Young Queen / Nuptial Flight | 25 | 1 larva + resources TBD |
| Food Chamber, Granary, Digger, Doorkeeper, Tremor Sentry, Trail Runner, standard-role T1 unlock | TBD | See cards file. Standard-role T1 unlock resources proposed **4 protein + 2 secretions** |
| T1 ranged | Default **6** | Same as T1 warrior unless OPEN decides T1 ranged is Labor 10 |

Bullet Ants **Venom Refinement:** tier research costs **25% fewer secretions**; upgrades cost **half Labor** (4 → 2), not instant.

6.4 **Swap / cancel.** Swap allowed any time. Progress on the old project is saved and paused for **10 turns**, then lost. Cancel before any Labor is applied: **full refund**. After any Labor: **no refund**.

6.5 **Combat modifiers.** Enemy in any underground nest hex: **half Labor** for that nest. Enemy holding the Royal Chamber: **no Labor**; if the queen dies, no new larvae, but building projects keep saved progress. Cocoon stolen: see §5.8. Enemy camping the center hex: **−25% Labor**.

6.6 **Jobs.** **MUST** add `tend` to `jobs.ts`. Forage and Tend are a tradeoff. Default new workers MAY still forage; the player (and threatened AI, §11) can switch them.

6.7 **Pacing** — see §2.4. Expansion (more nests, more queues) is the intended way to speed up.

---

## 7. Buildings and chambers

7.1 Buildings **MUST** only produce or deploy ants, store resources, or support a victory / hub path. **MUST NOT** attack on their own. **MUST NOT** grant a passive combat stat buff (no +armor, no +25% defense, no Queen's Guard chamber bonus).

7.2 **Guard Post is removed.** **MUST** delete it from `chambers.json` and from AI `chamber_priority` lists. Do not merge it into another chamber.

7.3 Core structures

| Structure | Material / other | Labor (PLACEHOLDER) | Role |
|---|---|---|---|
| Royal Chamber | Starting (not built) | — | Capital (or satellite) queen home. Losing the **capital** queen eliminates the colony (Sugar Ant exception OPEN). +2 Labor if the queen is alive. |
| Nursery | 8 material | 15 | Laying site once built; trains utility and the defense-only generic Soldier; +1 Labor on unit projects; may raise larvae cap. |
| Food Chamber | 10 material | TBD (was 3 turns) | +2 of the species' main food / turn. Species skins: Leafcutter Fungus Garden, Sugar Ant honeydew, etc. |
| Granary | 8 material (today's data, keep until reviewed) | TBD | Food storage and siege endurance. Code today: +40 food cap, halves upkeep while besieged. |
| War Chamber | 10 material + 4 secretions | 20 | Rome-model military trainer. Signature T1 immediately; standard T1 after a small unlock; T2/T3 research; upgrades. +2 Labor on military projects. Optional rally. Empty, it does nothing in a fight. |
| Scent Gallery | secretions OPEN | 20 | Pheromone building. Trains **Scent Bearers** and **Scent Wardens**; researches output upgrades. |
| Living Lab | OPEN | 25 | Knowledge / Evolution building. Completing the evolution tree starts the 10-turn fuse (timer). |
| *(free slot)* | — | — | Was Guard Post / Guard Gallery. Leave empty unless a non-defensive building earns it. |

7.4 Species-unique chambers already in data (Venom Gallery, Raft Chamber, Fungus Garden, Pantry Satellite; Army Ants `no_chambers`) **MAY** stay if they train, store, or enable movement — never as turrets or armor buffs. Army Ant mapping of Nursery / War Chamber / Living Lab onto a bivouac is **OPEN**.

7.5 Suggested build order: Nursery → Food Chamber → Granary → one of War Chamber, Scent Gallery, Living Lab, or Great Tree infrastructure.

7.6 **Cut (MUST NOT ship):** Flood Gate, Soil Plug, Ambush Gallery, Listening Post, Royal Retreat, Guard Post, Guard Gallery, any damaging building, Acid Gallery as a structure (it is the Acid Spray **unit** ability), Collapse Section as a pre-built trap (it is the Digger **Cave-In** action).

---

## 8. Units

### 8.1 Rome model (MUST)

Every species can unlock and build all **four** military roles: **Swarm, Heavy, Striker, Ranged**. Each species has **one signature role**. Signature units are stronger in that role than other species' versions (proposed **+15%** main stats, plus unique abilities). Non-signature roles are **standard** lines: fully buildable, fully usable in the counter cycle, normal stats, no unique abilities. Two species MAY share a signature role and still play differently.

**Exception — Bullet Ants:** the signature +15% **MUST NOT** apply at T1; it starts at T2 (see §10).

Raider is **not** a fifth triangle role: it is Army Ants' (and Matabele Ants') **signature take on Striker**. Exploding Ants' "Defense specialist" is a signature kit, not a fifth counter-cycle role, until a later pass says otherwise.

There is **no** combat unit below the tiers. The Nursery **MUST** still train a weak, **defense-only generic Soldier** that is not a ladder rung and does not evolve into T1.

- Signature T1 is trainable the moment the War Chamber is built (no research).
- Each standard role's T1 needs a proposed unlock of **4 protein + 2 secretions** (Labor TBD).
- T2 / T3 costs are per caste line (§6).
- New fighters hatch at the currently unlocked tier of the chosen line.
- Upkeep per fighter by tier: **0.25 / 0.5 / 1** (honeydew, pending the upkeep OPEN).
- Crumb Scout stays a Sugar Ant **Nursery scout**, not a combat-line unit.

### 8.2 Standard lines (draft names)

| Role | T1 | T2 | T3 | Used by |
|---|---|---|---|---|
| Swarm | Swarmer | Swarmer II | Swarmer III | Everyone except Fire Ants, Sugar Ants, Tawny Crazy Ants |
| Heavy | Brute | Brute II | Brute III | Everyone except Giant Amazonian Ants and Turtle Ants |
| Striker | Striker | Striker II | Striker III | Everyone except Bullet Ants, Trap-Jaw Ants, and the two Raider species |
| Ranged | Spitter | Spitter II | Spitter III | Everyone except Leafcutters and Weaver Ants |

### 8.3 Ranged as defense (MUST)

Ranged is a **living turret**, not an attack force. Consistent with units-only defense.

- Weak in the open: very slow (proposed **half** its line's melee move speed). Attacks from **2 hexes**. When a melee unit is **adjacent**, it does almost no damage and gets **no counterattack**.
- Strong at home: several ranged units stacked on the **center hex** all fire on attackers on the approach. Works with melee in front (Heavy or basic warrior absorbs hits). Counters: flanking, or Striker.
- About **−40% HP**, **cannot capture nests**.
- Animation (visual only, OPEN): Option A mandible launch (fantasy regen; cooldown can be the regrow indicator); Option B spit, tinted per species (true to life for *Camponotus*). Mix vs one option for the standard line is OPEN. Leafcutters' signature line uses **leaf-blade projectiles** (game liberty).

### 8.4 Utility, defense, and Gallery units

| Unit | Resources | Labor | Notes |
|---|---|---|---|
| Worker / scout / replete | see §6 | 4 | |
| Digger | TBD | TBD | 1–2 turns per dug hex (unit action, not a nest project unless later converted); Sticky Venom; Cave-In; cannot found nests. |
| Doorkeeper | 1 larva + 2 protein + 1 material | TBD | Blocks one tunnel or entrance hex; allies pass; enemies must kill it; high defense, no attack. |
| Tremor Sentry | 1 larva + 2 protein + 1 secretion | TBD | Detection only; range 3; Listen takes the whole turn. |
| Generic Soldier | 1 larva + 2 protein + 1 honeydew (proposed) | 6 proposed | Defense only; does not evolve. |
| Trail Runner | TBD | TBD | Fast trade carrier. |
| **Scent Bearer** (PROPOSED name) | 1 larva + secretions (proposed 3) | Proposed 8 | Trained at **Scent Gallery**, not the Nursery. Spreads influence (3 charges proposed). Fragile, not a combat-line unit. Absorbs the older Emissary name. |
| **Scent Warden** (PROPOSED name) | 1 larva + secretions (proposed 2) | TBD | Gallery inquisitor-like purge: remove foreign influence from your own tiles/nests (3 charges proposed). Fragile. |
| Burst Guard | 1 larva + 2 secretions | TBD | Late; can sacrifice to glue a hex. Confirm in-scope (OPEN). |
| Young Queen | 1 larva + TBD | 25 | Nuptial Flight founds a satellite. |

### 8.5 Suggested caste / line JSON (extends today's files)

```ts
type RoleId = 'swarm' | 'heavy' | 'striker' | 'ranged'
type Line = {
  id: string                  // e.g. "fire_ants_swarm" or "standard_spitter"
  speciesId: string | 'standard'
  role: RoleId | 'raider'     // raider counts as striker in the triangle
  signature: boolean
  tiers: {
    tier: 1 | 2 | 3
    id: string                // caste id, e.g. "ember_swarm"
    name: string
    labor: number             // PLACEHOLDER
    cost: Record<string, number>
    upkeep: Record<string, number>
    stats: { hp: number; attack: number; defense: number; speed: number }
    tags: string[]
  }[]
}

type SpeciesDef = {
  id: string                  // "red_ants" stays for Fire Ants
  name: string                // "Fire Ants"
  taxon?: string              // "Solenopsis invicta"
  signatureRole: RoleId | 'raider' | 'defense_specialist'
  signatureStyle?: string     // "aggressive" | "evasive" | "detox" | "fortress" | "acid"
  designOnly?: boolean
  uniqueChamber?: string
  ruleBends: Record<string, boolean>
}
```

Display name **MUST** be Fire Ants. Faction id **MUST** remain `red_ants` until a dedicated, tested migration.

---

## 9. Combat

### 9.1 Simultaneous resolution (MUST)

Both sides **MUST** deal damage **at the same instant**. There is **no attacker-first advantage**. A unit that will die in the exchange **MUST** still deliver its full strike this exchange. Soft-counter edges, Phalanx defense, and other modifiers **MUST** be applied to both sides' strike pools before damage is applied.

**Parting shot.** If a unit **retreats or disengages from melee**, the unit(s) it leaves contact with **MUST** get a **parting shot at half strength**. This applies only when leaving **melee** contact, not when walking out of a 2-hex ranged shot. The retreating unit does not strike back in that parting shot unless an ability says otherwise. Soft-counter edges **MUST** apply to the parting shot.

**Interactions (MUST follow these):**

- **Soft counters.** The proposed +25%/−25% edge modifies each side's simultaneous strike and any parting shot. It is not initiative.
- **Phalanx.** Three or more soldiers on one choke hex get +1 defense each and **cannot move that turn**, so they cannot disengage the same turn they hold the formation. The defense bonus applies to incoming simultaneous damage.
- **2 attackers per tunnel hex.** This only limits how many attackers may enter or strike that hex. Units in the fight still resolve simultaneously. Replace `TUNNEL_WIDTH = 8` in code with this cap.
- **Don't Touch** (Bullet Ants, T2). A thorn on being hit in melee, not a second strike after the attacker goes. It MAY proc in the same exchange against a melee unit that damaged that Bullet Ant, including on a parting shot taken while leaving. If the Bullet Ant dies in the exchange, Don't Touch **SHOULD** still proc (they were alive at the start). It does not replace their normal simultaneous attack; still once every 2 turns; nests only after T3.
- **Ranged, no counterattack.** Shooting from 2 hexes is not melee: the target does not melee back, and leaving 2-hex range is not a disengage (no parting shot). When melee is **adjacent**, the ranged unit does almost no damage and gets **no counterattack** — a unit property, not initiative. If that ranged unit then leaves melee, the melee unit gets the half-strength parting shot.

### 9.2 Soft counters (MUST)

The core triangle is **Swarm > Heavy > Striker > Swarm**. Ranged sits **outside** the triangle as a fourth element.

| Matchup | Rule | Why |
|---|---|---|
| Swarm beats Heavy | soft | Numbers chew through armor. |
| Heavy beats Striker | soft | Armor absorbs the burst. |
| Striker beats Swarm | soft | Burst punishes light stacks. |
| Ranged beats Heavy | soft | Heavies walk through 2 hexes of fire and arrive hurt. |
| Striker beats Ranged | soft | Fast burst crosses the gap; ranged cannot hit back up close. |
| Ranged even with Swarm | even | Single-target shots get soaked; a fair trade. This is what "ranged trades with others" means. |
| Ranged vs Ranged | even | The defender at the nest center wins ties. |
| Army Ant Raiders beat Ranged | soft | Column straight at the nest. |
| Sugar Ant stealth abilities beat Ranged | ability | They reach it unseen (Swarm signature, not a fifth role). |

**MUST** apply a moderate edge, proposed **+25% damage dealt and −25% damage taken** for a winning matchup (PLACEHOLDER). This is **not** a hard counter: a losing side can still win with positioning, numbers, or terrain. No type is unbeatable or useless.

**Exception (PROPOSED, biology-grounded):** **Tawny Crazy Ants hard-counter Fire Ants** (LeBrun et al., *Science* 2014). Tune so it is a real hard counter without making Crazy Ants an automatic pick. Design-only until that species ships.

```mermaid
flowchart LR
  Swarm -->|beats| Heavy
  Heavy -->|beats| Striker
  Striker -->|beats| Swarm
  Ranged -->|beats| Heavy
  Striker -->|beats| Ranged
  Swarm -.->|even| Ranged
```

### 9.3 Mixed-army principle (MUST)

Skill expression is through mixed armies: a signature core plus standard units that cover weak spots, and mid-match composition switches. Going all-in on the signature is a valid, readable, beatable plan — never a dominant strategy. Support already in the design: standard-role unlocks, cheap Labor-4 upgrades, underground stealth, ranged needing melee in front.

### 9.4 Terrain and stacking

- **MUST NOT** implement one-unit-per-hex. That rule was proposed and then **removed**. Phalanx and "2 attackers per tunnel hex" were restored. **OPEN #1:** confirm this with the owner if a later summary reintroduces one-unit-per-hex.
- **2 attackers per tunnel hex** is a **terrain rule** (not a building). **Code today** lets the 8 strongest on each side fight (`TUNNEL_WIDTH = 8`) and gives underground defenders +10%. **MUST** replace the attacker-count rule with the design; decide in implementation whether the +10% defender bonus stays (not specified in the cards — treat as **OPEN**, default keep until retuned).
- **Phalanx:** 3 or more soldiers on one choke hex get +1 defense each and cannot move that turn. In scope pending OPEN confirmation of older tactics.
- Stacking on the center hex for ranged defense is intended and MUST be allowed.

### 9.5 Unit actions (MUST, units only)

| Action | Rule |
|---|---|
| Alarm Pheromone | Always on, free. When a fight starts at the nest, every friendly ant within 3 hexes gets +1 movement toward the fight next turn (both layers). |
| Acid Spray | Soldier ability. Spends the turn spraying a hex. Acid lingers 3 turns, 1 damage/turn, lowers attack. No Acid Gallery chamber. |
| Sticky Venom | Costs 2 secretions. Coated tunnel hex: enemies who enter lose the rest of their move. Lasts 5 turns. |
| Cave-In | Digger action, adjacent tunnel hex, on its turn. Heavy damage, passage sealed, ~2 turns to dig back through. Can hurt friendlies. Offensive use in enemy tunnels is OPEN. |
| Doorkeeper / Tremor Sentry | See §8.4. |

Trap-Jaw Pickets, Burst Guard, Quiet Steps, Keen Antennae: kept from earlier cards; confirm in-scope (OPEN).

### 9.6 Code today

`combat.ts` already has Queen's Court +20% attack near a living queen, Ember Swarm sting bonuses, Fanged Soldier +50% vs nests (`RAIDER_MULT = 1.5`), Bullet Striker cleave and shock falloff. **SHOULD** keep these as starting points for the matching signature kits and retune against this spec.

**Resolution today:** `resolveAttack` builds both strike pools from **pre-battle** HP and soaks each side independently, so raw damage is not strictly sequential. But the defender's counter is multiplied by **`COUNTER_MULT = 0.8`** (100% only if a unit's job is `guard`). That **is** an attacker advantage and **MUST be removed**. Underground defenders also get +10% (a position bonus, not initiative; **OPEN** whether it stays, default keep until retuned). Attacking spends all remaining MP. There is **no** retreat or parting-shot rule. `effArmor` still applies Guard Post bonuses; those MUST go with the Guard Post.

---

## 10. Species roster

Five species exist in `factions.json`. **Giant Amazonian Ants** and the six newest species are **design-only** (`designOnly: true`) until a later, focused PR adds them. Role tally: 3 Swarm, 2 Striker, 2 Raider, 2 Ranged, 2 Heavy, 1 Defense specialist.

| Species (taxon) | Signature | In data? | Hook |
|---|---|---|---|
| Bullet Ants (*Paraponera clavata*) | Striker | yes, `bullet_ants` | Burst + Agony; back-loaded kit below |
| Army Ants (*Eciton burchellii*) | Raider (Striker) | yes, `army_ants` | Column march; +50% vs nests and brood; `no_chambers` / march cycle in code |
| Fire Ants (*Solenopsis invicta*) | Swarm (aggressive) | yes, id `red_ants` | Ember Swarm / Sting Brigade / Red Tide; mass sting stacking; Raft Chamber |
| Sugar Ants (*Camponotus*) | Swarm (evasive) | yes, `sugar_ants` | Cheap numbers, scent tricks, stealth; budding; Scent Masking free; Crumb Scout |
| Leafcutters (*Atta*) | Ranged | yes, `leafcutters` | Leaf-blade ranged (game liberty); fungus economy. Atta/Shield/Colossus Majors are **not** the signature line |
| Giant Amazonian Ants (*Dinoponera gigantea*) | Heavy | no | Armored tank; **IDEA:** queenless colony / gamergate, colony can survive a "queen" loss |
| Weaver Ants (*Oecophylla*) | Ranged (acid) | no | Honest acid ranged; border-war territory |
| Trap-Jaw Ants (*Odontomachus*) | Striker | no | One-hex knockout snap; jump |
| Exploding Ants (*Colobopsis explodens*) | Defense specialist | no | Living bombs; majors block doors |
| Turtle Ants (*Cephalotes*) | Heavy (fortress) | no | Near-unbreakable nest door; weak in the open |
| Matabele Ants (*Megaponera analis*) | Raider | no | Medic raiders: retrieve wounded |
| Tawny Crazy Ants (*Nylanderia fulva*) | Swarm (detox) | no | **Hard counter** to Fire Ants (PROPOSED) |

Real rivalries (flavor, not extra hard counters unless noted): Crazy vs Fire (the exception); Army vs Sugar; Exploding vs Weaver; Matabele vs driver ants; Weaver vs Weaver.

Runner-ups, not in the core 12: Bull Ants, Driver Ants, *Polyergus*, Honeypot Ants, Argentine Ants.

### 10.1 Bullet Ants kit (draft; all numbers PLACEHOLDER)

Back-loaded: weakest basics early, dominant late.

| Tier | Unit | Rules |
|---|---|---|
| T1 | Bullet Striker | About **−10%** vs a standard Striker. **No** signature +15%. No military passives. |
| T2 | Venom Striker | +15% switches on. **24-Hour Agony:** −12% attack and healing halved for 1 turn, refresh on a new hit, no stack. **Don't Touch:** 1 sting damage back to a melee attacker, once every 2 turns; nests get this only after T3 is researched. |
| T3 | Agony Striker | **Dread Reputation:** −5% attack aura on T3 units only; a kill Shakes 1 adjacent enemy (−1 move) for 1 turn. |

Non-military: **Canopy Foragers** +15% protein and honeydew gathering. **Venom Refinement:** tier research 25% fewer secretions; upgrades cost **half Labor**. **Hardened by Pain:** each evolution grants permanent +1 attack and +1 HP (a T1→T3 veteran beats a fresh T3).

### 10.2 Sugar Ant passives — PROPOSED, not approved

These were requested and never drafted. **MUST NOT** ship as final without owner approval. Implement only behind a flag, or leave data stubs. Grounded in the evasive-Swarm identity and *Camponotus* biology:

1. **PROPOSED — Replete Pantries.** Repletes (already a utility caste) parked at a nest raise that nest's honeydew cap, or drip a small amount of honeydew per turn. Real basis: formicines store liquid food in living repletes; Sugar Ants are sugar specialists and already have a Pantry Satellite chamber in data.
2. **PROPOSED — Trail Foragers.** Workers completing a trip along their own pheromone trail gain **+1 honeydew** (stacks with trail movement, MUST NOT grant Pheromone *win* progress). Real basis: *Camponotus* use persistent trails and recruit to rich sugar sources; code already has `persistent_trail`.
3. **PROPOSED — Budding Queens.** Founding a satellite by budding costs less Labor than a standard Nuptial Flight (proposed **15** vs **25**) and is a walk to a nearby tile, not a flight. Real basis: budding with a queen present, already the faction founding exception in the cards file.

Scent-trick stealth ("hidden while still") already belongs on their Swarm signature line, not as a fourth passive.

### 10.3 Other kit notes

- Fire Ants: existing `swarm_sting_bonus`; Raft Chamber is a movement / flood tool, not a turret. Quieter Fire Ant soldiers are OPEN.
- Army Ants: Fanged Soldier +50% vs nests already in code; proposed once-per-match queen move under threat; permanent buildings OPEN.
- Giant Amazonian Ants: model Heavy; queenless idea is **not** a decision. Runner-up *Camponotus gigas* was rejected (same genus as Sugar Ants).
- Line names TBD where the cards table says TBD.

---

## 11. Victory tracks and AI under threat

There are exactly **three** win paths. Killing a single queen **MUST NOT** win the match by itself. Matches **MUST** be 3–5 colonies, default 4.

**MUST NOT** implement: a stand-alone culture / Supercolony win; a Great Tree economic win; a majority-hold of Royal Chambers.

**MUST** show every player when someone is **close to a win**, so opponents can pivot (attack the capital, contest influence, hit the lab).

### 11.1 Domination — capital and satellites

- The main queen's nest **MUST** be the **capital** (strongest base). Other nests are **satellites**.
- A player wins Domination only by capturing **all remaining enemy capital queens**, not just one.
- When a capital queen is captured, that colony **MUST** be eliminated and the attacker **MUST** take its capital. Plunder about **75%** of stores (`SPOILS_SHARE` already in code). If your own capital queen dies, you are out.
- Caste Evolution is not a victory condition.
- **OPEN:** fate of satellite nests when the capital falls.
- **OPEN:** Sugar Ant many-minor-queens / no-single-knockout vs this model.
- **IDEA only:** Giant Amazonian new breeder after 3 turns, once per match — do not ship without approval.

**Code today:** queen death eliminates the colony, killer (or nearest survivor) takes tunnels, last colony standing wins, humans-all-dead awards the strongest survivor. **MUST** extend this to "all enemy capital queens," not "the first queen you kill wins."

### 11.2 Pheromone

Win by holding **50%+** of the map's influence (meaning **more than 50%** — exactly 50% does not count), centered on the **central Great Tree** economic node. Reaching the threshold **MUST** start a **10-turn fuse** (timer). If nobody disrupts the hold for those 10 turns, that player wins.

Influence **MUST** work like **religion in Civilization 6**. The model below is required; every number marked PLACEHOLDER or proposed is for tuning.

**Share (MUST).** Every surface hex has an influence score per colony. The colony with the highest score **controls** the hex (ties: PLACEHOLDER, default uncontrolled). Map influence share = (weighted hexes you control) / (all weighted hexes). The Great Tree hex is heavily weighted (PLACEHOLDER, proposed 8x). Hexes in the Tree pressure radius get a smaller bonus (PLACEHOLDER, proposed 2x). A **converted nest** (majority influence on that nest's center hex and nest tiles) adds a nest weight (PLACEHOLDER, proposed 10 ordinary hexes). Conversion **MUST NOT** capture the queen, steal Labor, or eliminate the colony — that remains Domination. You convert **identity**, not ownership.

**Passive pressure (MUST).** Each nest you own emits influence each turn in radius **R_nest** (PLACEHOLDER, proposed 3), falling off with distance. The Great Tree emits radius **R_tree** (PLACEHOLDER, proposed 5) for the colony with majority influence on the Tree hex. Trails may carry a weaker drip; the Tree-root side reward lets scent travel along Great Tree roots. **Upgrade pheromone output** is a Scent Gallery project that increases this passive pressure (PLACEHOLDER secretions cost).

**Scent Bearer (PROPOSED name, MUST implement as the dedicated spreader).** Trained only at the **Scent Gallery**. This absorbs the older Emissary name; the "faster Emissaries" side reward applies to Bearers. Not a combat-line unit. Fragile; cannot capture nests; military units **MUST** be able to kill it.

| Item | Rule (PLACEHOLDER defaults) |
|---|---|
| Cost | **MUST** include **1 larva + secretions** (proposed 3 secretions). Labor TBD, proposed 8. |
| Charges | Proposed **3** lay-scent uses, then the unit is spent (OPEN: or return to a Gallery to refill). |
| Lay scent (tile) | 1 charge, adjacent or on the hex: burst on that hex and neighbors (PLACEHOLDER radius 1). |
| Lay scent (nest) | 1 charge on a nest: larger burst on nest tiles; majority then **converts** the nest for share weight. |

**Counterplay (MUST):**

- Rival Scent Bearers can lay competing scent. PROPOSED contest between adjacent Bearers is **OPEN**; default: overlay only.
- Killing Bearers and Wardens with military units is always legal.
- **Scent Masking** makes masked tunnels/nests read only as faint, and **MUST** reduce incoming conversion pressure (PLACEHOLDER, proposed half). Sugar Ants get Masking **for free**.
- **Scent Warden** (PROPOSED inquisitor-like purge), trained at the Scent Gallery. Cost PLACEHOLDER: 1 larva + fewer secretions (proposed 2), proposed 3 purge charges. Usable only on **your** nests and tiles you control, to remove foreign influence.

**Fuse disruption (MUST; this is the default that closes the old open):** the fuse **pauses** (does not reset) if share falls to **50% or below**, and resumes when share is again more than 50%. It also pauses if a rival takes majority influence on the **Great Tree hex**, until you have Tree majority again. Whether Tree majority is required to **start** the fuse is **OPEN**; default: not required to start, but losing it pauses.

**Sugar Ants (MUST):** Scent Masking is free, with the incoming-pressure reduction above. **Quiet Takeover:** a nest their Bearer converts **keeps the original owner's look** until a Pheromone victory is declared, but still counts toward the same 50%+ share. Double-weight for Quiet Takeover is PROPOSED and **MUST NOT** be the default.

Scent Gallery (secretions + 20 Labor) trains Bearers and Wardens and researches output upgrades. Secretions spent here trade off Caste Evolution and some abilities.

**Code today:** tiles already have `t.scent` per colony, and trails exist. There is no influence share, no Scent Gallery, no Bearer or Warden, no nest conversion, and no fuse.

### 11.3 Knowledge / Evolution (formerly Speciation)

Win by researching the **entire evolution tree**. Completing it **MUST** start a **10-turn fuse** (timer). That player wins if they **survive** the fuse with progress intact. If nobody **destroys your progress** during those 10 turns, that player wins.

- Living Lab is the building (Knowledge + non-combat inputs → Genome points: fungus, honeydew, Great Tree sap, studying neutral species).
- **MUST** keep the hard split from Caste Evolution (cards file §3): no Genome from tiers; no Knowledge / Genome from kills; Genome only from non-combat lab work; Knowledge-track techs never buff combat units; no shared currency, building, or tech.
- **OPEN:** is progress destroyed by capturing the Living Lab, the capital, or both?

### 11.4 Turn 80

The match **MUST** end at turn 80 if no path has already won. **OPEN:** is highest score still the winner? Until decided, **SHOULD** keep the current score function as a flagged default (`living * 2 + chambers * 5 + techs * 4 + kills`).

### 11.5 Great Tree hub (not a victory)

The Tree **MUST** exist as a unique central landmark, **fixed at the map center**: richest food and sap, and the center of Pheromone influence. Side rewards for investing in it (milestone *contents* TBD, quest perks, +1 favor per **open** trade route) **MUST NOT** complete a win. Sap MAY feed the lab. Trade is **essential** (§3.5): it feeds the lab or Scent Gallery and grants those side rewards; trade volume does not itself win.

Side rewards on every track **MUST** follow the cards file: earned bonuses are kept; they never add another track's victory progress.

### 11.6 AI under threat (PLACEHOLDER numbers)

**Alert:** an enemy is within **3 hexes of the center hex**.

**Crisis:** an enemy is **inside the nest**.

**All species MUST:**

1. Recall fighters within **6 hexes**.
2. Fire Alarm Pheromone.
3. Jump the Labor queue to **emergency T1 warriors**.
4. Switch workers to **Tend**.

Species overlays (on top of the shared response):

| Species | Behavior |
|---|---|
| Fire Ants | Everything swarms out. **Never retreat.** |
| Sugar Ants | Evacuate: bud a minor queen toward a safe satellite; Scent Masking to scatter workers. |
| Army Ants | Counter-raid the attacker's nest. **PROPOSED:** move the queen to a new nest **once per match**. |
| Bullet Ants | Strikers dive the attackers. Nest Don't Touch if T3 is researched. |
| Leafcutters | Turtle up; ranged stack on the center hex; Diggers Cave-In approach tunnels. |
| Giant Amazonian Ants | Heavies hold the line. **IDEA:** new breeder after 3 turns, once per match (not approved). |
| Other six design-only species | Shared rules only until their kits exist. |

**Other AIs:** a rival whose queen is threatened **MUST** get **+30% targeting weight** (leaders get dogpiled).

---

## 12. Implementation order / milestones

Start from **`agent/expo-port`**. Keep `app/src/sim` pure and deterministic. **MUST** add or update Jest tests for every milestone. **MUST NOT** claim an untested feature works.

| Milestone | What to build | Depends on |
|---|---|---|
| **M0** | Branch off `agent/expo-port`. Confirm `npm test` and `npm run typecheck` are green. No design behavior yet. | — |
| **M1 — Data model** | Species / role / line types extending `factions.json` + `castes.json`. Display name Fire Ants (`red_ants` id unchanged). Add `secretions` and `genome` to the ledger. Remove Guard Post. Keep existing unique units wired as signature T1s. | M0 |
| **M2 — Fixed map + resource loop + trade** | Load `docs/design/map/colony_map_v2.json` (convert odd-q → axial; Tree at center; 3/4/5 starts; meandering rivers / springs / ponds / fords / `wet`). Seed prey / aphid / nectar / lab inputs from the match seed into the JSON zones under the **resource-lane** rule (same total value, one RICH nearby, not all types; wet-hex richness bonus). Load-and-return trips; carry 2 / replete 6; worker speed 2 and 3 on trail; secretion conversion; cargo theft. Essential trade routes (explored-path rule can stub until fog). First water slice: honor `wet` and `water_features`; control bonus and Irrigation Tunnel can follow with Labor (see §3.7.8). Tests for equal start-to-tree BFS, lane-fair seeding, wet bonus, trips, conversion, route open/block. | M1 |
| **M3 — Labor** | Per-nest queues (max 5), sources (including `tend`), costs in data, leftover Labor, swap/pause/refund, combat Labor modifiers. Tests for queues and modifiers. | M1, M2 |
| **M4 — Larvae + War Chamber loop** | Visible underground larvae, cocoons, pop-out in chamber, rally auto-move, brood / cocoon raiding, War Chamber unlocks and Labor upgrades, Rome standard-role unlocks. | M3 |
| **M5 — Combat** | Soft-counter edge, ranged as turret, 2-attackers-per-tunnel-hex, Phalanx, Acid Spray, Cave-In, Sticky Venom, Alarm Pheromone, Doorkeeper, Tremor Sentry (detection can stub until fog). | M4 |
| **M6 — Fog and detection** | Hidden rival tunnels, dirt piles, nest vibration, Listen signals, Scent Masking. | M5 |
| **M7 — Victory, Pheromone, AI** | Capital / satellite, three win paths, close-to-win visibility, 10-turn fuses, AI-under-threat. Ship Scent Gallery, Scent Bearer / Warden, influence share, passive pressure, nest conversion, fuse pause rules. Keep turn-80 cap. Wire trade routes to fog (fully explored paths) if still stubbed. | M5, M6 |
| **M8 — Kits** | Bullet Ant kit first (including half-Labor upgrades). Then Fire / Sugar / Army / Leafcutter signatures. | M5 |
| **M9 — Design-only species** | One species per focused PR, starting only after owner approval. | M8 |

Resource loop **MUST** come before Labor. Labor **MUST** come before the larvae / War Chamber / research loop.

---

## 13. Constraints

13.1 **No secrets in the repo.** No service-role keys, no private tokens, no credentials in commits, issues, or docs.

13.2 **Supabase:** the app may use `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` only (see `app/.env.example`). **MUST NEVER** ship or reference the `service_role` key. The game **MUST** remain fully playable offline (AsyncStorage) when those env vars are empty.

13.3 **Branches and PRs.** Implement on a **new branch** off `agent/expo-port`. Keep PRs focused. The design branch `design/dec1-cards` (PR #5) is docs-only and **MUST** stay a **draft**; do not merge it as a shortcut to land code.

13.4 **MUST NOT** merge to `main` (or to `agent/expo-port`) without owner approval.

13.5 **MUST NOT** claim untested features work. Run `npm test` and `npm run typecheck` before calling a milestone done.

13.6 **MUST** keep the simulation deterministic and free of React / Expo imports.

13.7 **MUST NOT** add defensive buildings, chamber stat buffs, or a second rendering engine.

---

## 14. Open questions

Implement flagged defaults where this spec gives one; otherwise do not guess silently.

1. **Confirm stacking.** A later verbal summary said "one unit per hex," but the latest written decision **removed** that rule and restored Phalanx and **2 attackers per tunnel hex**. This spec follows the written decision. Confirm if that summary is ever revived.
2. All **Labor** values, including Food Chamber, Granary, utility units, and standard-role T1 unlock Labor.
3. **T2 / T3 unit** and **Young Queen** resource costs. Does T1 ranged cost Labor 6 or 10?
4. Worker training: §6 (1 larva + 1 protein) vs §3 (also 1 honeydew). Default in this spec: charge both, flagged.
5. Upkeep in **honeydew** vs the species' **main food**.
6. **Turn 80:** is highest score still the winner?
7. Knowledge / Evolution **fuse**: is **"destroying progress"** (failing to survive the 10-turn fuse) done by capturing the **Living Lab**, the **capital**, or both?
8. What happens to **satellite nests** when their capital falls?
9. Sugar Ant **no-single-knockout / minor queens** vs the capital model.
10. **PROPOSED Sugar Ant passives** (§10.2) need approval.
11. Food-to-egg / brood-meter curve and larvae cap.
12. **Pheromone numbers, not the model.** The Civ 6-style model is in §11.2 (share, weights, radii, Bearer, Warden, fuse pause). Still OPEN: exact costs, Labor, charges, R_nest / R_tree, tile/Tree/nest weights, Gallery secretion cost, output-upgrade cost, Bearer contest, charge spent vs refill, whether Tree majority is required to start the fuse (default: no). The old "influence is undefined" gap is closed except for these numbers.
13. Great Tree hub milestone *contents* and Tree weight in influence. (The Tree is not a win path.)
14. Secretions / Genome: new ledger resources (this spec says MUST add). Can secretions fold into an existing resource without breaking the split? Genome MUST stay separate.
15. Genome point rates and Living Lab resource cost.
16. Detection sufficiency without a Listening Post (unit or tech only if it is weak).
17. Cave-In in enemy tunnels?
18. Are Phalanx, Trap-Jaw Picket, Burst Guard, Quiet Steps, Keen Antennae in scope?
19. Army Ants: bivouac vs Nursery / War Chamber / Living Lab; proposed once-per-match queen move.
20. Pantry Satellite: hidden launch point vs today's simple chamber.
21. Fog of war priority vs other milestones (this spec places it at M6).
22. Quieter Fire Ant soldiers vs Quiet Steps only.
23. Line names TBD (Leafcutter T2/T3, Sugar Ant T2/T3, Giant Amazonian, six newest species).
24. Ranged standard-line animation: mandible, spit, or a mix.
25. Dinoponera queenless-colony idea (not a decision).
26. Numeric placeholders: +25%/−25% edge, signature +15%, Bullet kit numbers, Crazy Ant hard-counter magnitude, Feed the Brood, Labor sources, node sizes.
27. Underground defender +10% already in code — keep until retuned?
28. Global protein from bodies vs Army Ant plunder only.
29. *(Settled in the main — see §4.1.)* The documented map is **v2**: **41×37** odd-q with the Tree at `(20, 18)`, published 3/4/5 start seats, meandering rivers, springs, and ponds. v1 is kept for history. Remaining map follow-ups: pre-placed starter chamber shells and exact material-node hexes are not in the v2 asset yet.
30. **Lane numbers and trade income.** The lane *rule* is decided (§3.2, §4.1). Still OPEN: exact richness values (including the wet +50% bump); the 3/4/5 lane-assignment table; what route income is; how "fully explored path" works in the no-fog slice.
31. Underground defender +10% in `combat.ts` — keep as a position bonus under simultaneous resolution, or drop it with `COUNTER_MULT`?
32. **Water numbers and flooding.** The water-control *model* is in §3.7 (PROPOSED). Still OPEN: exact moisture bonus; control bonus (+1 honeydew vs Labor, and the link range); Irrigation Tunnel Labor per hex; watered-nest bonus; toll (cut of goods vs flat fee); surface ditch vs underground tunnel; whether **flooding** ships in the first water slice, and its limits; Army Ant body-bridge vs their bivouac kit.

---

*End of spec. Implementation starts at §12, M0.*
