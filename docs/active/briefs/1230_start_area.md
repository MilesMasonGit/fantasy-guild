# Brief 1230: a new start area on today's ground

*Written 2026-12-10 by the planning agent from the owner's interview of that day ([concept_start_area.md](../concept_start_area.md)). Tickets T-953, T-954. Works with brief 960 (the new opening).*

**What the player gets.** Every new game opens on the same fresh start place: a Meadow made by the normal generator, drawn with today's ground. Its Tokens are laid out by the owner by today's rules. The world around it still changes with each world seed.

## Rulings (owner 2026-12-10)

1. **Pick, then place.** The builder makes a pick page of **4 to 6 candidates**. The owner picks one and places the Tokens on it.
2. **A Meadow from the normal generator** (owner, amended 2026-12-10).
   - The start place is made the way every place is made: the Meadow biome, with its river and Stone, by the real generator.
   - **No Forest edge and no new forest-floor ground.** The first pick page sketched one, and the game has no such ground (only Grass, Stone and Water). Forest is a biome colour that already exists, and Forests stand on the mat as Tokens.
   - It meets the 10 % terrain floor.
   - It replaces T-812.
3. **Tokens replanned by the content agent** (T-954).
   - Forests, not lone trees (brief 1140); no Scrap Heap and no rusty tools; what the lessons point at.
   - The new list is staged with the opening pack T-785.
4. **The same start in every game.**
   - The picked ground is fixed: it does not change with the world seed.
   - **Store the made ground itself**, not only its seed and settings. A later change to the generator must not change every game's start place.
   - The generated world around it blends into its edge without a hard seam.

## Pick (owner 2026-12-10)

**Candidate F** (seed 265): a big lake along the east, a pond top left, Stone bottom left. Meadow 66.1 %, Water 23.1 %, Stone 10.8 %.

## Read first

- **Project docs:** `CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`.
- **Concepts and briefs:** `concept_start_area.md`, brief 960, brief 1140, `concept_biomes_and_terrain.md`, and the ground research in `docs/active/research/ground_gen/`.
- **New game and start place:** `systems/atlas/StarterCamp.js` (`starterCampTerrain`, `campFromLiveMat`, `layOnLiveBoard`), `systems/atlas/Atlas.js` (`createStarterRegion`), `systems/core/EngineBootstrap.js` (`createDefaultGameData`).
- **The world:** `systems/world/World.js`, `generate.js`.
- **The start file:** `config/registries/starterCampRegistry.js` and the CMS's Starter Camp page.
- **The lessons:** `systems/quests/lessonPlan.js`.

**Never hand-edit `data/`**: the start place reaches `data/starterCamp.json` only through the QA button and the owner's Sync. **Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| A0 | T-954 | **The start list** (content agent, not the director): Tokens, their rough share of the mat, and the Bank, staged with the opening pack T-785; the lesson steps that must change, listed for 960 O2 | content agent | — |
| A1 | T-953 | **The pick page**: 4 to 6 Meadow candidates from the normal generator at the real mat size (1920 × 1040), shown as screenshots with no Tokens, each with its terrain shares and the seed and settings that remake it. **Redo** (2026-12-10): the first page's Forest edge was a research sketch, so the candidates are remade without it | builder | — |
| A2 | T-953 | **The picked ground becomes the start place's ground.** The start place stores the made ground itself (and the seed and settings it came from), and `starterCampTerrain`'s grow-around-Tokens step retires. The ground is the same in every game. The world blends into its edge. 'Save this mat as the Starter Camp' keeps the ground and adds the Tokens. A QA button opens the picked ground empty for placing | engineer | A1 picked |
| A3 | — | **The owner places the Tokens** from A0's list, saves the mat and Syncs (owner to-do) | owner | A0, A2 |
| A4 | T-743, T-682 | **Brief 960 O2 runs on the new camp**: the lessons point at the new Tokens | builder | A3 Synced |

- A0 and A1 run in parallel.
- **Work check:** A2 changes every new game's start, so WORK CHANGED is expected on the scenarios that start from the Starter Camp. Say which ones moved.

## Done when

- The gate passes.
- In the running game:
  - a new game opens on the picked meadow with the owner's Tokens;
  - two new games with different world seeds have the same start place, and different worlds around it;
  - no seam shows at the start place's edge on the Atlas;
  - the lessons point at Tokens that exist.
- **Eye-check: yes:** the pick page first, then one look at the start.

## Owner to-do

1. Pick a candidate on the A1 page.
2. After A2: open the picked ground with the QA button, place the Tokens from the content agent's list, then press 'Save this mat as the Starter Camp'.
3. Sync on `main`.
