Status: briefed (approved 2026-11-29; briefs 980 and 990 cover the prototype rounds and the terrain work; the biome waves, tickets T-813 and T-814, are not briefed yet)

# Many biomes, and terrain that takes a real share of the playmat

Owner, 2026-11-29: "Generally, I want there to be a lot of biomes in the game.
Perhaps we can use some of these [twelve world-map looks] for new biome
types?" and "Something I've wanted to do for a while is give larger shares of
the playmat to the different terrain types. Most of them are mostly grass at
this point."

This doc holds the measured facts, the owner's rulings from the interview
(dated, in their words where they gave words), and what is still open. It
builds on the 22 Nov ruling ("each biome's whole mix should differ: a Marsh
mostly water and grass, little stone; a Mountain river water but little
grass") and on T-674 (a per-biome inland water amount), T-615 (kits for the
four unused biomes) and T-787 (the world map draws every biome).

## 1. How a place's ground is made today (measured 2026-11-29)

Read from the code (`cellMat.js`, `Budget.js`, `Layout.js` `firstGround`,
`WaterShapes.js`, `StoneShapes.js`, `biomeTerrain.js`) and `data/world.json`.

- A place has **one biome** (its kit's). The biome fixes one **base ground**
  for every dry cell of the mat: grass for seven biomes, **rocky ground** for
  mountain and volcano, **sand** for coast. There is no mixing of base grounds
  on a world place.
- On top of the base ground the biome's row adds **features**: an edge sea
  (a share of the mat; only the coast has one, 30 %), one inland water shape
  picked by the seed (lake, river, pond, tarn, marsh ponds, sulphur springs:
  each a **fixed size**, no amount dial; that is T-674), and a number of
  **Stone patches** (each a blob 64 to 120 units in radius: about 1 % of the
  mat apiece).
- Water may never pass 45 % of a mat. A circle round the Guild Hall (about
  13 % of the mat) always stays dry and stone-free.
- **What stands on what**: Stone patches take the mines, the Quarry and the
  Excavation; water takes fishing spots; the shore takes the Dock; **Farmland
  needs grass**. Every other Token (187 of 198) stands anywhere dry. Read from
  the code, not tried in the running game: a Highland (rocky ground) or
  Riverside (sand) place has no grass cell at all, so **Farmland cannot be
  placed there today**.
- The mat is 1920 × 1040 units (60 × 32.5 ground cells); Tokens stand 128
  apart, the Token cap is 128 and half of it is kept for building.

### Measured shares

400 sample places per biome, the game's own ground step run from a read-only
script (the biome's row from `data/world.json`, each place's own seed; shares
of ground cells). Average, with the least and most seen in brackets.

| Kind of place (biome) | Water | Stone | Base ground |
|---|---|---|---|
| Highland (mountain) | 3 % [0–9] | 5 % [3–7] | 92 % rocky ground |
| Woodland (forest) | 1 % [0–2] | 2 % [1–4] | 97 % grass |
| Plains (meadow) | 7 % [1–20] | 1 % [0–2] | 92 % grass |
| Wetland (bog) | 3 % [2–6] | 1 % [0–2] | 96 % grass |
| Riverside (coast) | 29 % [23–36] | 1 % [0–4] | 69 % sand |
| flower meadow (no kit) | 7 % | 0 % | 93 % grass |
| cherry grove (no kit) | 1 % | 0 % | 99 % grass |
| Yellowstone (no kit) | 9 % | 0 % | 91 % grass |
| volcano (no kit) | 0 % | 0 % | 100 % rocky ground |

**Why mats are mostly one ground:** the base ground is a flat fill and water
and Stone are small fixed-size features on it. The only dial that scales is
the edge sea. The Wetland, meant as the wet place, is 3 % water; the Highland,
meant as the stone place, is 5 % Stone.

Pictures: [`research/biomes_terrain/today_mats.png`](research/biomes_terrain/today_mats.png)
(three real sample mats per kind of place) and
[`share_sketches.png`](research/biomes_terrain/share_sketches.png) (hand-made
sketches of a fifth, a third and more than half; amounts only, not shapes).

### The world today

126 places round the Hall (rings of 6, 12, 18, then three wild rings of 24,
30, 36), six wedges by origin line, **five kinds of place** (kits), each on
its own biome. Nine biomes are known to the code; four have no kit (T-615).
The world-map painter can now draw a look per biome (T-787 code merged); the
twelve candidate looks are in `research/world_map_biomes/`.

## 2. Rulings

### Round 1 (owner, 2026-11-29)

- **R1. Share size differs per biome.** Each biome gets its own strength of
  signature terrain (not one share for all).
- **R2. What makes a biome is its terrain mix.** Of terrain mix, what grows
  there, enemies and events, the owner picked the terrain mix only. Nodes,
  camps and events stay where they are decided today (the kit and the world's
  lines), not a per-biome rule.
- **R3. About 12 biomes at release**: today's five, the four waiting ones and
  about three new ones from the twelve looks.
- **R4. A floor of 10 % of each terrain, everywhere.** Owner: "Every place
  needs to be at least 10% of each terrain. This is still harsh, but a player
  can always just go back to an already settled area and build what they need
  there."

### Round 2 (owner, 2026-11-29)

- **R5. Three terrains mechanically: Grass, Stone, Water.** Owner: "Things
  like sand snow and mud are purely visual effects, used to give the terrain
  its character. For example, Sand should be considered Stone. We may need to
  disentangle the connection between the terrain type and what is shown.
  Please investigate this. I want to have varied, textured landscapes, with
  just the three terrain types mechanically."
- **R6. New grounds are looks only, for now.** A ground may gain a rule later,
  one at a time.
- **R7. Shares are a range rolled per place**, within the biome's range; the
  10 % floor always holds.
- **R8. One or two terrains stand out, per biome.**

### Investigation: terrain type against what is shown (2026-11-29)

Asked for in R5. Read from `TerrainMap.js`, `Budget.js`, `Layout.js`,
`terrainRegistry.js` and `regionGround.js`.

- **Today the two are one thing.** A mat cell stores one word out of five:
  grass, rock, sand, water, stone. That word is both the rule ("Stands on")
  and the picture: the drawing picks "one look per terrain per Region, from
  the biome that owns that terrain". Rock and sand exist as rule words only
  because the mountain's and the coast's base ground needed a different
  picture; nothing in the game's content asks for rock or sand (only Stone,
  Grass, Water and Shore are named by any Token).
