# Colony — Insect Civilization 4X: Game Design Document (Future Project)

*Prepared for Thomas (DjKnasty), indie developer. Draft v0.1, November 12, 2026.*

## 0. Status Note

> **This is a FUTURE project.** It is parked here so the developer agent can pick it up later. **The active project stays the phone game Cosmic Classroom** (Night Dock, the card game, and story mode with seven planets). No production work on Colony should take time away from Cosmic Classroom until Thomas says so.

**Scope framing:** Colony's base game (Phase 1) is **ants only**: a complete, playable game, not a demo. The vertical slice, Early Access and 1.0 are ants. Every system (castes, scent, nests, research, governments) is built **species-agnostic**, so bees, other insects, flying animals and finally big animals can be added as phased DLC without rewriting the core game (see the Expansion Roadmap at the end).

## 1. High Concept

| Item | Detail |
|---|---|
| Working title | Colony |
| Genre | Turn-based 4X strategy (explore, expand, exploit, exterminate) |
| Elevator pitch | Civilization, told from under a leaf. Lead an ant colony from a single queen in a crack in the soil to a supercolony that spans the garden, the forest floor and the world. |
| Platform | PC (Windows first, Steam Deck verified as a goal; macOS/Linux later) |
| Distribution | Steam: wishlist page, then Early Access, then 1.0 |
| Audience | Fans of turn-based 4X and grand strategy; nature and documentary fans; players who grew up on SimAnt and want a deep strategy game in that world |
| Session length | 2-6 hour matches on standard maps; quick "Summer" maps of about 90 minutes |
| Long-term vision | Ants at launch. Phased DLC then adds bees, other insects, flying animals and megafauna on the same systems. |

### Comparable games (reference only)

| Game | What we take | What we do not take |
|---|---|---|
| Civilization VI | The feel: polished menus, turn-based hex map, leaders with personality, "one more turn" pacing, clear tooltips | No copied mechanics, districts, UI layouts or names |
| SimAnt | Theme reference: ants as heroes, the backyard as a world | No mechanics; SimAnt is real-time and small-scale |
| Empires of the Undergrowth | Theme reference: insect scale, underground nests, believable biology | No mechanics; it is a real-time nest builder |

Colony's own hooks: a two-layer map (surface and underground), scent as a physical, spreading resource, castes instead of generic unit types, and a tech tree where every node is real biology.

## 2. Design Pillars

### 2.1 The Economy–Defense Link

**Everything that feeds your colony also defends it.** In Colony, the economy and the defense of the nest are one system, not two.

- **Stored food is siege endurance.** A nest under siege lives on its Granary. Full stores mean a nest can hold out for many turns; empty stores mean it falls fast.
- **Workers are the militia.** Any worker can be pulled into defense (Total Mobilization), but every worker guarding a tunnel is one not foraging, farming or building.
- **Trails are income and exposure.** Foraging trails bring in sugar and protein, but they are also the supply lines that raiders follow back to your entrances.
- **Chambers are defense depth.** Every chamber you dig for brood, storage or gardens is one more layer an attacker must fight through to reach the Royal Chamber.

The result is a constant trade-off: grow too fast and your lines are exposed; turtle too hard and your colony starves. Every faction bends this link differently, and every turn asks the player how far to stretch it.

### 2.2 The Four Pillars

| Pillar | What it is | Core actions | Victory it feeds |
|---|---|---|---|
| **Economy** | Forage, farm and store: sugar, protein, material and larvae | Lay foraging trails, farm fungus, herd aphids, fill Granaries, raise brood | Powers every other pillar through the Economy–Defense Link |
| **War** | Raids, invasions, defense and **Domination**. Domination is a core war path: outright conquest and **taking over rival nests (capture, not just raze)** | Raid foraging lines, invade through entrances, siege down through chambers, then **Capture** (keep the nest, its chambers and surviving brood, re-scent it as yours) or **Raze**; defend with guards, entrance plugs and deep chambers | **Domination victory**: capture or destroy every rival's original Royal Chamber |
| **Science** | Knowledge from observation, in a research tree grounded in real biology | Research techs, earn Observations (boosts) from real actions, unlock new castes and chambers | **Research victory** (The Great Swarm), and Ecological Mastery through Biome Engineering |
| **Culture (Pheromones)** | Spreading your scent to **influence, convert or demoralize** rival colonies without open fighting | **Influence:** scent pushes borders and diplomatic pull. **Convert:** nests saturated with your scent shift loyalty and can join you. **Demoralize:** enemy units and nests inside your scent field suffer lower morale and output (slower work, weaker attacks, slower brood) | **Supercolony victory** (influence) |

Each pillar has its own counterplay: Economy is countered by raids, War by deep nests and alliances, Science by espionage, and Culture (Pheromones) by Nestmate Recognition and Scent Refresh.

### 2.3 Design principles

1. **Real biology, game-readable.** Every tech, unit and building is grounded in something real insects actually do. If the game explains it, a player could look it up and find it is true.
2. **The colony is one body.** Your empire is a superorganism. Population is larvae, culture is scent, and the queen matters like a capital.
3. **Every faction feels like a different animal.** Army ants should not play like sugar ants. Playstyle differences come from biology, not from +10% bonuses.
4. **Small creatures, epic scale.** A puddle is an ocean, a lawnmower pass is an apocalypse, a sparrow is a dragon. Treat the backyard like a world map.
5. **Civ-grade polish and readability.** It should load, look and play like a premium Steam strategy game: clean menus, crisp hex map, readable from a zoomed-out view.
6. **No human stand-ins.** No hats, swords, castles or flags. Identity comes from shape, color, behavior and naming.
7. **Species-agnostic systems.** Mechanics are defined by roles (caste, nest, signal, diet), not by "ant." That is what lets the animal kingdom grow later.

## 3. Core Loop

### 3.1 Turn structure

One turn = one "day" in the early game, stretching to a "season" in later eras.

