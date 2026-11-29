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

*(filled in as the interview goes)*

## 3. Open

*(filled in as the interview goes)*
