# Brief 950 — Combat leftovers: move chances, the Drink slot on defeat, the fight window

*Written 2026-11-28 by the planning agent from the feature review's combat
interview ([feature_review.md](../feature_review.md), "Combat"). Closes T-314,
T-782, T-783.*

**What the player gets.** An enemy's moves read as chances ("75% Strike, 25%
Fire Blast") on its card, in the fight window and in the CMS. Losing a fight
takes a quarter of whatever is in the hero's Drink slot, elixirs and potions
included. The fight window shows how many attacks a poison has left and
whether a trick (a sure crit, Unbreakable) is ready or spent.

## Rulings (owner 2026-11-28)

1. **Enemy moves keep their weights; every move is shown as its percentage**
   everywhere. No basic-versus-special split: a "basic attack" is just the
   enemy's common move. This settles T-314.
2. **Defeat takes 25 % of the Drink slot's stack**, elixir, work potion or
   drink alike (one Drink slot since brief 910).
3. **The fight window shows poisons with their attacks left** (in the elixir
   row) **and a badge for a trick ready or spent.**
4. Bosses stay plain (no boss look or rules).

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`.
Code read 2026-11-28 (the code wins): `config/registries/enemyMoves.js`
(weights), the enemy Token card (740 C8), `ui/components/combat/FightPanel.jsx`
(the elixir row), `hero/ConsumptionSystem.js` around 131 (poisons left out of
the row), `hero.poisonAttacks`, `hero.fightTricks`,
`combat/DefeatPenalties.js` around 29-35 (food and drink categories only),
`quests/limesText.js` around 100 (the defeat warning). **Stop and report
rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| F1 | T-314 | **Moves as percentages**: each move's share of its enemy's weights, shown as a percentage (one spelling, brief 790) on the enemy's card, in the fight window and beside the weight in the CMS move editor | builder-lite | — |
| F2 | T-782 | **Defeat takes the Drink slot**: the 25 % loss covers whatever the Drink slot holds; Limes's warning still reads true (check the line) | builder-lite | — |
| F3 | T-783 | **The fight window**: poisons in the elixir row with attacks left; a small badge per trick held (ready, or spent this fight) | builder | — |

## Done when

- The gate passes; the work check moves only if a bench fight loses with an
  elixir (say which).
- In the running game: a two-move enemy's card reads its two chances adding
  to 100 %; a hero defeated with 8 elixirs keeps 6; a Stealth hero's poison
  counts down in the window; a Ranged 99 hero's window shows Twin Shot and a
  Stealth 99's the sure crit after a dodge.
- **Eye-check: yes**, one short look after F3.

## Owner CMS to-do

None.
