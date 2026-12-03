# Brief 1110 — Combat buildings: boosts for heroes, weakening for enemies

*Written 2026-12-01 by the planning agent from the owner's interview
([concept_combat_buildings.md](../concept_combat_buildings.md)). Ticket
T-880; the content agent's T-881 brings the buildings themselves.*

**What the player gets.** Buildings placed beside a camp make the fights there
easier. A Guard Tower makes heroes hit harder, a Barricade slows enemies, a
Tavern has heroes eat sooner, and an Archery Range speeds Ranged XP.

## Rulings (owner 2026-12-01)

1. Ten buildings, one effect each, permanent, adding up (table in the
   concept). Numbers are placeholders for the balancer.
2. **Hero boosts apply for a fight whose enemy stands in the building's
   reach.** Regen applies while the hero is in reach. The Tavern's eat point
   is read whenever the hero would eat in reach.
3. **Enemy debuffs apply to enemies standing in reach**, in every fight.
4. **Style XP boosts count a defeat whose enemy stood in reach**, for that
   style.
5. **The Tavern**: a new effect, **Eat Threshold**, adding points to the
   health share below which a hero eats (25% today, `CONSUME_THRESHOLD`);
   +5 points a Tavern.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/TERMS.md`, the concept. Code:
`config/registries/modifierPalette.js` (`heroOnly`, Regen's "never a
building", `carriedPercentage`), `CombatFormulas`, `HeroEffects`, the
aggregators and how a building's rules reach Tokens in reach
(`ReachSystem` or equivalent), `hero/ConsumptionSystem.js`
(`CONSUME_THRESHOLD`), `combat/CombatAttackProcessor.js`, Camps and the War
Camp (`Camps.js`). **Stop and report rather than guess**; this is an engine
change, so **report the design before building it**.

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| C1 | T-880 | **Design note**: how a building's combat rule reaches a fight in reach (hero side and enemy side), Regen in reach, the defeat-in-reach XP check, and Eat Threshold; the CMS side (which effects a building may carry, the pack check) | engineer | — |
| C2 | T-880 | **Build it**: the reach rules for fights, Eat Threshold as an effect, the CMS palette and pack check updated, effect lines by TERMS.md | engineer | C1 (director approves the note) |
| C3 | T-880 | **A QA check**: place a Guard Tower and a Barricade by a camp in a test scene and see the numbers in the fight window | builder-lite | C2, T-881's pack |

## Done when

- The gate passes. Expect **WORK CHANGED** only where a bench scenario places
  a building carrying a combat effect (none today); say which.
- In the running game (QA): a hero fighting a Goblin beside a Guard Tower
  deals 5% more damage. The same Goblin beside a Barricade attacks 10% more
  slowly. A Tavern in reach makes the hero eat at 30%. A Ranged defeat beside
  an Archery Range gives 10% more XP. Two Guard Towers give 10%.
- **Eye-check: no** (numbers only; the buildings' look comes with the content
  pack).

## Owner CMS to-do

Accept the content agent's combat buildings pack (T-881) when it lands.
