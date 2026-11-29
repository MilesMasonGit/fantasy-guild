# The new ground, round 3: in the game's drawing (brief 980 G3, T-807)

The recipe stands as round 2 runs it (owner, 2026-11-29: every round 2 question answered as recommended). This
round draws round 2's settled maps with **the game's own ground painters**: the plan (`TerrainSurface.js`'s steps,
`resolveArtPixels`, the generated grass, bands, wear, shade, props and blends) and the screen pass
(`groundScreen.js`), over the real sheets, at the game's ground pixel (4 mat units). It offers **three treatments
of the transition ground**. The recipe written for brief 990 is [`recipe_for_990.md`](recipe_for_990.md).

**Pictures** (in this folder; 256 colours, undithered):

- `round3_page.png`: all fifteen biomes, two mats each, at half size (treatment A).
- `round3_live.png`, `round3_wave1.png`, `round3_wave2.png`: the same at the game's ground pixel.
- `round3_transitions.png`: **the three transition treatments side by side on the same six mats** (Coast, Bog,
  Mountain, Meadow, Lavender fields, Desert).
- `round3_transition_A.png`, `round3_transition_B.png`, `round3_transition_C.png`: one treatment on every biome's
  first mat.
- `round3_cells.png`: the same maps drawn from the 32-unit cells the game stores today, against the 8-unit field.

Each biome's note says which look draws each terrain, and marks each stand-in in red. The Guild Hall is left off:
these are the ground alone.

**Files:**

- `round3_dials.mjs`: the looks per biome, the stand-ins, the treatments.
- `round3.mjs`: round 2's maps as painter input, the water field, the transition ground.
- `round3_harness.html` and `round3_harness.js`: the page that calls the painters.
- `round3_vite.config.mjs`: the game's Vite config on port 5491 with its own cache.
- `round3_capture.mjs`: headless Chrome draws every entry and times it.
- `round3_page.py`: the pages.

To remake the round:

    node docs/active/research/ground_gen/round3.mjs <scratch>/round3.json
    npx vite --config docs/active/research/ground_gen/round3_vite.config.mjs        (leave running)
    node docs/active/research/ground_gen/round3_capture.mjs <scratch>/round3.json <scratch>/shots
    python docs/active/research/ground_gen/round3_page.py <scratch>/round3.json <scratch>/shots <out dir>

No game source changed. The harness copies `buildGroundPlan`'s steps unchanged into a page of its own, with one
step added: the water's field (below).

## How the maps were handed to the painters

- **Cells of 8 units.** The painters take any cell that is a whole number of 2-unit plan pixels. Round 2's
  8-unit field went in as 240 × 130 cells, so style B's coves and points are drawn as designed. Drawn from the
  game's 32-unit cells they are not (`round3_cells.png`).
- **A look per terrain, per biome.** Each terrain id was handed a look: Grass, Stone, the sea (`water`), lakes,
  rivers and pools (`water:lake`), springs (`water:sulphur`). The Coast's sea is its biggest water touching the
  mat's edge.
- **The water's field.** The lake and spring looks draw their depth, foam and banks from the water shapes' field.
  The harness supplied it: each water body's signed distance to its shore, from the 8-unit map. This is the
  painters' first gap (below).
- **Stand-ins:** an existing look recoloured in the harness, the drawn pixel turned toward a colour with its
  lightness kept.

## The looks, and the stand-ins (art for the owner)