| Phase | What happens |
|---|---|
| 1. Dawn (upkeep) | Food is eaten, larvae mature, scent spreads and decays, weather and wildlife events roll |
| 2. Colony (management) | Assign castes, queue brood, build chambers, pick research and civics |
| 3. Forage and move | Move units on surface and underground, lay scent trails, gather resources |
| 4. Conflict | Raids, battles, sieges and espionage resolve |
| 5. Dusk (report) | Turn summary: what was found, what was lost, what grew |

Moment-to-moment loop: **scout -> lay trail -> harvest -> raise brood -> expand nest -> research -> meet rivals -> trade, spy or fight -> repeat.**

### 3.2 The map: two layers

- **Surface layer (hex):** Biome tiles such as leaf litter, grass forest (the lawn), rock flats, rotting log, flower meadow, puddle/stream, tree trunk (vertical tile), and "giant structures" such as a fallen fence or garden wall that work as mountains.
- **Underground layer (hex):** Soil, clay, sand, root tangle, bedrock, groundwater. Nests are dug here. Tunnels connect to the surface through **entrance tiles**.
- **Why two layers:** It gives defense real depth. Sieges become "find the entrance, then fight down through chambers." Ants live below and forage above, and each ant faction splits its time differently (Army Ants barely dig; Sugar Ants tunnel into rivals). Expansion factions push the asymmetry further: bees and wasps live above, termites below. That asymmetry is the strategic heart of the game.
- **UI:** One button flips layers. The underground view is a darker cutaway with glowing scent trails, so it is still readable.

### 3.3 Resources

| Resource | Real basis | Game role | Civ 6 analog |
|---|---|---|---|
| Sugar (nectar, honeydew, fruit) | Workers fuel on carbohydrates | Energy: unit upkeep, movement, building speed | Production/Gold blend |
| Protein (prey, carrion, seeds) | Larvae need protein to grow | Brood growth; needed for soldier castes | Food |
| Material (soil, leaf pulp, wax, chewed wood, silk) | Nests built from local material | Chambers, walls, fortifications | Production |
| Scent (pheromone) | Colony identity and communication are chemical | Influence: spreads across tiles, claims territory, drives civics and the Supercolony victory | Culture + border growth |
| Larvae (brood) | Colonies grow by raising brood | Population: hatch into castes | Citizens |
| Knowledge (observation) | Learned behavior and inherited instinct | Research points | Science |

**Scent is the signature system.** It is laid on tiles as trails, spreads to neighbors each turn, and decays over time and with rain. Trails give movement bonuses, mark borders, and can be faked by spies.

### 3.4 Nests (cities)

- A nest is founded by a **queen or a founding swarm.** New queens come from **nuptial flights** (a mid-game action).
- Nests grow downward through **chambers** (the district analog): Brood Chamber, Granary, Fungus Garden, Barracks Gallery, Royal Chamber, Midden (waste) and Ventilation Shaft.
- Each nest has **Climate** (temperature/humidity). Poor climate slows brood. This makes thermoregulation research matter.

## 4. Base-Game Factions (Phase 1: Ants)

The base game is **ants only**: a complete, buildable, playable game with four ant factions. **Red Ants are the baseline "regular guys" starter faction** that the tutorial and first campaign use. The others bend one rule each, hard. **Bullet Ants** are the optional fifth ant faction (open question; full design in the Bullet Ants section). Termites and Honeybees keep their full designs but move to expansions (see the Expansion Roadmap).