- **Texture inside a look already exists.** Each biome's look lays two to four
  "kinds" over its ground by a noise pattern, drawing only: the mountain's
  rock, alpine grass and scree; the coast's dune, ripples and shells; the
  bog's reeds, moss and mud; the volcano's basalt, lava and ash. None of them
  changes a rule. So mud, ash and dune grass are already "purely visual".
- **Stone and water have few looks.** Stone is one pale-rock look everywhere;
  water has three (sea, lake, sulphur spring).
- **What disentangling means:** a cell stores one of **three** terrains, and
  the **biome supplies a look for each of the three**: its Grass look (meadow
  grass, alpine turf, dune grass, reeds and moss), its Stone look (pale rock,
  sand, basalt and ash, snow) and its Water look (sea, lake, bog water,
  sulphur pool). The rule words rock and sand retire: the mountain's rocky
  ground and the coast's sand become Stone drawn in that biome's Stone look.
  Each look may still mix its two to four textures as today.
- **What follows in play:** Stone is not a harsh terrain for building. Any
  Token with no "Stands on" (187 of 198) may stand on Stone; only Farmland
  needs Grass. Water is the one terrain nothing dry stands on. So a
  stone-heavy place is short of farms, a grass-heavy place short of mines,
  and a water-heavy place short of **room**: every tenth of the mat under
  water removes about a dozen of the roughly 120 Token spots.

### Round 3 (owner, 2026-11-29)

- **R9. Arrangement: big regions plus a few patches.** One or two large areas
  carry most of a terrain's share, with a few small outliers for texture; one
  shared recipe for all biomes (not a signature shape per biome).
