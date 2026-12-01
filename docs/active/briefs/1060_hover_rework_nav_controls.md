# Brief 1060 — The hover moment reworked; the nav bar tucks in; drag marks in bubbles; right-click closes cards; the mat controls

*Written 2026-11-30 by the planning agent from the owner's batch 5 of that
day. Tickets T-837 to T-841. **H1 is eye-check feedback on 970 P2**, built
on `feat/hover-moment` and joined on `eye/features-1128` (look B, the badge
frame): **do H1 on that branch before 970 P2 merges.***

**What the player gets.** Hovering a Token shows its name with its skill and
level underneath, and the Token floats gently like loot. No badge frame. A
Token still waiting for a choice says so in a speech bubble ("Pick Recipe").
The navigation bubbles rest against the left edge and pop out one by one on
hover. Dragging a hero shows its marks in speech bubbles. Right-clicking away
closes a Token card. The mat controls sit under the mat on the left, tidier.

## Rulings (owner 2026-11-30)

1. **The hover moment, amended** (T-837; replaces 970 ruling 2's badge strip
   and the built look B frame):
   - **No badges** on hover: no badge frame, no gear, no skill-icon badge.
   - **Under the name: the skill and its level** ("Mining 15", with the skill
     icon). Level only, no tool.
   - **The always-on gear goes.** A Token still waiting for a choice wears a
     **speech bubble at rest, until picked**, worded by what it waits for:
     "Pick Recipe", "Pick Prayer", "Pick Building", "Pick Crop", "Pick
     Research" (and the same pattern for a target: say which word a
     Hideout's camp pick gets). On hover such a Token shows **its skill icon
     in its centre**.
   - **The lift is a gentle float, styled like the floating loot**
     (`board/lootBob.js`: 1 to 4 art px over about 2 s, held up under
     reduced motion), on the **hovered Token if it can move** (every Token
     but an enemy mid-fight).
   - Everything else from 970 P2 stands: 0.4 s, name below, reach. Clicking
     a Token's card picker replaces clicking the gear (right-click opens the
     card, as today).
2. **The navigation bar tucks in** (T-838): its bubbles rest **flush against
   the left edge** of the screen and **pop out one at a time** to today's
   position when hovered; **a selected one** (its screen open) **stays out**.
   Limes and the help window, now called **the Guidebook**, join the bar by
   brief 1050.
3. **Hero-drag marks in speech bubbles** (T-839): the marks over an aimed
   Token (a tool, the skill icon with the hero's level, the weapons in hand)
   each sit in **their own small speech bubble**, in a row; the red reason
   ("Needs Pickaxe") in its own bubble. The same over heroes' heads and on the
   hero bar.
4. **Right-click closes the Token card** (T-840): right-clicking anywhere
   outside the card (empty mat, a hero, a panel) closes it, and so does
   right-clicking **the same Token** again. Right-clicking **another Token**
   switches the card to it (as today).
5. **The mat controls** (T-841):
   - They sit **below the mat, on the left**, part of the hero bar's row (the
     dock starts after them instead of under them).
   - **Hidden wherever the hero bar's screens cover the mat**: Bank, Shop,
     Guild Hall, Atlas, Encyclopedia (today hidden only for the Hall and
     Atlas).
   - The Find rows split **"Tokens" into "Nodes" and "Buildings"**.
   - **"Find" reads "Search"**, and the **frame around that caption** goes.
   - **The Controls button is styled like the other buttons** (it has its
     own darker square look today, `MatModeControls.jsx` `CONTROL_OFF_CLS`).

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
brief 970 (rulings and P2), `concept_polish_pass.md`. Code read 2026-11-30:
the hover moment on `feat/hover-moment` (a688a67a); `board/lootBob.js`;
`board/OrderDragLine.jsx` around 211-273 (`AimedLabel`), `DragMarks.jsx`,
`dragHints.js`, `MatHero.jsx` around 399, `DockHeroFigure.jsx` around 365;
`TokenInspectPopup.jsx` around 153-176, `MatToken.jsx` around 498 (right-click
opens), `hooks/useUIModals.js` around 126; `nav/BubbleMenu.jsx`,
`ReactRoot.jsx` around 227-362; `board/MatControls.jsx`,
`MatModeControls.jsx`. **Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| H1 | T-837 | **The hover moment reworked** on `feat/hover-moment`, then re-joined on the eye branch | builder | before 970 P2 merges |
| N1 | T-838 | **The nav bar tucks in** | builder-lite | — (1050 L1 adds Limes to it after) |
| D1 | T-839 | **Drag marks in bubbles**; the drag bench runs | builder-lite | — |
| C1 | T-840 | **Right-click closes the card** | builder-lite | — |
| M1 | T-841 | **The mat controls**: place, hiding, Nodes and Buildings, Search, the button's style | builder-lite | — |

N1, D1, C1 and M1 touch different files and can run beside H1.

## Done when

- The gate passes; the work check: same work.
- In the running game: hover an Oak. After 0.4 s it floats like loot, with
  "Forestry 1" under its name and no frame or badges. A new Smithy says "Pick
  Recipe" at rest, and on hover shows the Smithing icon in its centre. The nav
  bubbles rest at the left edge, one pops out under the mouse, and the Bank's
  stays out while the Bank is open. Drag a hero onto a vein: the pickaxe and
  the skill-with-level each sit in a bubble. A card closes on a right-click
  on the mat and on the same Token. The controls sit under the mat at the left,
  vanish with the Bank open, and offer Nodes and Buildings under "Search".
- **Eye-check: yes**, one look (H1 may join the current eye-check tab).

## Owner CMS to-do

None.
