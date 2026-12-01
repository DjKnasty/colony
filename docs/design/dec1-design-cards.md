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
| Victory | **Domination only**: last colony standing (queen death eliminates a colony; killer captures the nest). Safety net: highest **score** at turn 80. | Four victory paths: military, culture (pheromone), economic (Great Tree), and speciation — plus the turn-limit score fallback. |
| Fog of war | None. Either player can flip to the underground layer and see every nest and tunnel. A render comment marks fog as a future extension. | Fog of war. Rival tunnels are hidden from the surface by default. |
| Egg rate | **Flat**: the queen lays about 1 egg a turn (faction bonuses and a Nursery `eggs` bonus can add more) up to a larvae cap of 6, +4 if a Nursery is built. Eggs stop if the queen dies. | **Food-driven growth**: more of your species' main food supports a higher egg rate, rather than a flat drip. |
| Guard Post | Exists in `app/src/data/chambers.json`: 6 material, max 2, `tile_defense: 3`, `entrance_defense: 1`. | **Removed entirely.** No chamber grants a passive stat buff. |
| Pantry Satellite | Just a Sugar Ant chamber: +20 food cap and +1 sugar a turn. | The GDD/faction design is a hidden satellite stash and Crumb Scout launch point, not a generic storeroom. |
| Nest founding | Nuptial Flight is a tech in `techs.json`. Founding rules in the slice are still thin. | Only a **Young Queen** founds a new nest, via **Nuptial Flight**. Diggers cannot found nests. Sugar Ants found by **budding minor queens**. |
| Resources | Ledger is sugar, protein, material, larvae, knowledge. Scent lives on tiles. | Design also uses **secretions** (caste evolution, some abilities, Scent Gallery, War Chamber) and **Genome points** (speciation only). Neither exists in code. |
| Training / larvae | Silent Dawn egg tick; larvae are only a ledger number; new ants appear in the Royal Chamber. One static decorative brood-pile prop. No War Chamber. | The queen lays **visible larvae underground** in the Royal Chamber, or the Nursery once built. You tap a larva to pick its caste; it grows in place and pops out instantly in that chamber. There is no top-bar larvae counter and no decorative brood pile. |
| Defense | Soldiers plus the Guard Post armor bonus. Chambers.json also has Venom Gallery (trains/refills Bullet Strikers) and Raft Chamber (flood immunity). | Defense is units and unit abilities only. No defensive buildings. |

---

## Core design principle: side rewards on every track

Every victory track gives **small ongoing bonuses along the way**. Investment is never wasted if you later abandon that victory: **earned bonuses are kept**. Early steps are cheap and strong; later steps are expensive and victory-focused. Side rewards **never add progress to another track's victory** (a culture bonus must not advance Great Tree or Speciation completion, and so on).

This is meant so a player can dip into a path for useful perks without being locked into finishing it, while the expensive end of each track still exists to actually win.

### Status by track

| Track | Status | Side rewards |
|---|---|---|
| **Pheromone** (culture / Supercolony) | Already specified | Trail vision under fog; a movement bonus on your trails; faster Emissaries; Tree-root spread (scent can travel along Great Tree roots). |
| **Economic / Great Tree** | Mostly specified | Milestone rewards at **10% / 25% / 40%** of the economic victory (the *contents* of those rewards are still TBD); Tree quest perks; **+1 favor per trade route**. |
| **Military / Caste Evolution** | Partly TBD | **Proposed:** Tier 2 unlocks **Forager Escort** (safer caravans). Tier 3 grants **+1 protein from hunts**. Confirm or replace at review. |
| **Speciation** (evolution victory) | TBD | **Proposed, worker-only lab steps** — these never buff combat units: (1) **Efficient Foragers:** +1 per gathering trip. (2) **Skilled Diggers:** builds and tunnels 1 turn faster (minimum 1). (3) **Lean Metabolism:** worker upkeep 0.25 → 0.15. (4) **Hardy Brood:** brood meter +15%. |

