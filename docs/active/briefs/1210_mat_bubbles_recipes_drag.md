# Brief 1210 — Quieter mat: fewer speech bubbles, icon Pick bubbles, an output-first recipe card, drag requirements in one place

*Written 2026-12-09 by the planning agent from the owner's feedback batch of
that day and its interview. Tickets T-934 to T-936, T-941 to T-944. Amends
briefs 1060 (H1's Pick words, D1's bubble per mark) and 1160 P4 (floor
loot's name).*

**What the player gets.** The mat talks less. Pick bubbles show the skill's
icon and open the recipe list. Recipes are listed by what they make. Loot
gets a small, plain title. Dragging a hero shows what a node needs on the
node itself, and which heroes qualify on the hero bar.

## Rulings (owner 2026-12-09)

### Speech bubbles (T-941)

Every hero and Token speech bubble was listed and the owner chose:

| Kept | Cut |
|---|---|
| "Needs Fishing 30" (fish above the hero's level) | "Nothing to work here.", "Nothing to fight here." |
| Every fight line: a hero's "Venom!", an enemy's "Burn!", an enemy's move name | "Waiting for Goblin." |
| Every equip line on the hero bar ("Equipped…", "Can't equip…", "Unequipped…") | "Recovered, ready to work!" |
| **"Spawned Goblin!"** (was "! Spawned Goblin") | "My Woodaxe broke!" |
| "Copper Vein exhausted" (its word follows TERMS.md, writer T-928) | "No Salmon here" |
| "Oak Tree" / "Smithy built" (grown, turned, built) | "Goblin Defeated" |
| "Demolished Smithy" | "Oak Tree used up" |
| "Refunded 2 Planks" | "Golem is spent" |
| An effect's name as it fires | All three theft lines ("Stole…", "Found nothing…", "Caught at…") |

("I need a job." and "Needs Ore" are already handled by brief 1160: the Idle
bubble and the node's reason bubble.) Update
`docs/reference/speech_bubble_lines.md` to the kept list (it's out of date:
it says "Beaten" and misses several lines).

### The Pick bubble (T-935)
- **The skill icon, no words**, in the speech bubble (no "Pick Recipe").
- **Clicking it opens the Token's card straight onto its recipe list.**

### The recipe card (T-936)
- **The list is output-first**: each row is the **level requirement, the
  output's sprite and the output's name**.
- **Selecting a recipe shows its specifics in a panel beside the list**:
  inputs (have/need), XP, time, and the choose button. **This card is wider
  than the others.** Locked recipes still show, greyed with their level
  (nothing hidden, brief 1170).

### Loot's hover title (T-934)
- **Loot on the mat**: hovering outlines it and shows a **simple title above
  it**: plain white text with a black outline, smaller than Token names, **no
  shimmer**. This replaces brief 1160 P4's name after 0.4 s (the outline,
  flight on leave and "Bank full" stay). Panels keep the full item tooltip.

### Dragging a hero (T-943, T-944)
- **On the dragged hero: one bubble** holding the tool and the skill (not
  two). **Other heroes show no bubble.**
- **After holding over a Token 0.4 s**, the **hero bar** marks each hero:
  green if they meet the Token's needs, red with the missing need if not
  ("Mining 50").
- **On the aimed Token**, while dragging a hero over it: a row with icons,
  **"Req. Mining 50, Pickaxe"**.
- **Bug** (T-944): the Token's requirement bubble shows the hero's level. It
  must show **the selected recipe's** skill and level.

### One hover at a time (T-946, owner, same day)
- When two hoverable things overlap (loot lying on a Token), **only the top
  one shows its hover**.
- **The hover target changes only when the cursor moves**: a hero idling
  across a Token you're hovering doesn't take the hover from it.

### No radius circle on Foundations (T-947, owner 2026-12-10)
- Since any Token can be moved anywhere, a **Foundation shows no reach
  ring** (at rest, on hover or while dragged). Buildings that work or boost
  in a reach keep theirs.

### Moiré in the wiggle (T-942)
- The side-wiggle animation of Tokens like the Redberry Bush shows moiré.
  Find whether brief 1080's one-pixel rounding is skipped in that animation,
  or the animation itself distorts the sprite, and fix it. The crisp bench
  should judge the wiggle afterwards.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/TERMS.md`, briefs 1060 (H1, D1), 1080 (pixel rounding,
`bench/crisp.mjs`), 1160 (P2 reason bubbles, P4 floor loot), 1170 (nothing
hidden). Code: `heroSpeech.js`, `heroNeeds.js`, `HeroBubbleLayer.jsx`,
`callouts.js`, `CalloutLayer.jsx`, `equipBubbles.js`, `TokenBubbles.jsx`,
the recipe list (`RecipeList` in `TokenCard.jsx`), `OrderDragLine.jsx`,
`DragMarks.jsx`, `dragHints.js`, `DockHeroFigure.jsx`, the wiggle animation
(find it). **Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| Q1 | T-941 | **The speech bubbles cut and reworded**; the lines doc updated | builder-lite | 1160 P0 (strings moved) |
| Q2 | T-935, T-936 | **The icon Pick bubble; the output-first recipe card** with its side panel | builder | 1160 P2, P4 (bubble files) |
| Q3 | T-934 | **Loot's simple hover title** | builder-lite | 1160 P4 |
| Q4 | T-943, T-944 | **Drag requirements**: one bubble, the hero bar's marks at 0.4 s, the Token's row, the recipe's level. The drag bench runs | builder | — |
| Q6 | T-946 | **One hover at a time**: the top item wins; the target re-picked only on pointer moves (heroes, loot and Tokens alike) | builder-lite | 1170 O3 (heroes' hover) |
| Q7 | T-947 | **No Foundation ring** (`MatRings.jsx` `showsNearRing`) | builder-lite | — |
| Q5 | T-942 | **The wiggle's moiré**, found and fixed; the crisp bench judges it | builder | — |

Q4 and Q5 can start at once; Q1 to Q3 after brief 1160's phases they touch.

## Done when

- The gate passes; the work check: same work.
- In the running game: a camp's spawn says "Spawned Goblin!". A hero going
  idle says nothing (the Idle bubble shows). A theft says nothing. A Smithy's
  bubble shows the Smithing icon, and clicking it opens the card on a list of
  outputs; selecting one fills the wide card's side panel. Hovering loot shows
  a small white title above it. Dragging a hero over a vein shows "Req. Mining
  50, Pickaxe" on the vein, one bubble on the hero, and green and red marks
  on the bar after 0.4 s. A recipe needing Smithing 20 shows 20, not the
  hero's level. The Redberry Bush wiggles without moiré. Hovering loot on a Token shows only the loot's title; a hero walking across a hovered Token leaves the hover on the Token.
- **Eye-check: yes**, one look.

## Owner CMS to-do

None.
