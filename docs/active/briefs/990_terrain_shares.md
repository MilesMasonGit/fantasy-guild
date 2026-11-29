# Brief 990 — Terrain takes a real share: three terrains, looks per biome, the new ground

*Written 2026-11-29 by the biomes and terrain planning session from the
owner's interview
([concept_biomes_and_terrain.md](../concept_biomes_and_terrain.md), approved
2026-11-29). Tickets T-808 to T-812; takes in T-674. Needs brief 980's
settled recipe before T2.*

**What the player gets.** A mountain place is mostly stone with a real river,
a marsh is nearly half water, a coast is sea, sand and a strip of dune grass:
each kind of place has its own mix of the three terrains, rolled per place,
and the world map's ground dials show it before settling. Every place still
has some of everything (at least a tenth each of Grass, Stone and Water), so
a farm, a mine and a dock always have a home. Shores wander, and beaches,
scree and reeds sit where terrains meet. The Guild Hall stands wherever the
land lets it near the middle, with no cleared circle.

## Rulings (owner 2026-11-29)

All in the concept doc (R1 to R30); the ones a builder could get wrong:

1. **Three terrains mechanically: Grass, Stone, Water.** "Sand should be
   considered Stone." Rock and sand stop being rule words; nothing in the
   content names them. A ground gains no new rule in this brief.
2. **The biome supplies the looks**: one for its Grass, one for its Stone,
   one for its Water, and the transition ground; each may mix textures as
   looks do today.
3. **Ranges per biome, rolled per place**; the concept doc's section 4 table
   is the starting data and the balancer tunes it. **Floor: 10 % of each
   terrain on every place**, each floor with one region for about six
   Tokens. **Water at most 50 %.**
4. **Wild odd layouts stay and may break rules 3** (islands, chasm, mostly
   water, cramped).
5. **The Hall**: "Always place on Grass or Stone, but it doesn't change the
   ground around it. It doesn't need to be placed dead center, it can be
   anywhere on the map, though should tend towards the center."
6. **Nodes on their own terrain** (veins and stone nodes on Stone; trees,
   crops and herbs on Grass; fish in Water), any dry ground as the fallback,
   never dropped. **Node counts lean with the place's shares**, the total
   hero work unchanged.
7. **Camps follow terrain**: "Distance doesn't matter anymore as we will
   allow the player to move any token, and ambushes don't happen anymore."
   No outer band; each camp's fitting ground is set per camp in the CMS, any
   dry ground as the fallback.
8. **The Starter Camp stays hand-laid and gentle**, with a real pond or
   stream and a real Stone patch (meets the floor).
9. **A place settled before this keeps its ground**; its stored rock and
   sand read as Stone. Old saves are not otherwise protected: a new game is
   the test.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
the concept doc (section 1 has the measured shares of today's mats and the
script's method), brief 980's written recipe. Code read 2026-11-29 (the code
wins): `src/config/biomeTerrain.js` (the biome table: water shapes, sea
share, Stone patches; `rollBiomeTerrain`), `src/systems/world/cellMat.js`
(a place's nodes, camps and terrain roll; `LAYOUT_GROUND` for the wild
layouts), `src/systems/atlas/Budget.js` (`BIOME_GROUND`: one base terrain
per biome, rock for mountain and volcano, sand for coast),
`src/systems/atlas/Layout.js` (`firstGround`, `hallSpot` at the mat's
centre, `HALL_CLEARING`, `CAMP_BAND`, `NOOK_BAND`, `RARE_BAND`, `AFFINITY`,
"the ground follows the nodes"), `WaterShapes.js`, `StoneShapes.js`,
`TerrainMap.js` (`TERRAIN`, `STANDS_ON`, `MAX_WATER_SHARE` 0.45, the stored
legend), `src/systems/world/placeGround.js` (the world map's dials),
`src/config/registries/terrainRegistry.js` (looks keyed by terrain) and
`regionGround.js` (`looksForGround`), `src/systems/atlas/StarterCamp.js`,
the CMS's `BiomeTable.jsx` and `cms/src/engine/worldTables.js`. **Stop and
report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| T1 | T-808 | **Three terrains, looks per biome.** A cell is Grass, Stone or Water; the stored legend's rock and sand read as Stone on load; each biome's row names its Grass, Stone and Water looks (the CMS biome card), seeded so today's five kinds of place draw as they do now (the mountain's rocky ground and the coast's sand become those biomes' Stone looks). "Stands on" keeps Grass, Stone, Water and Shore; Rock and Sand leave the CMS's chips. Report what else read rock or sand (events' ground, the fringe beach, groves' leanings) | engineer | — |
| T2 | T-809 | **The new ground.** Brief 980's recipe in `Layout.js`: ranges per biome for the three terrains in the biome table and its CMS card (section 4 as the shipped values), rolled per place; the floor and its one real region; water to 50 %; in from the edges plus one feature; wandering edges; named water forms with a size dial (closes T-674); wild layouts kept. Same determinism rules as today. The world map's dials read the new ground | engineer | T1; 980 settled |
| T3 | T-810 | **The Hall, nodes and camps.** The Hall on Grass or Stone leaning to the middle, no clearing (find and re-base everything measured from the centre or the clearing); nodes on their own terrain with the fallback; node counts lean with the rolled shares, hero work held; camps in their fitting ground (a per-camp CMS field, default any dry ground), no outer band | engineer | T2 |
| T4 | T-811 | **Transition ground**: the treatment the owner picked in 980 G3, drawn where two terrains meet, per biome, built once per place like the rest of the ground picture | builder | T2 |
| T5 | T-812 | **The Starter Camp re-laid** by hand with a pond or stream and a Stone patch that meet the floor; the opening's steps still find what they need | builder | T1 |

T4 and T5 can run beside T3. T2 and T3 touch the same layout file, one at a
time.

## Done when

- The gate passes. **Expect WORK CHANGED** wherever a bench scenario or test
  generates a place (say which); the bench's fixed mat should hold.
- The concept doc's measuring script, re-run on the new generator over 400
  places per biome: every place at least 10 % of each terrain and at most
  50 % water (wild layouts apart), each biome's average inside its range.
- In the running game, a new game: settle a Highland, a Wetland and a
  Riverside place and compare each with the world map's dials; build a
  Farmland, a mine on an Excavation and a Dock in each; find the Hall off
  the dead centre on dry ground; veins on Stone, trees on Grass; a camp in
  its ground; a wild island place still mostly sea; the Starter Camp's pond
  and Stone patch; load a save with a place settled before the change (its
  ground unchanged, a mine still allowed on its old rocky ground).
- `bench:draw --compare` once for the cost log (the ground picture changed).
- **Eye-check: yes**: one look after T2 (the five kinds of place, three
  settled places each), one at the end.

## Owner CMS to-do

After T2: look over the biome table's new ranges on the CMS world page (the
balancer proposes changes). After T3: the content agent sends a change pack
setting each camp's ground. Art, whenever the owner likes: Stone looks for
sand, and the transition ground, to replace the code-drawn stand-ins.