Caste Evolution's proposed escorts and hunt bonus are military-track perks; they do not grant Genome points or Speciation progress. Speciation's proposed lab steps help workers, digging, upkeep, and brood only. That matches the clarified separation rule in section 3: **Speciation never buffs combat units.**

**Naming note:** on the call Thomas said **"Specialization track."** He later confirmed that was a mispronunciation of **Speciation** — the same evolution victory track, not a fifth path.

## Match pacing

One match is **one continuous age**. There are **no era transitions**: no age change, reset, or new rules mid-game. The model is a **single era of Civilization 6 at standard speed**.

| Marker | Rule |
|---|---|
| Length | **50–80 turns** total. |
| **Turn 50** | Earliest expected victories. All four victory tracks are tuned so they can complete from here (Great Tree fruits at turn 50). |
| **Turn 80** | Hard cap. If more than one colony is still alive, the highest score wins. This matches `TURN_LIMIT = 80` in `app/src/sim/systems/victory.ts`. |

**Rhythm table** (targets for how a match should *feel*, not formal phases and not a mid-game rules change):

| Turns | What should be happening |
|---|---|
| 1–15 | Scout; build the Nursery and Food Chamber; raise the first workers. |
| 15–35 | First Young Queen / second nest; War Chamber or Living Lab; first trade. |
| 35–50 | Tier 2 castes; scent push; Great Tree milestones; first wars. |
| 50–80 | Victory pushes. Great Tree fruits at turn 50. |

**Tech groups** such as Founding and Expansion are **research groupings**, not eras. Unlocking a group does not change the age or rewrite the rules.

**Balance target:** most matches should end between turns 50 and 80. Current 5-colony sims have a **median of turn 57**.

## 1. Current win rules (what the game does today)

A match is 3 to 5 colonies (player picks; default 4).

