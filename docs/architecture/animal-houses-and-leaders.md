# Colony — Animal Houses, Leaders, and Recruitable Species

**Status:** Design proposal for owner and partner review. No gameplay migration is authorized by this document.
**Based on:** Expo gameplay branch at `37d2d8b`, and the species-independence architecture proposal in PR #3.
**Decision captured:** Playable leaders represent a broad animal house with access to multiple related animal types. This is **not** a lion governing ants, and it is **not** a civilization made from one animal type only.

## 1. The central gameplay choice

At match setup, a player picks:
1. An **Animal House** (civilization roster): e.g. Feline, Canine, Avian, Ant.
2. A **Leader within that house**: e.g. a Lion King or Tiger General for Feline; Wolf Marshal or Fox Diplomat for Canine.
3. Later, the player unlocks and recruits multiple **member species / animal types** belonging to that house, each filling useful roles.

A lion leader can command lions, tigers, cheetahs and leopards. A wolf leader can command wolves, dogs, coyotes and foxes. An eagle leader can command a curated group of birds. An ant queen can command red ants, leafcutters, army ants and other playable ant types.

**Leader != house != recruitable species != unit class.** These four concepts must be distinct in code and game rules.

A leader's traits affect the house's strategy, not the recruitable species' anatomy. The same house should feel different under different leaders, while its core roster remains recognizable.

This replaces the earlier *cross-house leader* interpretation. Cross-house leaders (lion rules ants) are **out of scope**. Multi-house empires may be considered later, but are not part of the present decision.

## 2. Humanoid fantasy, grounded in biology

Player factions are **anthropomorphic, intelligent societies** with governments, tools, weapons, research and organized armies; they retain species-specific capabilities (flight, scent, hearing, climbing, strength, social coordination, etc.).

All houses need practical strategic counters. An Avian army can fly, but grounded factions can research anti-air defenses, long-range weapons, shelter, terrain denial, and counter-intelligence. Do not give every animal the same capabilities. Every house needs viable ways to win, not identical combat statistics.

Set an explicit **gameplay scale convention** (tactical hex size and unit formation size) for insect-versus-mammal encounters before mixed-house battles are enabled. Do not silently assume a normal-sized lion is equivalent to one tiny ant. Proposed starting point: one unit token represents a *formation*, not one individual, with different counts per house; anthropomorphic art scale is stylized. Document the chosen rule and test aerial-versus-ground counterplay.

## 3. Animal house roster (early design candidates)

| House | Possible leaders | Recruitable types (examples; NOT all unlocked at start) | Identity |
| --- | --- | --- | --- |
| **Feline** | Lion King, Tiger General, Leopard Strategist | Lions, tigers, cheetahs, leopards | Heavy melee, stealth, pursuit, territorial control |
| **Canine** | Wolf Marshal, Fox Diplomat | Wolves, domestic dogs, coyotes, foxes | Pack tactics, pursuit, tracking, cooperation |
| **Avian** | Eagle Emperor, Owl Sage | Eagles, falcons, owls, corvids, ostriches | Air mobility, vision, reconnaissance, fast strikes, some ground roles |
| **Ant** | Queen Ember, Leafcutter Matriarch | Red ants, leafcutters, army ants, weaver ants | Swarm logistics, tunnels, specialized workers, fortification |

These are **game-design houses**, not a claim that every grouping is the same biological taxonomic rank. Felidae, Canidae, and Formicidae are families; birds are a broader class (Aves). Because 'all birds' is vastly broader than 'all cats', each house must have a **curated roster and comparable strategic breadth** rather than automatically receiving every species at launch. Domestic dog breeds should normally be cosmetic/subclass variations, not hundreds of separate units.

Avoid stereotypes that turn a house into a single strategy; each leader should offer a viable alternate playstyle.

## 4. Recruitment and progression

- Start with 1–2 core species / types and a small set of core unit classes.
- Unlock other *same-house* types through research, exploration, settlement development, alliances **within the house**, or controlled strategic objectives; exact route is a balance decision.
- A species unlock grants a new **recruitment profile**, not a free army.
- Keep animal type identity separate from unit role: e.g. tiger **assault** and tiger **defender** can share biology but use different training/equipment.
- Support *per-house recruitment constraints*: an ant ruler does not biologically lay tiger eggs; an Ant House can incorporate distinct ant settlements or castes from its member types. Avoid making a single ant queen magically produce every separate ant species. Biological reproduction and political recruitment are separate rules.
- Consider 4–6 recruitable types per house for initial design/testing, but ship the smallest balanced set. Do not implement the full roster until match gameplay is robust.
- Leaders should have 1 defining passive, 1 situational ability, 1 tangible drawback or opportunity cost, and an AI personality. These values are **design targets**, not final balance numbers.

