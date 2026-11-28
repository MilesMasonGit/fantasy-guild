Status: briefed (approved 2026-11-28; brief 930)

# Stations, boost buildings and the new gear slots

*Owner interview 2026-11-28, from the feature review
([feature_review.md](feature_review.md), "Making"). It amends brief 630
([630_building_upgrades.md](briefs/630_building_upgrades.md)): its B1 made one
building per skill offering all the skill's recipes, and its variants are
stations with one effect each, built at a higher level. Both change here.*

## 1. Stations: two for Smithing and Cooking, one for the rest

- **Smithing splits into a Smelter** (ore into Ingots, and the like) **and a
  Blacksmith** (what is made from Ingots: tools, weapons, metal armour).
- **Cooking splits into a Kitchen** (food, the meals that heal) **and a
  Brewery** (drinks, the work buffs).
- **Every other making skill keeps one station** (owner: "I don't want a bunch
  of different crafting stations for all the skills").
- **Each recipe names its station** in the CMS (the old station-kind field,
  revived); a station offers only the recipes that name it. Recipe levels stay
  the only skill gate.

## 2. Boost buildings in place of variants

Owner: "I don't want building tier to be a skill gate anymore. Higher level
buildings will be meant to boost or augment the existing stations."

- **A station is the only place its recipes are made.**
- **Today's variants become boost buildings**: they make nothing and give
  their one effect (Speed, Preservation, Double Loot, Lucky, XP, Refresh,
  Efficiency, Abundance, Growth, Neighbours) to the Tokens in their reach, as
  the Well and the Composter already do for Fields. Higher boost buildings
  cost more, not a higher skill level.
- **A boost building carries its own effect only** (no leftover Faster
  Station: the Bakehouse, Banquet Hall, Market Kitchen, Guild Workshop and
  Foundry lose it).
- Boosts from several buildings reaching one Token add up, each sized small
  (about 10 %, the owner's 2026-11-25 rule).
- Gathering's support buildings (Well, Composter, Chum Station, Minecart...)
  are already boost buildings and stay. Camps (Logging Camp, Fishing Hut, the
  War Camp) keep their work rule.

## 3. Gloves, boots and cape

- **Three new gear kinds: gloves, boots and cape**, each with its limit in the
  hero's gear grid, the CMS fields and the Hero drawer (T-303).
- **Metal is Smithing, cloth and leather are Tailor**, in every gear kind
  (owner). Tailor's purpose: protective gear for Magic and Stealth fighters,
  whose damage worn metal cuts.

## 4. Smaller rulings from the same interview

- Smithing and Crafting stay makers: no mechanic of their own beyond what they
  make and who they feed.
- **A potion or item that fires in a fight is spent when it fires** (T-407),
  Preservation still able to save it.

## What needs code (for the brief)

- Recipes filtered by their named station again (the field exists, retired by
  630 B1); the CMS recipe editor names it; the tutorial, Limes's lessons, the
  ledger, the Starter Camp and the bench follow the new stations.
- Boost buildings: a building with an effect and no recipes (the support
  rule exists); check nothing still gates a building by skill level.
- The three gear kinds: the grid limits, equip checks, CMS item category, the
  Hero drawer, the ledger's gear.
- T-407: a carried fight rule spends its item.

## Content after the build

The content agent: the Smelter and Blacksmith, Kitchen and Brewery split of
every recipe; the boost-building list (today's variants turned into boosts,
one effect each, costs rising); metal and cloth gloves, boots and capes;
Tailor's full plan (content_tailor.md revisited for the new kinds); the War
Camp and Prospector's Camp (T-742); Fletching and Enchanting buildings and
items (T-572, T-577). Packs for the owner to review.
