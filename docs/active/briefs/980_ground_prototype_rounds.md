# Brief 980 — The new ground: prototype screenshot rounds

*Written 2026-11-29 by the biomes and terrain planning session from the
owner's interview
([concept_biomes_and_terrain.md](../concept_biomes_and_terrain.md), approved
2026-11-29). Ticket T-807. Research only: no game code, no `data/`.*

**What the owner gets.** Pages of sample playmats, a few per biome, drawn by
a prototype of the new ground recipe, to pick from and comment on over a few
rounds. Only the recipe the owner settles is then built into the game
(brief 990).

## Rulings (owner 2026-11-29)

All in the concept doc; the ones a prototype could get wrong:

1. **Three terrains**: Grass, Stone, Water. Sand, snow, ash, basalt, mud and
   ice are looks of those three, per biome (R5).
2. **Shares per biome**, the concept doc's section 4 table, rolled per place;
   **at least 10 % of each terrain** on every mat, each floor holding **one
   region big enough for about six Tokens** (Tokens stand 128 units apart);
   water **at most 50 %** (R4, R7, R10, R26).
3. **In from the edges, plus one feature**: one or two big regions per
   terrain coming in from the mat's sides, a few small patches, and on many
   mats one feature: a river or ridge band across, a stone heart near the
   middle, or a free-standing lake (R9, R24, R29).
4. **Wandering edges**: bays and headlands, spurs and gullies, never smooth
   blobs. **Transition ground** where two terrains meet: beach, scree, reeds
   and mud; looks only (R28).
5. **Water keeps its named forms per biome**, sized up: the coast's sea on an
   edge, a lake, a river and a tarn, a mere with pools, springs (R25). The
   rivers the owner settled in brief 370 keep their character.
6. **The Guild Hall** stands on Grass or Stone, leaning to the middle, with
   **no cleared ground** round it (R11). Show it on every sample.
7. The owner said: "I'd like to put in more work to making the terrain
   generation feel more alive and natural." That is the bar.

## Read first

`CLAUDE.md`; the concept doc; `docs/active/research/ground_gen/README.md`
(how the earlier rounds were run and captured);
`docs/active/research/biomes_terrain/` (the planning session's rough
sketches: amounts only, not shapes to copy); `src/systems/atlas/Layout.js`
`firstGround`, `WaterShapes.js`, `StoneShapes.js` and
`src/config/registries/terrainRegistry.js` for what exists (the code wins).
The owner picks looks from a screenshot page first and directs the art: give
measured, illustrated advice, do not ask art-rule questions. **Send pages as
PNG pictures**, not HTML. **Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| G1 | T-807 | **Round 1: shapes.** A prototype (in `docs/active/research/ground_gen/`, any language the earlier rounds used) that makes a mat's three-terrain map from a biome's ranges and a seed by rulings 2 to 6, with the game's determinism limits in mind (the layout uses only + − × ÷ and sqrt). One page: Mountain, Bog, Coast, Meadow, Forest, six seeds each, flat colours, each sample captioned with its shares and whether the floor region rule held. Two or three candidate edge styles side by side | engineer | — |
| G2 | T-807 | **Round 2: the owner's pick, all fifteen biomes.** The picked recipe refined from the owner's notes; every biome of section 4, four seeds each; the "one feature" variants labelled | engineer | G1 looked at |
| G3 | T-807 | **Round 3: in the game's drawing.** The settled maps drawn with the game's own ground painters where a look exists (the five live biomes and the four waiting ones), code-drawn stand-ins for sand-as-Stone, snow, ash and crust, and two or three candidate treatments of the transition ground. A short written recipe for brief 990 (the steps, the dials, what each biome names) | engineer | G2 looked at |

One phase at a time; each ends with its page sent to the owner and a note in
STATUS.

## Done when

- The owner has picked a recipe and a transition treatment, and the written
  recipe is in `docs/active/research/ground_gen/` for brief 990.
- Every sample on every page meets rulings 2 and 6, or its caption says why
  not.
- No file outside `docs/active/research/` changed.
- **Eye-check: no** (the pages are the look). Each round is the owner's pick
  from a screenshot page.

## Owner CMS to-do

None.
