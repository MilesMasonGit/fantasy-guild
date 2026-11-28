# Brief 930 — Stations, boost buildings and the new gear slots

*Written 2026-11-28 by the planning agent from the feature review's Making
interview ([concept_stations_and_boosts.md](../concept_stations_and_boosts.md),
approved the same day). Amends brief 630 B1 and its variants. Closes T-775,
T-303, T-407. Content after the build: T-776 (content agent).*

**What the player gets.** Smithing has a Smelter for Ingots and a Blacksmith
for what is made from them; Cooking has a Kitchen for food and a Brewery for
drinks. Buildings that used to be "a better station at a higher level" become
boost buildings: they make nothing and make the stations around them better,
at any level, for a higher price. Heroes get gloves, boots and a cape: metal
ones from the Blacksmith, cloth and leather ones from the Tailor. A healing
potion that fires in a fight is used up.

## Rulings (owner 2026-11-28)

The concept doc holds them; in short: two stations for Smithing and Cooking
only, one for every other making skill; each recipe names its station; building
tier is no skill gate; a variant becomes a boost building with its own effect
only (no leftover Faster Station); gloves, boots and cape, metal is Smithing,
cloth and leather is Tailor; a fight item is spent when it fires.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
the concept doc, brief 630 (what B1 did). Code read 2026-11-28 (the code wins):
`config/registries/tokenConstants.js` around 150-160 (retired station kinds
narrow nothing), `recipePoolRegistry.js` (`stationChargeCost`, the station
kinds), `StationRecipe.js` (the pick against the pool), `RecipeList.js`,
`FightMoments.run` (T-407), `config/registries/equipmentCategories.js`,
`loadoutCaps.js`, the Hero drawer's gear grid. **Stop and report rather than
guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| N1 | T-775 | **Recipes name their station again.** A station offers only the recipes whose station field names it (the retired station-kind field, revived; one value per recipe); a recipe with none falls back to its skill's one station, so every skill but Smithing and Cooking needs no edit. The CMS recipe editor names it; the tutorial, Limes's lessons, the ledger, the Starter Camp and the bench follow (report what the bench builds). Drop the dead `stationChargeCost` with it (T-635). Check that no building is gated by a skill level (only recipes are) and say what you found. ⚠️ Expect WORK CHANGED where the bench's camp builds a Smithy or Kitchen | engineer | — |
| N2 | T-303 | **Gloves, boots and cape**: three gear kinds with their limits in the gear grid, the equip checks, the CMS item category, the Hero drawer and the ledger's gear | builder | — |
| N3 | T-407 | **A fight rule spends its item** when it fires (one from the stack, Preservation may save it), as food does | builder-lite | — |

## Done when

- The gate passes.
- In the running game (QA panel): a Smelter offers only Ingot recipes, a
  Blacksmith only what Ingots make, a Kitchen food, a Brewery drinks; a
  Tailor's station offers all Tailor recipes; a hero equips a cloth cape and
  metal gloves; a healing potion's stack drops by one each time it fires.
- **Eye-check: yes**, one look after the content agent's first pack lands
  (the new stations and gear on screen).

## Owner CMS to-do

The content agent's packs (T-776): the station named on every Smithing and
Cooking recipe, the Smelter, Blacksmith, Kitchen and Brewery, today's variants
turned into boost buildings (their recipes removed, one effect each, the five
Faster Station leftovers dropped), the gloves, boots and capes. Review and
Sync each.
