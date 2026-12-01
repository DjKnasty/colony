# Colony design cards — December 1, 2026 (for review)

**For:** Thomas and sewperent
**Source:** Design cards posted in chat during the December 1, 2026 voice calls (roughly 2:30–3:26 PM ET, America/New_York), compiled into one document with later decisions applied.
**Branch:** `design/dec1-cards` (docs only; off `agent/expo-port`)

---

## This is design only

**Nothing in this document is implemented.** These are proposals from the December 1 calls, collected so they can be reviewed before any code work.

Where a later call changed an earlier card, **the later decision wins**. This file is already reconciled to the final overrides, including the last one: **no defensive structures at all**. Earlier wordings (Guard Post armor, Guard Gallery positions, Acid Gallery chambers, Collapse Sections as pre-built traps, Flood Gates, and so on) are recorded only where it helps to show what was rejected.

### Where today's code differs

The playable Expo slice on `agent/expo-port` does **not** match this design. In particular:

| Topic | In today's code | In this design |
|---|---|---|
| Victory | **Domination only**: last colony standing (queen death eliminates a colony; killer captures the nest). Safety net: highest **score** at turn 80. | **Three** victory paths: **Domination** (capture every rival capital queen; capital / satellite model), **Pheromone** (hold **50%+** / more than 50% influence centered on the Great Tree for a **10-turn fuse**), and **Knowledge / Evolution** (finish the evolution tree, then survive a **10-turn fuse**). Turn 80 remains a hard cap; whether highest score still wins then is OPEN. |
| Fog of war | None. Either player can flip to the underground layer and see every nest and tunnel. A render comment marks fog as a future extension. | Fog of war. Rival tunnels are hidden from the surface by default. |
| Egg rate | **Flat**: the queen lays about 1 egg a turn (faction bonuses and a Nursery `eggs` bonus can add more) up to a larvae cap of 6, +4 if a Nursery is built. Eggs stop if the queen dies. | **Food-driven growth**: more of your species' main food supports a higher egg rate, rather than a flat drip. |
| Guard Post | Exists in `app/src/data/chambers.json`: 6 material, max 2, `tile_defense: 3`, `entrance_defense: 1`. | **Removed entirely.** No chamber grants a passive stat buff. |
| Pantry Satellite | Just a Sugar Ant chamber: +20 food cap and +1 sugar a turn. | The GDD/faction design is a hidden satellite stash and Crumb Scout launch point, not a generic storeroom. |
| Nest founding | Nuptial Flight is a tech in `techs.json`. Founding rules in the slice are still thin. | Only a **Young Queen** founds a new nest, via **Nuptial Flight**. Diggers cannot found nests. Sugar Ants found by **budding minor queens**. |
| Resources | Ledger is sugar, protein, material, larvae, knowledge. Nodes regen in place. Workers harvest immediately on the tile (`gather_per_turn`). Worker speed is 3; trails cost half MP. | Design adds **secretions** (converted, not gathered) and **Genome points** (Knowledge / Evolution only). Honeydew is the display name for sugar unless a split is approved. Prey, aphids, and nectar use new hold/respawn rules. Gathering is a load-and-return trip. Worker speed is 2 (3 on own trail). See §5.9. |
| Training / larvae | Silent Dawn egg tick; larvae are only a ledger number; new ants appear in the Royal Chamber after `mature_turns`. One static decorative brood-pile prop. No War Chamber. No Labor system. | The queen lays **visible larvae underground** in the Royal Chamber, or the Nursery once built. You tap a larva to start a **Labor project** (the larva becomes a cocoon with a progress ring); when Labor fills, the unit pops out instantly in that chamber. There is no top-bar larvae counter and no decorative brood pile. |
| Defense | Soldiers plus the Guard Post armor bonus. Chambers.json also has Venom Gallery (trains/refills Bullet Strikers) and Raft Chamber (flood immunity). | Defense is units and unit abilities only. No defensive buildings. |

---

## Core design principle: side rewards on every track

Every victory track — and the Great Tree hub — gives **small ongoing bonuses along the way**. Investment is never wasted if you later abandon that victory: **earned bonuses are kept**. Early steps are cheap and strong; later steps are expensive and victory-focused. Side rewards **never add progress to another track's victory** (a Tree-hub bonus must not complete the Pheromone fuse or the Knowledge fuse, and so on).

This is meant so a player can dip into a path for useful perks without being locked into finishing it, while the expensive end of each track still exists to actually win.

### Status by track

| Track | Status | Side rewards |
|---|---|---|
| **Pheromone** | Already specified as a **win path** (hold **50%+** / more than 50% influence, then a 10-turn fuse). | Trail vision under fog; a movement bonus on your trails; faster Scent Bearers (formerly faster Emissaries); Tree-root spread (scent can travel along Great Tree roots). These help influence; they do not by themselves start the fuse. |
| **Great Tree hub** (not a win path) | Mostly specified | Milestone rewards for developing the Tree (the old 10% / 25% / 40% *contents* are still TBD, and they are **hub bonuses**, not percent of an economic victory); Tree quest perks; **+1 favor per trade route**. Never completes a win. |
| **Military / Caste Evolution** | Not a win path. Partly TBD. | **Proposed:** Tier 2 unlocks **Forager Escort** (safer caravans). Tier 3 grants **+1 protein from hunts**. Confirm or replace at review. |
| **Knowledge / Evolution** (formerly Speciation) | Win path: finish the evolution tree, then survive a 10-turn fuse (timer). Side rewards TBD. | **Proposed, worker-only lab steps** — these never buff combat units: (1) **Efficient Foragers:** +1 per gathering trip. (2) **Skilled Diggers:** nest projects and tunnels cost less Labor (exact value OPEN; older wording was "1 turn faster," minimum 1). (3) **Lean Metabolism:** worker upkeep 0.25 → 0.15 honeydew. (4) **Hardy Brood:** brood meter +15%. |

Caste Evolution's proposed escorts and hunt bonus are military-track perks; they do not grant Genome points or Knowledge / Evolution progress. Knowledge-track lab steps help workers, digging, upkeep, and brood only. That matches the clarified separation rule in section 3: **the Knowledge / Evolution track never buffs combat units.**

**Naming note:** on the call Thomas said **"Specialization track."** He later confirmed that was a mispronunciation of **Speciation** — the same Knowledge / Evolution victory track, not a fifth path.

## Match pacing

One match is **one continuous age**. There are **no era transitions**: no age change, reset, or new rules mid-game. The model is a **single era of Civilization 6 at standard speed**.

| Marker | Rule |
|---|---|
| Length | **50–80 turns** total. |
| **Turn 50** | Earliest expected victories. All **three** victory paths are tuned so they can complete from here. The Great Tree is a major influence and economy prize by around turn 50 (it is **not** a fruit-and-win). |
| **Turn 80** | Hard cap (`TURN_LIMIT = 80` in `app/src/sim/systems/victory.ts`). **OPEN:** if more than one colony is still alive, is the highest score still the winner? |

**Rhythm table** (targets for how a match should *feel*, not formal phases and not a mid-game rules change):

| Turns | What should be happening |
|---|---|
| 1–15 | Scout; build the Nursery and Food Chamber; raise the first workers. |
| 15–35 | First Young Queen / second nest; War Chamber or Living Lab; first trade. |
| 35–50 | Tier 2 castes; influence / scent push; contest the Great Tree as a hub; first wars. |
| 50–80 | Victory pushes. Pheromone or Knowledge 10-turn fuses (timers) can start from turn 50. |

**Tech groups** such as Founding and Expansion are **research groupings**, not eras. Unlocking a group does not change the age or rewrite the rules.

**Balance target:** most matches should end between turns 50 and 80. Current 5-colony sims have a **median of turn 57**.

## 1. Current win rules (what the game does today)

A match is 3 to 5 colonies (player picks; default 4).

