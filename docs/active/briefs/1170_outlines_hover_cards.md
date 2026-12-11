# Brief 1170 — One look: outlines, greys, pops, hovering heroes, item tooltips, nothing hidden

*Written 2026-12-06 by the planning agent from the Systems Audit's group 9
([G9_look_and_information.md](../audit/G9_look_and_information.md), owner
interview 2026-12-06, topics 3 to 6). Tickets T-916 to T-921, T-923.*

**What the player gets.** Outlines mean one thing each: white is what you're
pointing at, gold is what's open. Greys mean resting or unavailable, the same
everywhere. Numbers that pop up on the mat look like one family. Heroes answer
the hover like Tokens do. Every item icon in every panel has the full
tooltip. Nothing about enemies, recipes or the Encyclopedia is hidden.

## Rulings (owner 2026-12-06)

1. **Outlines** (T-916): **white** only for what's under the mouse and what
   it points to (a hovered hero's Token, a booster link). **A Search match has
   no outline**: matches stay bright and the rest dims. **Gold** is for
   open or picked, on Tokens, heroes, Bank tiles and map places. One **"look
   here"** outline (the thicker gold) marks the tutorial's target, a hovered
   Token Summary row and a hovered banner. It is drawn by the same method as
   the rest, above hover and selection. **Removed**: the summoned worker's
   blue ring, the Hall stars' item outlines, the white blink each finished
   cycle and the echo ring.
2. **Two shared greys, from a screenshot page** (T-917): one for **resting or
   recovering** (a depleted node, a limping hero), one darker for **can't be
   used now** (locked star, unaffordable Shop row, protected Token in Demolish
   mode, far map place, unmet item). The job area's grey is separate (left to
   the eye-check `wave-1204`).
3. **Hovering heroes and enemies** (T-918): a hero on the mat takes the same
   0.4 s moment as a Token (panels stay instant). **Under a hovered hero's
   name stands what they're doing**, the hero bar's own line ("Working: Oak
   Tree", "Healing 3m 12s", "Idle"). **An enemy below full health shows its
   health bar at rest** until healed.
4. **The full item tooltip everywhere an item is drawn** (T-919): the Bank
   tile's tooltip (`ItemInfo`, brief 1040) on every item icon in a panel or
   card: a hero's slots (with the slot's own note, such as cycles left), a
   card's Loot and Requires rows, recipe lists, Shop and Hall prices, the
   fight window, the away summary. Loot on the mat keeps its name on hover.
5. **Nothing hidden; the fight window opens for any enemy** (T-920; owner:
   "Full enemy stats are always shown"): an enemy's kinds show before it's
   fought ("? fight one to learn" goes); locked recipes no longer read "???";
   the Encyclopedia shows every entry from the start. **An enemy's card gains
   a button that opens the fight window's inspection panel** for an enemy at
   rest (its side filled in, no hero, no log). The card stays light (extends
   the 29 Nov ruling). Remove the unused `combat/EnemyCard.jsx` and
   `fightView.enemyCardView`.
6. **Card small fixes** (T-921): the hero face chip among the effect badges
   goes (a hero's effects stay as ordinary badges; no hero row); the enemy's
   health bar on its card matches every other health bar (tones, number on
   the bar); the greyed Demolish bomb is hidden on enemy cards.
7. **Pops are one family with two motions, from a screenshot page** (T-923):
   one font, sizes and colours for fight numbers and work pops (gold for
   Crit!, Rare!, Giant!; one green for a gain). Fights keep their splash, work
   keeps its rise.

**Amended (owner 2026-12-10, late; T-980, T-981):** item bars (cost lines, loot tables and the rest) show no hover tooltip. Tooltips that only repeat what is shown, such as name-only ones, go.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/TERMS.md`, the G9 card (Evidence: `board/spriteOutline.js`,
`MatToken.jsx`, `board/cardLayouts.js` and the rest), briefs 970, 1040, 1100
(damage splashes). **Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| O1 | T-917, T-923 | **Two screenshot pages**: the two greys; the pops family | builder | — |
| O2 | T-916 | **Outlines**: white, gold, look-here; Search by dimming; the removals | builder | 1160 P2 (the red alert outline goes there) |
| O3 | T-918, T-921 | **Hovering heroes and enemies; card small fixes** | builder | 1160 P2 |
| O4 | T-919, T-920 | **Item tooltips everywhere; nothing hidden; the enemy inspection button** | builder | — |
| O5 | T-917, T-923 | **The picked greys and pops**, built | builder | O1 (the picks) |

O1 and O4 can start at once; O2 and O3 after brief 1160's P2.

## Done when

- The gate passes; the work check: same work.
- In the running game: hover a hero and its Token outlines white. Open a
  card: the Token is gold. A Search match stays bright while the rest dims.
  No blink when a cycle ends. A depleted vein and a limping hero share one
  grey, and a locked Hall star the darker one. Hover a hero: "Working: Oak
  Tree" under the name. A hurt Goblin shows its bar at rest. Hover a hero's
  drink slot: the full item tooltip with cycles left. A new game's
  Encyclopedia lists every entry. An unfought enemy's card opens its full
  stats. Crit!, Rare! and Giant! share one gold.
- **Eye-check: yes**: the two pages, then one look.

## Owner CMS to-do

None.
