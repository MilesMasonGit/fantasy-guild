# Brief 1200 — Banners rise from the heroes; level-ups announce their unlocks

*Written 2026-12-09 by the planning agent from the owner's feedback batch of
that day and its interview. Tickets T-937, T-938, T-940 (T-939 withdrawn).
Amends brief 1050 B1 (T-832).*

**What the player gets.** When something happens to a hero (a level that
unlocks a recipe, a new task or new gear, a lost fight), a banner rises from
under that hero's portrait over the mat, then sinks back. The hero's
level-up bubble keeps a magnifying glass to call those banners back up.
Guild-wide news and events keep a banner at the top centre.

## Rulings (owner 2026-12-09)

1. **Every banner about a hero rises from that hero** (T-938): it comes out
   from under the hero's portrait in the hero bar and sits over the playmat,
   **above that hero**, **never cut off at the screen's sides** (a banner for
   a hero near an edge is nudged inward). Banners have a **gradient
   background**.
2. **They pop up by themselves, then sink back** after a few seconds (hover
   holds one up; a click clears it). That covers level-up unlocks, a fight
   lost, and every other hero banner.
3. **The level-up bubble** (T-937, T-940): the hero bar's "52 Mining" bubble
   **drops "+2 Tokens"** and carries a **magnifying glass**. Clicking it
   brings that hero's banners back up; clicking again clears them. The bubble
   **stays until you've opened it**; several level-ups stack into one bubble
   ("52 Mining, 30 Smithing").
4. **A level-up's unlocks each get their own banner**: each **new task** the
   hero can perform, each **new recipe**, each **new item they can equip**.
5. **Guild-wide moments and events keep banners at the top centre** (a place
   settled, a Hall star bought, a ring opened, an event arriving or
   leaving). They pop up, leave on their own, and have **no history** (the
   player started most of them). **T-939 (no event banners) is withdrawn.**
6. Brief 1070's ruling 6 stands (an event leaving updates its arrival banner
   if still up).

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/TERMS.md`, brief 1050 (B1, the banners leaving right and
whole), brief 1160 (the Idle bubble), `notifications/BannerStack.jsx`,
`bannerKinds.js`, `routing.js`, `dock/heroBarBubbles.js`,
`DockHeroFigure.jsx`, the unlock lists (recipes, tasks, gear by level).
**Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| H1 | T-938 | **Hero banners rise from the hero bar**: placement above the hero, edge nudging, gradient, pop and sink; the top-centre stack for guild and event banners | builder | — |
| H2 | T-937, T-940 | **The level-up bubble** with its magnifying glass, stacking, staying until opened; one banner per unlock (task, recipe, equippable item) | builder | H1 |

## Done when

- The gate passes; the work check: same work.
- In the running game (QA: give a hero XP past a level with unlocks): the
  hero's bubble reads "52 Mining" with a magnifying glass and no "+2 Tokens".
  Banners rise from under that hero for each new recipe, task and item, then
  sink back. Clicking the glass brings them back, and clicking again clears
  them. A hero at the bar's far end gets banners that stay on screen. Settling
  a place shows a top-centre banner. A lost fight rises from its hero.
- **Eye-check: yes**, one look.

## Owner CMS to-do

None.
