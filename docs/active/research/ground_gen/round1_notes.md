# The new ground, round 1: shapes (brief 980 G1, T-807)

A prototype of the new ground recipe, outside the game: each sample is one playmat's three-terrain map
(Grass, Stone, Water) made from a biome's ranges and a seed. Flat colours; the looks come in round 3.

**Pictures** (in this folder):

- `round1_page.png`: everything on one page: Mountain, Bog, Coast, Meadow, Forest; for each, the three edge
  styles A, B, C and today's generator, six seeds each, every sample captioned with its shares and the checks.
- `round1_edges_A.png`, `round1_edges_B.png`, `round1_edges_C.png`: one edge style, all five biomes, larger.
- `round1_mountain.png`, `round1_bog.png`, `round1_coast.png`, `round1_meadow.png`, `round1_forest.png`: one
  biome, the three styles and today, larger.

The same seed gives the same layout in A, B and C (only the edges differ), so a column compares styles. The
"today" row is the game's own ground step (`Layout.js` on `main`) with each biome's row from `data/world.json`,
rolled as a world place rolls it, the prototype's seed standing in for a place's: typical mats of today, not
particular world places.

**Files:** `round1_dials.mjs` (every number), `round1.mjs` (the generator), `round1_today.mjs` (the game's
own ground step on the same seeds), `round1_page.py` (the pages), `round1_check.py` (checks the rulings from
the cells alone, separately from the generator). To remake the round:

    node docs/active/research/ground_gen/round1.mjs <scratch>/round1.json
    node docs/active/research/ground_gen/round1_today.mjs <scratch>/today.json
    python docs/active/research/ground_gen/round1_check.py <scratch>/round1.json
    python docs/active/research/ground_gen/round1_page.py <scratch>/round1.json <scratch>/today.json <out dir>
    node docs/active/research/ground_gen/round1.mjs --stats 200      (the retry rates below)

## The recipe, in plain steps

1. **Roll the shares.** Each biome has a range for each terrain (concept section 4). The terrains that stand
   out are rolled first, each inside its range while leaving the others room for theirs; the last takes what
   is left. So every share is in range and adds to 100.
2. **Pick the one feature, or none,** from the biome's menu: a free-standing lake, a stone heart near the
   middle, a ridge band across, or a river across. A ridge needs at least 14 % Stone (a band across the mat is
   about 9 % on its own); a heart or ridge needs Stone not to be the middle ground. About two mats in three get
   one (60 to 72 % by biome, over 300 places each); the Meadow's ridge is rare (3 %), as its Stone seldom
   reaches 14 %.
3. **Water first, in its named forms.** Rivers are the game's own (the brief 370 river maker, unchanged,
   widened by a per-biome dial). Then the biome's form, sized to what the river leaves: the Coast's sea along
   one side (with islands), the Bog's mere (one or two big bodies in from the sides) with 8 to 13 pools about
   its shore, the Mountain's tarn and the Meadow's lake (on the river, at an edge, or standing free), the
   Forest's big pond and two or three small ones.
4. **The other dry terrain.** On grass biomes that is Stone; on Mountain and Coast it is grass, and Stone fills
   the middle. Its plan: the feature's part, 8 to 14 % kept for two to four small patches, the rest in one big
   region coming in from a side (two when its share is over 30 %, else about half the time). The biggest region
   is never planned under 1.3 six-Token regions, and it comes in where its way in from the side is dry, so water
   does not cut it in two. Big regions may carry islands of the middle ground.
5. **Wandering edges.** Each region has a field: about how far inside it a point is. The edge style's noise is
   added to that field, scaled to the region's size, so a pond gets bays in proportion to a pond and a sea in
   proportion to a sea.
6. **Fit the shares.** Each region is sized to its planned area by its own threshold (its size dial), then all
   of a terrain's regions together to the rolled share by one more. Water first, then the dry terrain on what
   is left. Whatever remains is the middle ground.