- **R10. Water may reach half the mat on the wettest biomes** (the cap rises
  from 45 % to 50 %); other biomes sit well below.
- **R11. The Guild Hall.** Owner: "Always place on Grass or Stone, but it
  doesn't change the ground around it. It doesn't need to be placed dead
  center, it can be anywhere on the map, though should tend towards the
  center." So: no cleared circle any more; the Hall stands on dry ground
  where the terrain allows, leaning to the middle. ⚠️ For the brief: today the
  Hall's centre spot is assumed by the layout (camps stand in an outer band
  measured from the centre, rare nodes at the edge, rivers bend round the
  clearing).
- **R12. The Starter Camp stays gentle and hand-laid, but gets real shares**:
  a proper pond or stream and a proper Stone patch, so it meets the 10 %
  floor and shows the three terrains from the start.

### Round 4 (owner, 2026-11-29)

- **R13. Three new biomes from the looks**: **Lavender fields** (flower
  meadow look C), **Geyser basin** (Yellowstone look B), **Ash waste**
  (volcano look B). Not picked: the all-pink blossom grove.
- **R14. Three more biome ideas wanted, with no look yet**: **Snowfield /
  tundra**, **Desert / dunes**, **Lake country / lagoon**. That makes
  **fifteen** on the list (R3 said about twelve).
- **R15. Spread: wedge leans, exotic further out.** Each wedge keeps leaning
  to its fitting biomes; the gentle ones fill the near rings, the strange
  ones appear from ring 2 or 3 and in the wild rings.
- **R16. World-map looks: look A for all four waiting biomes** (flower
  meadow A, cherry grove A, Yellowstone A, volcano A). This settles T-787's
  pick.

### Round 5 (owner, 2026-11-29)

- **R17. The proposed mix table is the right direction; the balancer tunes
  it.** The table in section 4 is the starting point; its ranges are dials.
- **R18. Order: terrain first, then biomes in waves.** First the new terrain
  rules on today's five kinds of place; then the four waiting biomes with
  Lavender fields, Geyser basin and Ash waste; Snowfield, Desert and Lake
  country when the owner has drawn or approved their looks.
- **R19. A new biome shares a parent's kind of place; its own content comes
  later**, one biome at a time, when the content agent has something fitting.
  (This amends T-615's "fitting camps and nodes" from a precondition to a
  later step.)
- **R20. Dry and frozen lands have real water in the biome's dress**: a
  crater lake, grey ash pools, an oasis, a dark lake between ice sheets.
  Fishing spots and Docks work there. Ice and lava are Stone looks.

### Round 6 (owner, 2026-11-29)

- **R21. Natural nodes lean with the ground.** A place that rolls more Stone
  gets somewhat more veins, more Water more fish, more Grass more trees and
  crops, around its kind of place's usual amounts; the total work for heroes
  stays the same.
- **R22. Each natural node on its own terrain**: veins and stone nodes on
  Stone, trees, crops and herbs on Grass, fish in Water; a node squeezed out
  of room falls back to any dry ground rather than being dropped.
- **R23. Wild odd layouts stay, as the rule-breakers**: the 10 % floor and
  the biome ranges may be broken there (an island place two-thirds sea).

### Round 7, the playmat's layout (owner, 2026-11-29)

Shown: [`arrangement_sketches.png`](research/biomes_terrain/arrangement_sketches.png)
(A in from the edges, B bands across, C a heart in the middle, D wherever it
falls).

- **R24. Arrangement A leads.** Owner: "A looks the most organic to me. I'd
  like to put in more work to making the terrain generation feel more alive
  and natural. The others are acceptable too, but probably as a mix with A."
- **R25. Water keeps its named forms, sized up, per biome** (sea on an edge,
  lakes, a river and a tarn, a mere with pools), each with a size dial. This
  is T-674, widened.
- **R26. Each terrain's floor comes as one real region**: the guaranteed 10 %
  includes at least one piece big enough for about six Tokens; the few
  patches on top may be small.
