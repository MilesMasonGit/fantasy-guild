# Brief 1280: the game looks good on every screen, down to half a laptop

*Written 2026-12-21 by the planning agent from the owner's interview of that day. Tickets T-1073 to T-1077.*

**What the player gets.** The game looks right whatever screen it is on and however big the window: a 4K monitor, a small laptop, or a window snapped to half the screen. At small windows a **small mode** switches on by itself; on big screens everything is bigger and just as sharp.

**The director has free rein to experiment** (owner): try layouts on a branch, keep what works, throw away what does not. The owner sees the result once, on one screenshot page, and picks before anything is built.

## Where things stand (checked 2026-12-21)

- The desktop window opens at 1600 x 1000 and cannot be made smaller than **1024 x 700** (`src-tauri/tauri.conf.json`).
- The mat already fits the window and its art already steps down to **1x** at small fits (`boardArtSteps` in `TokenSprite.jsx`), in whole sizes.
- Side panels already slide over the mat.

## Rulings (owner, 2026-12-21)

1. **Every size from half a small laptop up looks good** (T-1073, T-1074). The smallest window is about **680 x 640** (half of a 1366 x 768 laptop). The minimum window size drops to match.
2. **A small mode** (T-1073): below a width or height the director finds, the game switches **by itself** to a small mode. UI pieces may be **rebuilt for it**, not only shrunk: compact top bar, panels, cards, drawers, and so on. The director is encouraged to experiment.
   - **The mat stays usable under panels.** Where a panel exists to drag things onto the mat (the shop, the inventory, recipe and Token drawers), the mat must stay visible and reachable while it is open. Covering the mat is fine for panels that do not drag onto it.