7. **Clean and count.** Specks under 4 cells take the terrain round them. A cell is water when half its 16
   sample points are (a quarter on a river's middle line, as the game does now), else the dry terrain at half,
   else the middle ground.
8. **Check rulings 2 and 6.** If a share misses, refit up to 3 times (a fix-up). If a terrain has no six-Token
   region, draw new shapes with the same shares and feature (a retry), up to 6 times.
9. **The Guild Hall** stands on the dry cell (its eight neighbours dry too) nearest a seeded point that leans
   to the middle: up to 35 % of the half mat off it, most near it. Nothing is cleared round it.

## The dials

All in `round1_dials.mjs`. Per biome (one shared recipe, R9; these only fill it in):

| Biome | Rolled first | Middle ground | Water's forms | River | Feature menu (weights) |
|---|---|---|---|---|---|
| Mountain | Stone, water | Stone | river and tarn | the game's mountain river, 1.3 wide | none 2, free lake 3 |
| Bog | water, grass | grass | mere and pools | river, as the game's | none 3, stone heart 3, free lake 3, river 2 |
| Coast | water, Stone | Stone | the sea on one side | river into the sea | none 3, free lake 3, river 3 |
| Meadow | grass, water | grass | river and lake | river or split river, 1.2 wide | none 3, stone heart 3, ridge 1, free lake 2 |
| Forest | grass, Stone | grass | ponds | river, 0.85 wide | none 3, ridge 3, stone heart 3, river 1 |

The recipe's own dials: the share kept for patches (8 to 14 %) and how many (2 to 4); when a second big region
comes (share over 30 %, else 45 % of the time) and its part (30 to 45 %); the least biggest region (1.3
six-Token regions); a big region's depth over its width (0.45 to 1) and how far its middle may sit past the
side; islands (55 % of big regions, on dry ground only those of 2.2 six-Token regions or more, 1 or 2, 40 to 90
units); the heart's part of the Stone (40 to 55 %) and how near the middle (30 % of the half mat); the ridge's part (55 to 75 %), least half-width (44 units) and how far
off the middle (22 %); a lake on the river 55 % of the time; the Bog's pools (8 to 13, 16 to 24 % of the water,
within 320 units of the mere); the Forest's big pond (62 to 75 % of the water); the sea's knots (every 440
units, up to 45 % off the mean, islands half the time); specks under 4 cells; the Hall's wander (35 %); 3
fix-ups, then 6 retries. Each edge style is a set of noises (a slow push of the outline, then octaves, each a
size and a strength), one set for water and one for the dry edges.

## Six Tokens, measured

Tokens stand 128 units apart. Six of them, one 128 x 128 square each, is 98,304 square units: **96 terrain
cells** (32 x 32 units), **4.9 % of the 1920 x 1040 mat** (1,980 cells, counted as the game counts them). The 10 %
floor is 198 cells, so the six-Token region is about half of the floor. The check: the terrain's biggest region
of cells side by side is at least 96 cells and takes six Token centres 128 units apart (the game judges a Token
by the cell under its centre).

**Where the rulings cannot all hold:** on the shipped mat they always can (3,000 test mats, none failed). They
cannot on a mat under about 960 cells (for example 1344 x 728, a size only the dev Mat Tuner can set), where
10 % is under 96 cells. The wild odd layouts (R23) are exempt by ruling. Nothing to stop for in round 1.

## The edge styles

- **A. Soft bays:** big rounded bays and headlands, smooth shores and edges. A slow push of the whole outline
  and two gentle octaves of noise.
- **B. Ragged coves:** many small coves, points and islets; broken, crinkled edges. The same push, with three
  finer octaves on top that do not shrink with the region.
- **C. Spurs and gullies:** Stone and grass edges get spurs reaching out and gullies cutting in, from ridged
  noise whose crest lines wander and branch, tapering as they leave the edge; water gets bays and headlands
  (between A and B).

Water and the dry edges take separate noise sets in every style, so a mix is a dial change: for example B's
shores on water with C's spurs on Stone and grass.

## Measured shares and retry rates

**The round's 90 samples:** all met rulings 2 and 6 at the first try: no fix-up, no retry (the generator's
own check and `round1_check.py` agree; the checker was shown to catch a mat with no Stone, scattered Stone, a
Hall in the water and a flooded mat). Each measured share lands within 0.4 of a point of its roll (0.05 on
average). The Halls stand a median 23 % of the half mat from the middle, at most 46 %.

**Over 3,000 mats** (`--stats 200`: 200 seeds for each biome and style), measured shares, average [least to most]:

| Biome | Grass | Stone | Water | Table: grass / Stone / water |
|---|---|---|---|---|
| Mountain | 17.6 [12.4-19.9] | 64.8 [60.5-69.8] | 17.6 [12.5-19.9] | 12-20 / 55-70 / 12-20 |
| Bog | 44.5 [40.1-49.3] | 10.9 [10.1-11.8] | 44.6 [40.2-49.6] | 40-50 / 10-12 / 40-50 |
| Coast | 25.7 [20.5-29.7] | 34.7 [26.3-39.9] | 39.6 [35.2-44.9] | 20-30 / 25-40 / 35-45 |
| Meadow | 67.1 [60.4-74.8] | 12.9 [10.1-14.9] | 20.0 [12.4-24.9] | 60-75 / 10-15 / 12-25 |
| Forest | 73.0 [67.4-79.4] | 14.3 [10.2-17.9] | 12.7 [10.3-14.9] | 65-80 / 10-18 / 10-15 |

