Status: briefed 2026-11-28 (approved 2026-11-28; brief [970](briefs/970_polish_pass.md))

# Polish pass, part one: the mat, the cards and selling

*Owner interview 2026-11-28, from the owner's design document
`docs/active/concept_polish_pass.html` (an agent's write-up of the owner's
intent; this file holds the rulings, the HTML only the first wording). Its
Heroes and Progression sections were placeholders: nothing to change there
now. Today's behaviour was read from the code the same day.*

## 1. Rules for every screen

- **Output bubble on every producer, on hover.** Every Token that drops items
  (resource nodes, stations, Fields, fishing spots) shows its bubble after
  the hover delay, never at rest. **One sprite: the most likely drop**, so
  the player sees at a glance what they'll mostly get (a tree shows Logs,
  never its seeds). **No bubble** on camps, spawners or enemies (their work
  or drops are on the card). Today: only stations and Fields with a pick, and
  fishing spots.
- **Outlines mean something.** A Token at rest has no outline unless it is
  telling the player something. What stays: drag highlights (a workable Token
  while a hero is carried, a booster lighting up), Find matches, the red
  alert outline, the one-off flash when a Token appears, tutorial highlights.
  A purely decorative outline at rest is a fault. The Redberry Bush's outline
  went away by itself: ignore it for now.
- **A consistency audit**: the Auditor runs a new group, **Look and
  information consistency** (every Token and screen: outlines, bubbles, when
  and where information shows), with these rules as its starting point; it
  interviews the owner and files tickets.

## 2. The mat and Token cards

- **Every Token moves** (amends the feature review of the same morning: the
  "can't be moved" warning, T-769, is cancelled). Veins, trees, fishing
  spots, map nodes, enemies, events: all can be dragged.
  - A tree dragged away **stays its Forest's tree** (it still counts, the
    Forest doesn't replant it).
  - A **worked Token can be moved**: its hero walks to it (or drops it if it
    is out of reach). An **enemy in a fight can't be picked up** until the
    fight ends; trying shows the X on the drag sprite and "This can't be
    moved" (T-769's look, kept for this one case).
- ⚠️ **Amended 2026-11-30 (owner, after seeing look B): no badges at all; the skill and its level under the name; a Token waiting for a choice wears a 'Pick Recipe / Prayer / Building / Crop / Research' speech bubble at rest instead of the gear, and shows its skill icon in its centre on hover; the lift is a gentle float like the floating loot** (brief 1060, T-837). The original ruling: **The hover moment, at 0.4 s, all together**: the Token **lifts** off the
  mat (only Tokens that can move lift: today every Token but a fighting
  enemy), a **badge strip** appears above it (a **settings gear** on Tokens
  with settings, the Token's **skill icon**), its **name shows below** the
  Token instead of over the art's bottom, and the reach ring shows. A quick
  sweep of the mouse shows nothing.
  - The gear **leaves the middle of the Token** for the strip; clicking it
    still opens the settings. **While a Token still needs a recipe or a
    target, its gear shows in the strip all the time**, hover or not
    (today's pulsing centre gear moves up).
- **Card layouts per skill, one frame.** Every card keeps the same header,
  look and close; each skill or kind of Token arranges its middle around
  what matters to it (Crime, Summoning, Enchanting once its content exists),
  with a standard recipe selector showing inputs and outputs or effects.
- **Card backgrounds by skill, a Token may override.** Each skill has one
  background; a Token with its own picture (Forge, Tavern, Cellar...) uses
  it. Until the owner draws one, the builder **picks an existing background
  that roughly fits** (the owner has many) and lists the stand-ins for the
  owner.
- **One target selector.** A Hideout picking a camp and a Laboratory picking
  a kind use one shared card part. **With only one option it is picked
  automatically**; an automatic pick stays like the player's own when a
  second option appears.
- **Science** (already in brief 920): the Laboratory picks a **kind** and
  its heroes study any Token of that kind in reach; a **dial replaces the
  pips** on node and Laboratory cards, and also on **camp cards** (the
  mastery of what the camp works).
- **Loot and Rare Loot.** The card shows **Loot**, then a **Rare Loot**
  section beside it (replacing "Rare finds" under "Drops"), **collapsed**,
  its header naming the overall chance to hit the rare table (e.g. 0.1 %);
  open, it lists items like Loot does (icons, names, chances; no
  silhouettes). Rare Loot already rolls on top of the regular loot. **Enemy
  cards follow the same pattern** ("Drops" becomes "Loot").
- **A gold "Rare!" word** pops above the Token and floats up when a rare drop
  lands, like a fight's Crit!. The rare twinkle stays off (owner 2026-11-11).

## 3. Selling

- **One item, in the item drawer**: Sell gains the presets **One, Half, All
  but One, All**, a slider and a number box, inline. It **starts on Half**.
  **Every sale asks to confirm.**
- **Several items** (the Bank's select mode, "Sell selected"): a popup lists
  them, a **master preset bar** sets every line at once, and **each line has
  its own presets, slider and number box**. Every line **starts on Half**;
  the popup is where the sale is confirmed.
- The quantity control is the same one Use gets (brief 400 B4).