| Biome | Grass | Stone | Water |
|---|---|---|---|
| Meadow | Meadow grass | Stone (pale rock) | Lake |
| Forest | Forest grass | Stone | Lake |
| Mountain | **stand-in: alpine turf** (Meadow, cooler) | Mountain rock | Lake |
| Bog | Bog (reeds, moss, mud) | Stone | Lake |
| Coast | **stand-in: dune grass** (Meadow, yellower) | Coast sand | Sea |
| Flower meadow | Flower meadow | Stone | Lake |
| Cherry grove | Cherry grove | Stone | Lake |
| Lavender fields | **stand-in: lavender rows** (Flower meadow, lavender) | **stand-in: dry rock** (Stone, warm) | Lake |
| Yellowstone | Yellowstone grass | **stand-in: ochre crust** (Stone, ochre) | Sulphur spring |
| Geyser basin | **stand-in: basin grass** (Meadow, dry) | **stand-in: pale crust** (Stone, cream) | Sulphur spring |
| Volcano | **stand-in: scorched grass** (Meadow, dark) | Volcano (basalt, lava) | Lake |
| Ash waste | **stand-in: grey-olive grass** (Meadow, grey) | **stand-in: ash** (Stone, dark grey) | **stand-in: grey pools** (Lake, grey) |
| Lake country | Meadow grass (no look of its own) | Stone | Lake |
| Snowfield | **stand-in: tundra** (Meadow, pale) | **stand-in: snow and ice** (Stone, white) | **stand-in: dark lakes** (Lake, dark) |
| Desert | Meadow grass (the oasis's; no look of its own) | Coast sand | Lake |

**Art the owner would draw** (stand-ins now):

- Grass: alpine turf, dune grass, lavender rows, basin grass, scorched grass, grey-olive grass, tundra; Lake
  country's and the Desert's own grass if they should differ from meadow grass.
- Stone: dry rock, ochre crust, pale crust, ash, snow and ice.
- Water: grey pools, dark lakes.
- The transition grounds: mud and reeds, and scree in each Stone look (rock, crust, ash, basalt, snow).

The sea's beach is the Coast's sand, which exists.

## The transition treatments

Drawing cost per mat, the plan and the screen pass, averaged over the fifteen biomes' first mats in headless
Chrome on this machine:

| | Treatment | Cost a mat |
|---|---|---|
| **A** | **The painters' own:** no new ground; the sea's beach (12 units), the shallows, wet sand where sand meets water, and the painters' blend where two land looks meet (a mixed band, islands, fingers, a lawn or a fade, picked per Region) | 130 ms (plan 81, screen 49) |
| **B** | **Even rims:** a 16-unit rim of mud and reeds round every lake, pond, river and pool, and of scree at the foot of rock; plain borders between land looks; a 16-unit beach | 130 ms (plan 81, screen 47), plus 2 ms to lay the rims |
| **C** | **Broken margins:** margins up to 48 units of mud and reeds and of scree, broken into patches that thin out from the edge; the painters' blends; a 24-unit beach and wider shallows | 136 ms (plan 91, screen 43), plus 2 ms |

The stand-ins: mud and reeds is the Bog's look turned to mud; scree is the Mountain's look turned pale. Scree is
laid only beside rock, because scree in sand, snow, crust, ash or basalt would need looks of its own. On the Bog,
mud and reeds hardly shows: the Bog's grass is already reeds and mud.

## Where the game's painters could not draw the new maps as they are (what brief 990 must change)

1. **The lake and spring looks need a water field, which the painters read only from stored water shapes.** Lake,
   river, pool and sea are the game's shape kinds (`WaterShapes.js`). The new water is edge lobes, blobs, long
   lakes, pools and the sea, all with style B's edges, and none of it is one of those shapes. Handed as cells,
   the lake look crashes: `TerrainGrass.js` `fieldRow` reads `pixels.water.f`, which is null without shapes.
   The harness supplied the field where `resolveArtPixels` would have made it. 990 must do one of these:
   - store the new water as shapes the painters can rasterise (new kinds, with style B's noise);
   - store the water as a fine map (8 units) and let the plan measure a field from it.
2. **Water comes from shapes or from cells, never both.** With shapes, every water cell is filled dry
   (`dryFilled`) and only the shapes draw water. So the game's rivers (stored shapes, with sand bars on their
   bends) cannot sit beside water given as cells. Here the rivers were drawn from cells and have no bars. 990
   must let the rivers' records and the other water draw together.
3. **The stored cells are 32 units; style B's coves need 8.** Drawn from 32-unit cells the coves are gone, and
   the painters wiggle the cell edges instead (`round3_cells.png`). The painters already take 8-unit cells. 990
   must keep a drawing map at 8 units (240 × 130, one byte each), or the shapes. The rules can go on reading
   32-unit cells.
4. **One look per terrain id, and Stone has one look.** Today the look comes from which biome owns a terrain id
   (`looksForGround`): `rock` draws the Mountain's look, `sand` the Coast's, `stone` pale rock everywhere. Three
   terrains with a look each per biome needs biome to look, per terrain. `buildGroundPlan` already takes any look
   for any terrain id (the harness did that); `regionGround` and `looksForGround` must hand it the biome's
   three.
5. **The water look comes from the id or the shape's style:** sea, lake or sulphur. Grey pools, dark lakes, a
   crater lake and an oasis need water looks of their own (stand-ins here), chosen per biome.
6. **The painters still assume a Hall's clearing at the middle.** `buildGrassPlan` keeps its generated pools
   clear of `hallSpot(mat)` with `HALL_CLEARING`. The Hall now roams (R11), so 990 must pass the Hall's spot, or
   no clearing.
7. **No transition ground at fresh water and no scree.** The sea's beach (`fringe`) leaves lakes and springs
   out, and nothing draws scree. Treatments B and C need a step in the plan that writes transition ground along
   the edges (here the harness laid extra cells), and looks for it.
8. **The stand-in colours** were a pass over the finished picture in the harness. 990 adds real looks instead.

## Questions for the owner

1. **Which transition treatment?**
   - **(a) C, broken margins** (recommended: the most natural of the three, patches of mud and reeds and of
     scree that thin out from the edge, as R28 asks, for about 6 ms more a mat).
   - (b) B, even rims (clear and tidy, but a rim the same width all round reads drawn rather than grown).
   - (c) A, the painters' own (nothing new to build or draw; fresh water and rock get no transition ground).
2. **Which stand-in art first?**
   - **(a) The Grass looks for today's five: alpine turf and dune grass** (recommended: the terrain change lands on
     today's five first (R18), and Mountain and Coast show grass there for the first time).
   - (b) The wave 1 Stone looks: ochre crust, pale crust, ash, dry rock.
   - (c) The transition grounds: mud and reeds, scree.
3. **Draw the ground from an 8-unit map** (style B's coves as designed), or from the 32-unit cells as today?
   - **(a) 8 units** (recommended: it is what the owner picked B for; the rules keep their 32-unit cells).
   - (b) 32-unit cells: no change to what is stored, but B's coves are lost to ragged cell edges.
4. **Rivers' sand bars:**
   - **(a) Keep them:** the rivers drawn from their own records beside the new water (recommended; 990's change
     2).
   - (b) Rivers drawn like the other water, without bars.
