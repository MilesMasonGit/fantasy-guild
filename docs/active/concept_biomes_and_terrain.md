Status: draft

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

## 3. Open

*(filled in as the interview goes)*
