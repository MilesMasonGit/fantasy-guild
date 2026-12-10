# Brief 1140 — The node lifecycle: charges and a refresh timer

*Written 2026-12-02 by the planning agent from the owner's interview
([concept_node_lifecycle.md](../concept_node_lifecycle.md)). Tickets T-890
(engine), T-891 (content), T-892 (balance), T-893 (words). Replaces brief
860's chance to end.*

**What the player gets.** Every node that runs out works the same,
readable way. It has charges, each cycle uses one, and when it's empty a
timer refills it. Trees fall to Stumps that their Forest regrows. Fishing
spots and events stay a set time and leave. No hidden dice.

## Rulings (owner 2026-12-02)

All in the concept. The ones a builder could get wrong:

1. **Three kinds**: never wears out (stations); timed (fishing spots,
   events: stay a set time, then leave; no charges, no leave chance, no
   unworked timer); runs out and refreshes (everything else that's gathered).
2. **Kind 3: charges, one per cycle; at 0 a refresh timer starts; at its end
   all charges come back.** No chance to end anywhere.
3. **Fields**: harvests are charges; the refresh is the crop's growing time,
   started by consuming a seed.
4. **Trees and fruit trees keep the tree and Stump cycle**: at 0 the tree
   falls to a Stump, which regrows only while its Forest or Orchard stands. A
   lone Stump never regrows. A moved tree stays its Forest's. The Apple Tree's
   "needs a nearby Orchard to refill" rule goes.
5. **Generated maps place Forests and Orchards, not trees**; no invisible wild
   Forests.
6. **Effects**: Refresh and Can't Run Out become one ("a chance a cycle uses
   no charge"); Abundance gives more charges to every kind-3 node; Growth
   shortens the refresh timer and Stump regrowth; Free Replant refreshes a
   Field without a seed.
7. *(Amended 2026-12-06, T-914, brief 1160 P3: a wait shows on the mat only with the hover moment, as a draining bar; the countdown at rest goes.)* **Charges show on the card only** ("8 of 10 charges left", "Refreshes in
   2:10", "Won't regrow: no Forest"); the mat shows the depleted look and the
   countdown.
8. Old saves are not protected (start fresh).

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/TERMS.md`, the concept, brief 860. Code read 2026-12-02 (the
code wins): `config/registries/tokenConstants.js` around 328-363
(`CHANCE_LIFE`, `endChance`), `tokenRegistry.js` around 197,
`systems/board/Charges.js` around 205-262, `endRoll.js`, `cycleCharges.js`,
`Respawn.js`, `TimedChanges.js` around 249 (the Stump), `Groves.js`,
`SpawnerSystem.js`, `Fields.js` (load, full, seed owed), `FishingSpots.js`,
`EventTokens.js`, `eventTiming.js`, `BoardRunner.completeCycle` around
590-627, `CycleSavings.js`, `atlas/wildForests.js`, the world generation;
the card (`tokenCard.js`, `TokenCard.jsx`); the CMS editors (`TokenEditor`,
`RecipeEditor`, `EndChanceField`) and `cms/src/engine/balanceRules.js`,
`cms/src/engine/ledger/rates.js` (`lifecycleOf`). **Stop and report rather
than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| L1 | T-890 | **Design note**: the data fields (charges and refresh time per kind-3 node, a stay time per timed node), what retires (`endChance`, `CHANCE_LIFE`, crop `load`, spots' leave chance and unworked timer, the comets' count, `needsNearby`, wild Forests), how the CMS and Recalculate write them, how the ledger reads them | engineer | — |
| L2 | T-890 | **The engine**: charges and the refresh timer for kind 3 (veins, bushes, Fields, the tree and Stump cycle with its Forest tie), timed kind 2, the four effects remapped; the CMS editors and pack check; the ledger's `lifecycleOf` on the new fields | engineer | L1 approved |
| L3 | T-890 | **What the player sees**: the card's charges and timers, the countdowns, effect lines by TERMS.md; dead code removed (`chargesFraction`, `GLIDING_RINGS`, `workPlate.charges`, the `effect_bonus_drop` −1, the orphan Tokens: report before deleting data-side ones); the GDD's stale charge lines rewritten from the code | builder | L2 |
| L4 | T-890 | **Maps place Forests and Orchards**: world generation and the place layouts put Forests and Orchards, whose trees grow from them; `wildForests.js` retires | builder | L2 |

## Done when

- The gate passes. **WORK CHANGED is expected** (every gathering scenario):
  explain it, and the balancer's numbers pack (T-892) lands with or right
  after L2.
- In the running game (QA): a Copper Vein with 10 charges is worked to 0,
  shows depleted and "Refreshes in …", and comes back full. An Oak falls to a
  Stump and regrows. Demolish its Forest and the Stump reads "Won't regrow: no
  Forest". A Field harvests its charges, then consumes a seed and regrows. A
  fishing spot leaves when its countdown ends, whether worked or not. Nature's
  Blessing keeps a node from depleting. A new place arrives with Forests whose
  trees grow in.
- **Eye-check: yes**, one look (the card and the countdowns).

## Owner CMS to-do

Accept the balancer's numbers pack (T-892) and the content agent's packs
(T-891), then Sync.
