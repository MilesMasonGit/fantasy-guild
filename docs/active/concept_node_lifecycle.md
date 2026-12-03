Status: briefed 2026-12-02 (approved 2026-12-02; brief [1140](briefs/1140_node_lifecycle.md))

# The node lifecycle: how things run out and come back

*Owner interview 2026-12-02 (planning). Owner, 2026-12-01: "We've partially
migrated away from the charges system without a clear plan or direction on
what will replace it." This replaces the chance-to-end rule of brief 860
and the leftover counts with one coherent system. It takes in the "charges
as a chance" idea (2026-11-23), which is now settled the other way.*

## Today (code read 2026-12-02)

- **About 40 nodes** (every vein, tree, bush and fruit tree, the Geode, Fossil
  Bed and Giant Mushroom) use a **chance to end** after each cycle
  (`endChance`, set by the balancer's rest rule: cycle time / 15 s, so Copper
  40%), hold a single life (`usesRemaining` 1 or 0), rest 60 s and refill.
  Trees become a **Stump** that regrows only while its Forest stands. Only
  the Apple Tree needs a nearby Orchard to refill.
- **Fields** never wear out; a ripe crop holds a `load` of harvests rolled as
  a chance per harvest; the last one sows again (needs a seed).
- **Fishing spots** arrive on a clock and leave by a chance per catch or after
  time unworked. **Events** (comets) keep a 100-use count and leave after an
  hour.
- Refresh and Can't Run Out do the same thing; Abundance works on Fields
  only; Growth shortens rests. "Charges" survive in the GDD, card text, CMS
  labels and effect lines; generated maps give their trees invisible "wild
  Forests".

## Three kinds of node (owner)

1. **Never wears out**: stations, crafting. Needs only its input items.
2. **Never wears out, timed**: fishing spots and events. **It stays a set
   time**, shown as a countdown, then leaves, however much it was worked. No
   charges and no chance to leave (the comets' count, the spots' leave chance
   and their unworked timer retire).
3. **Runs out and refreshes**: veins, bushes, Fields, trees, fruit trees and
   the other gathering nodes.

## Kind 3: charges and a refresh timer (owner)

- A node has **charges** (owner: the word is "charges", with this one
  meaning). **Each cycle uses one charge.** A new node starts full.
- At 0 it is **depleted**: it shows its depleted look, and its **refresh
  timer starts**. When the timer ends, **all its charges are restored** at
  once.
- **Veins and bushes** refresh in place.
- **Fields**: harvests are its charges; the refresh timer is the crop's
  growing time, and starting it consumes a seed (as today; the seed may stay
  owed until the first harvest).
- **Trees and fruit trees: the tree and Stump cycle, kept** (owner: "the
  forest spawns trees and helps them regrow in a useful timeframe"):
  - a tree uses its charges and, at 0, **falls to a Stump**;
  - **the Stump regrows into a full tree only while its Forest (or Orchard)
    stands**; its regrowth is the refresh timer;
  - **a lone Stump never regrows** (its Forest demolished): the Forest is what
    keeps wood renewable;
  - **a tree moved away stays its Forest's**, wherever it stands (brief 970),
    and its Stump still regrows;
  - **fruit trees** follow the same rule with their **Orchard**; **every fruit
    tree gets its own Orchard** (T-773's direction). The Apple Tree's separate
    "needs a nearby Orchard to refill" rule is replaced by this one.
- **Forests and Orchards** plant trees of their kind in their reach up to
  their number (as today) and keep their Stumps regrowing.
- **Generated maps place Forests (and Orchards), not trees**: the trees grow
  from them. No invisible wild Forests.

## What the player sees (owner)

- **Charges on the card only**: "8 of 10 charges left"; depleted:
  "Refreshes in 2:10" (a Stump: "Regrows in 2:10", or "Won't regrow: no
  Forest" for a lone Stump). The mat shows the depleted look and today's
  countdown; no charge count on the mat.
- A timed node's card and mat show its countdown ("Leaves in 12:00").

## The feel (owner; the balancer sets each node's numbers)

- **About 10 charges, and a refresh of a few minutes**: a hero works a node
  for about a minute and moves on, and it's back a few minutes later.

## Effects (owner: as mapped)

| Effect | Becomes |
|---|---|
| Refresh + Can't Run Out | **One effect**: a chance a cycle uses no charge; at 100% the node never runs out (Motherlode, Nature's Blessing). |
| Abundance | **More charges**, for every kind-3 node (not only Fields). |
| Growth | **A shorter refresh timer** (a Stump's regrowth too). |
| Free Replant | A Field refreshes without consuming a seed. |
| Echo | Unchanged (a repeated cycle uses no charge). |

Tree buildings stay as plain boosts (owner): the Logging Camp keeps its job
(a hero works every tree in reach), and the Forester's Lodge and Grovekeeper's
Hut are boost buildings in these words.
