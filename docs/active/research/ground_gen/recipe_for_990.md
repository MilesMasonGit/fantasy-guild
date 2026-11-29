# The new ground: the recipe for brief 990

The settled recipe from brief 980's three prototype rounds (owner picks, 2026-11-29): edge style B, a grass heart
where Stone fills the middle, the Hall roaming, two cells at least, and every round 2 question answered as
recommended. The reference implementation is `round2.mjs` with `round2_dials.mjs`; the drawing is round 3
(`round3_notes.md`). The transition treatment, the first stand-in art, the drawing detail and the rivers' bars
wait on round 3's questions.

## The steps

1. **Roll the shares** from the place's own seed. In the biome's roll order, each terrain draws uniformly within
   its range, narrowed by a quarter point, and within what leaves the rest room for theirs. The last terrain
   takes what is left.
2. **Pick the feature,** from the same generator, by weight from the biome's menu. Each is kept to the mats it
   can stand on:
   - a stone heart only where grass fills the middle;
   - a grass heart only where Stone does;
   - a ridge band only where grass fills the middle and Stone is at least 14 %.

   A place's shares and feature never change; a retry redraws shapes only.
3. **Water first, in the biome's named form** (the table below). Rivers are the game's own `planWater` courses
   (brief 370), widened by the biome's dial, handed a Hall far off the mat so nothing bends round a clearing. The
   other water is sized to what the rivers leave. Every set of pools, ponds or springs has uneven sizes (a draw
   raised to 2.5). The biggest planned water body is at least 1.3 six-Token regions (125 cells).
4. **The other dry terrain** (Stone where grass fills the middle, grass where Stone does):
   - the feature's part (a heart 40–55 %, a ridge 55–75 %);
   - 8–14 % in two to four uneven patches;
   - the rest in one big region from a side, or two (always when the share is over 30 %, else 45 % of the time).
     A big region comes in where its way in from the side is dry (three probe lines, six tries), and its islands
     only from 2.2 six-Token regions.
   - The biggest region is planned at no less than 1.3 six-Token regions, taken from the patches, the second
     region, then the feature.
5. **Each region's field:** about how far inside it a point is, plus style B's noise scaled to its size. A slow
   warp (280-unit cells, 170 units), then octaves of 200 and 100 units (scaled), then 64 units (fixed).
6. **Fit:** each region to its planned area by its own threshold, then each terrain to its share by one more.
   Water first, then the dry terrain on what the water leaves; the rest is the middle ground.
7. **Two cells:** any part of a terrain no 64-unit disk fits inside takes the terrain most common round it.
   Rivers are exempt. Then specks under four cells take their rim's terrain.
8. **Cells** (32 units): water at half its 16 samples, or a quarter where a river's middle line runs; else the dry
   terrain with more samples (see "The cell rule").