## 5. Proposed data boundaries (not yet a schema migration)

- `HouseDef`: id, display name, roster allowlist, shared traits, technologies, settlement capabilities and optional house starting rules.
- `LeaderDef`: id, eligible_house_ids, identity, traits, ability effects, strategic preferences, constraints.
- `SpeciesDef` / `AnimalTypeDef`: biological movement modes, anatomy, senses, population/recruitment model, movement layers, diet, special strengths and weaknesses.
- `UnitDef`: species/type id, role, training/equipment, tactical stats, costs, prerequisites.
- `CivilizationState`: house_id, leader_id, government_id, unlocked_type_ids, population and settlement model state, units, resources, diplomacy and victory state.

The existing `factions.json` currently treats Red Ants, Leafcutters, etc. as competing single-faction identities. They should **not** be destroyed or collapsed now: preserve the 5-ant-faction gameplay and saves as the current **M1 regression baseline**. After the new model is approved, map the old faction IDs through a compatibility adapter/migration, and decide whether they become Ant House subfactions, leaders, or selectable scenarios. Do not merge an unreviewed data migration.

The species-independence proposal in PR #3 is useful but needs to be updated: a `SpeciesDef` alone is **not** the selectable civilization. Add the `HouseDef` and `LeaderDef` levels *above* species; also separate biological leader/reproduction roles from the player-selected political or military leader.

## 6. Example combination tests

**Feline House + Lion King**: start with lion guardians and cheetah scouts. Lion leader leans toward morale and territorial conquest; later unlock leopard infiltrators and tiger shock troops.

**Feline House + Tiger General**: same house eligibility and recruitable types, but military bonuses reward elite assault and tactical positioning instead of morale. This should play differently from Lion King, not simply have +10% damage.

**Canine House + Wolf Marshal**: start with wolves and a second canine type; leadership rewards encirclement and coordinated pursuit.

**Ant House + Queen Ember**: begin with a small set of ant types; the leader rewards population/logistics but does not bypass species-specific brood rules. Existing Red Ants gameplay remains unchanged until planned migration.

**Avian House + Eagle Emperor**: flight and sight offer real benefits, but require supply/landing and have credible ground/anti-air counters. An opponent that invests in anti-air and terrain control must be able to contest an Avian stronghold.

## 7. Acceptance criteria before implementing the broad roster

1. For any house, switching between two eligible leaders preserves the recruitable species pool but changes its strategy meaningfully.
2. A leader from the wrong house is rejected at match setup (unless a future cross-house mode is intentionally introduced).
3. A species cannot be recruited until it is in the selected house's eligible roster and satisfies the game's unlock requirements.
4. Existing Red Ant vs. Leafcutter gameplay, saved games, and determinism tests remain unchanged at M1.
5. Species-specific biology, reproduction, and settlement rules do not leak into the generic `CivilizationState` turn loop.
6. At least one test match demonstrates a viable ground-vs-air counter strategy without removing the Avian advantage.
7. UI is mobile-first: choose **House -> Leader**, show starting roster and locked species, and avoid presenting every species as a cluttered menu at game start.
8. A two-leader / one-house prototype proves that leader choice changes actual AI and gameplay outcomes; avoid leader portraits with cosmetic stat modifiers only.

## 8. Development order and ownership

1. Finish and verify the existing Expo gameplay PR #2 on-device, reviewing the newest commits rather than the original PR description.
2. Review/rebase PR #3's species-independence proposal against the current Expo head and update its decision list to account for animal houses, leaders and stylized humanoid units.
3. **Before an invasive refactor**, add a non-breaking, data-only proof of concept for one house with two leaders and a shared roster, plus tests for roster eligibility.
4. Build the generic house/leader selection UI behind a feature flag once tests pass.
5. Incrementally migrate the ant factions with explicit save compatibility and deterministic golden tests.
6. Add another house only after the two-leader proof is fun and balanced. Larger mixed-house battles and flying units come later.

**Do not merge this draft PR or replace current gameplay without the owner's approval.** This is a specification capturing the partner-aligned creative direction; open design points (taxonomy boundaries, leaders, unlock rate, art scale, and initial roster) should be explicitly resolved by the game owners.

## 9. Status context (Nov 30, 2026 EST)

- `main`: earlier Godot prototype.
- PR #1: Android build/lobby branch, open.
- PR #2: Expo Go port and evolving M1 ant gameplay, open (latest head `37d2d8b` when this document was prepared).
- PR #3: Species-independence proposal, draft, based on an earlier Expo commit.
- **This document must not be mistaken for completed implementation.**
