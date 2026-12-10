# Brief 1180 — Side screens as one family: closing, right-click, one kit, one rule for counts

*Written 2026-12-06 by the planning agent from the Systems Audit's group 9
([G9_look_and_information.md](../audit/G9_look_and_information.md), owner
interview 2026-12-06, topic 7). Tickets T-924 to T-926; the writer's T-928
follows brief 1160 P0.*

**What the player gets.** Every screen closes the same way, and right-click
always shows information about what's under the mouse. The Bank, Shop, Atlas,
Hall, Encyclopedia and Guidebook share one title, tab, search and scroll
style. Numbers are written one way everywhere. Settling a place asks first.

## Rulings (owner 2026-12-06)

1. **Closing** (T-924): every screen has the X at top right and closes on Esc
   (the Hall's sky gets its X). **Small floating things** (a Token card, the
   hero panel, a menu) also close on a click outside. **Big screens** (Bank,
   Shop, Atlas, Hall, Encyclopedia, Guidebook) **don't** (the Encyclopedia
   stops closing on its backdrop).
2. **Right-click always opens the info of what's under it** (T-924): Token
   card, hero panel, an item's drawer (a Bank tile, a hero slot whether or not
   the Bank is open, a loot row). A slot's right-click unequip moves to
   **dragging the item off** or **a button in its drawer**. (Brief 1060 C1's
   right-click closing stays.)
3. **Settling a place asks to confirm** (T-924). Demolish, Hall stars, unequip
   and travel stay as built (no confirm).
4. **One kit for the side screens, from a screenshot page** (T-925): one
   title style, one tab style, one search box and the game's scroll arrows
   on every screen (the Bank grid's browser scrollbar goes). The page shows
   the kit on two or three screens first, the owner picks, then it is built
   everywhere. The plain line icons (Bank toolbar, equipment slot marks, hero
   Edit, nav bubbles) go on `docs/active/owner_art_list.md` for the owner to
   draw; stand-ins until then.
5. **One rule for counts** (T-926): on a tile, badge or price pill, **the short
   form** (`1.2k`) with the full number on hover; anywhere with room, **the
   full number with commas**; copies always **`×3`**; have and need always
   **`have/need`**. (Today one stack reads `1.2k` on its tile and `×1,234` in
   its tooltip; prices and copies vary by screen.)

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/TERMS.md`, the G9 card (section 7 and Evidence), briefs 1030
(Bank), 1060 C1 (right-click closes the card), 1090 (Encyclopedia), 1100
(Settings on top). **Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| K1 | T-925 | **The kit screenshot page** on two or three screens; the icon list for the owner | builder | — |
| K2 | T-924 | **Closing, right-click, Settle confirm** | builder | — |
| K3 | T-926 | **One rule for counts** (one shared formatter; every screen through it) | builder-lite | 1160 P0 (strings) |
| K4 | T-925 | **The picked kit on every side screen** | builder | K1 (the pick), K2 |

K1, K2 and K3 can run in parallel.

## Done when

- The gate passes; the work check: same work.
- In the running game: Esc closes every screen. A click outside closes a
  Token card but not the Bank. Right-click a hero's slot (Bank closed) and its
  item drawer opens; dragging the item off unequips it. Settling asks first.
  The Bank, Shop and Encyclopedia share one title, tab and search look and
  the game's scroll arrows. A 1,234 stack reads `1.2k` on its tile and
  `1,234` on hover; copies read `×3` everywhere.
- **Eye-check: yes**: the kit page, then one look.

## Owner CMS to-do

None. Owner to-do: draw the listed icons when you like (`owner_art_list.md`).
