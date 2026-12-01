# Colony: Ant Biology Design Brief

*Real biology behind Red Ants (fire ants, *Solenopsis invicta*) vs. Leafcutters (*Atta*/*Acromyrmex*). Fits GDD §4 factions, §6 castes, chambers.*

## Castes, real-life roles

| Caste | Red Ants (fire ant) | Leafcutters (*Atta*) |
|---|---|---|
| **Queen** | ~7 mm, darker than workers. Colonies can be one-queen or many-queen | Giant (~20 mm in the Texas leafcutter); founds the colony alone, and every worker is hers |
| **Minim** | Tiny first workers of new colonies; raid neighbor nests for brood | Smallest caste: tends fungus garden + brood; rides leaves as guard |
| **Worker** | 2–6 mm, size varies continuously; forage, sting, tend brood | "Medias": cut and carry leaves, dig; most flexible size class |
| **Soldier/Major** | No true soldier caste; just the biggest workers. Strength = numbers | Huge-headed majors (head >3 mm); defense only; absent in young colonies |
| **Scout** | Foragers recruit nestmates by trail pheromone | Same; trails become highways of leaf traffic |

**Red Ants (play: swarm).** Strengths: aggression and painful sting near the nest, fast growth, flood survival. Weaknesses: no specialist heavies, little armor; individuals are small.

**Leafcutters (play: farm).** Strengths: fungus agriculture feeds millions; deep, ventilated mega-nests; brutal majors. Weaknesses: the garden is a single point of failure (parasitic fungus); parasitic flies hunt leaf carriers; majors are expensive and late.

## Species details → mechanics

**Red Ants**
1. **Living rafts.** Linked fire ants trap air and float for days to weeks (Mlot et al., PNAS 2011). → *Raft Chamber* (GDD): flood events don't kill the colony; whole stacks can cross puddle hexes.
2. **Brood raiding.** Young colonies raid neighbors' brood; the larger nest usually wins and losers' workers defect to it (Tschinkel 1992). → *Brood Raid* order in the Founding era: steal larvae from an adjacent weaker nest; some defenders convert.
3. **One queen or many.** Many-queen colonies have smaller workers and more, smaller mounds (Texas A&M). → Red Ants pick *Queen's Court* (bigger units) or *Polygyne Council* (more, cheaper units, satellite mounds).

**Leafcutters**
1. **Hitchhiker minims.** Minims ride leaf fragments and deter phorid flies that lay eggs in carriers' heads; hitchhiking rises within ~20 min of fly attacks (Feener & Moss 1990). → *Media Cutter* + minim (GDD): carriers escorted by minims ignore parasitoid events, and escort rate auto-scales when flies appear.
2. **Division of labor by size.** *A. sexdens* has 4 size castes and ~29 tasks; mid-size workers are optimal leaf cutters (Wilson 1980). → Brood queue picks size class; majors unlock only above a population threshold.
3. **Garden disease.** The parasitic fungus *Escovopsis* attacks gardens; ants carry antibiotic-producing bacteria against it (Currie et al. 1999). → *Blight* event (GDD) countered by a *Symbiont Bacteria* tech / *Hygienic Workers*.

## Nest architecture
- **Leafcutters:** fungus chambers above deeper refuse (dump) chambers. Wind sucks stale air out of central mound tunnels, and fresh air enters at the edges; turret openings help (Kleineidam et al.). → *Midden* must sit below the Fungus Garden; *Ventilation Shaft* boosts garden yield.
- **Fire ants:** dome-shaped soil mound up to ~40 cm with **no visible entrance holes**; they enter by underground tunnels. → Hidden entrances: harder for enemy scouts to locate (GDD siege step 1).

## How colonies compete
- **Territorial war and brood theft:** fire ants (above); honeypot ants (*Myrmecocystus*) raid weak neighbors, kill the queen, and adopt the brood as workers (Hölldobler 1976).
- **Ritual tournaments:** honeypot ants posture on stilt legs instead of fighting; only a much stronger side raids. → Optional *Tournament* stand-off: compare mustered strength, no losses unless one side is far stronger.
- **Other species for later factions:** army ants (*Eciton*) live in a bivouac nest made of their own bodies → Army Ants' Bivouac. Weaver ants (*Oecophylla*) bind leaves with larval silk. Honeypot repletes store food in swollen bodies.
- **Don't confuse:** red wood ants (*Formica rufa*) are a different aggressive red ant. They have **no sting**, spray formic acid, and build thatch mounds of needles and twigs. Our Red Ants are fire ants.

## Making the factions distinct
**Visual**
- **Red Ants:** glossy coppery red-brown head and thorax, darker near-black gaster, small stinger. One body plan in many sizes. Tight, soldier-heavy swarm stacks. Bare-soil dome mound with no hole. Ember red + black UI.
- **Leafcutters:** matte rusty brown, spiny thorax (*Acromyrmex* also has a bumpy gaster). Extreme size range: tiny minims to huge-headed majors. Columns of green leaf fragments with riding minims. Fungus-white garden chambers. Leaf green accents.

**Behavioral**
- **Red Ants:** fight near home, swarm bonus per adjacent ally (Ember Swarm), raid early, survive floods, grow fast.
- **Leafcutters:** avoid fights, escort carriers, protect the garden, scale late, majors as a rare wall.

## Sources
- [Texas A&M: Fire ant identification](https://fireant.tamu.edu/learn/fire-ant-identification/)
- [Australian Govt: Red imported fire ant factsheet](https://www.agriculture.gov.au/sites/default/files/documents/red-imported-fire-ant-factsheet.pdf)
- [Mlot, Tovey & Hu 2011, PNAS: fire ant rafts](https://www.pnas.org/doi/full/10.1073/pnas.1016658108)
- [Tschinkel 1992: brood raiding in *S. invicta*](https://doi.org/10.1093/aesa/85.5.638)
- [Wilson 1980: caste and division of labor in *Atta*](https://link.springer.com/article/10.1007/BF00299521)
- [Feener & Moss 1990: hitchhiker defense](https://doi.org/10.1007/bf00174021)
- [Kleineidam et al. 2001: wind-induced nest ventilation](https://kops.uni-konstanz.de/server/api/core/bitstreams/48cf9a2c-92d4-4835-bff1-13f455f451d8/content)
- [Hölldobler 1976, Science: tournaments and slavery](https://www.science.org/doi/10.1126/science.192.4242.912)