- **R27. Camps follow terrain.** Owner: "Distance doesn't matter anymore as
  we will allow the player to move any token, and ambushes don't happen
  anymore." So camps no longer keep to an outer band; each stands in its
  fitting ground.

### Round 8 (owner, 2026-11-29)

- **R28. Natural feel: wandering edges and transition ground.** Coastlines
  with bays and headlands, ragged stone edges with spurs and gullies; a beach
  between sea and land, scree between stone and grass, reeds and mud at a
  marsh's edge (looks only, drawn where two terrains meet). Not picked:
  terrains that relate to each other, one landmark per place.
- **R29. A as the base, plus one feature.** Every mat is built in from the
  edges; many also get one feature borrowed from the other arrangements: a
  river or ridge band crossing it, a stone heart near the middle, or a
  free-standing lake.
- **R30. The look is settled by screenshot rounds from a prototype**
  generator outside the game (as the earlier ground and river rounds); only
  the settled recipe is built into the game.
- **The owner called the topic explored** (2026-11-29).

## 3. The design in one place

**Three terrains.** A mat cell is Grass, Stone or Water. Grass takes
Farmland and the growing nodes; Stone takes the mines, the Quarry, the
Excavation and the veins; Water takes fishing spots, its shore the Dock.
Everything else stands on any dry ground, as today. Rock and sand stop being
rule words.

**Looks belong to the biome.** Each biome names a look for its Grass, its
Stone and its Water (and may mix two to four textures inside each, as looks
do today), plus the transition ground where two terrains meet. Sand, snow,
ash, basalt, mud and ice are looks.

**Shares.** Each biome has a range for each terrain (section 4); a new place
rolls within it. Every place has at least 10 % of each terrain, and each
terrain's floor includes one region big enough for about six Tokens. Water
never passes 50 %. Wild odd layouts may break all of this.

**Arrangement.** Terrain comes in from the mat's edges in one or two big
regions per terrain with wandering edges, plus a few small patches; many
mats add one feature (a river or ridge band, a stone heart, a free-standing
lake). Water keeps its named forms per biome, each with a size dial.

**On the mat.** The Guild Hall stands on Grass or Stone, leaning to the
middle, with no cleared ground round it. Natural nodes stand on their own
terrain and their numbers lean with the place's shares (total hero work
unchanged). Camps stand in their fitting ground. The Starter Camp stays
hand-laid and gentle, with a real pond or stream and a real Stone patch.

**Biomes.** Fifteen on the list (section 5), spread by wedge lean with the
exotic ones further out. What makes a biome is its terrain mix and look; a
new biome shares a parent's kind of place until it gets content of its own.

**Calls made by the planning session (correct any):**

- A place settled before the change keeps the ground it has; its rocky
  ground and sand read as Stone. A new game is the test.
- A camp's fitting ground is set per camp in the CMS (content agent), with
  any dry ground as the fallback so no camp is ever dropped.
- The world map's ground dials (water, grass, stone) already show a place's
  shares before it is settled; they keep doing so.
- The parents and rings in section 5 are first proposals for the content
  agent, not rulings.

## 4. The mix table (starting dials; the balancer tunes, R17)

Range rolled per place, in percent of the mat. Picture:
[`proposed_mix.png`](research/biomes_terrain/proposed_mix.png).

| Biome | Grass | Stone | Water | Stone looks like | Water is |
|---|---|---|---|---|---|
| Forest (Woodland) | 65–80 | 10–18 | 10–15 | rock | ponds |
| Meadow (Plains) | 60–75 | 10–15 | 12–25 | rock | lake, river |
| Flower meadow | 55–70 | 10–12 | 20–30 | rock | streams |
| Cherry grove | 55–70 | 10–15 | 18–28 | rock | ponds |
| Lavender fields | 50–65 | 25–35 | 10–12 | dry rock | a spring |
| Bog (Wetland) | 40–50 | 10–12 | 40–50 | rock | a mere and pools |
| Lake country | 35–45 | 10–15 | 42–50 | rock | big lakes |
| Yellowstone | 30–45 | 25–35 | 25–35 | ochre crust | hot springs |
| Coast (Riverside) | 20–30 | 25–40 | 35–45 | sand | the sea |
| Snowfield | 15–25 | 45–60 | 20–30 | snow and ice | dark lakes |
| Mountain (Highland) | 12–20 | 55–70 | 12–20 | rock | a river, a tarn |
| Ash waste | 15–25 | 60–72 | 10–12 | ash | grey pools |
| Geyser basin | 10–15 | 55–70 | 18–28 | pale crust | geyser pools |
| Volcano | 10–15 | 65–78 | 10–15 | basalt and lava | a crater lake |
| Desert | 10–15 | 72–80 | 10–12 | sand | an oasis |

