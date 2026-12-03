# Brief 1130 — Scrolls, and special effects for drinks and scrolls

*Written 2026-12-02 by the planning agent from the owner's interview
([concept_scrolls_and_specials.md](../concept_scrolls_and_specials.md)).
Tickets T-884 to T-887 (engine), T-888 (content), T-889 (balance).*

**What the player gets.** Each hero carries a scroll beside their drink.
Scrolls hold XP in a skill, Rare Loot, and specials that change how a hero
plays: working above their level, upgrading or refining loot as it's
gathered, turning loot into coins, and finding Treasure Chests. Drinks gain
their own specials: walking fast, healing from hits, Berserk, elemental hits,
status wards and pickpocketing.

## Rulings (owner 2026-12-02)

All in the concept. The ones a builder could get wrong:

1. **One Scroll slot holding a stack**, like the Drink slot; Loadout Slots
   never adds a second. Scrolls last **cycles** (fights for combat ones),
   counted like a drink.
2. **Drinks and scrolls never give the same effect.** XP is scroll-only.
3. **Effects stronger than permanent boosts are allowed** on these
   consumables.
4. **The Treasure Chest is an item** dropped by a cycle, opened from the Bank
   with Use (brief 400 B4) for loot from **its skill's chest table** (CMS).
5. Every new effect's line follows `docs/reference/TERMS.md`.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/TERMS.md`, brief 910 (one drink: the Drink slot, its cap, the
second boost slot it reserved), brief 400 B4 (Use), brief 1120 (statuses),
the concept. Code: `config/registries/equipmentCategories.js`,
`systems/equipment/loadoutCaps.js`, `core/consumableRule.js` (doses),
`EquipmentManager`, `modifierPalette.js`, `HeroMotion.js` (walking speed),
`combat/` (hits, damage types, statuses), the loot path (`BoardRunner.js`
around the drops, the Bank, coins `inventory/Coins.js`, the worth rule), the
level checks for nodes and recipes. **Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| S1 | T-884 | **The Scroll slot**: a new item kind Scroll, one slot holding a stack, read one at a time, counted in cycles or fights like a drink; the hero drawer and bar show it; the CMS item editor offers it; the pack check refuses a drink and a scroll sharing an effect kind | builder | 910 (built) |
| S2 | T-885 | **Work specials**: Overreach (work up to N levels above), Transmute (a chance loot comes as the next tier: report how "next tier" is found, likely a CMS link per item), Refine on the spot (raw loot arrives one step processed: by the item's own recipe), Golden Touch (loot to coins at a premium on the worth rule), Swift Feet (walking speed). **Design note first** for Transmute's and Refine's item links | engineer | S1 |
| S3 | T-886 | **Combat specials**: Vampiric (heal a share of damage dealt), Berserk (double dealt and taken), Elemental Edge (hits deal a chosen type), Pickpocket (a chance per hit to take an item from the enemy's loot), Bounty Hunter (coins per defeat); status wards use Status Immunity (one status each) | engineer | S1, 1120 T1 |
| S4 | T-887 | **The Treasure Chest**: a chance a cycle drops a Treasure Chest item for that skill; Use opens it for a roll on the skill's chest table (a CMS table like Rare Loot) | builder | S1, 400 B4 |

S2 and S3 touch different code and can run in parallel after S1.

## Done when

- The gate passes. **WORK CHANGED is expected** once the content pack moves
  XP off drinks (the bench carries drinks); explain it then, not before.
- In the running game (QA): a hero carries a drink and a Scroll of Forestry
  at once, and the scroll's XP shows in the hero drawer. Overreach lets a
  level-10 hero work a level-18 node. Transmute turns some Copper Ore into Iron
  Ore. Refine sends Copper Bars. Golden Touch sends coins, more than selling
  would. Swift Feet triples walking. Vampiric heals in a fight, and Berserk
  doubles both ways. An Antivenom blocks Venom. Pickpocket takes an item. A
  Bounty Hunter defeat gives coins. A Treasure Chest drops and opens from the
  Bank.
- **Eye-check: yes**, one look: the Scroll slot and the specials' lines.

## Owner CMS to-do

Accept the content agent's packs (T-888): Enchanting's scroll lines, the
drinks' new effects, the specials' drinks and scrolls, the status wards and
the chest tables.
