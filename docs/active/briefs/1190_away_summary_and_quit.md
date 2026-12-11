# Brief 1190 — While you were away, in three columns; Save and Quit

*Written 2026-12-09 by the planning agent from the owner's feedback batch of
that day and its interview. Tickets T-929 to T-933.*

**What the player gets.** The away summary reads at a glance. It shows a
ring of time away ("24H"), items on the left, level-ups and fights in the
middle (grouped by hero), and events on the right. Settings can save, return
to the main menu and quit.

## Rulings (owner 2026-12-09)

1. **Three columns** (T-929): **left**, the time-away ring and Items gained;
   **centre**, level-ups and fights, the level-ups **grouped under a subheader
   per hero** who levelled; **right**, Ongoing events and Past events.
2. **Time away** (T-930) reads **"24H"**, never "1D 0H" (no "0H"). A **ring
   fills with the time accumulated, up to the time-away limit** (24 h today):
   full ring = the whole allowance used. The time sits in its middle.
3. **Items** (T-931): the 2×2 box icon on Items gained goes. An item's
   tooltip here shows **just the name and the amount** ("Copper Ore ×240"),
   with no "still waiting on the map" and no full item tooltip. Right-click
   still opens the item (brief 1180).
4. **Events** (T-932): split into **Ongoing events** and **Past events**,
   each with **just its count**; no "3 expired".
5. **Settings: Save, Main menu, Quit** (T-933): **Save** saves now and says
   "Saved". **Main menu** and **Quit** save first, then go, with no question.

**Amended (owner 2026-12-10, late; T-983):** the away page's X returns to the main menu, so the player decides whether to come back later. The time-passed circle moves onto the load slot, off the away page. Items become the middle column.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/TERMS.md` (time spelling: compact on counters), the away
summary (brief 40's "While you were away" and its components), the save
system (file saves, save before close, brief 450), `SettingsModal.jsx`, the
title screen, and the Tauri window close. **Stop and report rather than
guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| A1 | T-929 to T-932 | **The away summary**: three columns, the ring, items, events | builder | — |
| A2 | T-933 | **Save, Main menu, Quit** in Settings (desktop: Quit closes the app after saving; dev browser: Quit returns to the title) | builder-lite | — |

They touch different files and can run in parallel.

## Done when

- The gate passes; the work check: same work.
- In the running game (QA: a long time away): the summary shows three
  columns, a ring at 24H, level-ups under each hero's name, Ongoing and Past
  events with counts, and items with a plain name and amount on hover.
  Settings' Save says "Saved". Main menu returns to the title with the game
  saved. Quit closes the desktop app, and the save is there on the next start.
- **Eye-check: yes**, one look.

## Owner CMS to-do

None.