(The three styles agree to a tenth: the shares are rolled the same, only the edges differ.)

| | First try | Fix-up | Retry | Failed |
|---|---|---|---|---|
| All 3,000 | 2,988 | 0 | 12 (0.4 %) | 0 |
| Mountain, Coast (600 each) | 600 | 0 | 0 | 0 |
| Bog (600) | 596 | 0 | 4 | 0 |
| Meadow (600) | 595 | 0 | 5 | 0 |
| Forest (600) | 597 | 0 | 3 | 0 |

Every retry had one cause: **the Stone had no six-Token region** on a biome with 10 to 15 % Stone, where a river
or pond cut the big Stone region in two; one retry fixed each. Every terrain's biggest region was at least 96
cells on every mat (the tightest: exactly 96). Before two changes to the recipe (the biggest region planned at
1.3 six-Token regions or more, and a dry way in from its side), an earlier 200-seed run retried 7 % of Bog
mats, 10 % of Meadow and 2.5 % of Forest, for the same cause; refitting the shares never helps a split region,
so such a miss now goes straight to a retry. The 3,000 took 407 s: 0.14 s a mat.

## Finding for the balancer

Two ends of the table no place can reach: **Mountain Stone never rolls under 60 %** (grass and water are 20 %
at most each), and **Forest grass never under 67 %** (Stone 18 % and water 15 % at most). The other three
biomes can reach every value in their ranges.

## Determinism, and porting

The generator keeps to the game's limits: every random number from the game's seeded generator, the game's
integer-hash value noise, and only + - x / and square root (with min, max, absolute value and floor). Shares
are fitted by bisection, not sorting; directions come by rejection; no trigonometry anywhere in the map-making.
It imports the game's own noise, generator and river maker. The only trigonometry is in `round1_page.py`, which
draws today's dashed ring; that is drawing, not the map.

A port could store what the game stores for water today: per region a handful of shape numbers and its size
threshold, per terrain one threshold, and a salt; the river is already a stored record.

**Cost:** 0.14 s a mat in node over the 3,000-mat run, against 9 ms a mat for today's ground step (60 Meadow
mats, no Tokens; measured on this machine, not under the same load: a side-by-side run gave the prototype 0.2 s
with the stats run going beside it). Unoptimised: every region's field is worked out over the whole mat, and every fit is a 44-step bisection over
every sample. A port can keep each region to its own box. It runs once, when a place is made.

**Cells and drawing:** B's finest crinkle and C's thinnest spur tips are narrower than a 32-unit cell, so the
cells see them as a step. The pictures follow the field, as the game draws water now; the shares and checks
count cells.

## What I would change next (round 2)

- Build the style the owner picks, mixed per terrain if asked, across all fifteen biomes.
- Keep each spur at least two cells wide (open the region by a cell), so the cells keep every spur the drawing
  shows.
- Spread the Bog's pool sizes more, and give A's lakes a fourth lobe now and then (some still read round).
- Mountain mats look alike: a river, a tarn and grass from the sides every time. See question 2.
- Give the wave-1 biomes their own water forms (sulphur springs, geyser pools, a crater lake, grey ash pools,
  an oasis); each maps onto a piece the recipe has (the game's spring pools, lakes, ponds).
- Keep each region's field to its own box, for speed.

## Questions for the owner

1. **Which edge style goes into round 2?**
   - **(a) Mix: B's ragged shores on water, C's spurs and gullies on Stone and grass** (recommended: it is
     R28's own words, coastlines with bays and headlands and ragged stone edges with spurs and gullies, and
     both halves are on the page: B's water rows, C's dry edges).
   - (b) C as drawn (spurs on dry edges, smoother bays on water).
   - (c) B everywhere (crinkled shores and edges, no spurs).
   - (d) A everywhere (smooth; closest to the blobs the owner wants to leave behind).
2. **Where Stone fills the middle (Mountain and Coast now; Ash waste, Geyser basin, Volcano, Desert and
   Snowfield later), what is the "heart" feature?** A stone heart cannot stand out there.
   - **(a) A grass heart: a meadow or oasis near the middle** (recommended: the same feature, flipped, so
     every biome has the full menu).
   - (b) No heart there: those biomes get only a lake or a river as their feature.
   - (c) A water heart: a free-standing lake near the middle (the free lake, held to the middle).
3. **How far may the Hall wander from the middle?** Today up to 35 % of the half mat.
   - **(a) Keep it** (recommended: near the middle on most mats, now and then by a shore).
   - (b) Closer: at most 15 %, nearly always central.
   - (c) Further: up to 60 %.
