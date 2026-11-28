# Brief 940 — Foundation prices by copies, coins away, thefts and coins in the Encyclopedia

*Written 2026-11-28 by the planning agent from the feature review's Shop,
coins and Bank interview ([feature_review.md](../feature_review.md), "The
Shop, coins, items and the Bank"). Closes T-777, T-778, T-779. Content after:
T-780 (content agent).*

**What the player gets.** Each further Foundation in a place costs more coins
and, past a few, a higher-tier material as well (the first few Wood
Foundations cost Oak Wood, then Fir joins), so a guild needs a source of
better materials to keep building. A building raised on a Foundation keeps its
own fixed cost of specialised materials. The away summary shows coins gained
as its first line, and the Encyclopedia lists what thieves steal and where
coins come from.

## Rulings (owner 2026-11-28)

1. **The Foundation's price rises with its copies in the current place; the
   building's cost does not.** "The true cost of a building is both
   together." Copies of Foundations cost larger amounts of higher-tier
   materials (the owner's example: 10k Ebony Wood); high-level buildings cost
   specialised materials (1k Mythril Nails, 4k Maple Planks).
2. **Bands in the CMS**: each Shop Token's price is a list of bands by copy
   count (copies 1-3: Oak Wood; 4-6: Oak and Fir; ...), coins rising by a
   small step a copy. The content agent writes the bands, the balancer the
   steps.
3. **Coins in the away summary as an item**, always its top line.
4. **The Encyclopedia lists thefts as sources** and **coins get an entry**
   (enemy drops, thefts, selling).

*Planning agent's call (owner did not pick): a copy is a Foundation of that
kind standing in the place, built on or not, so building on one never makes
the next cheap; demolishing one lowers the count.*

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`.
Code read 2026-11-28 (the code wins): `board/Shop.js` (`priceOf`, the refund),
`config/registries/coinCosts.js` (`shopCoinsOf`, one flat number),
`board/BuildPrices.js` and `config/buildPrices.js` (the `paid` record, Build
Discount), `inventory/Coins.js` (coins are not a Bank item), the catch-up
summary (`core/CatchUp.js`, `catchUpNews.js`), `ui/components/encyclopedia/encyclopediaModel.js`
and the reach engine (`progression/ledger/engine.js`, no theft rule).
**Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| P1 | T-777 | **Price bands by copies.** A Shop Token's CMS price becomes a list of bands by copy count (items, coins, a coin step a copy); one band behaves as today. A copy is a Foundation of that kind on the current place's mat or a building raised on one (find how a building knows its Foundation: the `paid` record hands it on). The Shop, the drag strip, the refund (the price paid, from `paid`), Build Discount and the ledger read the band. The CMS Token editor edits bands | builder | — |
| P2 | T-778 | **Coins in the away summary** as an item line, always first | builder-lite | — |
| P3 | T-779 | **Thefts and coins in the Encyclopedia**: steal tables as sources ('Stolen from Cow camps'), a coin entry with its sources (enemy coin drops, thefts, selling), in the reach engine so the ledger sees them too | builder | — |

## Done when

- The gate passes; the work check moves only if the bench buys several of one
  Foundation (say which).
- In the running game: the fourth Wood Foundation in a place asks Fir and more
  coins, and the Shop says so before the drag; the same Foundation in a new
  place starts at the first band; a summary after a closed hour with kills
  shows coins first; the Encyclopedia's Wheat lists the Cow camp's theft, and
  the coin entry lists its sources.
- **Eye-check: no** (one line in STATUS for each).

## Owner CMS to-do

The content agent's band pack for every Shop Token (T-780). Review and Sync.
