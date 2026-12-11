# Brief 1040 — What an item tells you: one tight layout, exact effects, tools, its worth

*Written 2026-11-30 by the planning agent from the owner's batch 4 of that
day. Tickets T-828 to T-831. The wording sweep of every item follows in
the Auditor's group 9.*

**What the player gets.** Hovering an item in the Bank, or opening it, shows
the same short layout: what it is, where it's used, what it does in exact
numbers, and what it's worth as a coin and a number. No filler lines.

## Today (code read 2026-11-30)

The Bank tile's tooltip is `ItemTipContent` with `details={false}`
(`drawer/BankTab.jsx` around 392, `drawer/ItemTip.jsx` around 184-290). The
lines are: name, ×N, the tool lines ("Fishing Rod, tier 1", "Works A, B, C, D
and N more", Bait saving, Needs, break chance), tags ("Drink · Juice"),
effects, then "Click for details". Each effect block opens with **the
effect's own name** (Limeade's "Limeade Drink" is its effect's name,
`data/effects.json` around 1412), then a **trigger heading** ("On Work
Start:", `triggerRegistry.js` around 262, `statementText.js` around 1088),
then the exact generated sentence (`renderSegments`), then "Name: explains"
lines from the **fixed per-type explanations** in `modifierPalette.js`
(`explains`, 52 of them; "Yield: Each cycle gives a little more").
`itemTypeLabel` exists but is unused. The item drawer (`ItemDrawer.jsx`
around 64-170) shows the same, plus details. **No per-item coin worth is
shown** anywhere except the sell confirm's stack total
(`bankStackWorth`).

## Rulings (owner 2026-11-30)

1. **One layout, tooltip and drawer alike** (the drawer adds the item's
   details, then Use, Sell and Lifetime Collected at the foot, brief 1030).
   Tight phrasing: short labels, no filler.
   1. **Name and count.**
   2. **What it is**: one word or two ("Drink", "Tool", "Ore", "Sword").
   3. **Used in**: a context section for items that work in a context:
      "Used in Forestry tasks" for an axe, "Drink: one at a time in the Drink
      slot" for a drink, the gear slot for gear, the recipes' skill for a
      material where that's short.
   4. ⚠️ **Amended 2026-12-01 (owner): each effect is ONE specific line generated from the effect, its target and its number, in the words of `docs/reference/TERMS.md` ("Increases Forestry node loot by 20% per cycle."); no second explanation line; hovering the effect's name shows its one-line definition. Patterns and definitions: `docs/active/effect_explanations.md` draft 2.** Was: **Effects**: the exact sentence with its numbers, then its **rewritten
      explanation** (both kept, ruling 3). No effect-name title line
      ("Limeade Drink") and no trigger heading ("On work start:"); where the
      moment matters it goes inside the sentence.
   5. **Worth**: a **gold coin sprite and the number** (one item's worth, by
      the worth rule the selling uses). No "Worth" or "coins" word.
   - **Removed**: the tags line, "Click for details" (select mode's hint
     goes too, brief 1030).
2. **Tools read skill, tier, then details**: "Tier 1 Fishing tool" / "Used in
   Fishing at: Fish Shoals, Fishing Spots, Coral Reefs" (the first few on
   hover, the full list in the drawer) / "Saves 10% Bait" / "2% chance to
   break each use" / the level it needs.
3. ⚠️ *Superseded 2026-12-01 by ruling 1.4's amendment (one specific line; T-873).* Was: **Effect explanations stay as a second line, every one rewritten** to be
   simple and exact ("Yield: more items from each cycle, by the % shown").
   **The planning agent drafts all 52** in `docs/active/effect_explanations.md`
   and the owner approves them before I3 (T-831).
4. **The sweep**: the Auditor's consistency group (group 9) walks every item
   against this layout afterwards.

**Amended (owner 2026-12-10, late; T-985):** the long 'Used in' lists are removed, and so are lines like 'Carried one at a time in the drink slot'.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/active/concept_tone_and_world.md` (wording), the audit's
`topic_effect_wording.md` and `topic_hover_vs_card.md`. Code as above, plus
`effects/statementText.js`, `base/effectExplain.js`, `dock/heroPerks.js`
(the "Gives the hero …" form), the worth rule in `inventory/Coins.js`.
**Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| I1 | T-828 | **The layout**: one item-info component for tooltip and drawer with the five parts; the type word; the Used in section by item kind; the effect lines without title or heading; the tags line and "Click for details" gone. **A screenshot page first** (a drink, a tool, a sword, an ore, a food), then build the pick | builder | 1030 K1 (drawer foot) |
| I2 | T-829, T-830 | **Tools' lines** in the new order; **the coin and number** worth in both places | builder-lite | I1 |
| I3 | T-831, T-873 | **One specific line per effect**: the sentence generator (`statementText.js`) rewritten to the approved line patterns and terms, the hover definitions into `modifierPalette.js` (`explains`); Lap Speed and Heal on Kill renamed | builder | owner approval |

## Done when

- The gate passes; the work check: same work.
- In the running game: Limeade's tooltip reads Limeade ×N / Drink / Drink: one
  at a time in the Drink slot / its exact sentence and explanation / coin
  and number, with no "Limeade Drink", no "On work start:", no tags, no
  "Click for details". A Fishing Rod reads Tier 1 Fishing tool / Used in
  Fishing at: … . The drawer matches, plus its foot.
- **Eye-check: yes**: the screenshot page, then one look.

## Owner CMS to-do

None. Owner to-do: approve the explanations list
(`docs/active/effect_explanations.md`) when the planning agent posts it.