- **Domination:** a colony is eliminated when its queen dies (killed in her Royal Chamber, or starved). The killer captures the nest (tunnels take the victor's scent; about 75% of stores are plundered). Capture every rival Royal Chamber — last colony standing — to win. If your own queen dies, you lose at once.
- **Score safety net (in code today):** if more than one colony is still alive at **turn 80**, the highest score wins. Score is based on living ants, chambers, known techs, and kills. Whether that fallback stays in the design is **OPEN** (see §2.4). Turn 50 is the earliest expected victory; turn 80 is the hard cap (`TURN_LIMIT` in code).

There is no Pheromone or Knowledge / Evolution victory in the current build. Code Domination is last colony standing after queen deaths; it does not yet use a capital / satellite model.

---

## 2. Three victory paths

The design has exactly **three** win paths. Killing a single queen **never** wins the match by itself. A match has **3–5 colonies** (player picks; default **4**).

**Removed as win paths:** the old stand-alone **culture / Supercolony** victory and the old **Great Tree economic** victory. Culture tools (Scent Gallery, Scent Masking, Scent Bearers) fold into **Pheromone**. The Great Tree stays on the map as the **central economic node** and a **side-reward hub** that feeds Pheromone influence (and can feed the lab); controlling it is not a win. There is **no** "majority hold of Royal Chambers" rule.

**Counterplay:** everyone can **see when a player is close to a win**, so opponents can pivot: attack a capital, contest influence around the Great Tree, or hit the lab.

### 2.1 Domination — capital and satellites

- Your **main queen's nest is the capital**: your strongest base.
- Other nests you found are **satellites**.
- You win Domination only by capturing **all remaining enemy queens** (every rival colony's capital queen), not just one.
- When a queen is captured, **that colony is eliminated** and the attacker **takes its capital**. The killer plunders about **75%** of its stores (this matches `SPOILS_SHARE = 0.75` in `app/src/sim/systems/victory.ts`). If **your own** capital queen dies, you are out.
- Caste Evolution (the War Chamber tree) makes better fighters; it is **not** a victory condition.

**OPEN:** what happens to that colony's **satellite nests** when its capital falls?

**Species tension (OPEN):** Sugar Ants were described as having many minor queens and no single-knockout capital. Confirm whether the capital / satellite model overrides that, or whether Sugar Ant satellites with minor queens work differently. Giant Amazonian Ants have an **idea, not a decision**: if the queen dies, a new breeder might take over after 3 turns with no production in between, once per match.

### 2.2 Pheromone

Win by holding **50%+** of the map's influence (meaning **more than 50%** — exactly 50% does not count), centered on the **central Great Tree** economic node.

- Reaching that threshold starts a **10-turn fuse** (timer).
- If nobody **disrupts the hold** for those 10 turns, you win.

Influence works like **religion in Civilization 6**: your scent is a pressure on tiles and nests; a dedicated apostle-style unit spreads it; rivals contest, kill the unit, mask, or purge.

#### How influence is counted (PLACEHOLDER weights)

- Every **surface hex** has an influence score per colony (scent points on that tile). The colony with the **highest** score **controls** the hex. Ties (PLACEHOLDER, default: uncontrolled this turn).
- Your **map influence share** is (weighted hexes you control) / (weighted hexes on the map). That share is what must exceed 50%.
- The **Great Tree hex** is heavily weighted (PLACEHOLDER, proposed **8x** a normal hex). Hexes in the Tree's pressure radius get a smaller bonus (PLACEHOLDER, proposed **2x**).
- A **converted nest** (you have majority influence on that nest's center hex and nest tiles — exact nest set is a PLACEHOLDER) adds a nest weight to your share (PLACEHOLDER, proposed **10** ordinary hexes). Conversion does **not** capture the queen, steal Labor, or eliminate the colony — that remains Domination. You are converting **identity**, not ownership.

#### Passive spread from nests and the Tree (PLACEHOLDER)

Each nest you own (capital and satellites) passively adds influence each turn in a pressure radius **R_nest** (PLACEHOLDER, proposed **3** hexes), falling off with distance. The Great Tree emits a larger radius **R_tree** (PLACEHOLDER, proposed **5**) for the colony that currently has majority influence on the **Tree hex**. Your trails may carry a weaker drip; the existing Tree-root side reward lets scent travel along Great Tree roots.

**Upgrade pheromone output** (the already-named contest tool) is a Scent Gallery project that increases this passive pressure (PLACEHOLDER cost in secretions).

#### Scent Bearer (PROPOSED name)

A dedicated unit, trained only in the **Scent Gallery**. This **absorbs** the older Emissary name; the Pheromone side reward that used to say "faster Emissaries" applies to Scent Bearers. It is **not** a combat-line unit (not Swarm / Heavy / Striker / Ranged). It is fragile: low combat stats, cannot capture nests, and ordinary fighters can kill it.

| Item | Placeholder / proposed default |
|---|---|
| Cost | **1 larva + secretions** (proposed **3** secretions) + Labor TBD (proposed **8**) |
| Charges / uses | Proposed **3** "lay scent" charges, then the unit is **spent** (OPEN: or it must return to a Gallery to refill) |
| Lay scent (tile) | Spend 1 charge, adjacent or on the hex: a burst of your influence on that hex and its neighbors (PLACEHOLDER radius 1). |
| Lay scent (nest) | Spend 1 charge on a nest: a larger burst on that nest's tiles. If you then have majority there, the nest is **converted** and counts toward your share as above. |

The Bearer travels the map (surface, trails, layer switch at entrances).

#### Counterplay

- **Rival Scent Bearers** can lay competing scent on the same tiles and nests. **PROPOSED:** two Bearers in adjacent hexes may **contest** (a non-military pressure fight, Civ theological-combat analogue). Whether that exists, or they only overlay tiles, is **OPEN**; default: overlay only until designed.
- **Killing Bearers** (and Wardens) with military units is always allowed. They are easy prey if caught without an escort.
- **Scent Masking** (already in the design): masked tunnels and nests read only as faint to rivals, never clear. It also **reduces incoming conversion pressure** (PLACEHOLDER, proposed **half**). Sugar Ants get Scent Masking **for free**.
- **Scent Warden** (PROPOSED name; the inquisitor-like purge). Trained at the Scent Gallery. Cost PLACEHOLDER: 1 larva + fewer secretions than a Bearer (proposed **2**), proposed **3** purge charges. Can be used only on **your** nests and tiles you control, to **remove foreign influence**. This is how you scrub a converted or contested home nest.

#### Disrupting the 10-turn fuse (default, closes the old open)

- The fuse starts when your share is **more than 50%**.
- If your share falls to **50% or below**, the fuse **pauses** (it does not reset) and **resumes** when you are back above 50%.
- If a rival takes **majority influence on the Great Tree hex**, the fuse also **pauses** until you have Tree majority again (the win is centered on the Tree). Whether Tree majority is also required to **start** the fuse is **OPEN**; default: **not** required to start, but losing it pauses.

#### Sugar Ants

- **Scent Masking** is free, and incoming Bearer pressure on their nests is reduced as above.
- **Quiet Takeover** (the old Hidden Supercolony tool) is how their Bearers convert: a nest they convert **keeps the original owner's look** until a Pheromone victory is declared. It still counts toward the same 50%+ share. An older idea that Quiet Takeover nests **count double** is **PROPOSED and not the default** (likely too strong now that the win is map influence, not a nest count).

**Scent Gallery** remains the pheromone building. It spends **secretions** (the same scarce resource as caste upgrades and some abilities), so a heavy Pheromone push trades off military evolution and some defense tools. It trains Scent Bearers and Scent Wardens and is where output upgrades are researched.

Real basis: colony identity is chemical. Trails, borders, and "are you one of us?" are all scent.

**Still OPEN (numbers, not the model):** exact cost, Labor, charges, radii, tile/Tree/nest weights, output-upgrade cost, Scent Gallery's secretion cost, Bearer contest, charge refill vs spent, and whether Quiet Takeover ever gets a weight bonus.

### 2.3 Knowledge / Evolution

Win by researching the **entire evolution tree**. This is the same track previously called **Speciation**. It is **not** the same thing as Caste Evolution (stronger soldiers). ("Specialization" on the call was a mispronunciation of Speciation, confirmed as this same track.)

- Completing the tree starts a **10-turn fuse** (timer). You win if you **survive** that fuse with progress intact.
- If nobody **destroys your progress** during those 10 turns, you win.
- **Living Lab** is the building. You spend **Knowledge** and feed the lab non-combat inputs (fungus, honeydew, **Great Tree sap**, studying neutral species) to produce **Genome points**.
- The older "Breakthrough Chamber, hold 10 turns" rule is absorbed into this fuse. Side rewards on this track, if any, are worker-only and never buff combat units.

**Hard separation from military evolution is mandatory.** The rules are in section 3.

**OPEN:** is "destroying progress" done by capturing the **Living Lab**, the **capital**, or both? What "held / not destroyed" means if units are fighting on its hex.

### 2.4 Turn 80 cap

**Turn 80** is still the hard cap (this matches `TURN_LIMIT = 80` in code). **OPEN:** if more than one colony is still alive at turn 80, is the **highest score** still the winner?

### 2.5 Side-by-side comparison

| | Domination | Pheromone | Knowledge / Evolution |
|---|---|---|---|
| How you win | Capture **every** rival capital queen | Hold **50%+** (more than 50%) map influence, centered on the Great Tree, for a **10-turn** uninterrupted fuse | Research the **entire evolution tree**, then **survive a 10-turn fuse** unless progress is destroyed |
| Main building | **War Chamber** (trains evolved fighters; does not itself win) | **Scent Gallery** | **Living Lab** |
| Currency | Protein + secretions (for caste tiers); larvae for armies | Scent / influence + secretions | **Knowledge + Genome points** |
| How you earn it | Fighting, training, upgrading units | Spreading and maintaining influence, especially around the Tree | Non-combat lab work only |
| Typical species lean | Fire Ants, Army Ants, Bullet Ants | Sugar Ants, Weaver Ants | Leafcutters and research-leaning play |
| How rivals stop it | Defend your capital; attack theirs | Rival Scent Bearers, kill Bearers, Scent Masking, Scent Warden purge, take the Tree, drop them to 50% or below (pauses the fuse) | Destroy the lab / progress (method OPEN) |

A player can work on more than one path, but every larva, secretion, and Labor point spent on one is not spent on another.

### 2.6 The Great Tree as a hub (not a victory)

The Great Tree is a **unique central landmark**: the richest food and sap source, and the **center of Pheromone influence**. It is **not** a win condition.

- **Pheromone:** influence is centered here; holding or being pushed off the Tree matters for the 50% threshold.
- **Knowledge / Evolution:** Great Tree sap is a lab input for Genome points. You can use sap without winning Pheromone.
- **Domination:** the tree is a place worth fighting over (food, sap, denying it). Winning a battle there does not win Pheromone or Knowledge by itself.
- Investing in the Tree still grants **side rewards** (see the side-rewards table). Those bonuses never complete a victory on their own.

### 2.7 Inter-colony trade — essential routes

**Trade routes are essential**, not optional flavor. Resource nodes are **spread evenly but randomized in richness**, and every start gets the **same total resource value** with a **different mix**: at least one **RICH** resource nearby, but **not all types**, so players must trade for what they lack. Richness nudges a strategy lane (rich protein → military; rich honeydew → economy, trade, and Pheromone; rich fungus/sap/lab inputs → Knowledge; pairings **PROPOSED**). The rule is in §4.1; exact unit values and the 3/4/5 lane-assignment table remain **OPEN**.

A trade route **opens only when a fully explored path** connects the two nests. There must be **no unexplored or fogged gap**. Until fog ships, "explored" is the tiles your colony has actually visited (OPEN: or treat the surface as explored in the no-fog slice).

Carriers stay as already specified:

- **Trail Runners** — fast workers that carry goods between nests or to the Great Tree.
- **Repletes** — living storage ants (honeypot-style) that move or park food. A loaded replete on a trade route is a tempting ambush target.

**Raiding or blocking** a rival's supply line **damages their economy**: cargo can be interrupted or stolen (same as raiders killing a loaded worker in §5.9), and **route income is lost while the path is blocked**. Defending a route is a **unit** job (soldiers, Tremor Sentries, Forager Escort). Each open trade route still grants the Tree-hub side reward of **+1 favor**.

The Great Tree **economic win is gone**, but trade still **feeds Pheromone** (resources that become secretions / Scent Gallery work) and **Knowledge** (lab inputs such as honeydew, fungus, sap) and those side rewards. Trade volume does not itself win any of the three paths.

---

## 3. Caste Evolution and Knowledge / Evolution must never collapse into one track

This was a hard requirement from the later call. Capture it as a rule, not a suggestion.

**Caste Evolution** is how you get better military units (offense and defense).
**Knowledge / Evolution** (formerly Speciation) is a victory condition on a completely separate track.

| | Caste Evolution (military progression) | Knowledge / Evolution (victory) |
|---|---|---|
| Building | **War Chamber** | **Living Lab** (completing the evolution tree starts the 10-turn fuse) |
| Currency | Protein + secretions | Knowledge + Genome points |
| How you earn it | Training and upgrading fighters | Research plus **non-combat** lab inputs: fungus, honeydew, Great Tree sap, studying neutral species |
| Finish | Strongest army (helps you fight; does not win by itself) | Complete the evolution tree, then survive a 10-turn fuse unless progress is destroyed |
| What it does | Unlocks stronger unit types | You become a new species and win |

**Separation rules (all of these must hold):**

1. Caste tiers give **zero** Genome points.
2. Kills and battles give **zero** Knowledge toward the Knowledge / Evolution win and **zero** Genome points.
3. Genome points come **only** from non-combat lab work.
4. Knowledge / Evolution techs **never** buff **combat** units. Worker-only lab side rewards (Efficient Foragers, Skilled Diggers, Lean Metabolism, Hardy Brood) are allowed; they must not improve soldiers or other fighting castes. See the side-rewards principle above.
5. The two tracks share **no** currency, **no** building, and **no** tech.

A pure military build — even one that reaches Super-Major or Red Tide — cannot accidentally or deliberately complete the Knowledge / Evolution victory. A player may invest in both, but progress never crosses the line.

### 3.1 Caste Evolution details

The full **Military Tree** and **Unit progression ladder** are in the next sections. Under the **Rome model**, every species can unlock all four military roles (Swarm, Heavy, Striker, Ranged), with one **signature** role that is stronger and unique. The Nursery still trains only a weak, defense-only generic Soldier (plus workers and utility castes). The signature **Tier 1 warrior** is trainable the moment the **War Chamber** is built, with no research. Standard-role T1s take a small unlock (proposed 4 protein + 2 secretions). T2 is 10 protein + 6 secretions per line; T3 is 20 protein + 12 secretions and requires T2. Existing fighters upgrade one tier for 2 protein + 1 secretion and **4 Labor** (placeholder; this replaces the old 1-turn rule). Upkeep is 0.25 / 0.5 / 1 food by tier. The in-game Ember Swarm / raft faction is now named **Fire Ants** (*Solenopsis invicta*); they share the **Swarm** signature with Sugar Ants (aggressive vs evasive). The code faction id remains `red_ants` for now. **Giant Amazonian Ants** (*Dinoponera*) are a design-only Heavy signature; the roster now has 12 species, of which the 6 newest are also design-only.

## Military Tree

This is military *progression* (Caste Evolution), not a victory condition. It must stay separate from Knowledge / Evolution (section 3). **Names and numbers in this section are a first draft for balance sims.** Build, train, research, and upgrade **times** are Labor costs in §5.7; the old "1 turn" upgrade is superseded.

### Unlock, costs, upkeep, upgrades, side rewards, separation

| Rule | Detail |
|---|---|
| **War Chamber** | Costs **10 material + 4 secretions** and **20 Labor** (placeholder). Building it immediately lets you train your species' **signature Tier 1 warrior**, with no research. |
| **Train a unit** | Tier 1: **6 Labor** (placeholder) and **1 larva + 2 protein + 1 honeydew** (same for signature and standard). T2 units: **10 Labor**; T3 units: **16 Labor**; T2/T3 resource costs TBD. |
| **Unlock a standard role's T1** | Proposed **4 protein + 2 secretions**, so the signature role is the natural opener. |
| **Unlock Tier 2** | **20 Labor** (placeholder) and **10 protein + 6 secretions**, one-time per caste line (signature or standard). |
| **Unlock Tier 3** | **35 Labor** (placeholder) and **20 protein + 12 secretions**, and Tier 2 already done, one-time per caste line. |
| **New fighters** | Hatch at the currently unlocked tier of the chosen role line. |
| **Upgrades** | An existing fighter upgrades **one tier** along its own role line in the War Chamber for **2 protein + 1 secretion** and **4 Labor** (placeholder; replaces "1 turn"). Bullet Ants' Venom Refinement halves that Labor. The older veteran / elite upgrades fold into this tree. |
| **Upkeep** | Per fighter, by tier: Tier 1 **0.25 food**, Tier 2 **0.5 food**, Tier 3 **1 food**. (This includes the standard Ranged line.) |
| **Side rewards** (kept even if you never finish a domination win) | **Tier 2** unlocks **Forager Escort** (safer caravans). **Tier 3** grants **+1 protein from hunts**. These do not grant Knowledge or Genome points. |
| **Separation** | No tier unlock, tier upgrade, or kill gives Knowledge or Genome points. Knowledge / Evolution techs never buff **combat** units. The two tracks share no currency, building, or tech. |
| **Before the War Chamber** | The Nursery can train a weak, **defense-only generic Soldier** so you are not defenseless. That Soldier is not a rung on the species ladder and does not evolve into T2/T3. There is no separate "basic warrior" below Tier 1 — that idea was rejected because it would be a dead-end unit. |

Evolved castes are stronger at **both attacking and defending**. Late-game defense is these units, not buildings.

### Unit progression ladder (draft)

**This whole ladder is a proposed draft** (names and numbers included) for balance sims.

**The Rome model.** Every species can unlock and build all **four military roles**: Swarm, Heavy, Striker, and Ranged. Each species has **one signature role** with unique abilities and stat bonuses. Its signature units are stronger in that role than other species' versions. Its **non-signature** roles are **standard** versions — fully buildable, fully usable for countering, normal stats, and no unique abilities. Standard units **count fully** in the counter cycle. **Two species may share a signature role** and still play differently (Fire Ants and Sugar Ants both have Swarm, aggressive vs evasive).

This replaces the earlier "one species, one role" structure. The old shared Soldier / Major / Super-Major climb stays removed. There is still **no combat unit below the tiers**. The **Nursery** still trains a weak, **defense-only generic Soldier** so a player is not defenseless before the War Chamber; that Soldier is not a rung on any ladder and does not evolve into a T1 warrior.

- The signature **T1** is the basic warrior, trainable the moment the War Chamber is built (no research).
- Each of the other three roles needs a proposed small unlock of about **4 protein + 2 secretions** for its standard T1, so the signature role is the natural opener.
- T2 and T3 costs are unchanged and are paid **per caste line**.
- **Crumb Scout** stays a Sugar Ant **Nursery scout** (Pantry Raid, infiltration), not a combat-line unit.

**Signature vs standard.** Signature lines are the named units below, with a proposed **+15% to main stats** plus unique abilities. **Exception: Bullet Ants.** Their signature bonus does **not** apply at Tier 1; it **starts at T2** (see their species kit). Standard lines are generic (draft names: **Swarmer**, **Brute**, **Striker**, and **Spitter**, each with T1 / T2 / T3). They have normal stats and no unique abilities.

#### Signature lines

| Species | Signature role | Tier 1 | Tier 2 | Tier 3 | Notes |
|---|---|---|---|---|---|
| **Leafcutters** | **Ranged** | **Leaf Slinger** (name that can anchor the line; T1–T3 names otherwise TBD) | TBD | TBD | Leaf-blade projectiles. Real leafcutters cut and carry leaves rather than throw them — this is a **game liberty**. Atta / Shield / Colossus Majors are **no longer** their signature line. |
| **Sugar Ants** | **Swarm (evasive)** | **Sugar Soldier** (T1 placeholder) | TBD | TBD | Cheap and numerous, with scent tricks and stealth as **signature abilities** on this Swarm line, not a fifth role. T2 and T3 names still TBD. They **share** the Swarm signature with Fire Ants. |
| **Army Ants** | **Raider** (their take on Striker) | **Fanged Soldier:** +50% vs nests, raids brood | Raid Column | Hook-Jaw Major | Column marches, nest assaults, brood raids. Raider is their signature version of Striker, which keeps the system at four roles. |
| **Bullet Ants** | Striker | **Bullet Striker:** one big sting, fragile; about **−10%** vs a standard Striker, **no** signature bonus | Venom Striker (**+15%** signature switches on) | Agony Striker | Back-loaded power curve: weakest basics early, dominant late. Full kit below. Model Striker in the counter cycle. |
| **Fire Ants** | **Swarm (aggressive)** | **Ember Swarm** | Sting Brigade | Red Tide | Stacked stings and overwhelming numbers. Fire ants are the real-world mass-swarm ant. They **share** the Swarm signature with Sugar Ants. This closes the old Fire Ants-signature open question; the Ranged proposal is dropped. |
| **Giant Amazonian Ants** (*Dinoponera gigantea*) (new) | Heavy | TBD | TBD | TBD | Among the largest ants on Earth (workers about 3–3.6 cm), heavily armored, with a painful sting, and a distinct species. Model Heavy in the counter cycle. Line names TBD. **Idea, not a decision:** real *Dinoponera* colonies have no queen (a dominant worker breeds), which could become a signature ability (the colony survives if its "queen" falls). **Runner-up rejected:** Giant Forest Ants (*Camponotus gigas*), because they are the same genus as Sugar Ants. Design only for now (not in `factions.json`). |
| **Weaver Ants** (*Oecophylla*) (new) | Ranged (acid) | TBD | TBD | TBD | Biologically honest acid ranged; territorial border wars. Design only. |
| **Trap-Jaw Ants** (*Odontomachus*) (new) | Striker | TBD | TBD | TBD | One-hex knockout snap; jump to escape or close gaps. Design only. |
| **Exploding Ants** (*Colobopsis explodens*) (new) | Defense specialist | TBD | TBD | TBD | Living bombs that hold a hex at the cost of the unit; majors block nest doors. Design only. |
| **Turtle Ants** (*Cephalotes*) (new) | Heavy (fortress) | TBD | TBD | TBD | Near-unbreakable nest door (phragmosis); weak in the open. Design only. |
| **Matabele Ants** (*Megaponera analis*) (new) | Raider | TBD | TBD | TBD | Medic raiders: wounded units are retrieved and return to fight. Design only. |
| **Tawny Crazy Ants** (*Nylanderia fulva*) (new) | Swarm (detox) | TBD | TBD | TBD | **Hard counter** to Fire Ants (proposed; see roster note). Design only. |

#### Standard lines (every species can unlock these)

| Role | Tier 1 | Tier 2 | Tier 3 | Notes |
|---|---|---|---|---|
| Swarm | Swarmer | Swarmer II | Swarmer III | Used by everyone except Fire Ants, Sugar Ants, and Tawny Crazy Ants, who use their named Swarm lines instead. |
| Heavy | Brute | Brute II | Brute III | Used by everyone except Giant Amazonian Ants and Turtle Ants, who use their named Heavy lines instead. |
| Striker | Striker | Striker II | Striker III | Used by everyone except Bullet Ants and Trap-Jaw Ants (named Striker lines) and Army Ants and Matabele Ants (Raider lines, a take on Striker). |
| Ranged | Spitter | Spitter II | Spitter III | The **standard Ranged line** for species whose signature is not Ranged (Leafcutters and Weaver Ants have their own signature Ranged lines). A ranged unit attacks from **2 hexes**, has about **−40% HP**, **cannot capture nests**, and stays the fourth element in the counter cycle and the defensive living turret. Older names such as Acid Sprayer, Bivouac Biter, Venom Spitter, and Ember Spitter are **looks** on this line (spit or mandible — see the animation note). **Leaf Slinger** is no longer a look: it anchors the Leafcutters' **signature** Ranged line. |

### Species roster

Thomas approved expanding the roster to **12 species**. The first five already exist in today's `factions.json` (the Fire Ants faction id remains `red_ants` for now). **Giant Amazonian Ants** and the six newest species are **design-only** until they are added to data. Ember Swarm / Sting Brigade / Red Tide stay the Fire Ants' aggressive Swarm tiers.

| Species (genus) | Signature role | Worker size | Weapon | Real behavior | Gameplay hook |
|---|---|---|---|---|---|
| **Bullet Ants** (*Paraponera clavata*) | Striker | 18–30 mm | The most painful sting known (Schmidt 4.0+, pain up to ~24 h) | Calm until the nest is threatened, then they stridulate and sting hard | Burst damage plus Agony; back-loaded (see kit) |
| **Army Ants** (*Eciton burchellii*) | Raider (their take on Striker) | 3–12 mm | Sting and hooked mandibles | Nomadic swarm raids that prey heavily on other ants, especially *Camponotus* | Column march, bonus vs nests and brood |
| **Fire Ants** (*Solenopsis invicta*) | Swarm (aggressive) | 1.5–6 mm | Repeated venomous alkaloid stings | Pour out of the mound, climb on together and sting together | Mass sting stacking; mound defense |
| **Sugar Ants** (*Camponotus*) | Swarm (evasive) | 6–13 mm | Bite plus formic acid | Large cautious foragers, frequent prey of army ants | Cheap numbers, scent tricks, stealth |
| **Leafcutters** (*Atta*) | Ranged | 12–18 mm | Powerful cutting mandibles | Farm fungus on cut leaves | Leaf-blade ranged (game liberty) and fungus economy |
| **Giant Amazonian Ants** (*Dinoponera gigantea*) | Heavy | 32–36 mm | Painful sting (up to ~48 h) | Among the largest ants; no queen caste, a mated worker (gamergate) lays the eggs | Armored tank; queenless-colony idea |
| **Weaver Ants** (*Oecophylla*) NEW | Ranged (acid) | Majors 8–10 mm | Bite plus formic acid spray | Sew leaf nests with larval silk; territorial border wars with a "no-ant's-land" | Biologically honest acid ranged; border-war territory |
| **Trap-Jaw Ants** (*Odontomachus*) NEW | Striker | 6–20 mm | Ballistic mandibles (36–64 m/s) plus a sting | Ambush predators; jump by firing their jaws at the ground | One-hex knockout snap; jump to escape or close gaps |
| **Exploding Ants** (*Colobopsis explodens*) NEW | Defense specialist | 5–9 mm | Autothysis: rupture and spray sticky irritant | Minors burst themselves onto territorial rivals (documented vs weaver ants); majors block nest doors | Living bombs that hold a hex at the cost of the unit |
| **Turtle Ants** (*Cephalotes*) NEW | Heavy (fortress) | Often 4–8 mm | Armor plus a disc-shaped soldier head | Soldiers plug nest entrances with their heads (phragmosis) | Near-unbreakable nest door; weak in the open |
| **Matabele Ants** (*Megaponera analis*) NEW | Raider | 5–18 mm | Sting | Organized column raids on termites; carry injured nestmates home and treat wounds | Medic raiders: wounded units are retrieved and return to fight |
| **Tawny Crazy Ants** (*Nylanderia fulva*) NEW | Swarm (detox) | ~2 mm | Formic acid, no sting | Groom formic acid onto themselves to detoxify fire-ant venom and displace *S. invicta* | **Hard counter** to Fire Ants |

**Role tally:** 3 Swarm, 2 Striker, 2 Raider, 2 Ranged, 2 Heavy, 1 Defense specialist.

#### Crazy Ants hard-counter Fire Ants

This is a **deliberate exception** to the soft-counters principle ("counters are an edge, not a guarantee"). It is grounded in real biology (LeBrun et al., *Science* 2014): tawny crazy ants detoxify fire-ant venom with formic acid and can displace *Solenopsis invicta*. The exception is **proposed for balance** and should be tuned so it is a real hard counter without making Crazy Ants an automatic pick into every Fire Ant game.

#### Real rivalries (matchup flavor)

- **Crazy Ants vs Fire Ants** — venom detox (the hard-counter exception above).
- **Army Ants vs Sugar Ants** — *Eciton* raid *Camponotus* brood.
- **Exploding Ants vs Weaver Ants** — *C. explodens* minors rupture onto *Oecophylla*; in one documented bout three exploding minors and the weaver all died.
- **Matabele Ants vs driver ants** — *Megaponera* workers pull *Dorylus* off nestmates.
- **Weaver vs Weaver** — territorial wars.

#### Runner-ups (not in the core 12)

Bull Ants (*Myrmecia*, a possible Australian swap for *Dinoponera*), Driver Ants (*Dorylus*, a regional skin for Army Ants), slave-makers (*Polyergus*, if captured brood becomes a mechanic), Honeypot Ants (*Myrmecocystus*, economy), and Argentine Ants.

#### Sources

- [LeBrun et al., *Science* 2014, chemical weaponry of *Nylanderia fulva*](https://www.science.org/doi/10.1126/science.1245833)
- [Texas A&M Fire Ant FAQ](https://fireant.tamu.edu/manage/faq/)
- [Weaver ant (Wikipedia)](https://en.wikipedia.org/wiki/Weaver_ant)
- [Patek et al., *BMC Biology* 2006 — trap-jaw strikes](https://pmc.ncbi.nlm.nih.gov/articles/PMC1568925/)
- [Larabee, Smith & Suarez, *J Exp Biol / PMC* — trap-jaw jumps](https://pmc.ncbi.nlm.nih.gov/articles/PMC5919914/)
- [Larabee, Jain & Suarez, *PNAS* 2019? / mandible kinematics](https://www.pnas.org/doi/full/10.1073/pnas.1913750117)
- [Frank et al., *Science Advances* — Matabele rescue](https://www.science.org/doi/10.1126/sciadv.1602187)
- [UF/IFAS — tawny crazy ant](https://edis.ifas.ufl.edu/publication/IN1071)
- [Laciny et al., *J Hymenoptera Research* — *Colobopsis explodens*](https://doi.org/10.3897/jhr.31.4335)
- [NHM — Schmidt pain index](https://www.nhm.ac.uk/discover/schmidt-pain-index-insect-stings.html)
- [*Eciton burchellii*, Animal Diversity Web](https://animaldiversity.org/accounts/Eciton_burchellii/)
- [Myrmecological News — *Dinoponera*](https://myrmecologicalnews.org/cms/index.php?filename=volume10%2Fmn10_27-28_printable.pdf)

### Bullet Ants: species kit (draft)

Thomas's decision. **All numbers below are proposals for balance sims.**

**Design intent: a back-loaded power curve.** Bullet Ants start with the **weakest basic units in the game** and become the **most powerful** through research and evolution: weak early, solid mid-game, dominant late.

**Tiers**

| Tier | Unit | What it has |
|---|---|---|
| T1 | **Bullet Striker** | About **−10% stats** versus a standard Striker. **No** signature +15% bonus at this tier, and **no** military passives. Fragile: one big sting. |
| T2 | **Venom Striker** | The signature **+15%** switches on. **24-Hour Agony** and **Don't Touch** unlock. |
| T3 | **Agony Striker** | **Dread Reputation** unlocks. |

**Military passives** (nerfed from an earlier draft; earned through the military tree, not present at T1)

| Passive | Unlocks | Effect | Real biology |
|---|---|---|---|
| **24-Hour Agony** | T2 | The stung target gets **−12% attack** and **healing halved** for **1 turn**. A new hit **refreshes** the effect but does **not stack**. (The earlier draft was −25% attack and no healing for 2 turns.) | The pain is reported to last up to a day, hence the nickname "24-hour ant." |
| **Don't Touch** | T2 | **1 sting damage** is dealt back to a melee attacker, **once every 2 turns** per unit. Nests get this only after **T3** is researched. (The earlier draft procced on every attack, nests included.) | Bullet ants squeak and give off a warning smell before they sting. |
| **Dread Reputation** | T3 | A **−5% attack aura**, **T3 units only**. A kill **Shakes** only **1 adjacent enemy** (−1 move) for 1 turn. (The earlier draft was a −10% aura and Shaken on all adjacent allies.) | A reputation for unbearable stings. |

**Non-military passives**

1. **Canopy Foragers:** **+15% protein and honeydew** gathering. Real basis: *Paraponera* workers forage alone in the rainforest canopy for nectar and small prey.
2. **Venom Refinement:** War Chamber tier research costs **25% fewer secretions**, and upgrading an existing ant costs **half the Labor** (placeholder 4 → 2). This replaces the earlier "instant upgrades" wording.
3. **Hardened by Pain:** each time a unit evolves a tier it gets a permanent **+1 attack** and **+1 HP**, so a unit evolved T1 → T3 beats a freshly trained T3. This rewards keeping veterans alive.

#### Ranged units as defense

Thomas's decision: the **intended role** of the **Ranged** role — both the standard Spitter line and a signature Ranged line such as the Leafcutters' — is defensive. It is a **living turret**, not an attack force. That is consistent with the no-defensive-buildings, units-only defense rule. The numbers below are **proposals for balance sims**.

- **Weak in the open.** Very slow (proposed: about **half** its line's melee move speed). It attacks from 2 hexes, but when a melee unit is **adjacent** it does almost no damage and gets **no counterattack**. Easy prey if caught alone in open terrain.
- **Strong at home.** Several ranged units stacked on the nest **center hex** all fire on attackers coming up the approach, wearing them down before melee contact. This works with the center-hex choke: every attacker entering the nest must come through that hex. It also works with melee in front: a Heavy or basic warrior absorbs the hits while ranged units fire from behind. The counters are **flanking**, or the **Striker** role punching through.
- **Implications.** Attackers must mass for the center-hex approach or go around it (Army Ant raids, Sugar Ant tunnels). Defenders get a reason to research Tier 2 even if they never attack.

#### Ranged attack animation (Tier 2, concept, final choice OPEN)

This is visual only. It does **not** change the defensive-role rules above. For the **standard** Ranged line (Spitter / Spitter II / Spitter III), these looks are tinted or animated per species rather than being separate unit types. **Leafcutters** are different: their **signature** Ranged line fires **leaf-blade projectiles** (a game liberty — real leafcutters cut and carry leaves, they do not throw them). The final standard-line animation is still **open**.

- **Option A — mandible launch.** The ant snaps off one of its two front mandibles and fires it at the target as a projectile (spinning flight, then an impact hit). The mandible **regrows over time**, and a regrow indicator can double as the **attack cooldown**. Flag this as **fantasy**: adult insects do not regenerate lost mandibles, but the look is distinctive.
- **Option B — spit.** The ant spits a damaging substance from its mouth (an arc plus a splash), **tinted per species** (clear acid, red venom, sticky resin). This is true to life for Sugar Ants / *Camponotus*, which spray formic acid.

**Open:** for the standard Ranged line, one option for every species, or a mix (spit for Sugar Ants, mandible launch for the rest). Leafcutters use leaf-blade projectiles on their signature line regardless.

### Counter cycle

The main triangle is **Swarm > Heavy > Striker > Swarm**:

| Matchup | Why |
|---|---|
| **Swarm beats Heavy** | Numbers and stacked sting / surround chew through armored elites. The model Swarm comes in two shared-role flavors: **Fire Ants** (aggressive: Ember Swarm / Sting Brigade / Red Tide) and **Sugar Ants** (evasive: Sugar Soldier placeholder). Other species use the standard Swarmer line. |
| **Heavy beats Striker** | Armor and hit points absorb the burst. **Giant Amazonian Ants** (*Dinoponera*) are the model Heavy (line names TBD); other species use the standard Brute line. |
| **Striker beats Swarm** | A glass-cannon sting deletes or punishes light stacks. Bullet Ants' signature Striker line (Bullet / Venom / Agony Striker) is the model Striker. Army Ant Raiders are their take on Striker. Other species use the standard Striker line. |

Two signature kits sit on that triangle rather than as extra roles:

- **Raiders** (Army Ants): their **take on Striker** — bonus damage to nests and tunnels, column marches, brood raids.
- **Stealth and scent** are **signature abilities** on the Sugar Ants' evasive Swarm line, not a separate role. They can still avoid fair fights, strip pantries, and flip nests from inside, but those ants count as **Swarm** in the triangle.

A player who only climbs their own line can still be beaten by the next one in the cycle, or by a specialist who ignores the front line.

### Ranged in the counter cycle (proposal)

**Proposal.** Ranged sits **outside** the core triangle as a **fourth element**. The triangle itself is unchanged: Swarm beats Heavy, Heavy beats Striker, Striker beats Swarm.

| Matchup | Why |
|---|---|
| **Ranged beats Heavy** | Heavies are slow and have to walk through 2 hexes of fire before they can swing, so they arrive half-dead. |
| **Striker beats Ranged** | Fast burst units cross the gap in one move, and ranged can't hit back up close. |
| **Ranged is even with Swarm** | Single-target shots get soaked by cheap swarm bodies while the rest close in; it's a fair trade, which keeps the triangle from breaking. |
| **Army Ant Raiders beat Ranged** | They come in as a column straight at the nest. |
| **Sugar Ant stealth abilities beat Ranged** | They reach it unseen. This is an ability on their Swarm signature, not a fifth role. |
| **Ranged vs Ranged is even** | The defender at the nest center wins ties. |

This keeps the rock-paper-scissors feel because the **triangle still decides open-field fights**. Ranged adds a **defense question** whose answers lead back into the triangle: Heavies get punished, so attackers bring Strikers, and the defender answers with a Heavy in front of the ranged units.

```mermaid
flowchart LR
  Swarm -->|beats| Heavy
  Heavy -->|beats| Striker
  Striker -->|beats| Swarm
  Ranged -->|beats| Heavy
  Striker -->|beats| Ranged
  Swarm -.->|even| Ranged
```

### Counters are an edge, not a guarantee

Thomas's decision. Counter matchups are **statistical advantages**, not hard counters.

Winning a matchup gives a **moderate edge** (proposed, for balance sims to tune: about **+25% damage dealt** and **−25% damage taken**). It is never an automatic win. A losing matchup can still win through **positioning** (chokes, flanks, the defender's center hex), **numbers** (3 Heavies can beat 1 Swarm), or **terrain** (tunnel hexes, high ground, cover). No unit type is unbeatable, and none is useless. **Exception (proposed):** Tawny Crazy Ants are a biology-grounded **hard counter** to Fire Ants (see the roster note).

**Design goal: skill expression through mixed armies.** The game should reward a **signature core** plus **standard units** that cover weak spots, and switching compositions mid-match. Going all-in on the signature role is still a **valid, readable plan**, but it should be beatable, never a dominant strategy. Existing support for that:

- Every species can unlock the other three roles as standard lines.
- The cheap upgrade (**4 Labor** placeholder, 2 protein + 1 secretion) lets a player pivot fast along a line.
- Scouting and underground stealth make "what's the enemy building?" a real question.
- Ranged needs melee in front of it, so a pure turret line is incomplete.

### Simultaneous combat resolution

Thomas's decision. Combat is **simultaneous**: both sides deal damage **at the same instant**. There is **no attacker-first advantage**. A unit that will die in the exchange still delivers its full strike this exchange. Soft-counter edges, Phalanx defense, and other modifiers apply to both sides' strike pools before damage is applied.

**Parting shot.** If a unit **retreats or disengages from melee**, the unit(s) it leaves contact with get a **parting shot at half strength**. This is not melee-range shooting as you walk away from a 2-hex ranged attack — only leaving **melee** contact. The retreating unit does not strike back in that parting shot (unless an ability says otherwise). Soft-counter edges apply to the parting shot.

**How this interacts with other combat rules:**

- **Soft counters.** The +25%/−25% edge (PLACEHOLDER) is applied to each side's simultaneous strike, and to a parting shot. It is not initiative.
- **Phalanx.** Three or more soldiers on one choke hex still get +1 defense each and **cannot move that turn**, so they cannot disengage the same turn they hold the Phalanx. The defense bonus applies to incoming simultaneous damage (and would apply to a parting shot if they later drop the formation and leave).
- **2 attackers per tunnel hex.** This only limits how many attackers may enter or strike that hex. The units that are in the fight still resolve **simultaneously**. Today's code allows the 8 strongest (`TUNNEL_WIDTH = 8`); that count MUST change to 2 attackers.
- **Don't Touch** (Bullet Ants, T2). This is a thorn on being hit in melee, not a "second strike after the attacker goes." It **MAY** proc in the same exchange against a melee unit that damaged that Bullet Ant, including on a parting shot taken while leaving. If the Bullet Ant dies in the exchange, Don't Touch **SHOULD** still proc (they were alive at the start of the simultaneous strike). It does not replace their normal simultaneous attack, and it is still once every 2 turns; nests only after T3.
- **Ranged, no counterattack.** A ranged unit shooting from 2 hexes is **not** in melee; the target does not melee back, and walking out of 2-hex range is **not** a disengage (no parting shot). When a melee unit is **adjacent**, the ranged unit does almost no damage and gets **no counterattack** — that is a unit property, not attacker-first initiative: in the simultaneous exchange the ranged strike is nearly zero and they do not strike back in melee. If that ranged unit then **leaves melee**, the melee unit gets a half-strength parting shot.

**Where today's code differs (`app/src/sim/combat.ts`):** one exchange already builds both strike pools from **pre-battle** HP and soaks each side independently, so raw damage is not "attacker hits, then survivors swing." But the defender's counter is multiplied by **`COUNTER_MULT = 0.8`** (100% only if someone's job is `guard`). That **is** an attacker advantage and **MUST be removed**. Underground defenders also get +10% (a position bonus, not initiative; whether it stays is already OPEN). Attacking spends all remaining MP. There is **no** retreat or parting-shot rule. Guard Post armor in `effArmor` must go with the Guard Post.

### Units-only defense interplay

Nothing in this tree is a building that attacks or grants a passive armor buff. Defense at every stage is units:

- **Early:** Nursery Soldiers, Doorkeepers, Alarm Pheromone, units popped out in the brood chamber and moved up through the center-hex exit, the 2-attackers-per-tunnel-hex terrain rule.
- **Mid:** Phalanx, Trap-Jaw Pickets, Acid Spray, Sticky Venom, Tremor Sentries, first Tier 2 castes (including ranged living turrets on the center-hex choke, and Forager Escort on the trade routes you are defending).
- **Late:** Tier 3 fighters, Burst Guards, Digger Cave-Ins, and the same unit abilities — paid for with larvae, protein, and secretions.

A War Chamber is a *trainer*, not a turret. If it is empty, it does nothing in a fight.

---

## 4. Map, layers, and fog of war

### 4.1 One fixed, hand-crafted map

Thomas's decision. There is **one fixed, hand-crafted map** for every match. **v2 is the documented map.** v1 is kept in the same folder for history.

- `docs/design/map/colony_map_v2.json` — size, coordinate system, per-hex terrain (including `wet`), 12 start slots, starts per player count, Great Tree hex, resource-seeding zones, lane rules, `water_features` (springs, ponds, fords, leaf-bridges), and the measured fairness distances.
- `docs/design/map/generate_colony_map_v2.py` — deterministic generator + validator. It asserts equal unweighted BFS from every start to the Tree, full passable connectivity, and even 3- and 4-colony nearest-rival distances, and it prints those distances (plus the 5-colony imbalance).
- `docs/design/map/colony_map_v2.png` — preview (terrain colors, wet-bank tint, Tree, starts labeled 0–11 with a 3·4·5-use badge, meandering rivers, springs, ponds, fords, and leaf-bridges).

v1 (`colony_map_v1.json` / `.py` / `.png`) remains as the earlier straight-radial draft. Do not load v1 in a coding pass.

**Size and coordinates.** The playable board is a **41×37** rectangle of **pointy-top odd-q** hexes (around the requested ~40×32; the extra rows give the north/south starts the same pad room as east/west). Column 0, row 0 is the north-west corner. The **Great Tree** is the exact center hex `(col 20, row 18)`. Axial conversion: `q = col`; `r = row - (col - (col & 1)) // 2`. The live sim (`app/src/sim/hex.ts`) already uses axial; a loader MUST convert. Fairness BFS is **unweighted** on passable tiles; in play, movement cost is 1 on open/tree and 2 on leaf litter, roots, fords, leaf-bridges, and springs.

**What v2 adds over v1.** Six 6-fold **meandering** river arms, mostly **1–2 hexes wide**, with **tributaries** joining larger channels; a few **springs** (passable sources) and **ponds** (impassable pools); more **rock** and **root** clusters; **narrow** ford and leaf-bridge chokepoints (1–2 hexes). Rivers stay on the landform every match. Water-control rules are in §5.9.

**Identical every match:** landform, rivers, springs, ponds, rock, movement-cost terrain, the 12 start slots, the Tree, the seeding *zones*, and the listed water-control sites. Pre-placed starter chamber shells and exact material-node hexes are **not in v2** (OPEN; they stay "identical every match" once placed, on this same landform).

**Varies each match:** protein and honeydew nodes (prey, aphid herds, nectar flowers) and the Knowledge lab-input nodes that are not fixed sap are **randomly seeded** from the **match seed** into the zones below. Richness is randomized, but the totals are fair. Wet hexes make a seeded node richer (§5.9).

**Starts (3 / 4 / 5 colonies).** Twelve slots sit on the cube ring of radius 14 around the Tree, every 30°, labeled S0–S11. Unused slots stay empty. Validator-measured distances on v2 (unweighted BFS):

| Colonies | Slots used | Tree BFS (all equal) | Nearest-rival BFS |
|---|---|---|---|
| 3 | S0, S4, S8 (every 120°) | 14 | 23 for every start (both rivals) |
| 4 | S0, S3, S6, S9 (every 90°, the four cardinals) | 14 | 21 for every start (both adjacent rivals) |
| 5 | S0, S2, S5, S7, S10 (slot steps 2,3,2,3,2) | 14 | 14 for every start |

**5-colony imbalance (documented, accepted):** 72° spacing cannot land on this 12-slot / 6-fold ring. Tree BFS and *nearest*-rival BFS are equal, but **S0 sits between two 60° gaps** and therefore has **two** rivals at distance 14; the other four have one rival at 14 and a second at 21. Layout is 6-fold around the Tree, so every start has a comparable meandering river, comparable springs/ponds, and comparable rocks / roots / litter.

**Terrain.** `open` (cost 1), `leaf_litter` (2), `roots` (2), `ford` (2), `leaf_bridge` (2), `spring` (2, passable source), `tree` (1, walkable landmark), `pond` (impassable pool), `rock` (impassable), `water` (impassable except at fords / leaf-bridges). A passable hex is **wet** if it is a spring or is adjacent to water, spring, pond, ford, or leaf-bridge (tagged on each hex in the JSON).

#### Resource lanes (seeding rule)

Resources are **spread evenly but randomized in richness**. Seeding is fair: **every used start gets the same total resource value**, with a **different mix**.

- Every start gets **at least one RICH** resource nearby, in its `rich_S*` zone, but **not all types**. Trade covers what you lack (§2.7, §5.9).
- That richness **nudges a strategy lane**. Pairings are **PROPOSED:**
  - **Rich protein** leans **military** / Caste Evolution.
  - **Rich honeydew** leans **economy, trade, and Pheromone** (helped by water control and wet aphids).
  - **Rich fungus / sap / other lab inputs** lean **Knowledge / Evolution** (helped by wet fungus and irrigation).
- Zones in the JSON: `rich_S*` (the RICH pocket), `near_S*` (lesser nearby mix; leave at least one type out), `mid_belt` (shared mid-map nodes, even spread, randomized richness), `tree_sap` (fixed Great Tree sap; shared, not a start-lane RICH pocket). Material stays on the fixed map once those hexes are placed. Prefer a wet cell in a pocket when one is available.
- **OPEN (lane numbers, not the rule):** exact unit values (how rich is RICH, and the wet +50% bump); the 3 / 4 / 5 lane-assignment table. Proposed default: 3 colonies get one of each lane; 4 and 5 repeat a lane but keep equal total value (the repeated RICH pocket is slightly smaller, or a second lane is split).

**Where today's code differs (`app/src/sim/map.ts`, `worldFactory.ts`) — docs only, no code change in this pass:** there is no hand-crafted map and no Great Tree. `HexMap.generate(radius, seed)` builds both layers from simplex noise. Radius is `radiusFor(n) = 5 + max(2, n)` (4 colonies → radius 9). Starts are computed on a ring each match; each nest is dug procedurally (`digNest`); nearby puddles become grass. Resource nodes are generated every match (`Rng(seed + 1)`): a **fair set of every type near each nest**, the rest scattered, amounts ~25–50, regenerating in place — this **conflicts** with essential trade and with the lane rule. **What would change (when a coding pass picks this up):** load `docs/design/map/colony_map_v2.json` (convert odd-q to axial), place the Tree at the converted center, use the listed starts for the match's player count, paint per-hex terrain (map today's biome set onto `open` / `leaf_litter` / `roots` / `rock` / `water` / `ford` / `leaf_bridge` / `spring` / `pond` / `tree`, or add those terrain ids), and honor `wet` plus `water_features`. Stop calling `HexMap.generate` and stop using `radiusFor` to size a new landform. Keep `digNest` (or a later fixed shell) on the chosen start hexes. Seed protein / honeydew / lab-input nodes from the match seed **into the JSON zones**, under the lane rule (same total value, one RICH nearby, not all types; wet nodes take the moisture bonus). Do not plant every type next to every nest.

### 4.2 Fog of war

In the design, the map is not fully visible.

- **Surface:** you see terrain, your units, and whatever your ants have vision on. Rival interiors are hidden until scouted.
- **Underground:** **rival tunnels are fully hidden from the surface by default.** You never see another player's nest layout just by flipping layers.
- **Today's build has no fog**, so this entire subsection arrives with the fog-of-war work. Detection and stealth rules below depend on it. Trade routes also depend on it: a route opens only along a **fully explored** path (§5.9).

Passive clues and detection units are in section 7.

---

## 5. Base building and growth

### 5.1 Core structures

The original December 1 base-building card listed **eight** core nest structures, including a **Guard Post**. Thomas rejected armor-bonus chambers, and the final override also **cut the Guard Gallery** that had briefly replaced it.

**There are now seven core structures, plus one free slot.** Buildings only **produce or deploy ants**, or support a victory path. No building attacks on its own, and no chamber grants a passive combat stat buff (no +armor, no +25% defense, no Queen's Guard +50% from a chamber).

| Structure | Cost | Role |
|---|---|---|
| **Royal Chamber** | Starting (not built) | The queen's home. Losing it eliminates the colony (Sugar Ants remain the exception: many minor queens / no single knockout capital). |
| **Nursery** | 8 material + **15 Labor** (placeholder) | Once built, this is where the queen lays visible larvae (until then they are laid in the Royal Chamber). You tap a larva underground to start a Labor project for a **utility or early-defense caste**: workers, scouts (Crumb Scout for Sugar Ants), repletes, Diggers, Doorkeepers, Tremor Sentries, or a weak **defense-only generic Soldier**. Species T1 warriors are trained only after the War Chamber is built. The Nursery grants **+1 Labor** to unit projects and can still raise the larvae cap (growth effects, not combat buffs). Finished units **pop out instantly in that chamber**. |
| **Food Chamber** | 10 material; Labor TBD (was "3 turns") | +2 of your species' main food per turn (Leafcutter Fungus Garden, Sugar Ant honeydew, and so on — same slot, species skin). |
| **Granary** | 8 material in today's data (keep until reviewed) | Food storage and siege endurance. |
| **War Chamber** | 10 material + 4 secretions + **20 Labor** (placeholder) | Unlocks the Rome-model combat ladder: the signature T1 warrior is trainable immediately (no research); each standard role's T1 takes a small unlock; T2 and T3 unlock per line as Labor projects. Existing fighters upgrade one tier here (2 protein + 1 secretion, **4 Labor** placeholder). Grants **+2 Labor** to military projects. New units still **pop out in the chamber where they grew**. An optional **rally point** can auto-march them afterward (see below). |
| **Scent Gallery** | Secretions (exact cost open) + **20 Labor** (placeholder) | **Pheromone** building. Trains **Scent Bearers** and **Scent Wardens**; researches output upgrades. |
| **Living Lab** | Resource cost open + **25 Labor** (placeholder) | **Knowledge / Evolution** building. Completing the evolution tree starts the 10-turn win fuse (timer). |
| *(free slot)* | — | Was Guard Post, then briefly Guard Gallery. Both cut. Open for a later non-defensive building if needed. |

**Where new ants appear, and the War Chamber rally point:** When the Labor on a cocoon fills, the unit **pops out instantly in the chamber where the project was** (the Royal Chamber, or the Nursery once built). It never appears already standing on a rally hex.

The War Chamber **does** have a rally point, as an **optional auto-move** (this closes the old open question). If a rally point is set, newly popped-out units **march there automatically**. If it is unset, they **stay hidden underground**. That preserves the stealth choice (surface enemies cannot see what you are building) without forcing micromanagement. From there, the route up to the nest's **center hex** is the exit to the surface, and a natural choke.

Species-unique production buildings already in data (Venom Gallery for Bullet Strikers, Raft Chamber for Fire Ant flood rafts, Fungus Garden as a Food Chamber skin, Army Ant Bivouac) stay in their faction kits so long as they **train, store, or enable movement** — not as turrets or armor buffs. The Venom Gallery already has no defensive bonus, which matches this rule.

### 5.2 Suggested build order

1. **Nursery** first (larvae are laid there, development is faster, and you can start choosing castes underground).
2. **Food Chamber** (10 material, Labor TBD, +2 main food / turn) so growth can accelerate.
3. **Granary** so stores (and sieges) do not cap out.
4. **One victory or military building**, depending on the path: War Chamber, Scent Gallery, Living Lab, or Great Tree infrastructure.

(The earlier card placed Guard Post in this list. That item is removed.)

### 5.3 Food-driven growth

- **Today:** the queen lays a mostly flat ~1 egg a turn, up to a cap of 6 (Nursery: +1 egg a turn, +4 cap, hatch a turn faster). If the queen dies, eggs stop. Larvae are only a ledger number.
- **Design:** growth should be **food-driven**. A better-fed nest (more of its main food) fills a **brood meter**; each fill is one visible larva laid underground (see the larvae section below). The Food Chamber and foraging/trade change how fast you add larvae, rather than only filling a stockpile under a flat drip.

Exact food-to-egg numbers are an open question.

### 5.4 Diggers

Diggers are a trained caste (from the Nursery), not a way to found cities.

- They dig tunnels at about **1–2 turns per hex**, spending material. Digging is noisy (see section 7).
- They can coat a hex with **Sticky Venom** (ability; see section 6).
- They can **Cave-In** an adjacent tunnel hex on their turn (converted from the old Collapse Section; see section 6).
- **They cannot found nests.**

### 5.5 Nest founding — queen only (correction)

**Only a Young Queen founds a new nest**, by **Nuptial Flight**.

- Diggers, workers, and soldiers never found a nest.
- **Sugar Ants** are the biological exception already in the faction design: they expand by **budding minor queens** (a group walks to a nearby tile and founds a satellite). That is still queen-based founding, not digger-based.

Real basis: new ant colonies are started by queens after a nuptial flight, or in some species by budding with a queen present.

### 5.6 Visible larvae and the queen's laying turn

Thomas's decision. Larvae are on-map things you can see and tap underground, not a silent number.

1. **Laying.** On the queen's turn she lays **visible larvae underground** in a chamber: the **Royal Chamber**, or the **Nursery** once it is built. How many come from the food-driven brood meter (each fill = 1 larva). None if the queen is dead. The larvae cap still applies.
2. **Choosing a caste.** Each larva is a clickable entity on the underground map. Tapping it (while you are underground) lets you pick the unit it becomes, pays the resource cost, and starts a **Labor project**. Example: a species Tier 1 warrior (or the Nursery's generic Soldier) costs **1 larva + 2 protein + 1 honeydew** and **6 Labor** (placeholder). See §5.7.
3. **Cocoon.** The tapped larva **is** the project. It stays in that chamber as a **cocoon with a progress ring**. This **replaces** the older "grows for N turns" rule. A Nursery adds Labor to unit projects rather than subtracting a turn.
4. **Pop-out.** When the Labor fills, the unit **pops out instantly in that same chamber**.
5. **Stay hidden or go up.** The player may **keep it underground** — surface enemies cannot see what you are building — or **move it up** via the route to the nest's **center hex**, which is the nest's exit point to the surface. If a War Chamber **rally point** is set, the new unit marches there automatically after it pops out; if the rally is unset, it stays hidden in the chamber.

There is **no top-bar larvae counter** and **no decorative brood-pile prop** (including no x4 badges). Those are removed from the design.

**Implications.** Because new units are built underground, **counter-scouting matters**: a Tremor Sentry or a digging scout can reveal that a rival is raising troops. The **center hex** is the only way out to the surface, so it is a choke point you can hold or that a raider can camp.

**Brood raiding.** An enemy unit that reaches the underground brood chamber (Royal Chamber or Nursery) can carry off 1 larva or **one cocoon** per turn. A stolen larva then hatches for them. A stolen cocoon **loses its progress** and hatches for the raider. (Tschinkel 1992 brood raiding; see the biology brief.)

**What today's code does instead:** eggs are a silent Dawn tick, larvae exist only as a ledger number, new ants appear in the Royal Chamber, and a single static decorative brood-pile prop sits in the nest. None of the visible-larva loop above is implemented.

### 5.7 Production (Labor)

Thomas's decision. **All Labor numbers in this section are PLACEHOLDERS flagged for tuning.**

This supersedes the older "larva grows for N turns" rule and the "upgrade takes 1 turn" rule. Nest buildings and unit training are **projects** paid in resources at start and completed with **Labor points (LP)**.

#### Model

1. Each **nest** (capital or satellite) generates Labor points per turn.
2. The player picks a project. Labor accumulates on the head of that nest's queue until the total is reached, then the project completes.
3. Each nest has its **own queue** (like a Civ city), **max 5 projects**.
4. **Resource costs are paid when a project starts.** Labor is the build time.
5. **Leftover Labor** in a turn rolls into the next project in that nest's queue.
6. **Unit projects use a larva:** the tapped larva **is** the project. It is shown as a **cocoon with a progress ring**. When the Labor fills, the unit **pops out instantly in that chamber** (then may stay hidden or march if a rally is set — same as §5.6).

#### Labor sources (per nest, per turn)

All values PLACEHOLDERS.

| Source | Labor | Notes |
|---|---|---|
| Royal Chamber | **+2** | Only if the queen is alive. |
| Each worker set to **Tend** inside the nest | **+1** | Foraging workers bring in resources instead — a real tradeoff. |
| Nursery | **+1** | **Unit projects only.** |
| War Chamber | **+2** | **Military projects only:** units, tier research, upgrades. |
| **Feed the Brood** | **+1** | Spend **2 honeydew**, once per turn per nest. |
| Species passives | TBD | See species kits. |

#### Labor costs (with existing resource costs)

All Labor values PLACEHOLDERS. Resource costs listed here are the current design; T2 / T3 / Young Queen **resource** costs are still TBD.

| Project | Labor (placeholder) | Resources |
|---|---|---|
| Worker, scout, or replete | 4 | 1 larva + 1 protein. The resource-loop honeydew sink also lists **1 honeydew** for workers — **OPEN**, reconcile. |
| Signature or standard **T1** warrior (and the Nursery's generic Soldier, proposed) | 6 | 1 larva + 2 protein + 1 honeydew |
| **T2** unit | 10 | 1 larva + resources TBD |
| **T3** unit | 16 | 1 larva + resources TBD |
| Upgrade an existing ant one tier | 4 | 2 protein + 1 secretion. This **replaces** "1 turn." |
| Research T2 (per caste line) | 20 | 10 protein + 6 secretions |
| Research T3 (per caste line) | 35 | 20 protein + 12 secretions |
| Nursery | 15 | 8 material |
| War Chamber | 20 | 10 material + 4 secretions |
| Living Lab | 25 | resource cost still open |
| Scent Gallery | 20 | secretions cost still open |
| Young Queen / Nuptial Flight | 25 | 1 larva + resources TBD |

**OPEN:** Labor for Food Chamber, Granary, Diggers, Doorkeepers, Tremor Sentries, Trail Runners, **Scent Bearers / Wardens** (proposed 8 / TBD), and unlocking a standard role's T1 (resources: proposed 4 protein + 2 secretions). **OPEN:** does "T2 unit or ranged" mean T1 ranged also costs 10 Labor? Default until decided: T1 ranged uses the T1 warrior cost (6), T2 / T3 ranged use 10 / 16.

**Bullet Ants — Venom Refinement (updated):** War Chamber tier research still costs **25% fewer secretions**. Upgrades cost **half the Labor** (placeholder 4 → 2), not instant.

**Skilled Diggers** (proposed Speciation / Knowledge side reward) said "builds and tunnels 1 turn faster." Nest *projects* now use Labor; that bonus SHOULD be reinterpreted as a Labor discount (exact value OPEN). Digging tunnel hexes remains a unit action measured in turns unless later converted.

#### Swapping and canceling

- Swapping projects is allowed **any time**. Progress on the old project is **saved and paused for 10 turns**, then **lost**.
- Cancel **before any Labor** has gone in: **full resource refund**.
- Cancel **after** any Labor has gone in: **no refund**.

#### Combat effects on Labor

- An enemy unit in **any underground nest hex**: that nest produces **half Labor**.
- An enemy **holding the Royal Chamber**: **no Labor**. If the queen dies, **no new larvae** (building projects keep saved progress).
- A **cocoon can be stolen** by a brood raid: progress is lost, and it **hatches for the raider**.
- An enemy **camping the center hex**: **−25% Labor**.

#### Pacing targets (placeholders for tuning)

Expected Labor per nest: about **3** at start (Royal Chamber +2 and maybe one Tend worker), about **8** by turn 20, about **14** by turn 40.

| Target | About turn |
|---|---|
| Nursery | 5 |
| War Chamber | 10–12 |
| Tier 2 research | 20 |
| Tier 3 research | 35 |
| Victories possible | from 50 |

**Tuning rule:** no single project should take more than **8 turns** at the Labor expected for that stage. T1 units should take about **2 turns** early and **1 turn** mid-game. **More nests = more queues** (expansion is how you speed up).

#### Where today's code differs

There is no Labor system. Brood is a silent queue with `mature_turns` in `nest.ts` / `entities.ts`. Jobs in `jobs.ts` are `forage`, `muster`, `explore`, `guard`, `nurse`, and `hold` — there is no **Tend** job. Underground workers already build and dig from the nest panel (`homeWorkers` in `nest.ts`). Upgrades and chambers have no Labor cost.

### 5.8 AI under threat

The three victory paths are in **section 2**. This section is how an AI colony behaves when its nest is threatened. **Numbers are PLACEHOLDERS for tuning.**

**Alert:** an enemy is within **3 hexes of the center hex**.

**Crisis:** an enemy is **inside the nest**.

**All species** (shared response):

- Recall fighters within **6 hexes**.
- Fire **Alarm Pheromone**.
- Jump the production queue to **emergency T1 warriors**.
- Switch workers to **Tend**.

**Species overlays** (on top of the shared response):

| Species | Under threat |
|---|---|
| **Fire Ants** | Everything swarms out. They **never retreat**. |
| **Sugar Ants** | **Evacuate:** bud a minor queen toward a safe satellite; use Scent Masking to scatter workers. |
| **Army Ants** | **Counter-raid** the attacker's nest. **PROPOSED:** move the queen to a new nest **once per match** (real army-ant emigration / bivouac shift). |
| **Bullet Ants** | Strikers **dive the attackers**. Nest **Don't Touch** if T3 is researched. |
| **Leafcutters** | Turtle up: ranged stack on the **center hex**; Diggers **Cave-In** the approach tunnels. |
| **Giant Amazonian Ants** | Heavies hold the line. **IDEA, not a decision:** if the queen dies, a new breeder takes over after **3 turns** with no production in between, **once per match**. |
| The other six design-only species | Shared rules only until their kits exist. |

**Other AIs:** a rival whose queen is threatened gets **+30% targeting weight** (leaders get dogpiled).

### 5.9 Resource loop

Thomas's decision. **All numbers in this section are PLACEHOLDERS for tuning.** This is how protein, honeydew, and secretions are produced and spent. Material stays as it is today (gathered from leaf / material nodes and from digging). Design intent: **protein is war fuel**, **honeydew keeps the colony running**, **secretions are the planned bottleneck**.

Honeydew is the same ledger resource as **sugar** in today's code unless a split is later approved. The older phrase "upkeep in food" is now specified as **honeydew**. **OPEN:** or the species' main food instead.

#### Placement on the fixed map

The landform is fixed (§4.1, `docs/design/map/colony_map_v2.json`; v1 is history only). **Protein and honeydew nodes** (prey, aphid herds, nectar flowers) and non-fixed lab-input nodes are **seeded each match** from the match seed into the map's seeding zones. Material nodes and Great Tree sap stay on the hand-crafted map. Seeding **MUST** follow the **resource-lane** rule in §4.1: even spread, randomized richness, **the same total value at every used start** with a **different mix**, at least one **RICH** nearby, **not all types** (trade covers the rest). Lane pairings (protein → military, honeydew → economy/trade/Pheromone, fungus/sap → Knowledge) are **PROPOSED**. Wet hexes make a node richer (below). Exact unit values and the 3/4/5 lane-assignment table are **OPEN**.

#### Sources

**Protein**

- **Prey nodes** (insect carcasses): hold **12**, then despawn and **respawn elsewhere after 8 turns**.
- **Hunts:** fighters or scouts kill neutral bugs and give **+3** protein.
- **Enemy bodies** after fights (protein from casualties).

**Honeydew**

- **Aphid herds** on plant tiles: renewable **2/turn**, max **10** stored on the tile.
- **Nectar flowers:** hold **8**, return after **6 turns**.
- **Great Tree sap** (also a lab input).

**Secretions — not gathered.** Each nest **converts 1 protein + 1 honeydew into 1 secretion per turn** (toggleable). The **War Chamber adds a second slot** (a second conversion per turn if the nest has one).

#### Gathering and trips

- A **worker carries 2**.
- A **replete carries 6 honeydew** at **half speed**.
- **Efficient Foragers** (proposed Knowledge-track side reward) gives **+1 per trip**.
- A **trip** = travel to the node, **1 turn to load**, return to **any nest entrance**.
- Trip length in turns ≈ **(2 × distance ÷ speed) + 1**.
- Workers move **2 hexes/turn**, or **3 on their own scent trail**.
- **Foraging workers do not add Labor.** Tending workers do (see §5.7).
- **Raiders can kill loaded workers and steal their cargo.**

#### Sinks

| Resource | Spent on |
|---|---|
| **Protein** | Eggs (**1**); T1 units (**2**); tier research (**10 / 20**); upgrades (**2**); secretion conversion (1 per tick). |
| **Honeydew** | Feed the Brood (**2** for +1 Labor); workers (**1**) — see the OPEN in §5.7; units (**1**); fighter upkeep **0.25 / 0.5 / 1** by tier; Living Lab / Genome inputs; trade; budding. |
| **Secretions** | War Chamber (**4**); tier research (**6 / 12**); upgrades (**1**); Scent Gallery; abilities such as Sticky Venom (**2**). |

#### Where today's code differs (`jobs.ts`, `nest.ts`, `movement.ts`, `worldFactory.ts`, `ledger.ts`)

- Ledger resources are **sugar, protein, material, larvae, knowledge**. There is **no honeydew alias**, **no secretions**, and **no Genome points**.
- Resource nodes are placed at worldgen with amounts around **25–50** and **regenerate in place** each turn (`NODE_REGEN`: sugar 1.5, protein 0.8, material 1). They do **not** hold 12 and respawn elsewhere, and there are no distinct aphid-herd / nectar-flower / prey-carcass types with the new caps.
- Gathering is **not** a load-and-return trip: in the FORAGE phase, a worker standing on (or, for Media Cutters, next to) a node harvests immediately (`gather_per_turn`, already **2** for a Forager).
- Worker **speed in `castes.json` is 3**, not 2. Own-trail movement in `movement.ts` costs **half MP** if the colony has the Pheromone Trails effect (so a speed-3 worker is closer to 6 hexes on a trail, not 3). Layer switch at an entrance costs **1 MP**.
- Jobs are `forage` / `muster` / `explore` / `guard` / `nurse` / `hold`. There is no Tend vs forage Labor tradeoff. `nurse` stays home and, with other underground workers, digs and builds from the nest panel.
- Army Ants already gain protein from kills (`plunder`, `PLUNDER_PROTEIN = 1.5` in `combat.ts`) — a species rule, not a global "bodies after fights" grant.
- Queen eggs already cost **1 protein** (`egg_cost` on the queen caste). Upkeep is typed per caste and any shortfall is paid from generic food (`consumeFood` spends sugar first, then protein).
- Secretion conversion does not exist.
- There is **no trade-route system**, no "fully explored path" check, and no route income. `worldFactory.ts` places a fair set of every basic resource type near each nest, which would work against essential trade and must change.

#### Trade routes (essential)

See also §2.7. A route between two nests opens only on a **fully explored** connecting path (no fogged gap). Trail Runners and repletes carry the goods. Raiding or blocking the line interrupts or steals cargo and **cuts route income while blocked**. Whoever holds a ford or leaf-bridge on the path can **tax or block** the crossing (PROPOSED, Water control below). **+1 favor per open trade route** remains a side reward. Trade feeds Pheromone and Knowledge and hub bonuses; it is not a win path.

#### Water control (PROPOSED; every number is a PLACEHOLDER)

Water is a **control resource**, not something you stockpile and carry. Colonies fight over springs, ponds, and fords, and can **bring water toward the nest** with an irrigation channel. Keep the implementation simple for the coder: hex flags, a short list of control sites, one Labor project, and a hook on trade routes.

**Moisture.** A passable hex is **wet** if it is a spring or it is adjacent to a river (`water`), spring, pond, ford, or leaf-bridge. The v2 JSON already tags `wet` on each hex. Nodes on wet hexes are richer: **PROPOSED PLACEHOLDER +50%** for **aphid herds** and **fungus**. Other node types MAY get a smaller bump later (OPEN).

**Control sites.** Springs, ponds, fords, and leaf-bridges are listed under `water_features` in the JSON.

- A **spring** is passable (cost 2). Control it by holding a unit on the hex, **or** by a Scent majority on that hex (PROPOSED; same style of tile control as §2.2).
- A **pond** is impassable. Control it by holding adjacent passable hexes, or by a Scent majority on those hexes.
- A **ford** or **leaf-bridge** is passable (cost 2). Control it like a spring (unit on the hex, or Scent majority).
- The controller gets a per-turn bonus, **PROPOSED PLACEHOLDER: +1 honeydew**, or **+1 Labor** at a nest that is linked to that water (via an Irrigation Tunnel; OPEN: or any nest within N hexes). Losing the site ends the bonus at the end of the turn. Contested sites grant nothing.

**Irrigation Tunnel (bringing water around).** A nest **Labor project** (Diggers do the work): dig a channel from a river or spring you control to your nest, **PLACEHOLDER Labor cost per hex** along the path. When the channel is complete, the nest is **watered** and gets a bonus — **PROPOSED PLACEHOLDER: +1 Labor per turn**, and/or a small **fungus / Knowledge lab input**, and/or a **brood-meter boost** (pick one default in the coding pass and keep the others flagged). Enemies can **cut** the channel (destroy or occupy a hex of it); the watered bonus stops until repaired. **OPEN:** surface ditch vs underground tunnel; default a surface ditch on open/litter hexes, cost 2 to cross.

**Ford tolls.** Whoever holds a ford or leaf-bridge **MAY tax or block** a trade route that crosses it. **PROPOSED PLACEHOLDER:** the holder can set the crossing to *open*, *toll* (a small cut of the goods or a flat honeydew fee; OPEN which), or *closed* (the route is blocked at that hex, same as a blocked supply line). Own / allied routes SHOULD stay open.

**Flooding (limited, OPEN).** Breaching an Irrigation Tunnel **MAY** flood an **adjacent enemy underground tunnel section** for a few turns (PLACEHOLDER: 2–3 turns, a short run only). Flooded hexes are unusable or costly for that time. This is a **big effect** and **MUST** stay limited: once per channel, not a map-wide flood, and not through the Great Tree or a capital Royal Chamber until decided. **OPEN:** whether flooding ships in the first water slice at all; default **SHOULD** be to ship moisture, control bonuses, irrigation, and ford tolls first, and leave flooding for a later pass.

**Lanes and victories.** Water supports two lanes, not a fourth win path. Wet fungus and a watered-nest lab input feed **Knowledge / Evolution**. Wet aphids and the honeydew control bonus feed **economy, trade, and Pheromone**. Ford tolls are a trade-map lever (and a military choke). Water **MUST NOT** itself complete a victory.

**Species tie-ins (PROPOSED, biology-grounded, flagged):**

- **Fire Ants** (*Solenopsis invicta*): **raft across water**. This is real biology (flood rafting). **PROPOSED PLACEHOLDER:** a Fire Ant stack may enter a water hex and cross at movement cost 2 (one hex of open water, not a swim across the whole river). They still prefer fords for trade and long crossings.
- **Leafcutters:** watered nests and wet fungus **SHOULD** grant a slightly larger Knowledge / fungus input (their gardens need moisture).
- **Sugar Ants:** wet aphid herds **SHOULD** grant their extra honeydew more clearly (already aphid-tenders; helps the economy / Pheromone lane).
- **Army Ants:** some army ants form living bridges. **PROPOSED / OPEN:** a temporary body-bridge across 1 water hex, only if it does not collide with their bivouac kit.
- Other species use the shared rules until a kit says otherwise.

**Coder build order (docs only; no game-code change in this pass):**

1. Load `colony_map_v2.json` (M2): odd-q → axial, terrain including `spring` / `pond`, `wet` flags, `water_features` sites, 3/4/5 starts.
2. Seed nodes into zones; apply the wet richness bonus when a node sits on a wet hex.
3. Control check (unit on site, or adjacent for ponds; Scent majority can wait until Pheromone) and the per-turn honeydew or Labor bonus.
4. Irrigation Tunnel as a Digger Labor project (with M3+): path, per-hex Labor, watered-nest flag, cut/repair.
5. Ford tolls on trade routes (with the essential-trade slice).
6. Fire Ant raft as a species special.
7. Flooding last, only if the OPEN is approved, and keep it limited.

Code today: no wet flags, no water control, no irrigation, no ford tolls, no rafting. `map.ts` / `worldFactory.ts` still generate a noise landform.

---

## 6. Defense is units only

**Final rule:** there are **no defensive structures at all**, at start or later. No walls, towers, stone, watchtowers, or damage-dealing buildings. No "position" chambers that exist to buff defenders.

Defense is:

1. **More units** (Nursery production, Alarm Pheromone, and moving fresh ants up through the center-hex exit).
2. **Stronger units** (Caste Evolution in the War Chamber).
3. **Unit abilities and one terrain rule.**

### 6.1 Decision table (keep / convert / cut)

| Idea from earlier cards | Decision | What it is now |
|---|---|---|
| Doorkeeper | **Keep** | Unit (Nursery). Armored head blocks one tunnel or entrance hex. Allies can pass; enemies must kill it. High defense, no attack. *Phragmosis / Colobopsis.* Cost: 1 larva + 2 protein + 1 material. |
| Tremor Sentry | **Keep** | Unit (Nursery). Detection only; see section 7. Cost: 1 larva + 2 protein + 1 secretion. |
| Alarm Pheromone | **Keep** | Always on, free. When a fight starts at the nest, every one of your ants within 3 hexes gets +1 movement toward the fight next turn (surface and underground). New units still pop out in the brood chamber; the pheromone helps them (and everyone already out) close the distance, including up through the center-hex exit. *Real alarm pheromones recruit nestmates.* |
| Sticky Venom | **Keep** | Soldier or Burst Guard **ability** (also usable by a Digger in earlier wording). Costs 2 secretions. A coated tunnel hex makes enemies who enter it lose the rest of their move. Lasts 5 turns. Burst Guard (late-game caste, 1 larva + 2 secretions) can sacrifice itself to fill 1 hex with toxic glue, trapping and damaging everything there for 2 turns. *Crematogaster-style sticky venom; exploding carpenter ants.* |
| Acid Galleries (chamber or sprayed "gallery" structure) | **Convert** | **Acid Spray**, a **soldier ability**. The soldier spends its turn spraying a hex. The acid lingers **3 turns**, deals 1 damage per turn, and lowers attack. There is no Acid Gallery chamber. *Formicine formic acid spray.* |
| Collapse Sections (pre-rigged trap you trigger later) | **Convert** | **Cave-In**, a **Digger action**. An adjacent Digger collapses a tunnel hex **on its turn**. No pre-built trap and no prepared charge. The hex takes heavy damage (units on it are crushed), the passage is sealed, and it takes about 2 turns to dig back through. Can hurt your own ants if you misjudge it. *Leafcutters already use stridulation when buried in a cave-in.* |
| Flood Gate | **Cut** | Removed. |
| Soil Plug (and the earlier "Plug Wall") | **Cut** | Removed. Temporary doorway seals are not a structure; a Doorkeeper is the living plug. |
| Ambush Gallery | **Cut** | Removed. |
| Listening Post | **Cut** | Removed. Detection is the Tremor Sentry (and the passive clues in section 7). |
| Royal Retreat (backup queen chamber) | **Cut** | Removed. |
| Guard Post (armor-bonus chamber) | **Cut** | Removed. Not merged into anything. Thomas rejected the concept as counterintuitive. |
| Guard Gallery (as a position or as a barracks) | **Cut** | Removed. Its trainees (Soldiers, Doorkeepers, Tremor Sentries) move to the **Nursery**. |
| Queen's Guard +50% defense in the Royal Chamber | **Cut** | Removed as a chamber-granted buff. |
| Any building that shoots or deals damage on its own | **Cut** | Never allowed. |
| Terrain choke: 2 attackers per tunnel hex | **Keep** | A **terrain rule**, not a building. Breaking in takes a real army, not one sneaky ant. |

**Still allowed as unit tactics** (not structures): a **Phalanx** of 3 or more soldiers on one choke hex (+1 defense each, cannot move that turn); **Trap-Jaw Pickets** (if the unit has not moved, it automatically strikes the first enemy to enter an adjacent hex and knocks it back 1 hex; 1 larva + 3 protein + 1 sugar). Both are ant behavior, not buildings. *Trap-jaw ants (Odontomachus).*

### 6.2 Early to late

| Stage | What you have | Notes |
|---|---|---|
| Early | Soldiers, Doorkeepers, Alarm Pheromone, basic Nursery output | Cheap. Buys time. |
| Mid | Phalanxes, Trap-Jaw Pickets, Acid Spray, Sticky Venom, Tremor Sentries | Punishes small raids. |
| Late | Burst Guards, Cave-In Diggers, Caste Evolution Tiers 2–3, optional techs (e.g. Acid Spray lasting 5 turns, Phalanx +2 defense per ant, Keen Antennae, Quiet Steps) | Stops armies, at a high cost in larvae, protein, and secretions. |

Strong defense pulls from offense and Pheromone because secretions, larvae, and Labor are shared.

### 6.3 Species twists (unit behavior only)

- **Bullet Ants:** see the species kit for current sting rules (**Don't Touch** is a T2 military passive: 1 sting damage back to a melee attacker, once every 2 turns). That is unit behavior, not a turret building.
- **Army Ants:** no fixed nest defenses. The bivouac is a living fortress; every soldier in it can count as a phalanx wherever the column stops.
- **Fire Ants:** Ember Swarm sting bonuses stack with nearby friends (the existing `swarm_sting_bonus` behavior). They can raft brood out of floods (Raft Chamber is already their unique chamber — a movement / event tool, not a defensive tower).
- **Leafcutters:** their signature is now **Ranged** (leaf-blade projectiles), not Heavy. If they field standard Heavy units (Brutes), large majors doubling as attacking Doorkeepers can remain a Heavy-line flavor; Atta / Shield / Colossus Majors are not their signature line.
- **Sugar Ants:** they spread out, evacuate, and use scent tricks rather than a heavy home army.

---

## 7. Underground layer, counter-scouting, and anti-tunnel defense

### 7.1 Explainer

The game has two hex layers: **surface** and **underground**. Nests live below; foraging and much of the fighting and trade happen above. Layers connect at **entrance** hexes.

- Digging a tunnel costs material and **1–2 turns per hex**.
- A long sneak route toward a rival queen is expensive and noisy.
- In the design (once fog exists), you cannot see rival tunnels from the surface. In today's build, you can, because there is no fog.

### 7.2 How you find a hidden tunnel

No Listening Post, no detection building.

| Tool | Cost | Range | Notes |
|---|---|---|---|
| **Tremor Sentry** (unit) | 1 larva + 2 protein + 1 secretion | 3 hexes | Slow, weak, cannot fight well. **Listen** takes its whole turn (it can listen or walk, not both). Easy to kill. |
| **Dirt piles** (passive clue) | Free | At the surface hex where digging comes out | Fresh soil appears for **3 turns** while a rival is actively digging. It tells you someone is digging nearby, not the exact tunnel path — a hint to send a Sentry. |
| **Nest vibration sense** | Free | 1 hex around **your own** tunnels | Your ants inside your own tunnels feel an enemy digging close to the nest. |

**What a listen reveals** depends on signal strength:

| Signal | What you learn |
|---|---|
| **Faint** (edge of range) | "Tunnel here," shown as a pulsing marker on the hex. |
| **Clear** (about 1–2 hexes) | The tunnel's path within range, plus whether units are in it and roughly how many (few, a group, or an army). |
| **Traced** (2 turns of listening in a row) | The **direction** it leads, as an arrow toward the destination, but **not** the destination itself. You still have to follow it. |

Revealed markers last **5 turns**, then fade unless you keep listening.

- Tunnels **being dug** or **with units moving in them** are detected at full range.
- **Empty, quiet** tunnels are detected at 1 hex less.
- **Scent Masking** (culture / Sugar Ants) makes those tunnels read only as faint to rivals, never clear.
- Optional techs from the cards: **Quiet Steps** can lower the noise your units make; **Keen Antennae** can extend a Sentry's range by 1. (An earlier card also gave quieter movement to Fire Ant soldiers. The code faction id is still `red_ants`; quieter Fire Ant soldiers have no current `red_ants` rule-bend — see Open questions.)

Real basis: ants sense ground vibrations through organs in their legs. Leafcutters stridulate; the sound travels through soil, including as a buried-ant distress call.

### 7.3 How you stop a tunnel aimed at your queen

There is no Guard Gallery, Collapse Section structure, Flood Gate, Soil Plug, Ambush Gallery, or Royal Retreat.

You stop a breach with **units and actions**:

- Station **Soldiers** and **Doorkeepers** on the path, at the center-hex exit, and at the entrance. New ants pop out in the brood chamber and must be moved up.
- **Alarm Pheromone** pulls nearby ants in, including fresh units moving up from the brood chamber through the center hex.
- **Acid Spray** and **Sticky Venom** on the approach hexes.
- A **Digger Cave-In** on the invading tunnel hex to crush units and seal the passage.
- The terrain rule: **only 2 attackers may enter a tunnel hex** at a time.
- Better fighters from **Caste Evolution** if you have invested in the War Chamber.

A long offensive tunnel still costs material and time and makes noise while it is dug, so it is likely to be heard. Defenders still have to guess at first (short range, direction but not destination). Tunnels are never invisible forever, and never trivially found.

### 7.4 How this plays on each victory path

- **Domination:** attackers scout, dig quietly, and strike the **capital** before they are traced. Defenders listen, rally units to the path, and Cave-In if they have a Digger in reach. Killing a capital queen eliminates that colony; you still have to take every remaining rival queen to win the match.
- **Pheromone:** Scent Bearers travel and lay scent; Scent Masking keeps routes faint; Sugar Ant Quiet Takeover conceals a converted nest. Contesting or disrupting a 10-turn influence fuse (drop to 50% or below, or lose majority on the Tree hex) can happen above or below.
- **Trade / Tree hub:** Tremor Sentries and soldiers, not posts, watch trade routes for replete ambushers.
- **Knowledge / Evolution:** the lab (and the 10-turn fuse after the tree is complete) is a raid target. A Sentry and a standing force nearby are the insurance. How progress is destroyed is OPEN (§2.3).

---

## 8. Open questions

1. **Free core-structure slot.** What, if anything, replaces the cut Guard Post / Guard Gallery? Leave it empty unless a non-defensive building earns the space.
2. **Food-to-egg curve.** How much extra main food should raise the egg rate, and what is the cap?
3. **Great Tree hub details.** The Tree is not a win path. How unique is it (one central tree is the current rule)? What are the side-reward milestone *contents*? How much does the Tree weigh in the Pheromone influence formula?
4. **Secretions and Genome points.** New ledger resources, or can secretions fold into an existing one without breaking the Speciation / Caste Evolution split? (Genome points must stay separate.)
5. **Genome point rates** and Living Lab cost — not specified on the call.
6. **Pheromone numbers, not the model.** The Civ 6-style model is specified in §2.2 (tile-control share, nest/Tree weights, passive radii, Scent Bearer, Scent Warden, fuse pause). Still OPEN: exact Bearer/Warden cost, Labor, and charges; R_nest / R_tree; tile, Tree, and nest weights; Scent Gallery secretion cost; output-upgrade cost; whether adjacent Bearers can contest; charge spent vs refill; whether Tree majority is required to start the fuse (default: no, but losing it pauses). The old "influence is undefined" gap is closed except for these numbers.
7. **Is Tremor Sentry + dirt piles + nest vibration enough** now that the Listening Post is cut? If detection feels too weak, the answer should still be a unit or a tech, not a building.
8. **Cave-In in enemy tunnels.** Can a Digger use it offensively under a rival nest, or only as a home defense action?
9. **Phalanx, Trap-Jaw Picket, Burst Guard, Quiet Steps, Keen Antennae** — kept here as unit tactics / techs from earlier cards; confirm they are in scope.
10. **Army Ants and permanent buildings.** They still should not build a normal nest. How do Nursery / War Chamber / Living Lab map onto a bivouac, if at all?
11. **Pantry Satellite.** Rebuild the hidden launch-point design, or keep the current simple chamber until after this review?
12. **Knowledge / Evolution fuse — destroying progress.** Completing the evolution tree starts a 10-turn fuse (timer). You win if you survive it with progress intact. Is progress destroyed by capturing the **Living Lab**, the **capital**, or both? What happens if units are fighting on its hex? (This replaces the older Breakthrough-Chamber pause question.)
13. **Fog of war priority.** Almost all of section 7 depends on it.
14. *(Settled — see decision log item 16.)* The War Chamber has an **optional rally point**: units still pop out in their chamber; if a rally is set they march there automatically; if it is unset they stay hidden underground.
15. **Plague Inc-style research** was discussed on the call as inspiration for non-military "spread to win" (culture / scent). No short summary was kept here beyond that pointer; expand if useful at review.
16. **Side-reward contents still TBD** for Great Tree *hub* milestones (no longer percent of an economic victory) and for the four proposed Knowledge / Evolution worker-only lab steps. (Caste Evolution side rewards are specified: Forager Escort at Tier 2, +1 protein from hunts at Tier 3.)
17. **Quieter Fire Ant soldiers.** An earlier card asked whether Fire Ant soldiers can lower digging/movement noise (with or instead of the Quiet Steps tech). The design name is now **Fire Ants** (*Solenopsis invicta*); the code faction id is still `red_ants`, and there is no current `red_ants` rule-bend for this. Confirm it as a Fire Ant trait, keep it only as the Quiet Steps tech, or drop it.
18. *(Settled — see decision log item 22.)* The **Rome model**: every species can unlock all four roles (Swarm, Heavy, Striker, Ranged), with one signature role and standard versions of the rest. This replaces the earlier (a)/(c) lean.
19. *(Settled — see decision log item 23.)* **Fire Ants' signature is Swarm (aggressive).** They share the role with Sugar Ants (evasive Swarm). The old Ranged proposal is dropped. Ember Swarm / Sting Brigade / Red Tide are their signature line again.
20. *(Settled — see decision log item 23.)* **Raider is Army Ants' take on Striker**, which keeps the system at four roles.
21. **All Labor values** in §5.7 are placeholders for tuning, including building Labor for Food Chamber, Granary, and utility units (Digger, Doorkeeper, Tremor Sentry, Trail Runner) and the Labor cost to unlock a standard role's T1.
22. **T2 / T3 unit and Young Queen / Nuptial Flight resource costs** are TBD. Does T1 ranged use the T1 warrior Labor (6) or the higher "T2 unit or ranged" Labor (10)?
23. **Worker training cost conflict.** §5.7 lists worker / scout / replete as 1 larva + 1 protein. §5.9 lists a honeydew sink of 1 for workers. Reconcile.
24. **Upkeep currency.** Fighter upkeep 0.25 / 0.5 / 1 is now specified as **honeydew**. OPEN: or the species' main food instead?
25. **Turn 80 score fallback.** If more than one colony is alive at the hard cap, is the highest score still the winner?
26. **Satellites when a capital falls.** What happens to that colony's other nests?
27. **Sugar Ant capital exception.** Does the many-minor-queens / no-single-knockout idea survive the capital / satellite model?
28. **Sugar Ant economy / pheromone passives** were requested but never drafted. Proposed passives (for approval) are in `COLONY_SPEC.md` §10 / open questions: Replete Pantries, Trail Foragers, and cheaper budding. Not approved until review.
29. **Line names still TBD** for several signature lines (Leafcutter T2/T3, Sugar Ant T2/T3, Giant Amazonian, and all six newest species).
30. **Ranged attack animation** (mandible launch vs spit vs a mix) is still OPEN for the standard line.
31. **Army Ants — buildings and the proposed once-per-match queen move** under threat. How do Nursery / War Chamber / Living Lab map onto a bivouac, if at all?
32. Bullet Ant kit numbers, the Crazy Ants hard-counter magnitude, the +25%/−25% soft-counter edge, signature +15%, and all other numeric proposals remain balance-sim placeholders.
33. *(Settled in the main — see §4.1 and decision log items 41–42.)* The documented map is **v2**: **41×37** odd-q hexes, Tree at `(20, 18)`, published 3/4/5 start seats, meandering rivers, springs, and ponds. v1 is kept for history. Remaining map follow-ups: pre-placed starter chamber shells and exact material-node hexes are not in the v2 asset yet.
34. **Lane numbers and trade income.** The lane *rule* is decided (§4.1): same total value, one RICH nearby, not all types, trade covers the rest. Still OPEN: exact richness values (including the wet +50% bump); the 3/4/5 lane-assignment table (proposed: 3 players get one of each lane; 4 and 5 repeat a lane but keep equal totals). Also still OPEN: what "route income" is, and how "fully explored path" works once fog exists / in the current no-fog slice.
35. Underground defender +10% already in `combat.ts` — keep as a position bonus under simultaneous resolution, or drop it with the 80% counter multiplier?
36. **Water numbers and flooding.** The water-control *model* is in §5.9 (PROPOSED). Still OPEN: exact moisture bonus; control bonus (+1 honeydew vs Labor, and the link range); Irrigation Tunnel Labor per hex; watered-nest bonus (Labor vs lab input vs brood meter); toll (cut of goods vs flat fee); surface ditch vs underground tunnel; whether **flooding** ships in the first water slice, and its limits; Army Ant body-bridge vs their bivouac kit.

---

## 9. What changed on December 1 (decision log)

Later rows win when they conflict with earlier ones.

1. Multiple victory paths inspired in part by games where you can win by spreading or completing a project, not only by conquest.
2. Pheromone culture victory, Sugar Ant biology, Breakthrough / science victory with a 10-turn hold, Great Tree economic victory, trade via Trail Runners and repletes, and the tree as a cross-victory hub.
3. Fog of war; hidden underground tunnels; Tremor Sentries and (then) Listening Posts; dirt piles.
4. Eight core structures, a Nursery-first build order, food-driven growth, and Diggers as the digging caste.
5. **Correction:** Diggers cannot found nests; only a Young Queen via Nuptial Flight (Sugar Ants: budding minor queens).
6. Underground counter-scouting and anti-tunnel tools were drafted, including several structures later cut.
7. Defenses rewritten to be ant-biological (no human-style walls). Then tightened to **units-only fighting**, with a few support structures still allowed.
8. **Guard Post removed entirely** (not merged). No chamber grants passive combat buffs. Defense buildings were briefly redefined as **trainers** (Guard Gallery, War Chamber).
9. **Caste Evolution** added as military progression (3 tiers in the War Chamber). **Speciation** kept as a victory on a **separate** track, with explicit non-overlap rules.
10. **Final override:** **no defensive structures at all.** Guard Gallery cut; Nursery trains the basic defense units and (with the War Chamber) deploys to a rally point. Acid Galleries become Acid Spray; Collapse Sections become a Digger Cave-In action. Flood Gate, Soil Plug, Ambush Gallery, Listening Post, Royal Retreat, and Guard Post stay cut. Terrain choke of 2 attackers per tunnel hex remains.
11. **Side rewards on every track.** Every victory path grants small ongoing bonuses along the way; early steps are cheap and strong, later steps expensive and victory-focused; earned bonuses are kept if you abandon the win; side rewards never add progress to another track's victory. Pheromone rewards already specified; Great Tree milestones (10/25/40%, contents TBD) plus Tree quest perks and +1 favor per trade route; proposed Caste Evolution perks (Forager Escort, +1 hunt protein); proposed Speciation worker-only lab steps. Separation rule clarified: Speciation never buffs **combat** units (worker bonuses are allowed).
12. **"Specialization" is Speciation.** Thomas confirmed that "Specialization track" was a mispronunciation of **Speciation**, the same evolution victory track, not a fifth path. Former open question 16 is settled.
13. **Military Tree first-draft numbers.** The posted card's exact caste names, costs, upkeep, and upgrade rules are in the Military Tree section: War Chamber 10 material + 4 secretions; without it only Tier 1 from the Nursery; Tier 2 = 10 protein + 6 secretions (one-time per caste line); Tier 3 = 20 protein + 12 secretions + Tier 2; new fighters hatch at the unlocked tier; existing fighters upgrade in the War Chamber for 2 protein + 1 secretion and 1 turn; upkeep per fighter is 0.25 / 0.5 / 1 food; Tier 2 unlocks Forager Escort; Tier 3 grants +1 protein from hunts; no tier or kill gives Knowledge or Genome. Lines: Soldier / Major / Super-Major; Fire Ants Ember Swarm / Sting Brigade / Red Tide; Leafcutters Atta Major / Shield Major / Colossus Major; Sugar Ants Crumb Scout / Shadow Forager / Stink Cloud; Army Ants Fanged Soldier / Raid Column / Hook-Jaw Major; Bullet Ants Bullet Striker / Venom Striker / Agony Striker. Names and numbers are a first draft for balance sims. The Ember Swarm / raft faction is named **Fire Ants** (`red_ants`).
14. **Match pacing.** One match is one continuous age with **no era transitions**, modeled on a single Civ 6 era at standard speed. Length 50–80 turns: turn 50 is the earliest expected victories (tracks tuned to complete from here; Great Tree fruits at 50), turn 80 is the hard cap and a score win (`TURN_LIMIT` 80 in code). Rhythm table (1–15 / 15–35 / 35–50 / 50–80) is a target feel, not phases. Founding and Expansion are research groupings, not eras. Balance target: most matches end turns 50–80; current 5-colony sims median turn 57.
15. **Visible larvae underground.** On the queen's turn she lays visible larvae in the Royal Chamber, or the Nursery once built (rate from the food-driven brood meter). The player taps a larva while underground, picks its unit, and pays the cost (a T1 warrior or generic Soldier = 1 larva + 2 protein + 1 honeydew). It grows in place with turns-left shown, then pops out instantly in that chamber. The player may keep it underground (surface enemies cannot see what is being built) or move it up via the route to the nest's center hex, the exit to the surface. The top-bar larvae counter and decorative brood pile are removed. Counter-scouting can reveal underground building; the center hex is a choke. Phalanx and the 2-attackers-per-tunnel-hex terrain rule are unchanged.
16. **War Chamber rally point, settled.** Units still pop out in the chamber where they grew. The War Chamber has an **optional rally point** used as an auto-move: if it is set, new units march there automatically; if it is unset, they stay hidden underground. That keeps the stealth choice without micromanagement. Former open question 14 is closed.
17. **Unit progression ladder (draft).** The basic warrior **is** Tier 1 and evolves up its species line (T1 → T2 → T3). Swarm / Heavy / Striker (plus Raider and Stealth) are combat **roles**, not tiers. T1 is trainable as soon as the War Chamber is built, with no research. A unit below the tiers was rejected as a dead-end. The Nursery keeps a weak, defense-only generic Soldier for the time before the War Chamber; that Soldier is not a shared Heavy line and does not climb to T2/T3. The old shared Soldier / Major / Super-Major climb is removed. Ranged units are a variant unlocked with T2 (same cost as T2, 2-hex attack, about −40% HP, cannot capture nests) and take the **Ranged role** in the counter cycle regardless of species. Sugar Ants get a new T1 **Sugar Soldier**; Crumb Scout stays their Nursery scout. Ranged names: Leaf Slinger, Acid Sprayer (formic acid; *Camponotus* is real, the other ranged attacks are game liberties), Bivouac Biter, Venom Spitter, Ember Spitter. Train T1 = 1 larva + 2 protein + 1 honeydew; T2/ranged unlock 10 protein + 6 secretions; T3 unlock 20 protein + 12 secretions; upgrade one tier 2 protein + 1 secretion and 1 turn; upkeep 0.25 / 0.5 (T2 and ranged) / 1. Proposed draft for balance sims.
18. **Ranged units as defense.** The intended role of the Tier 2 ranged variant is a **living turret**, not an attack force, consistent with units-only defense. Weak in the open (proposed half melee move speed; almost no damage and no counterattack when a melee unit is adjacent). Strong at home: stacked on the nest center hex, they fire down the approach before melee contact, with Heavy or basic warriors in front; countered by flanking or Strikers. Attackers must mass or go around (Army Ant raids, Sugar Ant tunnels). Gives defenders a reason to research Tier 2 even if they never attack. Numbers are proposals for balance sims.
19. **Ranged attack animation (concept, choice open).** Two visual options, neither of which changes the defensive-role rules. Option A: mandible launch — the ant fires one front mandible as a spinning projectile; it regrows over time, and the regrow indicator can be the attack cooldown; distinctive, but fantasy (adult insects do not regenerate). Option B: spit — a tinted arc-plus-splash (clear acid, red venom, sticky resin); true to life for Sugar Ants / *Camponotus* formic acid spray. Still open: one option for all species, or a mix (spit for Sugar Ants, mandible for the rest).
20. **Ranged in the counter cycle (proposal).** Ranged sits outside the core triangle as a fourth element; Swarm > Heavy > Striker > Swarm is unchanged. Ranged beats Heavy (slow walk through 2 hexes of fire); Striker beats Ranged (closes the gap in one move; ranged is helpless up close); Ranged is even with Swarm (single-target shots soaked by cheap bodies). Army Ant Raiders and Sugar Ant Stealth both beat ranged. Ranged vs ranged is even, with the nest-center defender winning ties. The triangle still decides open-field fights; ranged is a defense question whose answers lead back into the triangle. The ranged variant now takes the **Ranged role** regardless of species, instead of inheriting its species line's melee role.
21. **Counters are an edge, not a guarantee.** Matchups are statistical advantages, not hard counters. A winning matchup gives a moderate edge (proposed about +25% damage dealt and −25% damage taken, for balance sims to tune), never an automatic win. A losing matchup can still win through positioning, numbers, or terrain. No unit type is unbeatable or useless. The design goal is skill expression through mixed armies and mid-match composition switches; going all-in on one type should be readable and beatable, never dominant. Existing support: the cheap 1-turn upgrade, scouting and underground stealth, and ranged needing melee in front.
22. **Rome model.** Every species can unlock and build all four military roles (Swarm, Heavy, Striker, Ranged). Each has one **signature** role (named line, proposed +15% main stats, unique abilities; its T1 is free with the War Chamber) and **standard** versions of the other three (generic Swarmer / Brute / Striker / Spitter lines, normal stats, no unique abilities, fully usable in the counter cycle). A proposed 4 protein + 2 secretions unlocks each standard role's T1, so the signature is the natural opener. T2/T3/upgrade/upkeep costs are unchanged and paid per line. Two species may share a signature role. Mixed-army play is a signature core plus standard units to cover weak spots; all-in on the signature is still a valid, readable plan. Counters remain an edge, not a guarantee. Former open question 18 is closed. Signature assignments in this entry were later updated by item 23.
23. **Signature roster update.** Leafcutters' signature is **Ranged**, not Heavy: leaf-blade projectiles (a game liberty — real leafcutters cut and carry leaves, they do not throw them); named line TBD, anchored by **Leaf Slinger**; Atta / Shield / Colossus Majors are no longer their signature line. **Giant Amazonian Ants** (*Dinoponera*) are a new, design-only sixth faction whose signature is **Heavy** (largest-ant scale, heavy armor, painful sting; line names TBD). Idea, not a decision: a queenless colony led by a dominant worker, so the colony could survive if its "queen" falls. Runner-up Giant Forest Ants (*Camponotus gigas*) rejected as the same genus as Sugar Ants. **Fire Ants** are **Swarm (aggressive)** and **share** that role with **Sugar Ants (evasive Swarm)**; the Fire Ants Ranged proposal is dropped, and Ember Swarm / Sting Brigade / Red Tide are their signature line again. Former open questions 19 and 20 are closed: Army Ant Raider is their take on Striker. A Species roster table lists all six factions. (The "no Bullet Ant passives" note in this entry is superseded by item 24.)
24. **Bullet Ants species kit (draft).** Back-loaded power curve: weakest basics early, solid mid-game, dominant late. T1 Bullet Striker is about −10% vs a standard Striker, with no signature bonus and no military passives. The signature +15% switches on at T2 (Venom Striker), which also unlocks 24-Hour Agony (−12% attack and healing halved for 1 turn, refresh on a new hit, no stack) and Don't Touch (1 sting damage back to a melee attacker, once every 2 turns; nests only after T3). T3 Agony Striker unlocks Dread Reputation (−5% attack aura on T3 units only; a kill Shakes only 1 adjacent enemy, −1 move, for 1 turn). These military passives are nerfed from an earlier draft. Non-military passives: Canopy Foragers (+15% protein and honeydew gathering), Venom Refinement (War Chamber tier research costs 25% fewer secretions; upgrades are instant), and Hardened by Pain (each evolution grants permanent +1 attack and +1 HP, so a T1→T3 veteran beats a fresh T3). All numbers are proposals for balance sims. The Bullet Ant signature bonus starting at T2 is the exception to the usual signature-from-T1 rule.
25. **12-species roster; Red Ants renamed Fire Ants.** The design name of the aggressive Swarm faction is now **Fire Ants** (*Solenopsis invicta*); Ember Swarm / Sting Brigade / Red Tide stay, and the code faction id remains `red_ants` for now. The Species roster expands to 12, with columns for genus, signature role, worker size, weapon, real behavior, and gameplay hook. New design-only species: Weaver Ants (*Oecophylla*, Ranged/acid), Trap-Jaw Ants (*Odontomachus*, Striker), Exploding Ants (*Colobopsis explodens*, Defense specialist), Turtle Ants (*Cephalotes*, Heavy/fortress), Matabele Ants (*Megaponera analis*, Raider), and Tawny Crazy Ants (*Nylanderia fulva*, Swarm/detox). Role tally: 3 Swarm, 2 Striker, 2 Raider, 2 Ranged, 2 Heavy, 1 Defense specialist. Crazy Ants hard-countering Fire Ants is a deliberate, biology-grounded exception to the soft-counters principle (LeBrun et al., *Science* 2014), proposed for balance. Real-rivalry flavor and runner-ups (Bull Ants, Driver Ants, *Polyergus*, Honeypot Ants, Argentine Ants) are listed, with sources.
26. **Production (Labor).** Each nest generates Labor points and runs its own project queue (max 5). Resources are paid at start; Labor is build time; leftover Labor rolls forward. A tapped larva *is* the unit project and is shown as a cocoon with a progress ring; when Labor fills, the unit pops out in the chamber (this replaces "grows N turns"). Upgrade time is 4 Labor, not 1 turn. Bullet Ants' Venom Refinement is "upgrades cost half the Labor," not instant. All Labor numbers are placeholders. Swapping, refunds, combat Labor penalties, and pacing targets are in §5.7.
27. **Resource loop.** Protein comes from prey nodes (hold 12, respawn elsewhere after 8 turns), hunts (+3), and enemy bodies. Honeydew comes from aphid herds (2/turn, max 10), nectar flowers (hold 8, return after 6 turns), and Great Tree sap. Secretions are not gathered: each nest converts 1 protein + 1 honeydew into 1 secretion per turn (toggleable); the War Chamber adds a second slot. Gathering is a load-and-return trip (worker carries 2, replete 6 honeydew at half speed; workers move 2 hexes/turn, 3 on own trail). Foraging workers do not add Labor. Design intent: protein is war fuel, honeydew runs the colony, secretions are the planned bottleneck. Upkeep is specified as honeydew (OPEN: or the species' main food). Material stays as-is. All numbers are placeholders. Today's code differs (in-place node regen, instant harvest, worker speed 3, half-MP trails, no secretions).
28. **Three victory paths (supersedes four).** The only wins are (1) **Domination**, capital and satellite model: you must capture **all** enemy capital queens, not just one; a captured queen eliminates that colony and the attacker takes its capital; (2) **Pheromone**: hold **50%+** (more than 50%) of map influence, centered on the central Great Tree, then a 10-turn fuse (timer) if nobody disrupts the hold; opponents can upgrade pheromone output to contest it; (3) **Knowledge / Evolution**: research the entire evolution tree, then survive a 10-turn fuse if nobody destroys your progress. The stand-alone culture / Supercolony win and the Great Tree economic win are removed as win paths; culture tools fold into Pheromone; the Tree remains a node and side-reward hub. There is no majority-hold-of-chambers rule. Everyone can see when a player is close to a win. Turn 80 remains the hard cap. OPEN: (a) is highest score still the winner at turn 80? (b) is Knowledge progress destroyed by capturing the Living Lab / capital? (c) what happens to satellite nests when their capital falls?
29. **AI under threat.** Alert at an enemy within 3 hexes of the center hex; crisis when an enemy is inside the nest. All species: recall fighters within 6 hexes, fire Alarm Pheromone, jump the queue to emergency T1 warriors, switch workers to Tend. Species overlays: Fire Ants swarm out and never retreat; Sugar Ants evacuate (bud a minor queen, Scent Masking); Army Ants counter-raid (proposed: move the queen once per match); Bullet Ants' Strikers dive, nest Don't Touch if T3 is researched; Leafcutters turtle up with ranged on the center hex and Digger Cave-Ins; Giant Amazonian Heavies hold the line (idea: a new breeder after 3 turns, once per match). Other design-only species use the shared rules until their kits exist. A threatened rival queen gets +30% targeting weight.
36. **Fixed hand-crafted map.** One map for every match: rivers, chambers, and nest starting spots are identical; the Great Tree is fixed at the center. Protein and honeydew nodes (prey, aphid herds, nectar flowers) are randomly seeded from the match seed, so the board shape is the same but those resources move. Material stays on the fixed map. (Size, start seats, and the lane rule were later closed by item 41; `map.ts` / `worldFactory.ts` still generate a noise landform today — that change is documented, not coded, in this pass.)
37. **Simultaneous combat.** Both sides deal damage at the same instant; no attacker-first advantage. Retreating or disengaging from melee grants the other side a parting shot at half strength. Soft counters, Phalanx, 2-attackers-per-tunnel-hex, Don't Touch, and ranged no-counterattack are reconciled in the combat section (they modify the simultaneous pools or define melee vs. 2-hex fire; they are not initiative). Code today already soaks from pre-battle HP but applies `COUNTER_MULT = 0.8` to the defender unless guarding — that attacker advantage must go. No parting shot exists in code.
38. **Fuse wording (victory consistency).** The three paths are unchanged in substance. Pheromone: hold **50%+** (more than 50%) influence, centered on the Great Tree, for a 10-turn **fuse** (timer). Knowledge / Evolution: complete the evolution tree, then **survive a 10-turn fuse**. Domination: capture all rival capital queens. "Fuse" is used alongside "timer."
39. **Trade routes are essential.** Nodes are evenly spread but unevenly rich; every start has some nearby types but is missing at least one, so players must trade. (The exact lane rule — same total value, one RICH nearby, not all types, proposed strategy pairings — is in item 41.) A route opens only on a fully explored path between nests (no fogged gap). Raiding or blocking a supply line interrupts or steals cargo and cuts route income while blocked. Trail Runners, repletes, +1 favor per open route, and cargo theft remain. The Great Tree economic win is gone; trade still feeds Pheromone, Knowledge, and side rewards, and is not itself a win.
40. **Pheromone influence is Civ 6 religion.** A dedicated unit, **Scent Bearer** (PROPOSED name; absorbs the older Emissary), is trained in the Scent Gallery, travels the map, and lays pheromones on tiles and other colonies' nests, converting influence toward you. Influence share is weighted tile control, with extra weight on the Great Tree and on converted nests (conversion is identity, not ownership). Nests and the Tree emit passive pressure in a radius. Counterplay: rival Bearers, killing Bearers, Scent Masking (free and stronger as incoming-pressure reduction for Sugar Ants), and a **Scent Warden** (PROPOSED inquisitor-like purge on your own tiles). The 10-turn fuse pauses (does not reset) if share falls to 50% or below, or if a rival takes majority on the Tree hex. Quiet Takeover keeps a converted nest's original look until victory; double-weight is proposed but not the default. All numbers are placeholders. This closes the influence-is-undefined gap except for those numbers.

41. **Resource lanes and the v1 map asset.** Resources are spread evenly but randomized in richness. Every start gets the **same total resource value** and a **different mix**: at least one **RICH** resource nearby, but not all types; trade covers the rest. Richness nudges a strategy lane (pairings **PROPOSED**: rich protein → military; rich honeydew → economy, trade, and Pheromone; rich fungus/sap/lab inputs → Knowledge). The fixed map is now actually built as `docs/design/map/colony_map_v1.json` (plus a deterministic generator/validator and a PNG preview): a **41×37** odd-q pointy-top rectangle, Great Tree at `(20, 18)`, 12 start slots on the cube ring of radius 14 at equal BFS 14 from the Tree, six symmetric river arms with fords and leaf-bridges. 3 colonies use S0/S4/S8 (nearest rival 21); 4 use S0/S3/S6/S9 (nearest rival 21); 5 use S0/S2/S5/S7/S10 (nearest rival 14, with S0 having two rivals at 14 — the documented 5-player imbalance, because 72° will not land on this 12-slot ring). This closes the "no map asset," map-size, and 3/4/5-start-seat questions. Still OPEN: exact richness values, the 3/4/5 lane-assignment table, starter chamber shells, and exact material-node hexes. Game code is unchanged in this pass; a later coding pass would load the JSON in `map.ts` / `worldFactory.ts` instead of generating a new landform.

42. **Map v2 and water as a control resource.** The documented map is now `docs/design/map/colony_map_v2.json` (v1 kept for history): the same 41×37 odd-q board and 12-slot start ring, but with meandering 1–2-hex rivers, tributaries, a few springs and ponds, more rock and root clusters, and narrow ford / leaf-bridge chokepoints. Validator (unweighted BFS): every start is 14 from the Tree; 3 colonies nearest-rival 23; 4 colonies 21; 5 colonies 14, with S0 having two rivals at 14. Water is a **control** resource, not a carried stockpile (all of this PROPOSED; every number a PLACEHOLDER): wet hexes next to rivers, springs, and ponds make aphid and fungus nodes richer (+50%); holding a spring, pond, or ford (a unit, or a Scent majority) grants a per-turn bonus (+1 honeydew, or Labor at a nest linked to that water); Diggers can dig an **Irrigation Tunnel** (Labor per hex) from a river or spring to the nest so the nest is watered (+1 Labor / a fungus-Knowledge input / a brood-meter boost — pick a default later); enemies can cut the channel; whoever holds a ford can tax or block a trade route that crosses it; breaching a channel might flood an adjacent enemy tunnel for a few turns (OPEN, limited, not in the first slice by default). Fire Ants can raft across one water hex (real *Solenopsis invicta* biology); Leafcutters and Sugar Ants get mild wet-fungus / wet-aphid leans; an Army Ant body-bridge is flagged OPEN. Water feeds the Knowledge and Pheromone lanes and is not a fourth win path. Game code is unchanged in this pass.