- **Domination:** a colony is eliminated when its queen dies (killed in her Royal Chamber, or starved). The killer captures the nest (tunnels take the victor's scent; about 75% of stores are plundered). Capture every rival Royal Chamber — last colony standing — to win. If your own queen dies, you lose at once.
- **Score safety net:** if more than one colony is still alive at **turn 80**, the highest score wins. Score is based on living ants, chambers, known techs, and kills. See **Match pacing** above: turn 50 is the earliest expected victory, turn 80 is the hard cap (`TURN_LIMIT` in code).

There is no culture, economic, or speciation victory in the current build.

---

## 2. Four proposed victory paths

The December 1 work keeps Domination and adds three alternative wins, so a player can finish without a last-man-standing war. They compete for the same limited resources (larvae, food, material, secretions, time), but they do not share a finish condition.

### 2.1 Military — Domination

Unchanged in spirit from today's rules: kill or capture every rival queen / original Royal Chamber. The new military **progression** is **Caste Evolution** (section 3), which makes better combat units for both attack and defense. Caste Evolution is **not** a victory condition.

Attackers who go underground still have to scout, dig quietly, and strike before they are traced. Defenders answer with units (Doorkeepers, Tremor Sentries, soldiers) and unit actions (Acid Spray, Cave-In, Sticky Venom), not buildings.

### 2.2 Culture — pheromone Supercolony

Win by making your scent the dominant identity across the map: influence borders, demoralize rivals inside your scent field, and convert nests that are saturated with your scent.

- **Scent Gallery** is the culture building. It spends **secretions** (the same scarce resource as caste upgrades and some abilities), so a heavy culture push trades off military evolution and some defense tools.
- **Scent Masking:** tunnels soaked with your colony's scent register only as faint signals to rivals, never clear ones. This is how a culture player sneaks an Emissary or a quiet route through.
- **Sugar Ants** get Scent Masking for free. Nestmate recognition by smell is their specialty. Their unique path, **The Hidden Supercolony**, still fits: nests taken by Quiet Takeover count double toward Supercolony progress and can keep their original owner's look until the victory is declared.

Real basis: colony identity is chemical. Trails, borders, and "are you one of us?" are all scent.

### 2.3 Economic — the Great Tree

Win by developing and holding the **Great Tree**, a unique map landmark that is the richest food and sap source on the board. This is the economic victory: you do not have to wipe rivals if you can secure the tree's economy and meet the hold/development requirement (exact threshold is an open question).

**Resource economy (proposed):**

| Resource | Role |
|---|---|
| Sugar / honeydew | Worker upkeep, movement, budding (Sugar Ants), some abilities |
| Protein | Brood, especially soldiers and evolved castes |
| Material | Chambers and digging |
| Secretions | Caste Evolution, War Chamber, Scent Gallery, Sticky Venom and similar abilities |
| Knowledge | Ordinary research, and one of two speciation currencies |
| Genome points | Speciation victory only (see sections 2.4 and 3) |
| Larvae | Population; every new ant costs a larva |
| Scent | Trails, borders, culture victory (on tiles, not a stockpile) |

A new worker costs **1 larva + 1 honeydew** (sugar). Chambers generally cost **6–10 material**.

The Great Tree also feeds the other paths without being a shared win condition — see section 2.6.

### 2.4 Speciation — the evolution *victory* (separate track)

The evolution **win** is **Speciation**: your colony becomes a new species. It is **not** the same thing as evolving stronger soldiers. ("Specialization" on the call was a mispronunciation of Speciation, confirmed as the same track.) Side rewards on this track, if any, are worker-only and never buff combat units.

| Step | What you do |
|---|---|
| **Living Lab** | The speciation building. You spend **Knowledge** and feed the lab non-combat inputs. |
| Lab inputs | Fungus, honeydew, **Great Tree sap**, and studying neutral species. These produce **Genome points**. |
| **Breakthrough Chamber** | The final project. You must **hold it for 10 turns**. |
| If it is raided | The 10-turn countdown **pauses** (it does not complete, and it should not be completable by fighting). Protect it with units, not a building bonus. |

**Hard separation from military evolution is mandatory.** The rules are in section 3.

### 2.5 Side-by-side comparison

| | Military (Domination) | Culture (Supercolony) | Economic (Great Tree) | Speciation (evolution win) |
|---|---|---|---|---|
| How you win | Eliminate every rival queen / original Royal Chamber | Your scent dominates nests and borders | Develop and hold the Great Tree | 10-turn Breakthrough hold after Living Lab work |
| Main building | **War Chamber** (trains evolved fighters) | **Scent Gallery** | Tree camps / foraging infrastructure around the tree (open details) | **Living Lab**, then **Breakthrough Chamber** |
| Currency | Protein + secretions (for caste tiers); larvae for armies | Scent + secretions | Food, material, sap, trade | **Knowledge + Genome points** |
| How you earn it | Fighting, training, upgrading units | Spreading and maintaining scent | Foraging, trade, holding the tree | Non-combat lab work only |
| Typical species lean | Fire Ants, Army Ants, Bullet Ants | Sugar Ants | Leafcutters, trade-heavy play | Leafcutters and research-leaning play |
| Counterplay | Trace the raid, Cave-In the tunnel, meet them with units | Scent Refresh, Nestmate Recognition, killing galleries | Contest the tree, raid trade routes (replete ambushes) | Raid the Breakthrough Chamber so the hold pauses |

A player can work on more than one path, but every larva, secretion, and turn spent on one is not spent on another.

### 2.6 The Great Tree as a cross-victory hub

The tree is the economic win object, but it is also a **shared map prize** that helps the other paths without collapsing them into one:

- **Economic:** controlling the tree is the victory itself.
- **Speciation:** Great Tree sap is a lab input for Genome points. You can use sap without winning the economic path.
- **Culture:** trails and scent around a famous landmark help Supercolony spread; they do not complete Speciation or Domination.
- **Military:** the tree is a place worth fighting over (food, sap, and denying it to others). Winning a battle there does not grant Genome points or a culture win.

### 2.7 Inter-colony trade — Trail Runners and repletes

Colonies can trade along surface trails (and quiet underground routes) using:

- **Trail Runners** — fast workers that carry goods between nests or to the Great Tree.
- **Repletes** — living storage ants (honeypot-style) that move or park food. A loaded replete on a trade route is a tempting ambush target.

Trade supports the economic path and can feed a lab (honeydew, fungus, sap) or a Scent Gallery, but trade volume does not itself win Speciation or Domination. Because Listening Posts and Ambush Galleries were cut, catching a replete ambush is a **unit** job: station soldiers or a Tremor Sentry along the route.

---

## 3. Caste Evolution and Speciation must never collapse into one track

This was a hard requirement from the later call. Capture it as a rule, not a suggestion.

**Caste Evolution** is how you get better military units (offense and defense).
**Speciation** is a victory condition on a completely separate track.

| | Caste Evolution (military progression) | Speciation (victory) |
|---|---|---|
| Building | **War Chamber** | **Living Lab**, then the **Breakthrough Chamber** |
| Currency | Protein + secretions | Knowledge + Genome points |
| How you earn it | Training and upgrading fighters | Research plus **non-combat** lab inputs: fungus, honeydew, Great Tree sap, studying neutral species |
| Finish | Strongest army (helps you fight; does not win by itself) | The 10-turn Breakthrough hold |
| What it does | Unlocks stronger unit types | You become a new species and win |

**Separation rules (all of these must hold):**

1. Caste tiers give **zero** Genome points.
2. Kills and battles give **zero** Knowledge toward Speciation and **zero** Genome points.
3. Genome points come **only** from non-combat lab work.
4. Speciation techs **never** buff **combat** units. Worker-only lab side rewards (Efficient Foragers, Skilled Diggers, Lean Metabolism, Hardy Brood) are allowed; they must not improve soldiers or other fighting castes. See the side-rewards principle above.
5. The two tracks share **no** currency, **no** building, and **no** tech.

A pure military build — even one that reaches Super-Major or Red Tide — cannot accidentally or deliberately complete the Speciation victory. A player may invest in both, but progress never crosses the line.

### 3.1 Caste Evolution details

The full **Military Tree** and **Unit progression ladder** are in the next sections. Under the **Rome model**, every species can unlock all four military roles (Swarm, Heavy, Striker, Ranged), with one **signature** role that is stronger and unique. The Nursery still trains only a weak, defense-only generic Soldier (plus workers and utility castes). The signature **Tier 1 warrior** is trainable the moment the **War Chamber** is built, with no research. Standard-role T1s take a small unlock (proposed 4 protein + 2 secretions). T2 is 10 protein + 6 secretions per line; T3 is 20 protein + 12 secretions and requires T2. Existing fighters upgrade one tier for 2 protein + 1 secretion and 1 turn. Upkeep is 0.25 / 0.5 / 1 food by tier. The in-game Ember Swarm / raft faction is now named **Fire Ants** (*Solenopsis invicta*); they share the **Swarm** signature with Sugar Ants (aggressive vs evasive). The code faction id remains `red_ants` for now. **Giant Amazonian Ants** (*Dinoponera*) are a design-only Heavy signature; the roster now has 12 species, of which the 6 newest are also design-only.

## Military Tree

This is military *progression* (Caste Evolution), not a victory condition. It must stay separate from Speciation (section 3). **Names and numbers in this section are a first draft for balance sims.**

### Unlock, costs, upkeep, upgrades, side rewards, separation

| Rule | Detail |
|---|---|
| **War Chamber** | Costs **10 material + 4 secretions**. Building it immediately lets you train your species' **signature Tier 1 warrior**, with no research. |
| **Train a unit** | **1 larva + 2 protein + 1 honeydew** at Tier 1 (same for signature and standard). |
| **Unlock a standard role's T1** | Proposed **4 protein + 2 secretions**, so the signature role is the natural opener. |
| **Unlock Tier 2** | **10 protein + 6 secretions**, one-time per caste line (signature or standard). |
| **Unlock Tier 3** | **20 protein + 12 secretions**, and Tier 2 already done, one-time per caste line. |
| **New fighters** | Hatch at the currently unlocked tier of the chosen role line. |
| **Upgrades** | An existing fighter upgrades **one tier** along its own role line in the War Chamber for **2 protein + 1 secretion**, and takes **1 turn**. The older veteran / elite upgrades fold into this tree. |
| **Upkeep** | Per fighter, by tier: Tier 1 **0.25 food**, Tier 2 **0.5 food**, Tier 3 **1 food**. (This includes the standard Ranged line.) |
| **Side rewards** (kept even if you never finish a domination win) | **Tier 2** unlocks **Forager Escort** (safer caravans). **Tier 3** grants **+1 protein from hunts**. These do not grant Knowledge or Genome points. |
| **Separation** | No tier unlock, tier upgrade, or kill gives Knowledge or Genome points. Speciation techs never buff **combat** units. The two tracks share no currency, building, or tech. |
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
2. **Venom Refinement:** War Chamber tier research costs **25% fewer secretions**, and upgrading an existing ant is **instant** (normally 1 turn).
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
- The cheap **1-turn upgrade** (2 protein + 1 secretion) lets a player pivot fast along a line.
- Scouting and underground stealth make "what's the enemy building?" a real question.
- Ranged needs melee in front of it, so a pure turret line is incomplete.

### Units-only defense interplay

Nothing in this tree is a building that attacks or grants a passive armor buff. Defense at every stage is units:

- **Early:** Nursery Soldiers, Doorkeepers, Alarm Pheromone, units popped out in the brood chamber and moved up through the center-hex exit, the 2-attackers-per-tunnel-hex terrain rule.
- **Mid:** Phalanx, Trap-Jaw Pickets, Acid Spray, Sticky Venom, Tremor Sentries, first Tier 2 castes (including ranged living turrets on the center-hex choke, and Forager Escort on the trade routes you are defending).
- **Late:** Tier 3 fighters, Burst Guards, Digger Cave-Ins, and the same unit abilities — paid for with larvae, protein, and secretions.

A War Chamber is a *trainer*, not a turret. If it is empty, it does nothing in a fight.

---

## 4. Fog of war

In the design, the map is not fully visible.

- **Surface:** you see terrain, your units, and whatever your ants have vision on. Rival interiors are hidden until scouted.
- **Underground:** **rival tunnels are fully hidden from the surface by default.** You never see another player's nest layout just by flipping layers.
- **Today's build has no fog**, so this entire section arrives with the fog-of-war work. Detection and stealth rules below depend on it.

Passive clues and detection units are in section 7.

---

## 5. Base building and growth

### 5.1 Core structures

The original December 1 base-building card listed **eight** core nest structures, including a **Guard Post**. Thomas rejected armor-bonus chambers, and the final override also **cut the Guard Gallery** that had briefly replaced it.

**There are now seven core structures, plus one free slot.** Buildings only **produce or deploy ants**, or support a victory path. No building attacks on its own, and no chamber grants a passive combat stat buff (no +armor, no +25% defense, no Queen's Guard +50% from a chamber).

| Structure | Cost | Role |
|---|---|---|
| **Royal Chamber** | Starting (not built) | The queen's home. Losing it eliminates the colony (Sugar Ants remain the exception: many minor queens / no single knockout capital). |
| **Nursery** | 8 material | Once built, this is where the queen lays visible larvae (until then they are laid in the Royal Chamber). You tap a larva underground to pick a **utility or early-defense caste**: workers, scouts (Crumb Scout for Sugar Ants), repletes, Diggers, Doorkeepers, Tremor Sentries, or a weak **defense-only generic Soldier**. Species T1 warriors are trained only after the War Chamber is built. Finished units **pop out instantly in that chamber**. The Nursery also speeds brood development and can still raise the larvae cap (growth effects, not combat buffs). |
| **Food Chamber** | 10 material, 3 turns | +2 of your species' main food per turn (Leafcutter Fungus Garden, Sugar Ant honeydew, and so on — same slot, species skin). |
| **Granary** | 8 material in today's data (keep until reviewed) | Food storage and siege endurance. |
| **War Chamber** | 10 material + 4 secretions | Unlocks the Rome-model combat ladder: the signature T1 warrior is trainable immediately (no research); each standard role's T1 takes a small unlock; T2 and T3 unlock per line. Existing fighters upgrade one tier here (2 protein + 1 secretion, 1 turn). New units still **pop out in the chamber where they grew**. An optional **rally point** can auto-march them afterward (see below). |
| **Scent Gallery** | Secretions (exact cost open) | Culture / Supercolony building. |
| **Living Lab** | Open | Speciation building; leads to the Breakthrough Chamber. |
| *(free slot)* | — | Was Guard Post, then briefly Guard Gallery. Both cut. Open for a later non-defensive building if needed. |

**Where new ants appear, and the War Chamber rally point:** On the turn a larva finishes, the unit **pops out instantly in the chamber where it grew** (the Royal Chamber, or the Nursery once built). It never appears already standing on a rally hex.

The War Chamber **does** have a rally point, as an **optional auto-move** (this closes the old open question). If a rally point is set, newly popped-out units **march there automatically**. If it is unset, they **stay hidden underground**. That preserves the stealth choice (surface enemies cannot see what you are building) without forcing micromanagement. From there, the route up to the nest's **center hex** is the exit to the surface, and a natural choke.

Species-unique production buildings already in data (Venom Gallery for Bullet Strikers, Raft Chamber for Fire Ant flood rafts, Fungus Garden as a Food Chamber skin, Army Ant Bivouac) stay in their faction kits so long as they **train, store, or enable movement** — not as turrets or armor buffs. The Venom Gallery already has no defensive bonus, which matches this rule.

### 5.2 Suggested build order

1. **Nursery** first (larvae are laid there, development is faster, and you can start choosing castes underground).
2. **Food Chamber** (10 material, 3 turns, +2 main food / turn) so growth can accelerate.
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
2. **Choosing a caste.** Each larva is a clickable entity on the underground map. Tapping it (while you are underground) lets you pick the unit it becomes and pays the cost. Example: a species Tier 1 warrior (or the Nursery's generic Soldier) costs **1 larva + 2 protein + 1 honeydew**.
3. **Growing in place.** The larva stays in that chamber and develops for the required turns, with a turns-left countdown shown on it. A Nursery speeds development (it subtracts a turn, as today).
4. **Pop-out.** On the turn it finishes, the unit **pops out instantly in that same chamber**.
5. **Stay hidden or go up.** The player may **keep it underground** — surface enemies cannot see what you are building — or **move it up** via the route to the nest's **center hex**, which is the nest's exit point to the surface. If a War Chamber **rally point** is set, the new unit marches there automatically after it pops out; if the rally is unset, it stays hidden in the chamber.

There is **no top-bar larvae counter** and **no decorative brood-pile prop** (including no x4 badges). Those are removed from the design.

**Implications.** Because new units are built underground, **counter-scouting matters**: a Tremor Sentry or a digging scout can reveal that a rival is raising troops. The **center hex** is the only way out to the surface, so it is a choke point you can hold or that a raider can camp.

**Brood raiding.** An enemy unit that reaches the underground brood chamber (Royal Chamber or Nursery) can carry off 1 larva per turn, which then hatches for them. (Tschinkel 1992 brood raiding; see the biology brief.)

**What today's code does instead:** eggs are a silent Dawn tick, larvae exist only as a ledger number, new ants appear in the Royal Chamber, and a single static decorative brood-pile prop sits in the nest. None of the visible-larva loop above is implemented.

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

Strong defense pulls from offense and culture because secretions and larvae are shared.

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

- **Military:** attackers scout, dig quietly, and strike before they are traced. Defenders listen, rally units to the path, and Cave-In if they have a Digger in reach. Killing the queen still eliminates a colony.
- **Culture:** Scent Masking keeps your routes faint. A stealthy Emissary or Sugar Ant infiltration is the culture player's underground tool.
- **Economic:** Tremor Sentries and soldiers, not posts, watch trade routes for replete ambushers.
- **Speciation:** the Breakthrough Chamber is a raid target. A Sentry and a standing force nearby are the insurance; a raid **pauses** the 10-turn hold.

---

## 8. Open questions

1. **Free core-structure slot.** What, if anything, replaces the cut Guard Post / Guard Gallery? Leave it empty unless a non-defensive building earns the space.
2. **Food-to-egg curve.** How much extra main food should raise the egg rate, and what is the cap?
3. **Great Tree victory threshold.** How long must you hold it, and what "development" steps are required? How unique is the tree (one per map vs. rare)?
4. **Secretions and Genome points.** New ledger resources, or can secretions fold into an existing one without breaking the Speciation / Caste Evolution split? (Genome points must stay separate.)
5. **Genome point rates** and Living Lab cost — not specified on the call.
6. **Scent Gallery cost** and the exact Supercolony percentage / nest count needed to win.
7. **Is Tremor Sentry + dirt piles + nest vibration enough** now that the Listening Post is cut? If detection feels too weak, the answer should still be a unit or a tech, not a building.
8. **Cave-In in enemy tunnels.** Can a Digger use it offensively under a rival nest, or only as a home defense action?
9. **Phalanx, Trap-Jaw Picket, Burst Guard, Quiet Steps, Keen Antennae** — kept here as unit tactics / techs from earlier cards; confirm they are in scope.
10. **Army Ants and permanent buildings.** They still should not build a normal nest. How do Nursery / War Chamber / Living Lab map onto a bivouac, if at all?
11. **Pantry Satellite.** Rebuild the hidden launch-point design, or keep the current simple chamber until after this review?
12. **Breakthrough raid:** confirm pause (not reset, not reduced) when the chamber is attacked, and what "held" means if units are fighting on its hex.
13. **Fog of war priority.** Almost all of section 7 depends on it.
14. *(Settled — see decision log item 16.)* The War Chamber has an **optional rally point**: units still pop out in their chamber; if a rally is set they march there automatically; if it is unset they stay hidden underground.
15. **Plague Inc-style research** was discussed on the call as inspiration for non-military "spread to win" (culture / scent). No short summary was kept here beyond that pointer; expand if useful at review.
16. **Side-reward contents still TBD** for the Great Tree milestone *contents* at 10/25/40%, and for the four proposed Speciation worker-only lab steps. (Caste Evolution side rewards are specified: Forager Escort at Tier 2, +1 protein from hunts at Tier 3.)
17. **Quieter Fire Ant soldiers.** An earlier card asked whether Fire Ant soldiers can lower digging/movement noise (with or instead of the Quiet Steps tech). The design name is now **Fire Ants** (*Solenopsis invicta*); the code faction id is still `red_ants`, and there is no current `red_ants` rule-bend for this. Confirm it as a Fire Ant trait, keep it only as the Quiet Steps tech, or drop it.
18. *(Settled — see decision log item 22.)* The **Rome model**: every species can unlock all four roles (Swarm, Heavy, Striker, Ranged), with one signature role and standard versions of the rest. This replaces the earlier (a)/(c) lean.
19. *(Settled — see decision log item 23.)* **Fire Ants' signature is Swarm (aggressive).** They share the role with Sugar Ants (evasive Swarm). The old Ranged proposal is dropped. Ember Swarm / Sting Brigade / Red Tide are their signature line again.
20. *(Settled — see decision log item 23.)* **Raider is Army Ants' take on Striker**, which keeps the system at four roles.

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