9. **Check rulings 2 and 6:**
   - every terrain 10 % or more, within its range (half a point either way, for the cells' steps);
   - one region of each terrain of at least 96 cells (six Tokens 128 apart) that takes six Token centres;
   - water at most 50 %;
   - a dry spot for the Hall.

   Retry and fix-up handling below.
10. **The Hall:** the dry cell with dry neighbours nearest a seeded point, off the middle by up to 60 % of the half
    mat each way (the mean of two draws, so most stand near the middle). Nothing is cleared.

## The dials

All in `round2_dials.mjs`; each is a CMS candidate where marked.

- **Per biome (CMS):** the three ranges, the roll order, the middle ground, the water form and its dials, the
  river kind and widening, the feature menu and weights.
- **The recipe:**
  - patches 8–14 %, 2–4 of them;
  - a second big region over 30 % share, else 45 % odds, the first of two taking 55–70 %;
  - the biggest region at least 1.3 six-Token regions;
  - lobe depth over width 0.45–1, its middle up to 0.35 of its depth past the side;
  - islands 55 % of the time, 1 or 2, 48–96 units, only from 2.2 six-Token regions;
  - a heart 40–55 % of its terrain, within 30 % of the half mat of the middle;
  - a ridge 55–75 % of the Stone, half-width at least 48 units, up to 30 % off the middle, 70 % the long way,
    the driest of 8 lines;
  - a lake on the river 55 % of the time;
  - the Bog's pools: 8–13 of them, 16–24 % of the water, within 320 units of the mere;
  - the sea's knots every 440 units, up to 45 % off the mean, islands half the time;
  - the two-cell rule (2 cells), specks (4 cells), the Hall's wander (60 %), 3 fix-ups, 6 retries.
- **Style B:** the warp and octaves above; strength scales with a region's radius over 260 units, between 0.45
  and 1.8; cell sizes scale up to 1.15.

## What each biome names

Ranges are percent of the mat (concept section 4). "Rolled first" is the roll order.

| Biome | Grass / Stone / Water | Rolled first | Middle | Water's form | Feature menu (weights) |
|---|---|---|---|---|---|
| Meadow | 60–75 / 10–15 / 12–25 | grass, water | grass | river (or split, 1.2 wide) and a lake, a pond or two | none 3, stone heart 3, ridge 1, free lake 2 |
| Forest | 65–80 / 10–18 / 10–15 | grass, Stone | grass | a big pond (62–75 %) and 2–3 ponds | none 3, ridge 3, stone heart 3, river 1 |
| Mountain | 12–20 / 55–70 / 12–20 | Stone, water | Stone | the mountain river (1.3 wide) and a tarn | none 2, free lake 3, grass heart 3 |
| Bog | 40–50 / 10–12 / 40–50 | water, grass | grass | a mere (1–2 bodies) and 8–13 pools | none 3, stone heart 3, free lake 3, river 2 |
| Coast | 20–30 / 25–40 / 35–45 | water, Stone | Stone | the sea on one side, islands | none 3, grass heart 3, free lake (a lagoon) 3, river (to the sea) 3 |
| Flower meadow | 55–70 / 10–12 / 20–30 | grass, water | grass | a river and up to 3 streams joining it, ponds | none 3, stone heart 3, free lake 2 |
| Cherry grove | 55–70 / 10–15 / 18–28 | grass, water | grass | a big pond (42–55 %) and 3–5 ponds | none 3, stone heart 3, ridge 2, river 1 |
| Lavender fields | 50–65 / 25–35 / 10–12 | grass, Stone | grass | a spring (the game's, its pool sized up) | none 3, ridge 3, stone heart 3 |
| Yellowstone | 30–45 / 25–35 / 25–35 | Stone, water | grass | hot springs: one big, 8–14 more, 2–3 centres | none 3, stone heart 3, ridge 2 |
| Geyser basin | 10–15 / 55–70 / 18–28 | Stone, water | Stone | geyser pools: one bigger, 10–16 more, 2–3 centres | none 3, grass heart 3 |
| Volcano | 10–15 / 65–78 / 10–15 | Stone, water | Stone | a crater lake near the middle | none 3, grass heart 3 |
| Ash waste | 15–25 / 60–72 / 10–12 | Stone, grass | Stone | 3–6 grey pools | none 3, grass heart 3 |
| Lake country | 35–45 / 10–15 / 42–50 | water, grass | grass | 2–3 big lakes, islands | none 3, stone heart 3, river 3 |
| Snowfield | 15–25 / 45–60 / 20–30 | Stone, water | Stone | 2–3 long dark lakes | none 3, grass heart 3, free lake 2 |
| Desert | 10–15 / 72–80 / 10–12 | Stone, grass | Stone | an oasis; its grass heart round it | none 3, grass heart 3 |

**Looks per terrain** (Grass, Stone, Water; *italics* is a stand-in to draw, see `round3_notes.md`):

| Biome | Grass | Stone | Water |
|---|---|---|---|
| Meadow | meadow | stone | lake |
| Forest | forest | stone | lake |
| Mountain | *alpine turf* | mountain | lake |
| Bog | bog | stone | lake |
| Coast | *dune grass* | coast (sand) | sea |
| Flower meadow | flower_meadow | stone | lake |
| Cherry grove | cherry_grove | stone | lake |
| Lavender fields | *lavender rows* | *dry rock* | lake |
| Yellowstone | yellowstone | *ochre crust* | sulphur |
| Geyser basin | *basin grass* | *pale crust* | sulphur |
| Volcano | *scorched grass* | volcano | lake |
| Ash waste | *grey-olive grass* | *ash* | *grey pools* |
| Lake country | meadow | stone | lake |
| Snowfield | *tundra* | *snow and ice* | *dark lakes* |
| Desert | meadow | coast (sand) | lake |

## The cell rule (for 990 to decide)

A cell is water when half its 16 samples are, or a quarter where a river's middle line runs, as the game does
now. The question is a dry cell's terrain:

- **(a) The dry terrain with more of the cell's samples, a tie going to the middle ground** (recommended, and
  what round 2 runs). No line of middle ground appears where water meets the other dry terrain.
- (b) The other dry terrain at half the cell, else the middle ground (how Stone is decided today). A shore cell of
  7 water, 5 grass and 4 sand samples becomes sand, so a line of middle ground one cell wide runs along every
  shore between water and the other dry terrain. Those cells are real Stone for the rules.

## Determinism

- Every random number comes from the game's seeded generator (`mulberry32`), and all noise is the game's
  integer-hash value noise (`noiseAt`, `noiseLayer`).
- Only + - x / and square root (with min, max, absolute value and floor). No trigonometry, `Math.hypot`, `**`,
  `Math.pow` or `Math.random`.
- Directions come by rejection. The distance transform is Felzenszwalb and Huttenlocher's (+ - x / only). The fits
  bisect.
- The fast path sorts numbers to count them; a sort compares exactly, and the slow path (no sort) gives the same
  mats (90 of 90).
- The page code (Python, the harness's recolouring) makes no map.

## Cost, and where to cut it

| | Measured | Today |
|---|---|---|
| Making a mat's ground (round 2, fast path) | 73 ms a mat on average over 3,000 mats; 79 ms in a back-to-back run (fitting 18 ms, the regions' fields 39 ms, the rest finishing and checks) | 9 ms (`Layout.js`'s ground step, Meadow, no Tokens) |
| Drawing it (round 3: the plan, then the screen pass, in Chrome) | 130 ms a mat, treatment A (plan 81, screen 49); C 136 ms | not measured here |

Making a mat runs once, when a place is made; drawing runs when a Region is shown. Where to cut the making:

- the regions' fields are half of it: share one noise lattice per terrain rather than per region, and stop a
  region's box at its fit;
- the rivers are rasterised once per stream tried: rasterise only the kept ones;
- the two-cell rule runs per fix-up: run it once, after the last fit;
- it can run in a worker, as the world map's picture does.

## Retries and fix-ups

- A **fix-up** refits a terrain whose cells missed its share, aiming off by what the cleaning took; up to 3. Over
  3,000 mats: 83, mostly a share the two-cell rule took just under 10 %, or Lake country's water just over 50 %.
- A **retry** redraws the shapes with the same shares and feature, when a terrain has no six-Token region (a river
  cut it in two) or the Hall has nowhere to stand; up to 6. Over 3,000: 29 (1.0 %), mostly the Flower meadow
  (four rivers cut its 10–12 % Stone) and the Desert (its ring of grass round the oasis).
- **Failed:** 0 of 3,000. A failed mat would keep its last attempt; the game should log it.

## For the balancer: range ends no place can reach

| Biome | Range | Reachable |
|---|---|---|
| Forest | grass 65–80 | 67–80 |
| Mountain | Stone 55–70 | 60–70 |
| Flower meadow | grass 55–70 | 58–70 |
| Cherry grove | grass 55–70 | 57–70 |
| Lavender fields | grass 50–65 | 53–65 |
| Geyser basin | Stone 55–70 | 57–70 |
| Volcano | Stone 65–78 | 70–78 |
| Ash waste | grass 15–25 / Stone 60–72 | 16–25 / 63–72 |
| Desert | Stone 72–80 | 73–80 |

## What the game's drawing must change

The full list, with the code it touches, is in `round3_notes.md`. In short:

1. The new water needs a field the lake and spring looks can read: new shape kinds, or a fine water map.
2. Rivers' records and the other water must draw together.
3. Keep an 8-unit map (or the shapes) for drawing.
4. Each biome names a look for each of its three terrains.
5. Water looks are chosen per biome.
6. The Hall's spot replaces the fixed clearing.
7. Transition ground needs a step in the plan.
8. The stand-ins become real looks.

## The owner's rulings on the three rounds (2026-11-29)

Recorded by the director from the owner's answers; these settle the options above.

- **Edges: style B everywhere** (ragged coves, points and islets), at two cells wide: nothing thinner than two grid cells; the dozen or so stray single cells a mat are accepted.
- **Stone-middle biomes get a grass heart** (a meadow or oasis near the middle); the Desert's heart sits round its oasis.
- **The Guild Hall may roam** up to about 60 % of the half mat from the centre, on Grass or Stone with dry neighbours, nothing cleared.
- **Flower meadow:** streams with ponds for the rest of its water. **Yellowstone and Geyser basin:** many uneven pools about two or three centres.
- **Transition ground: treatment C, broken margins** (mud and reeds round fresh water, scree at the foot of rock, broken into patches that thin out from the edge; a wider beach).
- **The ground is drawn from the fine (8-unit) map**; the rules keep the 32-unit cells.
- **Rivers keep their sand bars**: rivers draw from their own records beside the new water.
- **Art first:** alpine turf (Mountain) and dune grass (Coast); then the rest of the stand-ins.

