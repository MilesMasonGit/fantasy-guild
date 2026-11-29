# Ground generator (design loop)

A prototype that draws ground by rules (palette ramp with hue shifting, clumps,
blade strokes lit from the top-left, earth with rim and tufts, tint pattern),
used to iterate the look with the owner before the rules move into the game
(brief 180, route chosen 2026-10-17). Rounds are rendered under the real Tokens:

    python docs/active/research/ground_gen/gen.py 1

reads `rounds.json` (one entry per round) and writes `round_<n>.png` next to the
script's copy in the director's scratchpad; adjust the output path if run from
here. The owner's verdicts per round are recorded in brief 180.

**The new ground's shapes (brief 980, from 2026-11-29):** `round1.mjs` and its
neighbours make each playmat's Grass, Stone and Water map from a biome's ranges
and a seed, in node, importing the game's own noise, seeded generator and river
maker. How it works, how to rerun it, and the round's pictures:
[`round1_notes.md`](round1_notes.md). Round 2 (the owner's picks on all fifteen
biomes) is `round2.mjs` and its neighbours: [`round2_notes.md`](round2_notes.md).
Round 3 draws those maps with the game's own ground painters (a harness page on
the game's Vite config): [`round3_notes.md`](round3_notes.md). The settled
recipe for brief 990: [`recipe_for_990.md`](recipe_for_990.md).
