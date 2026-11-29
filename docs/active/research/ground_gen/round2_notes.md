# The new ground, round 2: all fifteen biomes (brief 980 G2, T-807)

Round 1's picks (owner, 2026-11-29): **edge style B, ragged coves, everywhere; a grass heart where Stone fills
the middle; the Guild Hall roams up to about 60 % of the half mat from the middle.** This round puts that recipe on
every biome of the concept doc's section 4, four seeds each, flat colours.

**Pictures** (in this folder):

- `round2_page.png`: all fifteen biomes on one page, four seeds each. Every sample is captioned with its shares,
  whether rulings 2 and 6 held, its feature and seed, and what its water is.
- `round2_live.png` (today's five kinds of place), `round2_wave1.png` (flower meadow, cherry grove, lavender
  fields, Yellowstone, geyser basin, volcano, ash waste), `round2_wave2.png` (lake country, snowfield, desert): the
  same, larger.
- `round2_cells.png`: what holding B to two cells did, round 1's B against round 2's, each as drawn and as the
  cells the game would store.

Each biome's note on the pages says which look its Grass, Stone and Water stand for (the table's "Stone looks
like" and "Water is"), and marks the six with no ground look in the game yet. Everything is drawn in the same
three flat colours; the looks come in round 3.

**The four seeds** of a biome are the first seeds whose place rolls, by itself, each feature on the biome's menu,
then one with no feature. Every sample is a real roll, and every variant shows. (The Meadow's ridge is rare, so
its seeds are 1, 2, 3 and 7.)

**Files:** `round2_dials.mjs` (every number), `round2.mjs` (the generator), `round2_page.py` (the pages) and
`round2_check.py` (checks the rulings from the cells alone, its ranges copied from the concept doc). To remake the
round:

    node docs/active/research/ground_gen/round2.mjs <scratch>/round2.json
    python docs/active/research/ground_gen/round2_check.py <scratch>/round2.json
    python docs/active/research/ground_gen/round2_page.py <scratch>/round2.json <out dir>
    node docs/active/research/ground_gen/round2.mjs --stats 200          (the shares and retry rates below)
    node docs/active/research/ground_gen/round2.mjs --crinkle 10         (round 1's B against round 2's)
    node docs/active/research/ground_gen/round2.mjs --compare-fast 6     (fast fitting against slow)

Round 1's files are unchanged, the record of round 1.

## What changed from round 1

1. **Edge style B everywhere,** for water and dry edges alike. A and C are gone.
2. **B held to two cells.** Round 1's B had two octaves finer than a cell (25 and 12 units) and one of 48 units;
   round 2's finest is 64 units (two cells). On top of that, a **two-cell rule**: after the fit, any part of a
   terrain no disk two cells across fits inside (a spit, neck, inlet or sliver) takes the terrain most common round
   it. Rivers are exempt: they keep their own banks and the game's cell rule. See "Two cells" below.
3. **A grass heart** where Stone fills the middle (Mountain, Coast, Snowfield, Geyser basin, Volcano, Ash waste,
   Desert). On the Desert the grass heart is round its oasis.
4. **The Hall roams** up to 60 % of the half mat from the middle (a bell shape, so most still stand near it). It
   still stands on a dry cell with dry neighbours, with nothing cleared.
5. **The ten new biomes' water**, each the form the concept doc's table names (next section).
6. **Pools and patches of uneven size:** each size is a draw raised to 2.5, so a set has a few big and many small.
   This is the Bog's pools' spread, and every set of pools, ponds, springs and patches uses it.
7. **Every terrain's biggest region is planned at 1.3 six-Token regions or more,** water too (round 1 did this
   only for the dry terrain). It matters for the pool biomes.
8. **A cell's terrain:** water at half its samples (a quarter on a river's middle line, as the game does now),
   else **the dry terrain with more samples**. Round 1 asked the other dry terrain for half the cell, so a shore
   cell of 7 water, 5 grass and 4 sand samples became sand: a line of middle ground one cell wide along every
   shore between water and the other dry terrain.
9. **The ridge band takes the driest of eight lines,** so a lake less often hides it.
10. **Faster fitting** (below).

## Water in its named forms

The concept doc's table names a water form for every biome, so none had to be invented. How each is drawn, and
where the form had to stretch to reach its share:

| Biome | Water is (table) | Drawn as |
|---|---|---|
| Meadow | lake, river | the game's river or split river, a lake on it, at an edge or standing free, a pond or two |
| Forest | ponds | one big pond (62–75 % of the water), two or three small |
| Mountain | a river, a tarn | the game's mountain river, a tarn at an edge or standing free, a pool or two |
| Bog | a mere and pools | one or two big bodies in from the sides, 8 to 13 uneven pools about their shore |
| Coast | the sea | the sea along one side, with islands; a lagoon when the feature is a free lake |
| Flower meadow | streams | the game's river with up to three narrower streams (the game's rivers, cut where they meet it); ponds for the rest |
| Cherry grove | ponds | one big pond (42–55 %), three to five smaller |
| Lavender fields | a spring | the game's spring (a pool and its stream to the mat's edge), the pool sized up to the share |
| Yellowstone | hot springs | one big spring and 8 to 14 smaller, about two or three centres |
| Geyser basin | geyser pools | one bigger pool and 10 to 16 smaller, about two or three tighter centres |
| Volcano | a crater lake | one round lake near the middle (85–100 % of the water), maybe a pool |
| Ash waste | grey pools | three to six uneven pools, the biggest a six-Token region |
| Lake country | big lakes | two or three big lakes, in from the sides or standing free, with islands |
| Snowfield | dark lakes | two or three long lakes (four to six lobes in a wandering line), between the ice |
| Desert | an oasis | one pool near the middle, maybe a small one; the grass heart, when drawn, is round it |

**Where a form stretched:** three biomes' water shares are bigger than their named form usually is.

- The Flower meadow's streams carry 20–30 % of the mat only with ponds beside them: the streams take up to 88 %
  of the water.
- Yellowstone's and the Geyser basin's springs, at 25–35 % and 18–28 %, are the size of small lakes.

These are questions 1 and 2.

## Two cells: what I did to B, and what the cells now hold

Measured over 150 mats (ten seeds for each biome), the same seeds and shapes each way:

| | One-cell-wide cells a mat | Mat under two cells wide | Shapes the cells lose |
|---|---|---|---|
| Round 1's B, no two-cell rule | 20.3 | 1.80 % | 0 |
| Round 2's B (finest noise 64 units), no rule | 18.8 | 1.45 % | 0 |
| Round 2's B with the two-cell rule (this round) | 12.6 | removed | 0 |

- **Coarsening B** took a fifth off the parts under two cells. The rule removes the rest, so every shape drawn holds
  at least one cell: each surviving part holds a disk two cells across, and that disk always covers more than half
  of some cell.
- **What is left:** about 12.6 single cells a mat (0.6 % of the cells). They come from three things:
  - a neck two cells wide that falls across the cell grid and lands as one cell;
  - a sliver of ground between a river and another terrain (the river keeps its banks);
  - patches only just big enough.
  A rule at three cells (96 units) would remove those too, at the cost of more of B's crinkle. That is question 3.
- **Fine crinkle was erased either way.** With round 1's B and the rule, the residue is the same (12.3 single
  cells). The rule rounds every outline to a two-cell radius, so the crinkle under that size goes; the coarser B
  just stops drawing what the rule would take away.

## Faster fitting

Fitting is the sizing of each region, the two share fits, and the two-cell rule. These changes were made:

- each region's field worked out only inside its box, with the noise read from lattices;
- each share fit by the threshold at which each cell turns (binary search over those);
- each region's size from its values sorted once;
- the two-cell rule by two exact distance transforms instead of a disk test at every sample.

The old way stays in as `slow`. Over 90 mats (six seeds a biome), fast and slow made **the same samples and cells on every mat**.
Back to back on this machine:

| | Slow (round 1's way) | Fast | |
|---|---|---|---|
| Fitting | 42 ms a mat | 18 ms a mat | 2.3x |
| Drawing the regions' fields | 60 ms | 39 ms | 1.5x |
| Whole mat | 113 ms | 79 ms | 1.4x |

Most of what is left is drawing each region's field (its shape and noise), done once a region. The millisecond
figures vary run to run on this machine; the ratios held across four runs (1.4x to 1.5x for the whole mat, 2.3x
to 2.4x for fitting).

## The recipe, in plain steps

1. **Roll the shares** in the biome's ranges: the standing-out terrains first, each leaving the others room, the
   last takes what is left.
2. **Pick one feature or none:** a stone heart (where grass fills the middle) or a grass heart (where Stone
   does), a ridge band (Stone at least 14 %, not the middle), a river across, or a free-standing lake.
3. **Water first, in the biome's named form** (the table above); rivers are the game's own.
4. **The other dry terrain:** the feature's part, 8 to 14 % in two to four patches, the rest in one or two big
   regions coming in from the sides where the way in is dry. The biggest region is at least 1.3 six-Token
   regions.
5. **Wandering edges, style B,** scaled to each region's size.
6. **Fit:** each region to its size, then each terrain to its share.
7. **Two cells:** parts narrower than two cells take the terrain beside them (rivers exempt). Specks under four
   cells go.
8. **Count cells:** water at half (a quarter on a river's middle line), else the dry terrain with more samples.
9. **Check rulings 2 and 6:** a missed share refits (a fix-up); a terrain with no six-Token region redraws its
   shapes with the same shares and feature (a retry).
10. **The Hall:** the dry cell, with dry neighbours, nearest a seeded point up to 60 % of the half mat from the
    middle.

## Measured shares and retry rates

**The round's 60 samples:** all meet rulings 2 and 6 (the generator's check and `round2_check.py` agree, and
the check finds no shape the cells lose); two needed a retry and two a fix-up.

**Over 3,000 mats** (`--stats 200`: 200 seeds for each of the fifteen biomes): **2,888 met the rulings at the
first try, 83 after a fix-up, 29 after a retry (1.0 %), none failed.** Measured shares, average [least to most],
against the table:

| Biome | Grass | Stone | Water | Table: grass / Stone / water |
|---|---|---|---|---|
| Meadow | 67.2 [59.7-75] | 12.7 [10-15] | 20.1 [12.2-25.3] | 60-75 / 10-15 / 12-25 |
| Forest | 73.3 [67.2-79.6] | 14.1 [10.1-18.4] | 12.6 [10-15.1] | 65-80 / 10-18 / 10-15 |
| Mountain | 17.5 [11.7-20.4] | 64.8 [60-70.2] | 17.6 [12.5-20.2] | 12-20 / 55-70 / 12-20 |
| Bog | 44.6 [39.6-49.9] | 10.8 [10.1-11.9] | 44.5 [39.6-49.9] | 40-50 / 10-12 / 40-50 |
| Coast | 25.8 [19.7-30.3] | 34.4 [25.8-39.8] | 39.8 [35.2-45.1] | 20-30 / 25-40 / 35-45 |
| Flower meadow | 63.5 [58-69.6] | 11.0 [10-12.1] | 25.5 [19.9-30.5] | 55-70 / 10-12 / 20-30 |
| Cherry grove | 63.3 [57.3-69.9] | 12.7 [10-15.1] | 24.0 [18.5-28.2] | 55-70 / 10-15 / 18-28 |
| Lavender fields | 58.6 [52.9-64.9] | 30.2 [24.7-35.2] | 11.2 [10.2-12.1] | 50-65 / 25-35 / 10-12 |
| Yellowstone | 39.5 [30.2-45.4] | 29.5 [24.5-34.9] | 31.0 [24.8-35.4] | 30-45 / 25-35 / 25-35 |
| Geyser basin | 12.8 [10-15] | 63.5 [56.9-70.2] | 23.7 [17.9-28.4] | 10-15 / 55-70 / 18-28 |
| Volcano | 13.0 [10.3-15.1] | 74.1 [70.4-78.3] | 12.9 [10-14.8] | 10-15 / 65-78 / 10-15 |
| Ash waste | 21.6 [16.7-25.4] | 67.5 [63-72.3] | 10.9 [10-12.3] | 15-25 / 60-72 / 10-12 |
| Lake country | 41.3 [35.8-45.1] | 12.7 [10.1-14.9] | 46.0 [41.8-50] | 35-45 / 10-15 / 42-50 |
| Snowfield | 21.4 [15.2-25.4] | 52.0 [44.7-60.4] | 26.6 [20.3-30.3] | 15-25 / 45-60 / 20-30 |
| Desert | 12.3 [10.1-15.3] | 76.6 [73.2-79.7] | 11.1 [10-12.4] | 10-15 / 72-80 / 10-12 |

A share can land up to half a point outside its range: cells come in steps of a twentieth of a point, and the
cleaning moves a few. It is never under 10 % or over 50 %. (Round 1 allowed the same half point.)

| Biome | First try | Fix-up | Retry | Failed | Least biggest region (G / S / W cells) | Single cells a mat | ms a mat |
|---|---|---|---|---|---|---|---|
| Meadow | 196 | 2 | 2 | 0 | 428 / 97 / 125 | 11.2 | 56 |
| Forest | 194 | 6 | 0 | 0 | 560 / 107 / 107 | 9.2 | 67 |
| Mountain | 200 | 0 | 0 | 0 | 103 / 454 / 122 | 11.1 | 56 |
| Bog | 185 | 14 | 1 | 0 | 350 / 106 / 373 | 17.0 | 92 |
| Coast | 200 | 0 | 0 | 0 | 179 / 234 / 511 | 9.4 | 54 |
| Flower meadow | 180 | 5 | 15 | 0 | 250 / 97 / 182 | 16.5 | 67 |
| Cherry grove | 196 | 3 | 1 | 0 | 534 / 101 / 128 | 12.0 | 72 |
| Lavender fields | 200 | 0 | 0 | 0 | 438 / 222 / 167 | 9.3 | 72 |
| Yellowstone | 198 | 2 | 0 | 0 | 200 / 183 / 122 | 21.8 | 117 |
| Geyser basin | 193 | 6 | 1 | 0 | 117 / 705 / 123 | 18.6 | 102 |
| Volcano | 198 | 2 | 0 | 0 | 119 / 968 / 176 | 8.0 | 56 |
| Ash waste | 187 | 13 | 0 | 0 | 150 / 793 / 121 | 10.9 | 76 |
| Lake country | 192 | 7 | 1 | 0 | 211 / 96 / 323 | 11.8 | 75 |
| Snowfield | 196 | 4 | 0 | 0 | 153 / 362 / 166 | 13.3 | 76 |
| Desert | 173 | 19 | 8 | 0 | 98 / 767 / 176 | 8.3 | 63 |
| **All** | 2888 | 83 | 29 | 0 | | | |

- **Retries** were mostly the Flower meadow (15 of 200), where four rivers cross the mat and cut a 10–12 % Stone
  region in two, and the Desert (8), where the grass heart round the oasis is a ring the two-cell rule can break.
  One retry fixed each.
- **Fix-ups** were mostly a share the cleaning took just under 10 % (the Bog's Stone, the Ash waste's water, the
  Desert's grass), or Lake country's water just over 50 %. One refit fixed each.
- The 3,000 took 220 s: 73 ms a mat on average. Yellowstone and the Geyser basin were slowest (about 110 ms),
  with many springs each.

## For the balancer: range ends no place can reach

The three ranges of a row must add to 100. Where the other two cannot leave room, one end of a range is never
rolled:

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

Meadow, Bog, Coast, Yellowstone, Lake country and Snowfield can reach every end.

## Where a ruling could not hold

None on the shipped mat, over all fifteen biomes (see the stats). As in round 1, the rulings cannot all hold on a
mat under about 960 cells, a size only the dev Mat Tuner can set. The Meadow's ridge band shows a limit of the
recipe, not of a ruling: every line across the mat crosses the Meadow's river, and on seed 1 its lake too, so the
band reads only partly.

## Determinism

The map-making keeps to the game's limits:

- every random number from the game's seeded generator, the noise from the game's integer-hash value noise;
- only + - x / and square root (with min, max, absolute value and floor), no trigonometry;
- the distance transform is Felzenszwalb and Huttenlocher's, + - x / only;
- the fits still bisect.

The fast path sorts numbers to count them. A sort compares exactly, so it is the same on every machine; the
slow path gives the same mats without it. The pages' drawing code uses no map-making.

## What I would change next (round 3, in the game's drawing)

- The game's own ground painters where a look exists, code-drawn stand-ins for sand-as-Stone, snow, ash and crust,
  and two or three candidate treatments of the transition ground, as the brief's G3 row says.
- Write the recipe up for brief 990, including the cell rule (change 8): it is a call for the port.
- If question 3 goes that way, the three-cell rule.

## Questions for the owner

1. **The Flower meadow's streams** carry 20–30 % of the mat only with ponds beside them.
   - **(a) Keep streams with ponds for the rest** (recommended: the streams stay streams, and the ponds read as
     a water meadow).
   - (b) Streams only, much wider, nearly rivers.
   - (c) Ask the balancer to lower the Flower meadow's water to about 12–20 %, so streams alone carry it.
2. **Hot springs and geyser pools** at a quarter to a third of the mat are pools the size of small lakes.
   - **(a) Keep: many uneven pools about two or three centres** (recommended: they read as spring fields, not
     one lake).
   - (b) Fewer, bigger spring basins.
   - (c) Ask the balancer to lower those water ranges, so the pools can be smaller.
3. **Single cells left by the two-cell rule** (about 12 a mat).
   - **(a) Keep the two-cell rule** (recommended: no drawn shape is lost in the cells; a Token needs only one
     cell; and three cells would smooth away more of B).
   - (b) A three-cell rule: no single cells, but B's coves and points must be three cells wide.
4. **The Desert's grass heart is round its oasis.**
   - **(a) Keep** (recommended: the owner's own words, "a meadow or oasis near the middle").
   - (b) The grass heart anywhere near the middle, the oasis apart from it.
