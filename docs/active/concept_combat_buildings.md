Status: briefed 2026-12-01 (approved 2026-12-01; brief [1110](briefs/1110_combat_buildings.md))

# Combat buildings

*Owner interview 2026-12-01 (planning). Settles T-790: the Guard Tower is a
combat buff building, now the first of a family.*

## The idea

Combat gets its own **boost buildings**, as gathering and making have theirs
(concept_stations_and_boosts.md §2). Each carries **one small effect** and
reaches what stands in its reach. Several add up (the owner's 2026-11-25
rule). Some **boost heroes fighting an enemy in reach**; some **weaken
enemies standing in reach**. Placing them beside a camp you farm is the
play. They're **permanent** once built (no upkeep), and higher ones cost
more, not a higher level.

## The first set (owner 2026-12-01)

Numbers are starting values; the balancer tunes them with the combat numbers.

| Building | Side | Effect (in TERMS.md words) |
|---|---|---|
| **Guard Tower** | heroes | Increases heroes' damage by 5%. Built with Planks, Stone and **Torches** (Torches are part of its cost; nothing is consumed later). |
| **War Banner** | heroes | Increases heroes' chance to crit by 3 points. |
| **Healer's Tent** | heroes | Increases heroes' healing outside fights by 10%. |
| **Tavern** | heroes | Heroes eat sooner: they reach for Food at **30%** health instead of 25% (+5 points; several Taverns add up). |
| **Barricade** | enemies | Increases the time between enemy attacks by 10%. |
| **Spike Pit** | enemies | Decreases every enemy resistance by 5, never below 0. |
| **Archery Range** | heroes | Increases Ranged XP from enemies defeated in reach by 10%. |
| **Sparring Ring** | heroes | Increases Melee XP from enemies defeated in reach by 10%. |
| **Ley Stone** | heroes | Increases Magic XP from enemies defeated in reach by 10%. |
| **Shadow Alley** | heroes | Increases Stealth XP from enemies defeated in reach by 10%. |

Not chosen: Watchtower (Accuracy), Smoke Brazier, Net Thrower, a general
Trophy Rack.

## How "in reach" works

- **A hero boost** applies to a hero for a fight whose **enemy stands in the
  building's reach** (where the hero stands doesn't matter): the fight a War
  Camp or an enemy camp's hero takes there.
  - Regen is the exception: it works between fights, so it applies **while
    the hero is in the building's reach**.
  - The Tavern's threshold is read whenever the hero would eat, in or out of
    a fight in reach.
- **An enemy debuff** applies to any enemy standing in reach, for every fight
  it has.
- **A defeat's XP boost** counts when the defeated enemy stood in reach.

## What the engine lacks today

- Combat effects are hero-only axes: "a plain Token carrying one reaches
  nobody" (`modifierPalette.js`, `heroOnly`), and Regen is "never a building".
  The family needs a building's combat rule to reach heroes fighting there,
  and a building's rule to reach enemies in reach.
- **Eat threshold** is a fixed 25% (`config/loopConstants.js`
  `CONSUME_THRESHOLD`); the Tavern needs it as an effect.
- XP by style on defeats in reach: check whether today's XP effect on a
  building already covers a defeat in reach.

## Who does what

- **Content agent** (T-881): the ten buildings in the catalogue
  (Construction levels, materials, art list; the Guard Tower already sits at
  level 15), then their CMS pack once the engine is in.
- **Director** (brief 1110, T-880): the rules above.
- **Balancer**: the sizes, with the combat numbers.
- **Writer**: their descriptions.
