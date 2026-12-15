# Brief 1240: the landing screen, a live mat behind the menu

*Written 2026-12-10 by the planning agent from the owner's interview of that day ([concept_landing_screen.md](../concept_landing_screen.md)). Tickets T-955, T-956.*

**What the player gets.** The game opens on a living scene. A random mat fills the screen, with heroes working nodes and fighting enemies and now and then switching task. On a slim panel at the left are the logo and Continue, Load, New game, Settings, Credits and Quit.

## Rulings (owner)

1. **The live mat** (T-955).
   - **A random mat each launch**, made as every place is: the normal generator picks a biome and lays out the Tokens.
   - **Plus heroes and some buildings in reasonable places** (owner, 2026-12-10), so it **looks like a player's mat after a while of play**.
   - **A few heroes on autopilot** in the real engine, **now and then switching task**: working a node, or fighting an enemy on the mat. Any node or enemy can appear: no set piece.
2. **Look only.** No clicks, no drags, **no hover tips** on the scene.
3. **Nothing is saved.** The scene never writes to a slot, and the real game's state is untouched when the player continues or loads.
4. **Cheap.** A small mat, capped speed, paused when the window is hidden (T-117).
5. **The menu panel** (T-956).
   - The logo and a slim panel on the left hold: **Continue** (the last played save; hidden when there is none), **Load** (the three slots as today, with Delete), **New game** (today's new-game screen), **Settings**, **Credits** (only once T-124's screen exists), **Quit**.
   - Settings' **Main menu** (T-933) returns here.
6. **Look first.** A screenshot page of two or three panel looks over a still of the scene; the owner picks, then only that one is built.

## Pick (owner 2026-12-10)

**Panel look A**, the game's own framed panel, made larger.

## Read first

- **Project docs:** `CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`, `concept_landing_screen.md`, brief 1190 (Main menu, Save and Quit).
- **Title screen today:** `ui/modals/SlotSelectionModal.jsx`, `ui/components/title/` (`TitleScreen.jsx`, `NewGameScreen.jsx`, `titleArt.js`), `ui/ReactRoot.jsx`.
- **The engine:** `state/GameState.js` is a single shared instance, `systems/core/EngineBootstrap.js`, `systems/core/GameLoop.js`.
- **Patterns to reuse for a throwaway game:** `ui/dev/perf/stressScenarios.js` (`detachFromSaves`, a fresh state and a built board), `bench/lib/harness.mjs`, and `World.previewWorld`.

**Stop and report rather than guess.** In particular, stop if the scene cannot be torn down cleanly before a save loads.

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| L1 | T-955 | **The throwaway scene.** A random small mat from the normal generator (a biome, then Tokens), with a few buildings set where a player would put them, a few heroes with autopilot task switching (nodes and enemies), no saves, capped speed, paused when hidden. It is torn down fully before Continue, Load or New game, and a load afterwards matches a load without the scene. Measure its cost | engineer | — |
| L2 | T-956 | **The panel pick page**, two or three looks | builder-lite | — |
| L3 | T-956 | **The menu panel** in the picked look over L1's scene. Continue, Load, New game, Settings, Credits (if present), Quit. Main menu returns here | builder | L1, L2 picked, 1190 |

- L1 and L2 run in parallel.

## Done when

- **The gate:** it passes, with **same work** on the work check. The scene must not change the engine's work for a real game.
- **In the running game:**
  - each launch shows a different moving mat, where heroes work and fight and switch now and then;
  - the scene takes no clicks and shows no tips;
  - Continue opens the last save exactly as before;
  - Main menu in Settings returns to the scene;
  - the window hidden pauses it.
- **Bench:** `bench:draw --compare` with the title open.
- **Eye-check: yes:** the pick page, then one look.

## Owner to-do

The logo (`u_title_logo.png`), when ready (`owner_art_list.md`).