3. **The mat shrinks its art to 1x as today** (T-1073). The mat's elements **keep their positions relative to each other**. Art may stay at 2x as the mat scales down and overlap a bit more; that is acceptable. **No pan or zoom** is added.
4. **Big screens scale everything up** (T-1075): on 1440p, 4K and ultrawide the whole interface grows in **whole steps** (2x art becomes 3x, with text and panels in proportion), so a 4K screen looks like a sharper 1080p, not a small game in a big window.
5. **Windows display scaling of 100, 125 and 150 %** stays crisp at every size (T-1076): the device-pixel rules of brief 1080 hold at each.
6. **Sizes the screenshot page must show** for every screen (owner): **half-screen 960 x 1040**, and the laptops at **1366 x 768 and 1280 x 720**. The director adds the rest it needs: the owner's own 1920 x 1080 maximised (about 1920 x 1017) as the baseline, half a laptop (680 x 640), one big screen (2560 x 1440) to show the scale-up, and 125 and 150 % scaling where they differ.
7. **One screenshot page, then build** (owner's way): for each screen of the game, before and after at each size, with any layout choices offered as picks. The owner picks; only the picks are built; then one eye-check.
8. **It keeps checking itself** (owner's standing rule, 2026-12-14): the size checks become a script (T-1077), run at the merge gate, so a later change that breaks a size is caught without the owner.

## More rulings (owner interview with the director, 2026-12-21)

9. **A small window is for full play, just smaller**: everything the big window can do stays reachable, some of it one click further away.
10. **Tall small windows (half-screen, half a laptop): panels open below the mat**, in the room the mat leaves free. The whole mat stays visible and things are dragged up onto it. One panel at a time: clicking a Token puts its card in that place, and closing the card brings the shop or inventory back where it was.
11. **Low, wide windows (the laptops): a slim side panel** over one edge of the mat, narrower than today; the rest of the mat stays in view.
12. **Show less, same text size**: text never shrinks. Labels become icons, and details move to hover or a second click.
13. **The hero bar in small mode: one row, figure and health only**, all 8 heroes always visible, the name on hover.
14. **Everything is open in small mode**: locked UI decisions (`ui_rework_list.md`, `UI_STYLE.md`) do not bind it, looks and interactions included. **The big window keeps every locked decision.** This replaces the stop before changing a locked UI decision for small mode only; departures are named on the pick page.
15. **On 2560 x 1440 the art goes to 3x**, although Tokens then stand about a fifth closer together than on the owner's screen; the overlap is accepted.
16. **An interface size setting**: automatic by default, with a few whole steps a player can choose instead.
17. **The smallest window is 680 x 640**, not 680 x 640: a 1366 x 768 laptop has about 700 px left under its title bar and taskbar, and a 1920 x 1080 one at 150 % about 655. The size camera covers 680 x 640. Wherever this brief says 680 x 640, read 680 x 640.
18. **The pick page shows the director's one best design for most screens**, with two or three alternatives only where the choice changes how the game feels.
19. **As many subagents as the work needs** (this replaces the two-at-once limit for these two briefs). Suites, builds for the gate and benches still run one at a time.

## The owner's picks (2026-12-22, from the pick page)

20. **Heroes on the row between mat and panel**, but standing free on it as they do in the big window: no card, frame, picture of their place or sign. A figure and its health.
21. **A medium window keeps the bigger mat.**
22. **Planting takes two clicks**: click a plant, then press Plant. A slip costs nothing.
23. **Carrying an item on a laptop**: all eight faces appear above the Bank.
24. **The heroes step away** on the Atlas, the Guild Hall and the Encyclopedia.
25. **An Encyclopedia page in a small window shows the chart**, dragged about, not two lists.
26. **Arriving at a place is announced across the mat**, as in the big window, not in the panel.
27. **Big window**: the feet of the Bank and Atlas panels rise 18 px, so hero names stop covering their buttons.
28. **A Token's card may open in the panel** as long as its Token stays highlighted meanwhile.
29. The other lines of the page's Built this way list were left as they are and count as accepted.

## Every screen to cover

The mat (with the top bar, dock, nav orbs and hero bubbles), the Token card and drawers, the hero panel, the inventory and shop, the Atlas, the Guild Hall and its star map, the Encyclopedia, Settings, the title and landing screen with Load and New game, the away summary, Limes's lessons, fights, banners and notifications. The director adds any it finds.

## Read first

- `CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md` (section 5), `docs/reference/UI_STYLE.md`, `docs/active/ui_rework_list.md` (locked UI decisions: small mode changes layout, not those decisions), briefs 1080 and 1270 (device pixels).
- `src-tauri/tauri.conf.json`, `MatBoard.jsx`, `config/matGeometry.js`, `TokenSprite.jsx` (`boardArtSteps`), `utils/devicePixel.js`, `src/ui/components/` (hud, nav, dock, drawer, atlas, encyclopedia, title), `bench/crisp.mjs`.

**Stop and report rather than guess.** In particular, stop before changing a locked UI decision, before any change that alters the engine's work, and before the owner's pick.

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| S0 | T-1077 | **The size camera.** A script that opens each screen of the game at each size and scaling (ruling 6) in a test build and saves screenshots, plus simple checks: nothing cut off the window, no overlaps of text, clickable things big enough, art on whole sizes. Run on today's game: the list of what breaks where | engineer | — |
| S1 | T-1073 to T-1076 | **Experiment and the pick page.** On its own branch, the director tries small mode, the scale-up and the scaling fixes freely, screen by screen. Ends in one screenshot page: before and after at every size, layout choices as picks, and the small-mode switch point | engineer (more than one may run on different screens) | S0 |
| S2 | T-1073 to T-1076 | **Build the picks**, and lower the minimum window to about 680 x 640 | builder or engineer per screen | S1 picked |
| S3 | T-1077 | **The size camera joins the merge gate**: its checks run on every merge; the screenshots are kept for the next eye-check | builder | S2 |

- Work on different screens may run in parallel (at most two code subagents at once).

## Done when

- **The gate:** it passes with **same work**, and the size camera's checks are green at every size and scaling.
- **In the running game:** each screen at each size of ruling 6 looks like the owner's picks; dragging from the shop, inventory and drawers onto the mat works in small mode; a window resized live from full screen down to 680 x 640 and back switches modes cleanly and keeps the game running.
- **Bench:** `bench:draw --compare` at the baseline size and at 680 x 640.
- **Eye-check: yes:** one tab, at half-screen, a laptop size and the owner's own size.
