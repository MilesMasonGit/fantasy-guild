# Brief 1030 — Bank fixes: inspect from the hero, scrolling, drop order, selecting

*Written 2026-11-30 by the planning agent from the owner's batch 3 of that
day. Tickets T-823 to T-827. No design questions were open; the planning
agent's calls are marked.*

**What the player gets.** With the Bank open, clicking an item a hero
carries opens it in the item drawer. A full Bank scrolls, even with the hero
panel open. An item dropped between two others lands there. The item drawer
ends with "Lifetime Collected". Select mode loses its long hint, and its Sell
button counts what's selected.

## Rulings (owner 2026-11-30)

1. **Inspect from the hero** (T-823): with the Bank open, clicking an item
   in a hero's inventory (gear, carried items) opens it in the item
   inspection drawer, as clicking it in the Bank does.
2. **The Bank scrolls** (T-824) whenever its items don't fit. Today a full
   Bank with the hero inspection panel open hides the lower items with no
   way to reach them.
3. **"Collected This Run" becomes "Lifetime Collected"** (T-825) and moves
   to the **very bottom** of the item drawer, below the actions
   (`ItemDrawer.jsx` around 33, 68, 132). The number stays the save's total
   (`collectionLog.lifetimeOf`, a save's whole life: the new words fit).
4. **A drop between two items lands between them** (T-826). Today it goes
   to the end of the Bank tab. The drop's position decides the place, as
   when reordering on the hero bar.
5. **Selecting** (T-827): remove the hint "Click items to select them — drag
   any selected item onto a tab to move them all, or sell them all."
   (`BankTab.jsx` around 303) and the "0 selected" text. The Sell button
   reads **"Sell Selected (N)"**. *Planning call:* at 0 it is greyed and
   reads "Sell Selected (0)". With brief 970 P7 it opens the multi-item sell
   popup.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`.
`ui/components/drawer/BankTab.jsx`, `ItemDrawer.jsx`, the hero inspection
panel and its inventory, the Bank's drag-and-drop ordering. **Stop and report
rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| K1 | T-823, T-825 | Inspect from the hero's inventory; Lifetime Collected at the foot | builder-lite | — |
| K2 | T-824, T-826, T-827 | Bank scrolling with the hero panel open; drop between items; the selecting text and the counted Sell button | builder | — |

K1 and K2 touch different files and can run in parallel. If 970 P7 (sell
quantities) is building at the same time, K2 waits for it (same Sell
button).

## Done when

- The gate passes; the work check: same work.
- In the running game: open the Bank and a hero's panel with a full Bank,
  then scroll to the last item. Click a hero's carried item and the item
  drawer opens on it. "Lifetime Collected" is the drawer's last line. Drag an
  item between the second and third items of a tab and it lands there.
  Select three stacks and the button reads "Sell Selected (3)"; the old hint
  is gone.
- **Eye-check: yes**, one short look (several screens change how they work).

## Owner CMS to-do

None.