| Faction | Leader (personality) | Playstyle | Unique unit | Unique building | Difficulty |
|---|---|---|---|---|---|
| **Red Ants** (fire ants) | **Queen Ember**: warm, proud, fiercely loyal. "Stand together, sting together." | Balanced all-rounder. Swarm infantry and sting damage. Good at everything, best at nothing. | **Ember Swarm**: cheap infantry stack that gains sting damage per adjacent friendly unit | **Raft Chamber**: lets units cross floods by forming living rafts (real fire ant behavior) and protects the nest from flood events | Easy (starter) |
| **Army Ants** | **Marshal Vex**: restless, blunt, always moving. "Home is where the march stops tonight." | Nomadic raiders. No permanent nest. The whole colony moves in **raid columns**, and the **Bivouac** (living nest made of workers' bodies) packs up and relocates. | **Fanged Soldier** (major caste): huge mandibles, bonus vs. nests and larvae | **Bivouac**: a mobile city that can move every few turns; grows in raids instead of farming | Hard |
| **Leafcutter Ants** | **Matriarch Verdana**: patient, methodical, a gardener-economist. "Feed the garden and the garden feeds the world." | Farmers and economy. Fungus gardens make the strongest food engine in the game. Wins through Ecology or Research. | **Media Cutter**: harvests leaves from 2 tiles away and carries a tiny "hitchhiker" minim that guards against parasitic flies | **Fungus Garden** (superior version): huge food yield; must be weeded and protected from blight | Medium |
| **Sugar Ants** | **Queen Pip**: small, cheerful, impossible to get rid of. "You won't see us arrive. You'll just notice we never left." | Stealth and infiltration. Many small satellite nests; wins by getting inside rival nests instead of fighting head-on. Full design in the Sugar Ants section. | **Crumb Scout**: tiny infiltrator that can enter enemy nests through any tile next to a tunnel | **Pantry Satellite**: cheap hidden chamber group that launches infiltrators | Hard |
| **Bullet Ants** (optional fifth, open question) | **Huntress Kesh**: intense, impatient, all-in. "One sting is a conversation. Two is the end of it." | Glass-cannon shock troops. A few very expensive Strikers with an armor-piercing Sting; huge burst damage, low staying power. Full design in the Bullet Ants section. | **Bullet Striker**: elite shock infantry whose Sting can delete up to three light units in one strike and Slows targets for 1-2 turns | **Venom Gallery**: trains Strikers and refills their venom from stored protein; no defensive bonus | Medium-hard |

### Faction rule-bends

- **Red Ants:** No special rule. Clean baseline numbers. Teaches every system honestly.
- **Army Ants:** Cannot build permanent chambers. They gain food from raids, and their brood cycle runs in phases: a **Statary phase** (camp and breed) and a **Nomadic phase** (march and raid). This mirrors real army ant cycles.
- **Leafcutters:** Food comes mostly from gardens, not foraging. Strong economy, but blight events can ruin a careless player.
- **Sugar Ants:** No single capital. A web of budded satellite nests, each with a minor queen, and the best spies in the game (see the Sugar Ants section).
- **Bullet Ants (optional):** Strike force, not army. Strikers are capped by what the Granaries can fund, hit harder than anything else in one turn, and fade fast in long fights (Exhaustion). They are fragile, not tanky. Real basis: bullet ants are among the largest ants, known for one of the most painful insect stings, living in small colonies, often at the base of trees.

### Expansion factions (designs kept, not in the base game)

| Faction | Leader (personality) | Playstyle | Unique unit | Unique building | Difficulty |
|---|---|---|---|---|---|
| **Honeybees** | **Queen Aurelia**: charming, diplomatic, sees everything. "Every flower is a friend we have not met yet." | Flying units and intel through the **waggle dance**. Strong diplomacy and trade. | **Forager Flight**: flying scout/gatherer that ignores terrain and reports tiles through the dance | **Waggle Hall**: shares map vision with allies, boosts diplomacy, and lets dance reports reveal resources far away | Medium (Phase 2 expansion) |
| **Termites** | **King-and-Queen Mounduin**: a royal pair (termites have a king), slow-spoken, stubborn, ancient. "We were here before. We will be here after." | Builders. Mound fortresses with climate control. Slow but very tough. Turtle, then push. | **Nasute Soldier**: sprays sticky defensive fluid from a nozzle head, slowing and disarming attackers | **Cathedral Mound**: a towering, ventilated mound with high defense and perfect Climate for all nests in range | Medium (Phase 3 expansion) |

- **Honeybees (Phase 2):** Most units fly, so they ignore ground terrain, but bees can't dig and have no underground presence of their own. Swarming creates a new nest by splitting the colony.
- **Termites (Phase 3):** Units cost more and move slower, but nests have the highest defense. Termites eat wood, so they can claim "dead" tiles others ignore.

### More faction ideas by phase

| Idea | Hook | Phase |
|---|---|---|
| Weaver Ants | Tree-canopy nests sewn with larval silk; vertical map control | Phase 1 post-launch ant update |
| Slave-making ants (e.g., Polyergus) | Capture enemy brood to raise as your workforce | Phase 1 post-launch ant update |
| Argentine Ants | Supercolony specialists: massive scent spread, many queens | Phase 1 post-launch ant update |
| Wasps and hornets | Paper nests, aerial predators, high damage, low numbers; rivals to the bees | Phase 2 |
| Bumblebees | Cold-hardy, fuzzy, small colonies | Phase 2 |
| Beetles, mantises, spiders | New body plans that test the species-agnostic systems | Phase 3 |
| Birds and bats | Flocks, migration, night flight, echolocation | Phase 4 |
| Big animals / megafauna | Burrows, packs, herds; the scale shift of the whole map | Phase 5 |

## 5. Governments (Civics)

Governments set slot counts for **Policies** (the "civic cards" equivalent, here called **Instincts**). Each is unlocked through the Scent (civics) tree.

| Government | Real basis | Bonus | Trade-off |
|---|---|---|---|
| **Queen's Court** (monogyne monarchy) | One queen per colony | Strong unity: +scent near the Royal Chamber, units fight harder near the queen | If the queen dies, the nest falls into chaos |
| **Polygyne Council** | Many species keep several queens in one nest | Faster brood growth; losing one queen is survivable | Lower unity; Instinct slots cost more |
| **Supercolony Federation** | Supercolonies where many nests share one identity and don't fight each other | Nests share food and scent freely; big influence boost | Weaker nest defense; vulnerable to scent mimicry spies |
| **Nomadic Swarm** | Army ant raid life | Mobile cities, raid yields doubled | No permanent buildings (Army Ants' default) |
| **Hive Democracy** (Phase 2 expansion) | Honeybee house-hunting: scouts "vote" by dancing for new sites | Better expansion choices, diplomacy bonus | Slow to react; war decisions cost an extra turn |
| **Mound Dynasty** (Phase 3 expansion) | Long-lived termite royal pairs | Buildings cheaper, very high defense | Slower expansion |

**Instinct examples:** *Trail Discipline* (faster movement on trails), *Brood First* (+larvae growth, -military), *Hygienic Workers* (disease resistance, based on real social immunity), *Honeydew Contracts* (better aphid yields), *Total Mobilization* (all castes can fight).

## 6. Armies and Combat

### 6.1 Castes as unit classes

| Caste class | Role | Example |
|---|---|---|
| Minor workers | Cheap support, gather, repair, build | Minim, Forager |
| Major soldiers | Frontline melee, siege | Fanged Soldier, Ember Swarm |
| Specialists | Ranged spray, chemical attacks | Formic Sprayer, Nasute Soldier |
| Scouts | Vision, trails, espionage | Pathfinder, Forager Flight |
| Flyers | Air units (winged ant castes in the base game; bees from Phase 2) | Alate, Drone Flight (Phase 2) |
| Royals | Queens and kings; critical, rarely in combat | Founding Queen |

Caste is assigned when larvae hatch. **Caste polyethism** research lets older workers shift roles, so you can retrain units in place.

### 6.2 Formations and stacking

- Hexes hold one **column** (one army). Columns can merge up to a cap based on research.
- **Formations:** *Swarm* (spread out, bonus vs. big units), *Phalanx* (majors in front, minors behind), *Raid Column* (fast move on trails, weak flanks), *Bivouac Ring* (defensive circle around royals).
- **Sting/bite/spray** damage types matter. Armor (hard exoskeleton) beats bite; spray beats armor; numbers beat spray. Sting (Bullet Ants) pierces armor and walls but is rare and costly.

### 6.3 Raids

Raids are quick strikes against enemy foraging lines or small nests to steal food, brood or material. Army Ants specialize in them. Successful raids can capture brood (unlocked later through the "Brood Capture" tech for future slave-maker factions).

### 6.4 Nest sieges

1. **Locate the entrance** (scouts, or scent trails leading home).
2. **Break the surface defense** at the entrance hex.
3. **Descend** into the underground layer and fight chamber by chamber. Tunnels are narrow, so defenders get choke-point bonuses.
4. **Reach the Royal Chamber.** Then choose: **Capture** (the nest, its chambers and surviving brood become yours and take on your scent) or **Raze** (destroy it for loot and brood). Capturing feeds the War pillar's Domination path.

Defenders can **plug entrances** (real behavior: some ants use their flat heads as living doors) or **flood-proof** chambers. Leafcutter mega-nests are the deepest in the base game; Termite mounds (Phase 3) will be the hardest of all to breach.

## 7. Intelligence and Espionage

| Spy action | Real basis | Effect |
|---|---|---|
| **Trail Reading** | Ants follow trail pheromones | Reveal enemy foraging routes |
| **Scent Mimicry** | Some beetles and parasites copy a colony's scent to live inside nests unharmed | Plant an agent inside an enemy nest |
| **False Trail** | Trails can be laid or disrupted | Lead enemy foragers or armies the wrong way |
| **Brood Theft** | Some species raid other nests for brood | Steal larvae and population |
| **Queen Infiltration** | Some social parasite queens enter a host nest and take it over | Late-game: try to take over a nest without a war |
| **Alarm Spoofing** | Alarm pheromones trigger panic | Cause unrest or freeze enemy units for a turn |

**Counter-intelligence:**

- **Nestmate Recognition:** Guards check scent at entrances. Research raises detection.
- **Scent Refresh:** Changing your colony's scent "profile" burns spy covers but costs influence.
- **Guard Caste:** Assign workers to entrances for extra detection.
- **Hygienic Behavior:** Finds and removes infiltrators and diseases.

Spies are units called **Mimics**. They level up and can be "found out" and killed, with a diplomatic penalty.

## 8. Knowledge: The Research Tree

Five eras. Research comes from Knowledge points. Every tech's one-line basis is real biology.

| Era | Tech | Unlocks | Real-world basis |
|---|---|---|---|
| I. Founding | **Pheromone Trails** | Trails, forager move bonus | Ants lay chemical trails that nestmates follow to food |
| I. Founding | **Nestmate Recognition** | Entrance guards, counter-intel | Colonies recognize members by a shared chemical signature on the body |
| I. Founding | **Trophallaxis** | Food sharing between nests, healing | Social insects pass liquid food mouth to mouth |
| I. Founding | **Brood Care** | Faster larvae growth | Nurse workers feed, clean and move brood |
| I. Founding | **Excavation** | Deeper chambers, underground movement | Ants and termites dig complex tunnel systems |
| II. Expansion | **Caste Polyethism** | Role change for workers | Workers often change jobs as they age |
| II. Expansion | **Alarm Pheromones** | Rapid rally, Alarm Spoofing | Released chemicals alert nestmates to danger |
| II. Expansion | **Nuptial Flight** | New queens, new nests | Winged queens and males fly out to mate and found new colonies |
| II. Expansion | **Aphid Herding** | Aphid "pastures," sugar income | Many ants guard aphids and collect their honeydew |
| II. Expansion | **Tandem Running** | Long-range resource reports, scout leads unit | Some ants teach nestmates a route by leading them one-on-one (the Waggle Dance replaces this for Honeybees in Phase 2) |
| III. Mastery | **Fungus Farming** | Fungus Gardens | Leafcutter ants grow fungus on cut leaves as their main food |
| III. Mastery | **Thermoregulation** | Climate control in nests | Termite mounds and bee hives keep nest temperature steady |
| III. Mastery | **Nest Architecture** | Ventilation shafts, larger nests | Termite mounds use airflow structures; bees build hexagonal comb |
| III. Mastery | **Swarm Raids** | Raid Columns, Bivouac upgrades | Army ants hunt in huge coordinated raids |
| III. Mastery | **Living Structures** | Rafts, bridges, Bivouacs | Fire ants form rafts; army ants link bodies into bridges and nests |
| IV. Dominion | **Chemical Warfare** | Formic Sprayers, spray damage | Many ants spray formic acid as defense |
| IV. Dominion | **Silk Weaving** | Canopy nests, tree-tile control | Weaver ants use larval silk to sew leaves together |
| IV. Dominion | **Social Immunity** | Disease resistance, Hygienic Workers | Colonies groom and isolate sick members as a group defense |
| IV. Dominion | **Social Parasitism** | Queen Infiltration | Some queens take over other species' nests |
| IV. Dominion | **Migration Routes** | Long-distance moves, world map links | Many insects (like monarch butterflies) migrate huge distances |
| V. Superorganism | **Supercolony Bonding** | Supercolony government, shared scent | Some ant species form huge networks of cooperating nests |
| V. Superorganism | **Collective Decision-Making** | Hive Democracy upgrades | Bee swarms choose new homes by scout consensus |
| V. Superorganism | **Biome Engineering** | Ecology victory projects | Insects reshape soil, spread seeds and pollinate whole habitats |

Tech count: 23. A separate **Scent tree** (civics) unlocks governments and Instincts.

**Eureka-style boosts ("Observations"):** Real actions speed up techs. Example: survive a flood to boost *Living Structures*; find an aphid colony to boost *Aphid Herding*.

## 9. Victory Conditions

| Victory | How to win | Fits best |
|---|---|---|
| **Domination** | Capture or destroy every rival's original Royal Chamber. The end goal of the War pillar; capturing (not just razing) rival nests is the main path, since captured nests add their economy to yours | Red Ants, Army Ants |
| **Supercolony** (influence) | Your scent becomes the dominant identity in most nests on the map, through scent spread, alliances and assimilation | Sugar Ants, any Federation player (Honeybees in Phase 2) |
| **Ecological Mastery** | Complete Biome Engineering projects in every biome type (pollinated meadow, farmed forest floor, engineered soil) | Leafcutters (Termites in Phase 3) |
| **Research: The Great Swarm** | Finish the Superorganism era and complete a final project: a world-spanning nuptial flight that seeds colonies across the map | Leafcutters, Red Ants |
| **Score (time limit)** | Highest score at the final "season" | All |

## 10. Diplomacy and Wildlife

### 10.1 Diplomacy

- **Scent Contact:** You meet a faction when your trails touch.
- **Agreements:** Foraging rights, trail sharing, trophallaxis pacts (food trade), mutual defense, joint raid, and **Nest Truce** (non-aggression).
- **Grievances:** Raids, stolen brood and discovered spies create grievances that leaders remember.
- **Leader agendas:** Each leader has a public agenda (Ember likes loyal allies; Vex respects strength; Verdana values peaceful neighbors; Pip likes neighbors with full pantries and dislikes anyone who hunts her scouts; Kesh, if Bullet Ants ship, admires decisive strikes and scorns neighbors who hide behind walls. Expansion leaders: Aurelia loves trade partners; Mounduin dislikes anyone who builds near his mounds) and a hidden one revealed by spies.
- **Symbiosis deals (neutral species):** Aphids, mealybugs and some caterpillars can be "befriended" for honeydew, based on real ant symbioses.

### 10.2 Wildlife (neutral threats)

| Threat | Behavior | Counterplay |
|---|---|---|
| Spiders | Web tiles trap units; jumping spiders hunt scouts | Avoid webs; send majors; chemical spray |
| Birds | "Shadow" warning a turn before a dive; strike surface units | Stay underground or under cover |
| Antlions | Pit traps on sand tiles | Map knowledge, trail warnings |
| Parasitoid flies/wasps | Target foragers; reduce population | Hitchhiker minims (Leafcutter), Social Immunity |
| Anteater-scale "Giants" (late, rare) | Huge creature that tears open a nest | Deep chambers, multiple nests |

### 10.3 World events

- **Rain:** Washes away scent trails; floods low tiles.
- **Flood:** Floods underground chambers near water. Fire Ants raft; others must evacuate brood.
- **Drought:** Sugar falls; thermoregulation matters.
- **Season change:** Winter slows everything; some factions go dormant.
- **Lawnmower / footstep (rare, optional "human-scale" events toggle):** Shown as an unseen force from above, never a human character.

## 11. Art and Audio Direction

### 11.1 Art

- **Silhouette first.** Every unit must be identifiable as a black shape at the zoomed-out strategy view. Majors have huge heads; scouts are long and thin; flyers show wings; Sugar Ants are tiny and quick; Bullet Ants are huge and dark.
- **Naming as identity.** Strong names do the heavy lifting: Ember Swarm, Cathedral Mound, Waggle Hall. Names appear on hover at every zoom level.
- **Faction color language:** Red Ants: ember red and black. Army Ants: rust and bone. Leafcutters: leaf green and fungus white. Sugar Ants: honey amber and soft brown. Bullet Ants: obsidian and warning orange. Expansions: Honeybees gold and amber; Termites clay and cream.
- **Polygon budget is low by design.** Spend on shaders, lighting and animation (antennae, mandibles, wing blur), not on detail you can't see.
- **The map is a macro-photography diorama:** soft depth of field, dew drops, giant blades of grass, warm sunlight on top; a moody, glowing cutaway underground.
- **Leader screens:** Each leader gets an animated portrait in its royal chamber, with expressive antennae and posture instead of human faces.
- **UI:** Clean and premium, honeycomb-hex motifs, readable at 1080p on a Steam Deck.

### 11.2 Audio

- **Music:** Each era adds layers (solo marimba and plucked strings in Founding up to a full orchestra and choir in Superorganism). Each faction has its own theme.
- **SFX:** Real recordings sped up or slowed down (leaf crunch, soil shifting, wing buzz), pitched to sound huge.
- **Leader voices:** Invented languages built from clicks, buzzes and hums, with subtitles. No real human language voiceover needed.
- **Narration:** A calm nature-documentary narrator for tech quotes. Every tech gets a short real-fact quote.

## 12. Scope and Production Plan

### 12.1 Engine recommendation

**Unity (recommended)** if Thomas wants mature 3D tooling, a big asset store for placeholder models, and strong Steam and Steam Deck support. **Godot 4** is the free, open-source alternative with no royalties and a lighter editor; it is a good fit if the art stays stylized. **Recommendation: Unity**, because the 3D diorama look, the underground cutaway and the hex-grid tooling are easier to reach fast with existing assets. Re-check Unity's licensing terms at the time of starting.

### 12.2 Milestones

| Milestone | Goal | Content |
|---|---|---|
| **M0: Paper prototype** | Prove the loop is fun | Spreadsheet or board version of scent, brood and two-layer combat |
| **M1: Vertical slice** | One great match, small | 1 biome (Lawn & Leaf Litter), 2 factions (**Red Ants vs. Leafcutters**), about 6 units, 5 chambers, Founding + Expansion eras (~10 techs), surface + underground layer, Domination victory, basic AI. **Reskinned placeholder models** (store-bought ant/insect meshes, recolored). |
| **M2: Core systems** | All pillars online | Governments, Instincts, espionage, diplomacy, wildlife, rain/flood events |
| **M3: Alpha** | Feature-complete | All 4 base-game ant factions (5 if Bullet Ants are greenlit), 3-4 biomes, all 23 techs, all victory types, leader screens, tutorial with Red Ants |
| **M4: Steam page and demo** | Build wishlists | Trailer, screenshots, playable demo (e.g., a Steam Next Fest build) |
| **M5: Steam Early Access** | Paying players and feedback | Polish, balance, saves, settings, achievements, Steam Deck pass |
| **M6: 1.0** | Full release | Final art, music, more maps, multiplayer if feasible |
| **Post-1.0** | Expansions | Phased DLC: bees, other insects, flying animals, megafauna (see the Expansion Roadmap) |

### 12.3 Keeping scope honest

- Single-player vs. AI first. Multiplayer only after Early Access is stable.
- Data-driven content: factions, units, techs and events live in JSON or ScriptableObjects so new species are mostly data, not code.
- **Species-agnostic code rule:** No class named "Ant." Use roles like Colony, Caste, Nest, Signal and Diet. This is what makes the Animal Kingdom expansions possible.

## 13. Risks and Open Questions for Thomas

### Risks

| Risk | Why it matters | Mitigation |
|---|---|---|
| Scope creep | 4X games are huge; AI alone is a big job | Vertical slice first; 2 factions before 4; ants only until 1.0 ships |
| AI quality | 4X lives or dies on AI opponents | Simple utility AI early, tuned per leader agenda |
| Two-layer map complexity | Could confuse players | Strong layer-flip UI, tutorial, clear entrance markers |
| Too close to Civ 6 | Legal and reputation risk | Original systems (scent, castes, two layers), original UI and naming |
| Competing with Cosmic Classroom | Split focus could slow both | Stay parked until Thomas greenlights |
| Bug "ick" factor | Some players dislike insects | Stylized, appealing art; charming leaders |

### Open questions

1. Is the vertical slice pairing **Red Ants vs. Leafcutters** right, or should Army Ants be in the slice to prove the nomadic idea early?
2. Unity or Godot? Any existing tools or skills from Cosmic Classroom that should decide it?
3. Should there be a story campaign (like Cosmic Classroom's story mode), or a sandbox-only launch?
4. How "real" should the human world feel? Keep the optional lawnmower/footstep events, or remove humans entirely?
5. Is multiplayer a must-have for 1.0, or a later update?
6. Price point and Early Access length?
7. Is the phase order right (bees, then other insects, then flying animals, then megafauna), or should a free ant update (Weaver, Argentine, slave-making ants) come before the first paid DLC?
8. Is "Colony" the final name, or a working title?
9. Should Bullet Ants ship as the optional fifth base-game ant faction, or wait for a post-launch ant update?
10. Bullet Ants' Cleave Strike (up to three kills in one strike) may be overpowered: keep it and tune down, or cap it at two units from the start?

## Faction Spotlight: Sugar Ants (Base Game, Phase 1)

*Base-game ant faction (Phase 1). Stealth and infiltration. First drafted as an expansion faction; moved into the base game with the ants-only roster.*

### Identity and leader

| Item | Detail |
|---|---|
| Faction | **Sugar Ants** (modeled on small "kitchen" ants such as the odorous house ant) |
| Leader | **Queen Pip**: small, cheerful, impossible to get rid of. Polite to your face, already in your pantry. "You won't see us arrive. You'll just notice we never left." |
| Fantasy | The ants that turn up on the kitchen table overnight. Tiny, everywhere, and back the next morning however many times you wipe the trail. |
| Playstyle | Stealth and infiltration. They avoid head-on fights and win by getting inside rival nests: spreading, stealing, and finally taking over from within. |
| Difficulty | Hard (rewards map knowledge and patience) |
| Color language | Honey amber and soft brown, with a faint glow on their trails in the underground view |

**Real biology this draws on:** Odorous house ants are small, run many nests at once (polydomy), keep many queens (polygyny), and spread by **budding**, where a group of workers and queens walks off to start a satellite nest. They forage heavily on sugar, tend aphids for honeydew, and lay strong, long-lasting trails that the colony keeps re-marking. Nestmate recognition by scent, and the beetles and parasites that fake it, are real and already in the GDD's intelligence section.

### Playstyle

Sugar Ants open wide and quiet. Instead of one strong capital they plant a web of small **Satellite Nests**, each cheap and individually weak. Their armies are poor in open battle, but their spies (**Crumb Scouts**) are the best in the game. A Sugar Ant player wins by putting trails everywhere, reading every rival's routes, and quietly emptying enemy granaries until a takeover is easier than a war.

### Signature units and abilities

| Name | Type | What it does | Real basis |
|---|---|---|---|
| **Crumb Scout** (unique unit) | Infiltrator/scout | Very small, so it is hidden on any tile with cover. Can enter enemy nests through **any** tile next to a tunnel, not only entrances. Starts with the Scent Mimicry spy action unlocked. | Tiny workers slip through gaps; parasites that mimic colony scent live inside nests unharmed |
| **Persistent Trail** (ability) | Pheromone-trail mechanic | Sugar Ant trails decay at half the normal rate, and rain only weakens them instead of washing them away. If a trail is wiped, it comes back next turn on any tile a Sugar Ant unit touched in the last 3 turns. | Colonies keep re-marking strong trails to reliable food |
| **Sweet Tooth** (resource buff) | Economy | Sugar gathered by Sugar Ants also makes **Sweetness**, a small extra stock. Spend Sweetness to speed up budding, to "bribe" neutral aphids and mealybugs, or to give Crumb Scouts an extra action that turn. | Heavy sugar foraging and honeydew collection from tended aphids |

### Unique mechanics

**1. Budding Network (no single capital).** Sugar Ants never have one Royal Chamber that ends the game. Every Satellite Nest holds a minor queen. Budding is a cheap action: a group of workers walks to a nearby tile and founds a new satellite in 2 turns. Nests linked by trails share food and scent like a mini-supercolony. Losing a nest hurts, but there is no "kill the queen" knockout blow. (Real basis: polydomy, polygyny and budding.)

**2. Pantry Raid and Quiet Takeover.** Once a Crumb Scout is inside an enemy nest, it can stay there as an **Embedded Agent**. Each embedded agent quietly siphons a share of that nest's sugar each turn (the **Pantry Raid**), and adds a stack of **Familiar Scent**. At enough stacks the nest's guards stop seeing the Sugar Ants as strangers, and the Sugar Ant player can trigger **Quiet Takeover**: a satellite is budded *inside* the rival nest and the nest flips without a siege. Rivals can counter by searching (counter-intel), changing their scent profile (Scent Refresh), or fumigating chambers, which costs them production.

### Unique building

**Pantry Satellite.** A small, cheap chamber group that can be built on almost any tile, including tiles next to rival borders. It stores Sweetness, hides any units inside it from enemy vision, and acts as a launch point for Crumb Scouts (adjacent rival nests can be entered the same turn). It is fragile: one real assault destroys it.

### Victory focus

Sugar Ants lean toward the **Supercolony** (influence) victory, with a unique path: **The Hidden Supercolony**. Nests taken by Quiet Takeover count double toward Supercolony progress, and they keep their original owner's look on the map until the victory is declared, so rivals may not notice how close Pip is to winning. Domination is close to impossible for them; Research is a slow backup.

### Strengths and weaknesses

| Strengths | Weaknesses |
|---|---|
| Best spies and scouting in the game | Weakest frontline army; loses most fair fights |
| No single point of failure (many queens, many nests) | Each nest is small and easy to burn down |
| Trails survive rain and recover from sabotage | Weak production; slow at big buildings and wonders |
| Steals economy without declaring war | Strong counter-intel shuts down their whole plan |
| Flexible, fast expansion through budding | Hard to learn; punishes players who neglect trail upkeep |

### Matchups (Phase 1 base-game roster)

| Opponent | Outlook | How it plays |
|---|---|---|
| **Red Ants** | Even | Balanced Red Ants have average counter-intel. Pip wins if she stays hidden; if Red swarms find the satellite web early, sting stacks wipe nests one by one. |
| **Army Ants** | Favored for Sugar Ants (with care) | Bivouacs move, so long-term embedding is hard, but raid columns are easy to track along Persistent Trails, and Sugar Ants have no knockout capital for raiders to hit. The danger is a raid column rolling straight through a cluster of satellites. |
| **Leafcutters** | Strongly favored for Sugar Ants | Huge fungus-garden economies are a perfect Pantry Raid target. Leafcutters must invest in guards and Hygienic Workers or slowly starve. |
| **Bullet Ants** (optional fifth) | Even, a race | A Bullet Striker deletes a Pantry Satellite or a discovered Crumb Scout in one hit. But Strikers are few, fragile and expensive, and Pantry Raid drains the Granaries that fund their venom. Pip wins by staying hidden and starving the nest before Kesh finds the network. |

### Expansion matchup notes

| Opponent | Outlook | How it plays |
|---|---|---|
| **Honeybees** (Phase 2) | Even, a spy duel | Waggle Halls give bees wide vision, which exposes Pantry Satellites. But hives store huge amounts of sugar, a tempting Sweet Tooth target. Whoever wins the intel war usually wins the game. |
| **Termites** (Phase 3) | Unfavored for Sugar Ants | Cathedral Mounds are deep and heavily guarded, and termites live sealed inside their structures. Embedding is slow, and a turtling Termite player outlasts the infiltration. Sugar Ants should pivot to Supercolony elsewhere. |

### Open question for Thomas

Should **Bullet Ants** ship as the optional fifth base-game ant faction alongside Sugar Ants, or wait for a post-launch ant update?

## Faction Spotlight: Bullet Ants (Optional Fifth, Phase 1)

*Optional fifth base-game ant faction (open question 9). Glass-cannon shock troops. Built on the same species-agnostic systems as the rest of the roster.*

### Identity and leader

| Item | Detail |
|---|---|
| Faction | **Bullet Ants** (modeled on *Paraponera clavata*) |
| Leader | **Huntress Kesh**: intense, impatient, all-in. Says little, hits first. "One sting is a conversation. Two is the end of it." |
| Fantasy | One huge, dark ant drops onto a line of workers and three of them are gone before the swarm even turns around. |
| Playstyle | Glass-cannon shock troops. A small, expensive strike force that breaks walls and chokepoints in one decisive push, then dies fast if the fight drags on. |
| Difficulty | Medium-hard (simple to grasp, punishing to mismanage) |
| Color language | Obsidian and warning orange; stingers glow orange when a Sting is ready |

**Real biology this draws on:** Bullet ants live in Central and South American rainforests and are among the largest ants in the world. They keep small colonies, often nesting at the base of trees, and forage up into the canopy for nectar and small prey. Their sting is famous as one of the most painful of any insect; their venom contains a nerve-acting toxin (poneratoxin). Few bodies, huge individual impact: that is the faction.

### Playstyle

A Bullet Ant player is an **economy player first**. The Sting is the payoff; the nest pays for it. Early turns are spent foraging sugar and hunting protein, filling Granaries and raising a handful of very costly Strikers. When the stores are full, the player launches a decisive strike: crack a wall, hold a tunnel for a turn or two, delete a worker line, then pull back before the enemy can grind them down. Ignoring food means fielding Strikers you can't replace, which is the same as donating units to the enemy.

### Signature units and abilities

| Name | Type | What it does | Real basis |
|---|---|---|---|
| **The Sting** (signature ability) | Short-range armor-piercing attack | Adjacent-hex strike that ignores armor and deals **bonus damage to anything with a shell or heavy plating**: Termite soldiers, beetles, fortified chambers and nest walls. The natural counter to Termites and turtled enemies. | One of the most painful insect stings; venom that acts on nerves |
| **Bullet Striker** (unique unit) | Elite shock infantry | Large, fast, very expensive. **Cleave Strike:** when it Stings a stack of light units (workers, minims, scouts), the hit spills over and can delete up to three units in one strike. After striking it is exposed and has low defense. | Among the largest ants; few workers, each a formidable hunter |
| **Pain Shock** (status effect) | Slow / lockdown | A stung target is **Slowed for 1 turn** (half movement, reduced attack). Stung again while Slowed, or by two Strikers in the same turn, it lasts **2 turns**. Coordinated pushes can lock down a tunnel entrance or chokepoint. | Stings that leave victims in pain for a long time |

### Unique mechanics

**1. Funded by the Nest (Venom Charges).** Each Striker carries a small number of **Venom Charges**. A full-power Sting spends one. Charges refill only at a friendly nest or Venom Gallery, and refilling costs **protein**; Striker upkeep costs **sugar**. The number of Strikers you can field is capped by what your Granaries can support. This is the Economy–Defense Link turned into offense: full stores mean a sharp strike force, empty stores mean Strikers with no venom.

**2. Shock, Not Siege (Exhaustion).** Strikers deal full damage on the first turn of an engagement. Every extra turn they stay in the same fight, they lose damage and take more. Bullet Ants **cannot grind**: they must win in one or two turns, then withdraw to recharge. They are a decisive strike force, not an army that holds ground.

### Unique building

**Venom Gallery.** A chamber deep in the nest that trains Bullet Strikers and refills Venom Charges, turning stored protein into venom. It has **no defensive bonus**; it only works if the Granaries feeding it are full.

### Victory focus

Bullet Ants lean hard toward **Domination**, the War pillar's main path. Decisive strikes break walls and open the way to rival Royal Chambers, and captured nests (not razed) add their economy to Kesh's, which funds the next strike. Research and Supercolony are weak backups.

### Strengths and weaknesses

| Strengths | Weaknesses |
|---|---|
| Highest burst damage in the game; Cleave Strike can delete several light units at once | Very expensive per body; cannot be spammed |
| The Sting ignores armor and cracks walls and shelled units | Low defense and health; die fast in sustained combat |
| Pain Shock locks down chokepoints for 1-2 turns | Exhaustion punishes any fight that lasts longer than a turn or two |
| Small army is cheap to hide and quick to redeploy | Depends completely on the economy; raids on foragers cripple them |
| Natural counter to Termites and fortified players | Short range; flyers and spread-out swarms are hard to catch |

### Matchups

| Opponent | Outlook | How it plays |
|---|---|---|
| **Red Ants** | Even | Ember Swarm stacks are exactly what Cleave Strike deletes, but Red Ants have the numbers to swarm and finish Strikers once Exhaustion kicks in. Tempo decides it. |
| **Army Ants** | Unfavored for Bullet Ants | Raid columns hit the foraging that funds the Sting, and Army Ants love long, messy fights. The Bivouac has no walls for the Sting to crack. Kesh must strike the column on her terms or lose the economy war. |
| **Leafcutters** | Favored for Bullet Ants | Rich but soft: long lines of Media Cutters and lightly guarded gardens are perfect Cleave Strike targets. |
| **Sugar Ants** | Even, a race | A Striker deletes a Pantry Satellite or a discovered Crumb Scout in one hit, but Sugar Ants never offer a fair fight and their Pantry Raid drains the Granaries that fund the Venom. Kesh has to find the network before it starves her. |

### Expansion matchup notes

| Opponent | Outlook | How it plays |
|---|---|---|
| **Termites** (Phase 3) | Favored for Bullet Ants (if the strike lands) | Termites are the true tanks. The Sting cracks Cathedral Mound walls and Nasute Soldiers' plating, which nothing else does as well. But if the push stalls, Termites win the grind every time. |
| **Honeybees** (Phase 2) | Unfavored for Bullet Ants | Flying units stay out of the Sting's short reach, and Waggle Hall vision spots strikes coming. Bullet Ants must hit the hive itself, not the foragers. |

### Balance flag

**The one-shot potential may be overpowered.** Cleave Strike deleting three units in one hit, plus a 2-turn Pain Shock, could dominate early games. Tuning levers to test: cap spill-over at two extra units, apply Cleave only to unarmored light units, limit it to the first strike of an engagement, reduce Venom Charges, or raise Striker cost.

### Open question for Thomas

Is the Cleave Strike (up to three kills in one strike) the right fantasy to keep and tune down, or should the multi-kill be cut to a two-unit cap from the start?

## Expansion Roadmap

*Colony grows in layers. Each phase is a finished, shippable product, and each DLC plugs into the same species-agnostic systems.*

| Phase | Release | Roster | What it adds | Design focus |
|---|---|---|---|---|
| **Phase 1: Base game** | Vertical slice, Early Access, 1.0 | **Red Ants** (starter), **Army Ants**, **Leafcutter Ants**, **Sugar Ants**; **Bullet Ants** as an optional fifth (open question) | A complete, buildable, playable ant game: two-layer hex map, scent, castes, governments, espionage, the full research tree and all victory types | One movement and combat model (walking, digging, ant-scale flight for alates only); balance across ant-only factions |
| **Phase 2: Bees DLC** | First paid expansion | **Honeybees** (moved here from the original launch roster); **Wasps/Hornets** as a likely rival | Flying as a full movement layer, Waggle Dance, Waggle Hall, Hive Democracy, comb nests above ground | Air vs. ground balance; bees vs. wasps as the headline rivalry |
| **Phase 3: Other insects** | Second expansion | **Termites** (moved here, design kept), plus beetles, mantises and similar | Mound fortresses, Mound Dynasty, wood-eating, armored beetles, ambush predators | New body plans; solitary hunters vs. colonies |
| **Phase 4: Flying animals** | Third expansion | Birds, bats | Flocks, migration routes, night flight, echolocation | A bigger scale tier: birds stop being only neutral threats and become playable |
| **Phase 5: Big animals / megafauna** | Fourth expansion | Larger animals (mammals, reptiles and other megafauna) | Burrows, packs, herds, territory | The largest scale shift; may need a zoomed-out map mode or a separate scale ruleset |

Between phases, smaller ant updates can add Weaver Ants, Argentine Ants or slave-making ants to keep the base game fresh.

### Why phased

- **Small scope first.** Shipping a finished ant game before anything else keeps the first release achievable for a small team.
- **One movement and combat model.** Ants walk and dig. Adding true flight (Phase 2) and huge creatures (Phase 5) later avoids building three combat models at once.
- **Art budget.** One body plan (six legs, ant silhouette) with recolors and shape changes is far cheaper than bees, termites, birds and mammals on day one.
- **Balance.** Balancing four ant factions against each other is hard enough; ant-only factions share rules, so differences stay readable.
- **Revenue and feedback before the next layer.** Each phase earns money and player feedback that shapes the next one, instead of guessing.
- **Plug-in DLC.** Because systems are built species-agnostic (Colony, Caste, Nest, Signal, Diet, no class named "Ant"), each new animal group is mostly new data, art and a few new rules, not a rewrite.