The three ranges of a row cannot all be rolled freely (they must add to
100): roll the biome's one or two standing-out terrains, give the rest what
is left, and never go under the floor.

## 5. The fifteen biomes (parents and rings are proposals)

| Biome | State | World-map look | Parent kind of place | First ring |
|---|---|---|---|---|
| Meadow | live (Plains) | today's | its own | 1 |
| Forest | live (Woodland) | today's | its own | 1 |
| Mountain | live (Highland) | today's | its own | 1 |
| Bog | live (Wetland) | today's | its own | 1 |
| Coast | live (Riverside) | today's | its own | 1 |
| Flower meadow | waiting, wave 1 | look A (R16) | Plains | 1 |
| Cherry grove | waiting, wave 1 | look A (R16) | Woodland | 1 |
| Lavender fields | new, wave 1 | flower meadow look C (R13) | Plains | 2 |
| Yellowstone | waiting, wave 1 | look A (R16) | Wetland | 2 |
| Geyser basin | new, wave 1 | Yellowstone look B (R13) | Highland | 3 |
| Volcano | waiting, wave 1 | look A (R16) | Highland | 3 |
| Ash waste | new, wave 1 | volcano look B (R13) | Highland | 3 |
| Lake country | new, wave 2, no art | to draw | Riverside | 2 |
| Snowfield | new, wave 2, no art | to draw | Highland | 3 |
| Desert | new, wave 2, no art | to draw | Highland | 3 |

Unused looks stay in `research/world_map_biomes/` as a palette: the
all-pink blossom grove (cherry B), flower rows (flower B), petals (cherry C),
rust pools (Yellowstone C), red rock with lava pools (volcano C).

## 6. Order of work (R18) and who

1. **Prototype rounds** (director; research, no game code): sample mats per
   biome from a prototype generator, the owner picks over a few rounds (R30).
2. **Terrain on today's five kinds of place** (director): three terrains and
   looks per biome; the new ground generator with the biome ranges in the
   CMS; the Hall, nodes and camps on the new ground; transition ground; the
   Starter Camp re-laid. The balancer tunes the ranges; the content agent
   sets each camp's ground.
3. **Biomes, wave 1** (content agent for the kits, director for the list and
   looks): the four waiting biomes, Lavender fields, Geyser basin, Ash waste;
   exotic further out.
4. **Biomes, wave 2** (waits on the owner's looks): Snowfield, Desert, Lake
   country.

## 7. Open

- **Two world-map look picks disagree (2026-11-29), for the owner to
  settle.** R16 above is the owner's answer in this interview: look A for
  all four. The director reports the owner also said "use your
  recommendations" and is building, under T-787, flower meadow A, cherry
  grove **B**, Yellowstone **C**, volcano A. Flower meadow and volcano agree;
  cherry grove (A or B) and Yellowstone (A or C) do not. Neither clashes with
  the new biomes' looks (flower meadow C, Yellowstone B, volcano B).
- The exact ranges (balancer, after the prototype rounds show real mats).
- Which camp stands on which ground; each new biome's parent and first ring
  (content agent; section 5 is a proposal).
- Art: playmat looks for sand-as-Stone, snow, ash, crust; transition ground;
  the three wave-2 biomes' looks (owner directs; stand-ins are code-drawn).
- Whether a ground ever gains a rule of its own (R6: later, one at a time).
- The Farmland finding in section 1 (none placeable on Highland or
  Riverside today) goes away with step 2; not fixed separately.
