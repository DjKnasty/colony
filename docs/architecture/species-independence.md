# Proposal: species-independent civilization architecture

Status: **DRAFT, awaiting Thomas's approval.** Docs only, no code changes.
Audited commit: `aedd2fa` (`agent/expo-port`, "M1 gameplay slice"). Paths are relative to `app/src/`.

> Goal: an ant civilization is **one example** of how Colony works, not the definition of it.

## TL;DR

- The Expo sim is already half-way there: units are data (`castes.json`), orders, behaviors and phase hooks are registries, and effects are data-driven (`effects.ts`). The rest is ant-only. **Queen, larvae, brood, Royal Chamber, a mound entrance, the underground layer and sugar/protein are wired directly into the core** (ledger, entities, simulation, combat, victory, AI, world factory, UI).
- Fix: keep the core generic and move ant rules behind **6 small strategy interfaces** chosen per species by data (`species.json`): `PopulationModel`, `LeadershipModel`, `SettlementModel`, `TerritoryModel`, `MilitaryModel`, plus a data-only `MovementProfile`, and a data-defined resource registry. There is **no class hierarchy**: one `Civilization` container (today's `Colony`), one `Member`, plain data, and models looked up by id.
- Ants become `species/ant/*`, the reference implementation. A **golden-snapshot test** proves Red Ants and Leafcutters play bit-identically before and after each refactor step.
- **Wolves (design only)** fit with no queen, larvae, castes, or underground nest, and need no core rewrite. The gaps found are scale, mobile prey, seasons, and how surface-only species attack a tunnel nest. Each has a small additive fix.
- Migration is 9 small steps. Steps 0–4 are non-breaking and hash-identical. Step 5 changes the save format (schema v3) behind a versioned migrator.

---

## 1. Audit: ant-specific assumptions

Severity: **H** = blocks any non-ant species, **M** = wrong behavior or needs a branch for a new species, **L** = naming or UI text only.

| # | Where (file:line) | Assumption | Sev | Proposed fix |
|---|---|---|---|---|
| A1 | `sim/ledger.ts:5-11` | Resources are a fixed list `sugar, protein, material, larvae, knowledge` (`ALL_RESOURCES`). | H | `data/resources.json` registry. Each species lists the keys it uses. The ledger accepts any registered key. |
| A2 | `sim/ledger.ts:28-30, 104-107` | The constructor only initializes `ALL_RESOURCES`, so `fromJSON` **silently drops any other key**. This is a latent save bug for any new resource. | H | Copy all keys from `amounts`. Non-breaking, and fixes the bug. |
| A3 | `sim/ledger.ts:69-81`, `systems/upkeep.ts:25` | "Food" means sugar, then protein. | M | Shortfalls are paid in the species' `diet.eats` order (ants: `[sugar, protein]`, wolves: `[meat, protein]`). |
| A4 | `sim/defs.ts:13` | `Role = 'royal' \| 'worker' \| 'soldier' \| 'scout' \| 'specialist' \| 'flyer'` is a closed union, and `'royal'` means queen everywhere. | H | Replace with open `capabilities: string[]` (`lead`, `breed`, `gather`, `fight`, `scout`, `build`, `care`, `escort`). Keep `role` as legacy data, mapped to capabilities by a table. |
| A5 | `sim/defs.ts:33-50` | `FactionDef` has `castes`, `eggs_bonus`, `unique_chamber`, and `default_government: 'queens_court'`. | M | Add `species: 'ant'`. Rename `castes` to `units`, with `castes` accepted as an alias. Move `eggs_bonus` into `population.params`. |
| A6 | `sim/defs.ts:75-82`, `sim/map.ts:53` | Exactly two layers (`surface \| underground`), stored as a fixed tuple. | M | Keep 2 layers for now. Species declare which layers they can use (`MovementProfile.layers`). A third (air) layer stays a later decision (D5). |
| A7 | `sim/entities.ts:57` | `makeMember` spawns every unit **underground**. | H | Spawn at `population.spawnPoint()` (ants: Royal Chamber, wolves: the den). |
| A8 | `sim/entities.ts:97-98, 175-196` | `Colony` owns `brood[]`, `larvaeCap`, `queueBrood`, `matureBrood`. | H | Move into the ant `PopulationModel`. Its state lives in `civ.pop` (a persisted blob owned by the model). |
| A9 | `sim/entities.ts:101-106` | Every civ has one `entrance`, one underground `royal` hex, and `chambers` that default to `['royal_chamber']`. | H | Use `civ.settlements: Settlement[]` with `core`, `gates`, `structures`. Keep the `entrance`, `royal` and `chambers` getters on the first settlement for compatibility. |
| A10 | `sim/entities.ts:131-136` | "New members hatch in the Royal Chamber." | H | Same as A7. |
| A11 | `sim/entities.ts:153-155` | `queen()` = the first living member with role `royal`. Used by victory, combat and nest code. | H | `LeadershipModel.leaders()` / `isDefeated()`. |
| A12 | `sim/entities.ts:198-210`, `world.ts:11,75` | The save has ant fields at the top level (`brood_queue`, `larvae_cap`, `royal`, `entrance`, `chambers`). `World.fromJSON` has a `TODO: migrate`. | H | Schema v3 plus a migration chain (see §6). |
| A13 | `sim/simulation.ts:139-150` | DAWN calls `matureBrood`, `layEggs` and `tendGardens` directly. | H | DAWN calls `rules.population.dawn()` and the settlement's `tick()` for each civ. |
| A14 | `sim/simulation.ts:33-39, 56` | The turn report has `laid` and `garden`, and the events are `memberHatched(casteId)`. | L | Use `report.population: Record<string,number>` (whatever the model reports) and the event `memberBorn(unitId)`. Keep the old fields as aliases for 1 release. |
| A15 | `sim/simulation.ts:158-162` | Sugar nodes regrow faster through Aphid Herding (`n.type === 'sugar'`). | M | Move the regen bonus into node or tech data (`node_regen: {sugar: 1}`). |
| A16 | `sim/nest.ts:29-36` | Caps are hard-coded for sugar, protein and material. | M | Each resource def has a `cap_group` (`food`, `material`). Caps come from structure effects keyed by group. |
| A17 | `sim/nest.ts:38-57` | Eggs: the queen lays `eggs_per_turn` and pays `egg_cost`. | H (ant-only, OK) | Moves into `species/ant/population.ts` (`brood` model). No change for ants. |
| A18 | `sim/nest.ts:68-79` | Brood options exclude `role === 'royal'`, and the cost requires larvae. | H | `PopulationModel.recruitOptions()`. |
| A19 | `sim/nest.ts:90-92` | "Home workers" = workers underground. Building and digging require them. | M | `SettlementModel.builders()` (ants: workers underground, wolves: adults at the den). |
| A20 | `sim/nest.ts:103-129, 152-167` | Digging and chamber building only work on underground tunnel tiles. | H (ant-only, OK) | Moves into the ant `SettlementModel` (`nest` kind). Wolves get a different `buildOptions`. |
| A21 | `sim/nest.ts:170-172` | Siege = an enemy unit standing on the `entrance` hex. | M | `SettlementModel.isBesieged()` (nest: gate occupied; den: enemies inside its territory radius). |
| A22 | `sim/nest.ts:175-193`, `systems/events.ts:38` | The `fungus_garden` id is hard-coded. | M | Generic producer structures: chamber effects `{consume:{material:2}, produce:{protein:2,sugar:1}}`. Events target effects (`blight_target`), not ids. |
| A23 | `sim/nest.ts:196-204` | Healing at home = owned tile **underground** or an entrance. | M | `SettlementModel.isHome()`. |
| A24 | `sim/behaviors.ts:26-32`, `sim/jobs.ts:16-23` | Behaviors and default jobs are keyed by ant roles (`royal` → `nurse`). | M | Default job comes from data (`default_job` on the unit), falling back to capabilities. |
| A25 | `sim/movement.ts:40-47` | MP bonuses are role-keyed (`worker`/`scout` → `worker_mp`, `soldier` → `soldier_mp`). | L | Key the bonuses by capability. |
| A26 | `sim/movement.ts:78-89` | Underground is passable only on dug tiles. The `puddle` biome plus `cross_water` is hard-coded. | H | Use `MovementProfile`: `layers`, `underground: 'tunnels_only' \| 'none'`, and per-terrain cost overrides (`puddle: 2` with the swim or raft modifier). |
| A27 | `sim/movement.ts:100-107` | Layers only link through `entrance` tiles. | M | `MovementProfile.layerLinks: 'gates' \| 'none'` (plus `'any'` for future burrowers). |
| A28 | `sim/movement.ts:87, 178-185` | Trails are pheromone trails: surface only, half cost, need the `trails` tech. | M | `TerritoryModel` (ants: `pheromone`, wolves: `scent_mark`). |
| A29 | `sim/combat.ts:53-58` | The front rank is a role table plus the `heavy_wall` tag. The queen is ranked last. | M | Use `frontline: number` on unit data, defaulting from capabilities. |
| A30 | `sim/combat.ts:60-62, 78` | "Near home" = the entrance or royal hex. **Queen's Court** +20% applies when a queen is alive. | H | `SettlementModel.isHome()` and `LeadershipModel.aura()`. |
| A31 | `sim/combat.ts:67-76` | The Ember Swarm per-ally bonus is keyed by the tag `swarm_sting_bonus`. | L | Keep the tag, but register it as a `MilitaryModel` modifier, so pack flanking etc. plug in the same way. |
| A32 | `sim/combat.ts:156` | `TUNNEL_WIDTH` = 8 for every underground fight. | L | Becomes a layer property (`frontage`). Same value. |
| A33 | `sim/combat.ts:171`, `ui/BattleSheet.tsx:39` | `queenKilled` = a casualty had role `royal`. | H | `leaderKilled` from `LeadershipModel.isLeader`. The result keeps a `queenKilled` alias. |
| A34 | `sim/combat.ts:211-217` | Strength skips `royal`. | L | Skip `lead`-only units. |
| A35 | `sim/autopilot.ts:55-59, 151` | Only `role === 'worker'` on the **surface** harvests. | M | Capability `gather`, plus node eligibility (`harvest.min_group`, species allowlist). |
| A36 | `sim/autopilot.ts:64-67, 74` | `colony.factionId === 'leafcutters'` is hard-coded (material appetite). | M | Move to faction data `ai.material_groups`, `ai.material_bias`. |
| A37 | `systems/upkeep.ts:28` | The queen is exempt from starvation until last. | M | `LeadershipModel.starveLast`, a flag on leader units. |
| A38 | `systems/victory.ts:21` | **A civ is eliminated iff it has no queen.** | H | Eliminated when `leadership.isDefeated()`, or when it has no settlements and no units. |
| A39 | `systems/victory.ts:24-30` | Capture = re-own every tile on both layers. | M | `SettlementModel.onCaptured()`. |
| A40 | `systems/events.ts:56, 62, 69, 85-88` | Flood: `raft_chamber` id, royal exempt, a third of the sugar spoils. Flies: workers with the `hitchhiker_minim` tag. | M | Events read effects and tags (`flood_immune`, `exposed_on_surface`, `escort`) and the resource `perishable` flag. Ant tags stay as they are. |
| A41 | `sim/worldFactory.ts:39-63` | Every seat gets a mound entrance, a dug nest, a Royal Chamber and starting chambers. | H | `SettlementModel.found()`. Starting units come from `population.spawnPoint()`. |
| A42 | `sim/worldFactory.ts:11, 74, 135-136` | Node types and regen are fixed (`sugar, protein, material`, "Aphids settled"). | M | `data/nodes.json` (type → resource, regen, flavor). Node mix per biome. |
| A43 | `sim/worldFactory.ts:87` | The mirrored starter nodes only work when `cols.length === 2`. | L | Not species-specific, but it breaks the 3–5 colony games now being built. Generalize with rotational symmetry. |
| A44 | `sim/worldFactory.ts:148-173` | Start placement is a `switch` on ant roles. | M | `population.placeStart()`. |
| A45 | `systems/ai.ts:29-36, 108-118, 128-129` | Tech and chamber priorities are tables keyed by `red_ants`/`leafcutters`. The AI hard-codes `atta_major`, `media_cutter`, `minim`, `sugar`, `protein`. | M | Faction data block `ai: {tech_priority, build_priority, recruit: {gatherer, fighter, heavy, support}}`. The AI asks `population.recruitOptions()`. |
| A46 | `systems/ai.ts:51-53, 200` | The single rival is "the first other colony", and the attack target is `foe.royal`. | M | Pick the target by strength or distance across all rivals. The attack target is the rival capital's `core`. |
| A47 | `research.ts:13-18` | Knowledge = population/6 plus scouts' `knowledge_per_turn`. | — | Already generic. Keep it. |
| A48 | `effects.ts`, `orders.ts`, `tick.ts` | — | — | Already generic. Keep them. |
| A49 | `ui/Hud.tsx:24-25`, `ui/NestSheet.tsx:19,37`, `GameScreen.tsx:156,164,178`, `ui/UnitPanel.tsx:28`, `ui/MainMenu.tsx:54-58`, `ui/EndScreen.tsx:14-20`, `render/overlay.ts:76,223,245`, `ui/labels.ts:7,12` | The HUD resource list is fixed. "Queen lays", "larvae", the "🐜 Nest" button, the `'queen'` id checks, and "queen is dead" texts are hard-coded. | L | Read from the resource registry and `species.terms` (`{leader: 'Queen', settlement: 'Nest', recruit: 'Raise brood', pop_unit: 'larvae'}`). Use `isLeader()` instead of `=== 'queen'`. |
| A50 | `supabase/migrations/0001_init.sql:85, 99-104` | The table is `colony_castes(caste_id)`, and comments assume the ant resources. `resources` is already a jsonb column. | L | Keep the tables. The meaning becomes "unit def id". Optional rename in `0003` (D9). |

**Top findings:** (1) victory = "no queen" (A38); (2) units always spawn underground in the Royal Chamber (A7/A10); (3) the brood/larvae economy is in the core `Colony` and DAWN (A8, A13); (4) the fixed resource list, plus a **real save bug** that drops unknown resource keys (A1/A2); (5) one mound entrance plus a Royal Chamber per civ, baked into the world factory, siege, combat and the save (A9, A21, A30, A41); (6) faction ids hard-coded in the AI and autopilot (A36, A45).

---

## 2. Proposed interfaces

Principle: **data first, then a few small strategy objects looked up by id.** There are no subclasses of `Civilization` or `Member`. Each model is a plain object of pure functions, registered like `registerOrder` already is.

### 2.1 Data: species, units, resources

```ts
// data/species.json  (new)
export interface SpeciesDef {
  id: string;                     // 'ant' | 'wolf' | ...
  name: string;
  scale_tier: number;             // 1 = insects, 3 = mid mammals (see D6)
  population: ModelRef;           // { model: 'brood', params: { egg_cost: {protein:1}, base_cap: 6 } }
  leadership: ModelRef;           // { model: 'single_ruler', params: { on_loss: 'eliminated' } }
  settlement: ModelRef;           // { model: 'nest', params: { core_structure: 'royal_chamber' } }
  territory: ModelRef;            // { model: 'pheromone', params: { decay: 0.8, speed_mult: 0.5 } }
  military: ModelRef;             // { model: 'stack', params: {} }  (modifiers come from unit tags)
  movement: MovementProfile;      // default for units of this species
  diet: { eats: string[] };       // upkeep paid in this order: ants ['sugar','protein']
  resources: string[];            // ledger keys shown in the HUD for this species
  terms: Record<string, string>;  // UI words: leader, settlement, recruit, pop_unit, units...
}
export interface ModelRef { model: string; params?: Record<string, unknown> }

// data/castes.json -> conceptually "units.json" (same file, extra optional fields)
export interface UnitDef {
  id: string; name: string;
  species: string;                // NEW, default 'ant'
  faction: string | null;
  capabilities: Capability[];     // NEW; derived from legacy `role` when absent
  role?: string;                  // legacy, kept for data/back-compat
  hp: number; attack: number; defense: number; damage_type: string;
  upkeep: ResourceMap; cost: ResourceMap; mature_turns: number;
  frontline?: number;             // 0 = front .. 9 = rear (default by capability)
  default_job?: string;
  movement?: Partial<MovementProfile>;  // e.g. scout mp 5; future flyer modes ['fly']
  size?: number;                  // combat scale (D6)
  tags?: string[];
  [extra: string]: unknown;       // model params: eggs_per_turn, gather_per_turn, harvest_range...
}
export type Capability = 'lead' | 'breed' | 'gather' | 'fight' | 'scout' | 'build' | 'care' | 'escort' | string;

// data/resources.json  (new)
export interface ResourceDef {
  id: string; name: string; icon: string;
  kind: 'food' | 'material' | 'population' | 'knowledge' | 'influence';
  cap_group?: string;             // 'food' | 'material' ; caps come from structure effects
  perishable?: boolean;           // floods/rot spoil it (sugar today)
}
```

### 2.2 Generic containers

```ts
export class Civilization {            // today's `Colony` (name: D2)
  id = ''; owner = ''; factionId = '';
  get speciesId(): string;             // faction.species
  ledger: ResourceLedger;              // any registered resource key
  members: Member[];                   // today's ColonyMember, unchanged shape
  settlements: Settlement[];           // NEW; [0] is the capital
  pop: Record<string, unknown>;        // PopulationModel-owned state (ants: {brood: [], cap: 8})
  lead: Record<string, unknown>;       // LeadershipModel-owned state (wolves: {pair: [id,id]})
  research; stats; flags; eliminated;
  // compatibility getters for ant code paths during migration:
  get entrance(): Hex;  get royal(): Hex;  get chambers(): string[];
}

export interface Settlement {
  id: string;
  kind: string;                        // 'nest' | 'den' | 'bivouac' | 'hive' | 'camp' | 'territory'
  capital: boolean;
  core: HexOnLayer;                    // ants: Royal Chamber (underground); wolves: den (surface)
  gates: Hex[];                        // tiles linking layers (ant mound); [] for wolves
  structures: string[];                // ants: chamber ids; wolves: ['den','rendezvous']
  mobile: boolean;                     // army-ant bivouac / wolves relocate dens
  state: Record<string, unknown>;
}

export interface RulesCtx { world: World; civ: Civilization; rules: SpeciesRules }
```

### 2.3 Strategy interfaces

```ts
export interface PopulationModel {
  /** DAWN: grow/birth/mature. Returns what to show in the turn report. */
  dawn(ctx: RulesCtx): { born: string[]; counters: Record<string, number> };
  /** What the player/AI can add now ("raise brood", "accept a disperser"...). */
  recruitOptions(ctx: RulesCtx): { unit: UnitDef; ok: boolean; why: string; turns: number; cost: ResourceMap }[];
  recruit(ctx: RulesCtx, unitId: string): OrderResult;      // order 'recruit' (alias 'queue_brood')
  spawnPoint(ctx: RulesCtx): HexOnLayer;                    // where newborns appear
  placeStart(ctx: RulesCtx): void;                          // opening positions
  hud(ctx: RulesCtx): { label: string; value: number; cap?: number }[];
}

export interface LeadershipModel {
  isLeader(ctx: RulesCtx, m: Member): boolean;
  leaders(ctx: RulesCtx): Member[];
  /** Multiplier for units near leaders/home (Queen's Court +20%). */
  aura(ctx: RulesCtx, at: HexOnLayer): number;
  /** Called when a leader dies; may promote a successor. */
  onLeaderLost(ctx: RulesCtx, lost: Member): 'eliminated' | 'succession' | 'none';
  /** Elimination test used by victory. */
  isDefeated(ctx: RulesCtx): boolean;
  starvesLast(m: Member): boolean;
}

export interface SettlementModel {
  layers: Layer[];                                          // layers its tiles use
  found(world: World, civ: Civilization, at: Hex, opts: { capital: boolean; facing: number }): Settlement;
  isHome(ctx: RulesCtx, at: HexOnLayer): boolean;           // heal, aura, AI threat radius
  builders(ctx: RulesCtx, s: Settlement): Member[];
  buildOptions(ctx: RulesCtx, s: Settlement): { id: string; ok: boolean; why: string; cost: ResourceMap }[];
  build(ctx: RulesCtx, s: Settlement, id: string, at: HexOnLayer): OrderResult;
  expand?(ctx: RulesCtx, s: Settlement, at: HexOnLayer): OrderResult;   // ants: dig
  relocate?(ctx: RulesCtx, s: Settlement, to: Hex): OrderResult;         // dens, bivouacs
  tick(ctx: RulesCtx, s: Settlement): Record<string, number>;           // producers (fungus garden)
  isBesieged(ctx: RulesCtx, s: Settlement): boolean;
  onCaptured(world: World, s: Settlement, by: Civilization): void;
}

export interface MovementProfile {           // DATA, not code
  mp: number;
  modes: ('walk' | 'dig' | 'climb' | 'swim' | 'fly' | 'migrate')[];
  layers: Layer[];                           // ants [SURFACE, UNDERGROUND]; wolves [SURFACE]
  underground: 'tunnels_only' | 'none';      // future 'burrow'
  layerLinks: 'gates' | 'none';
  terrain: Record<string, number>;           // biome id/tag -> cost override (99 = impassable)
}
// movement.ts keeps ONE Dijkstra; terrainCost() reads the profile + TerritoryModel.moveCostMult.

export interface TerritoryModel {
  onMove(ctx: RulesCtx, path: HexOnLayer[], movers: Member[]): void; // ants: lay trail
  onOrder?(ctx: RulesCtx, kind: 'mark' | 'patrol', at: HexOnLayer): OrderResult;
  dawn(world: World, civ: Civilization): void;                        // decay/refresh
  moveCostMult(ctx: RulesCtx, tile: HexTile): number;                 // ants 0.5 on own trail
  claim(world: World, civId: string, tile: HexTile): number;          // border strength -> contact, borders
}
// tile.scent: Record<civId, number> already exists and is reused by every territory model.

export interface MilitaryModel {
  frontRank(m: Member): number;
  attackBonus(ctx: RulesCtx, m: Member, from: HexOnLayer, target: HexOnLayer): number;  // flat
  armorBonus(ctx: RulesCtx, m: Member, at: HexOnLayer, defending: boolean): number;
  maxStack?: number;
}
// Modifiers register by tag: registerCombatMod('swarm_sting_bonus', fn), ('heavy_wall', fn), ('pack_flank', fn)

export interface SpeciesRules {
  def: SpeciesDef;
  population: PopulationModel; leadership: LeadershipModel; settlement: SettlementModel;
  territory: TerritoryModel; military: MilitaryModel;
}
export function registerModel<K extends keyof Omit<SpeciesRules, 'def'>>(kind: K, id: string,
  make: (params: Record<string, unknown>) => SpeciesRules[K]): void;
export function rulesFor(civ: Civilization): SpeciesRules;   // cached per species id
```

### 2.4 Minimal diplomacy framework (new, species-agnostic)

```ts
export type Stance = 'war' | 'neutral' | 'truce' | 'allied';
export interface Relation { stance: Stance; contact: boolean; since: number; grievance: number; offer?: Stance }
// world.relations["col1|col2"] (sorted pair key) -> Relation
registerOrder('propose', ...)   // payload {to, stance}
registerOrder('accept', ...)    // payload {from}
registerOrder('declare_war', ...)
```

- **Contact** happens when any `TerritoryModel.claim()` of two civs touches on a tile, or their units become adjacent. That covers ant scent contact (GDD 10.1) and wolf scent marks alike.
- **Combat gate:** `attackTargets()` excludes civs whose stance is `truce` or `allied`. Default stance = `war`, which matches today's behavior (D8).
- **Grievance** goes up on attacks, captures and trespass (entering claimed tiles). The AI reads it. Leader agendas come later as faction data.
- `Colony.diplomacy` already exists and is unused. It is replaced by `world.relations` in v3.

### 2.5 How the core runs generically

```text
DAWN     for civ: upkeep(diet order, leadership.starvesLast)
                  rules.population.dawn()          // ants: hatch brood + lay eggs ; wolves: litter/pup growth
                  heal(settlement.isHome)          // generic
                  for s in settlements: rules.settlement.tick(s)   // ants: fungus gardens
         for civ: rules.territory.dawn()           // trail decay / mark refresh
         world events (effects/tags), node regen/spawn (nodes.json)
COLONY   pending orders (all via registerOrder) -> AI.plan(civ) -> research
FORAGE   autopilot by job; harvest by capability 'gather' + node eligibility
CONFLICT settlement.isBesieged() per settlement; victory check
DUSK     report (population.hud counters), prune, reset MP
```

- **Resource ledger:** stays one class. Keys come from `resources.json`, and upkeep and costs are just `ResourceMap`s. A species only "has" the resources it lists, so ants keep `larvae` and wolves never see it.
- **Combat:** keep the current deterministic soak model unchanged. Inputs come from unit data plus `MilitaryModel` and `LeadershipModel.aura`. Layer frontage comes from the layer def. Who can attack whom depends on `MovementProfile` (an attacker must be able to enter the target's layer, or stand on a gate above it).
- **AI:** the generic planner (research → build → recruit → army) reads `faction.ai` priorities. Recruits come from `population.recruitOptions()` and builds from `settlement.buildOptions()`. Attack targets are rival capitals' `core`, with the rival chosen by strength and distance among all non-allied civs. Species hooks are optional (`ai.recruitPick`).
- **Victory:** `registerVictory(id, check)`. **Domination** = every rival is `eliminated`. A civ is eliminated when `leadership.isDefeated()`, when its capital settlement is captured (`onCaptured`), or when it has no units. **Score** = population + structures×5 + techs×4 + kills, all generic. Later victories (Supercolony = territory claim share; Research) plug in the same way.

---

## 3. Ants as the reference implementation (no gameplay change)

| Interface | Ant model (`species/ant/…`) | Today's code it wraps |
|---|---|---|
| Population | `brood`: queen lays `eggs_per_turn + faction eggs_bonus + bonus('eggs')` into the `larvae` resource (cap = base 6 + effects). Recruit = pay `cost` (incl. larvae) and wait `mature_turns − brood_speed`. Spawn = Royal Chamber. | `nest.ts:38-87`, `entities.ts:175-196`, `worldFactory.ts:148-173` |
| Leadership | `single_ruler` (Queen's Court): leader = unit with `lead`. Aura +20% within 2 of home. `onLeaderLost → eliminated`. Starves last. | `entities.ts:153`, `combat.ts:78`, `victory.ts:21`, `upkeep.ts:28` |
| Settlement | `nest`: layers [surface, underground]. `found` = `setEntrance` + `digNest`. `expand` = dig. `build` = chambers on own tunnels. `tick` = producer chambers (fungus garden). Siege = enemy on a gate. | `map.ts:91-131`, `nest.ts:89-193`, `worldFactory.ts:39-57` |
| Territory | `pheromone`: trails laid on surface moves (needs `trails`), ×0.5 move cost, decay 0.8, rain ×0.3. | `movement.ts:87,178-185`, `systems/scent.ts` |
| Military | `stack` with tag modifiers: `swarm_sting_bonus` (Ember Swarm), `heavy_wall` (Atta major). Guard +1. Guard Post. Tunnel frontage 8. | `combat.ts:53-96,156` |
| Movement | `{mp: unit speed, modes: ['walk','dig'], layers: [S,U], underground: 'tunnels_only', layerLinks: 'gates', terrain: {puddle: 99}}`. `cross_water` (Living Structures) adds `{puddle: 2}`. | `movement.ts:40-107` |
| Resources/diet | `sugar, protein, material, larvae, knowledge`. Diet `[sugar, protein]`. Sugar is `perishable` (floods). | `ledger.ts`, `upkeep.ts`, `events.ts:69` |

**Red Ants** = `ant` species plus faction data: `eggs_bonus → population.params.eggs_bonus: 1`, unique `ember_swarm`, `raft_chamber` (`flood_immune`). **Leafcutters** = `ant` plus `fungus_garden` producer, `media_cutter` (`harvest_range: 1`, `hitchhiker_minim`), `atta_major` (`min_population: 12`, `heavy_wall`), and the AI material bias moved to `faction.ai`. **Proof:** the golden snapshot (§6, T1) must produce the identical world-JSON hash after every step.

---

## 4. Design-only test: a Grey Wolf civilization (NOT to be implemented)

Biology basis: a wolf pack is a family. A breeding pair (the "alphas") leads it, and their offspring of 1–3 years make up the rest. There is one litter a year (spring, about 4–6 pups) in a den. Pups stay at rendezvous sites in summer. Packs defend territories of roughly 100–1000 km² with scent marking and howling, and hunt large ungulates cooperatively. Dispersing young adults leave to found new packs.

```jsonc
// species.json (design sketch)
{ "id": "wolf", "name": "Grey Wolves", "scale_tier": 3,
  "population": { "model": "seasonal_litter", "params": {
      "season_len": 12, "litter_turn": 3, "litter": [3, 6], "pup_unit": "pup",
      "grows_into": "hunter", "grow_turns": 6, "pup_upkeep": { "meat": 0.5 },
      "carrying_capacity": "territory_tiles / 4" } },
  "leadership": { "model": "breeding_pair", "params": { "on_loss": "succession", "morale_turns": 3 } },
  "settlement": { "model": "den", "params": { "layers": ["surface"], "territory_radius": 3, "relocate_every": 12 } },
  "territory":  { "model": "scent_mark", "params": { "decay": 0.95, "mark_strength": 4, "patrol_job": true } },
  "military":   { "model": "pack", "params": {} },
  "movement": { "mp": 5, "modes": ["walk", "swim", "migrate"], "layers": ["surface"],
                "underground": "none", "layerLinks": "none", "terrain": { "puddle": 3, "rock_flat": 1 } },
  "diet": { "eats": ["meat", "protein"] },
  "resources": ["meat", "knowledge"],
  "terms": { "leader": "Alpha pair", "settlement": "Den", "recruit": "Welcome a disperser", "pop_unit": "pups" } }
```

| System | Wolf model | Fits without core changes? |
|---|---|---|
| Population | `seasonal_litter`: `dawn()` checks `world.turn % season_len == litter_turn`. If both breeders are alive and meat ≥ X, it spawns 3–6 `pup` members at the den (size scales with meat and carrying capacity). Pups have no `fight`/`gather` capability and turn into `hunter` after 6 turns. `recruitOptions()` = "Welcome a disperser" (meat cost, only when below capacity). There are **no larvae and no recruitment queue.** | Yes. Uses `civ.pop` for the season and pup ages. |
| Leadership | `breeding_pair`: two `lead`+`breed` members. If one dies → `succession` (the strongest adult gets `lead`/`breed`, and −10% attack for 3 turns). Defeated only when no adults remain. Aura +15% for groups containing an alpha. | Yes. Uses `civ.lead`. |
| Settlement | `den` on the **surface**, `gates: []`, structures `den` (spawn, heal) and `rendezvous` (heal, pup safety) and `cache` (meat cap +). `relocate()` once per season. `isHome` = within the territory radius of the den. `isBesieged` = enemy units inside radius 1 of the den. No digging, no underground. | Yes. |
| Territory | `scent_mark`: the `patrol` job lays marks on the territory edge, which decay slowly (0.95). Own marks give +1 armor. Foreign units on marked tiles add grievance (diplomacy). `claim()` drives contact and borders. | Yes. Reuses `tile.scent`. |
| Military | `pack`: modifier `pack_flank` = +1 attack per *other* own group adjacent to the target (like Ember Swarm, but it also gives +1 armor), plus `chase` (attacking costs 2 MP instead of all of them). `frontline`: hunters 1, yearlings 2, pups 9. | Yes. Registers combat modifiers. |
| Movement | Surface only, fast (mp 5), swims puddles at cost 3. Cannot enter tunnels. | Yes. Profile data. |
| Resources | `meat` (new key, food, perishable), `knowledge`. Prey nodes (`deer_herd`: meat 60, `harvest.min_group: 3`, only `fight`+`gather` units). Carrion (`protein`) is edible by both species. | Yes. Data plus a registry entry. |
| Units | `alpha` (lead, breed, fight, gather), `hunter` (fight, gather), `yearling` (gather, scout), `pup` (none). These are unit defs, not castes. | Yes. |
| Victory | Domination over wolves = eliminate every adult or capture the den (`onCaptured` scatters the pack). Wolves use the same Domination and Score rules. | Yes. |
| AI | Faction `ai` block: build `[rendezvous, cache]`, recruit by capacity, tech list. Generic planner. | Yes. |

**Result:** a wolf civ needs **no queen, larvae, castes, or underground nest**, and no edits to the turn loop, ledger, combat resolver, diplomacy or victory code. It only needs new data, 5 small model objects (`seasonal_litter`, `breeding_pair`, `den`, `scent_mark`, `pack`) and art.

**Gaps found (small additive fixes, none of them rewrites):**
1. **Scale.** A wolf on a hex next to a 5 mm ant is absurd. Add `scale_tier` to species, and by default only mix the same tier in a match (D6). The GDD's Phase 5 already expects a zoomed-out ruleset.
2. **Mobile prey.** Deer herds should wander. Needs a `nodes.json` `moves: true` flag and a tiny DAWN node-movement hook (deterministic RNG).
3. **Seasons.** There's no world calendar. Add `world.season` derived from `turn` (generic, also useful for nuptial flights and bird migration).
4. **Surface-only vs. tunnel nests.** Wolves can't reach an ant Royal Chamber. Needs a generic `assault` rule: a unit with the `dig` or `excavate` mode, or a siege-only capture (hold the gate N turns). This only matters if tiers mix.
5. **Group harvest.** `harvest.min_group` (big prey needs a pack) is new in the harvest step. It's a few lines.
6. **Multi-leader succession** needs `lead` to be a per-member flag (`m.data.lead`), not just a unit-def capability. This is covered by `LeadershipModel.isLeader(ctx, m)` taking the member.

---

## 5. Coexistence in one world

- **Map layers:** the map keeps 2 layers. Each settlement model declares the layers it uses (nest: both, den: surface, future hive: surface + an `elevated` tag). Tiles get `owner` + `settlement` ids, so nests, dens and camps coexist. Underground stays ant/termite territory, and other species just never path there (`MovementProfile.layers`).
- **Population systems** run per civ via `rulesFor(civ)` in the same DAWN loop. A brood civ and a litter civ never share state, because model state lives in `civ.pop`/`civ.lead`.
- **Combat between species** uses the one resolver. Cross-species reach = movement profile plus layer rules (an attacker must be able to enter the target layer). Ants on a gate can strike the hex below or above; wolves can't. Scale tiers keep matchups sane (D6).
- **Territory and diplomacy:** every territory model writes to `tile.scent[civId]`, so contact, borders and grievances work across ants (trails) and wolves (marks) without either knowing about the other.
- **AI:** the generic planner works for any species. Threats = enemy units inside `settlement.isHome()` radius of any own settlement. Targets = rival capitals' `core`.
- **Proof in tests:** fixture world with `ant` plus the fake `testpack` species (T6) runs 60 turns AI-vs-AI.

---

## 6. Migration plan

Prerequisite: the M1 gameplay work (orders, chambers, combat, techs, AI, more rivals), which is in flight on `agent/expo-port`, **merges first**. Each step below is a small PR that must keep all tests and the golden hash green (D3).

| Step | Change | Breaking? |
|---|---|---|
| 0 | **Freeze behavior.** Add golden snapshot tests T1 (world JSON hash after N AI-vs-AI turns for 3 seeds, 2- and 4-colony) and T2–T4. | No |
| 1 | `resources.json` registry. The ledger keeps unknown keys (**fixes A2**). Caps by `cap_group`. The HUD reads the registry plus `species.resources`. | No (hash-identical) |
| 2 | `species.json` with `ant`. Factions get `species: 'ant'`, units get `species` and derived `capabilities`. Move AI priorities and the Leafcutter material bias into `faction.ai` (A36, A45). | No |
| 3 | Introduce `rulesFor()` + the 5 model interfaces. Wrap the existing functions as the ant models (`species/ant/*`). `Simulation`, `worldFactory` and the AI call through the interfaces. | No |
| 4 | Replace `role === 'royal'`, `'queen'`, `LARVAE`, `fungus_garden`, `raft_chamber` and `royal_chamber` references outside `species/ant/` with capability, leadership and effect queries (A11, A29-A40, A49). Add the architecture guard test T5. | No |
| 5 | **Save schema v3:** `civ.settlements[]`, `civ.pop`, `civ.lead`, `world.relations`. Migrator v2→v3. Compatibility getters keep `entrance`, `royal` and `chambers` readable. | **Yes (save format), migrated** |
| 6 | Minimal diplomacy (`world.relations`, contact, `propose`/`accept`/`declare_war`). Default `war` (same play as today). | No (new field) |
| 7 | Extension-point tests with the fake species fixture (T6–T9). | No |
| 8 | Optional rename `Colony` → `Civilization`, `CasteDef` → `UnitDef`, `colony_castes` → `civ_units` (D2, D9). | Code-only / DB migration 0003 |

**Save compatibility strategy**
- `World.toJSON()` writes `schema_version: 3`. `World.fromJSON()` runs `MIGRATIONS[v]` in order (`2→3`), each a pure JSON → JSON function, before parsing.
- v2→v3: `settlements = [{id: col.id+'-s1', kind: 'nest', capital: true, core: {...royal, layer: 1}, gates: [entrance], structures: chambers, mobile: false, state: {}}]`, `pop = {brood: brood_queue, cap: larvae_cap}`, `lead = {}`, `species` inferred from `faction_id`, `relations` = all pairs `war`.
- Cloud saves (`save_snapshots.state` jsonb) migrate on read in the same code path, and are re-saved as v3 on the next write. Lockstep `turn_actions` payloads stay valid: `queue_brood` remains an alias of `recruit`.
- A committed v2 fixture (`__tests__/fixtures/save_v2.json`) must load and continue deterministically.

**Regression tests to add**

| Id | Test |
|---|---|
| T1 | Golden snapshot: `newMatch(seed)` AI-vs-AI, 40 turns, seeds {1337, 7, 42}, 2 and 4 colonies → SHA of `worldToJSONString` equals the recorded hash. |
| T2 | Ant behavior: queen lays eggs up to the cap; brood hatches in the Royal Chamber; Ember Swarm +1/adjacent ally (max 3); Atta major in the front rank with +2 armor defending; tunnel frontage 8; trails halve cost; underground only on dug tiles; flood spares Raft Chamber colonies; flies spare escorted carriers; blight pauses gardens; queen death → eliminated → Domination. |
| T3 | Save v2 fixture → v3 loads, round-trips byte-stable, and continues deterministically. |
| T4 | Ledger keeps unknown resource keys through save/load (regression for A2). |
| T5 | Architecture guard: files outside `sim/species/ant/` and `data/` must not contain `queen`, `larva`, `brood`, `royal_chamber`, `fungus`, `red_ants`, `leafcutters`, `minim`, `atta_` (allow-list for compatibility aliases). |
| T6 | Fake species `testpack` (test-only data: `fixed_growth` population, `council` leadership with no elimination on leader loss, `camp` settlement on surface only, diet `[meat]`, `scent_mark` territory): a world with 1 ant + 1 testpack civ runs 60 turns without errors; the testpack ledger never has `larvae`; its units never enter the underground layer. |
| T7 | Cross-species combat: ant group vs testpack group resolves deterministically; the preview equals the result. |
| T8 | Victory via a non-queen rule: testpack eliminated when it has no units; ants win Domination; ant defeat still = queen death. |
| T9 | Diplomacy: `truce` removes attack targets; contact fires when trails and marks touch; `declare_war` restores targets. |

---

## 7. Decisions needing Thomas's approval

1. **Approach:** data + 6 small strategy interfaces with ants as the reference implementation, and no class hierarchy or big rewrite. Approve?
2. **Naming:** rename `Colony` → `Civilization` and `CasteDef` → `UnitDef` in code (player-facing text for ants still says "colony" and "caste")? Recommendation: yes, as the last step.
3. **Timing:** do the refactor *after* the current M1 gameplay PR merges, with each step hash-identical, rather than pausing gameplay work now. Recommendation: after.
4. **Save break:** schema v3 with an automatic v2→v3 migrator. Saves older than v2 (Godot-era) aren't supported. OK?
5. **Flight:** model flying as a movement mode on the surface (ignores terrain costs) for now, and add a real air layer only with the Bees DLC? Recommendation: mode now.
6. **Scale:** species carry a `scale_tier`, and matches only mix the same tier by default (ants with insects, wolves with mammals). Or do you want cross-scale matches (needs gap fix #4)?
7. **Leader loss per species:** ants keep Queen's Court (queen dies = colony falls), and wolves use succession. OK as the pattern (leadership is data per species and government)?
8. **Diplomacy default:** everyone starts at `war` (today's play) or `neutral` until scent contact (GDD 10.1)? Recommendation: `war` for M1, `neutral` once diplomacy UI exists.
9. **Supabase:** keep `colony_castes` as is (meaning "unit def id"), or rename it to `civ_units` in migration `0003`? Recommendation: keep it until multiplayer ships.
10. **Resources:** wolves get their own `meat` key, while carrion `protein` is shared and edible by both. Or should all carnivore food collapse into `protein`?
