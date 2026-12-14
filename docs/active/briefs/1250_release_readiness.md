# Brief 1250: release readiness, the safety pieces first

*Written 2026-12-14 by the planning agent. Source: the release plan approved 2026-10-09 ([concept_release.md](../concept_release.md), D9) and the owner's interview of 2026-12-14 on standing projects for spare agent time ("brief the approved plan now"). Tickets T-1009 to T-1012.*

**What the player gets.** A game that is safe to hand to outside players: their saves keep working when the game updates, a crash leaves a report behind instead of vanishing, and the first hour has been played through on the new start.

## Where things stand (checked 2026-12-14, `ARCHITECTURE.md` section 4.2 and 4.3)

- **Saves are already real files on disk** in the desktop build, with a backup per slot, written whole through a temp file (`src-tauri/src/saves.rs`, `src/systems/core/SaveFiles.js`). That part of the release plan is done.
- **A save from any other version is refused** (`SaveMigration.js`: the version must equal `GAME_VERSION`). The plan says saves **carry over across updates from the first public version**; until then reworks may break saves on purpose. This brief builds the carrying-over machinery now and keeps the refusal switched on; the owner switches it off at the first public version.
- **Crash reports**: nothing exists.

## Rulings (owner)

1. **Saves carry over from the first public version** (2026-10-09). Before then, breaking saves stays allowed.
2. **Crashes report themselves automatically to a service, with the player's consent and a privacy notice** (2026-10-09).
3. **The first hour is checked after the new start area lands** (2026-12-14): once briefs 1230 and 1240 are built, a play-through checklist for the owner on the eye-check page.
4. **Store page text goes to the writer**, once the Atlas looks good (2026-10-09: the store page goes up when screenshots show the real game; brief 1220's eye-check is that moment).
5. **Steam itself waits** for the owner's Steam paperwork; it is not briefed here.
6. **Each piece checks itself or ends in one quick verdict** (owner, 2026-12-14): no pile for the owner to review.

## Read first

- `CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md` section 4 (saves).
- `src/systems/core/SaveMigration.js`, `SaveManager.js`, `SaveFiles.js`, `src/state/StateSchema.js`, `src-tauri/src/saves.rs`, `src-tauri/src/lib.rs`, `src/main.jsx`.

**Stop and report rather than guess.** In particular, stop if a step would change what a current save loads into, and before sending anything off the player's computer.

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| R1 | T-1009 | **The save carry-over rig.** Version steps: each step takes a save from one version to the next, run in order on load, so a future update adds one step instead of breaking saves. **A bank of saves** in the tests (a few real saves of the current version: a new game, an hour in, a big late guild; made by script or the QA panel, never by hand-editing `data/`) that must load, check and save again on every merge. **The refusal switch stays on**: an older save is still refused until the owner switches it off; the rig is tested with the switch off in the tests only. When a future change breaks a banked save, the test says so, and the change adds a step or (before the first public version) re-banks the save and says so in its report | engineer | — |
| R2 | T-1010 | **The crash log.** An error in the page or a panic in the desktop shell writes a crash file beside the saves (what happened, the version, the last few seconds of engine events, no personal data) and the game offers to save before it closes when it still can. On the next launch a short note says a crash was recorded and where. **Nothing is sent anywhere**: the sending part waits for the owner's pick of service (Questions below) | builder | — |
| R3 | T-1011 | **The first hour, played through.** After 1230 and 1240 are built: the director plays a new game from the landing screen through Limes's lessons to the first ring of places, notes where it stalls or confuses, and writes a play-through checklist for the owner on the eye-check page (one tab, numbered steps, verdicts). Findings become tickets | director | 1230, 1240 |
| R4 | T-1012 | **Store page drafts.** The short and long description, the feature list and screenshot captions, in the tone guide's voice, for the owner's OK on the Guild Wording Review page | writer | 1220's eye-check |

- R1 and R2 touch different files and may run in parallel.

## Done when

- **The gate:** it passes, with **same work** on the work check.
- **R1:** the save bank loads, checks and re-saves green; a save of another version is still refused in the running game; a test shows a two-step chain carrying a made-up older save to the current one.
- **R2:** in a desktop test build, a forced error (QA panel or a dev-only command) leaves a crash file and the note on the next launch; the game's normal running is unchanged.
- **R3 and R4:** the owner's verdicts on their pages.
- **Eye-check:** no for R1 and R2 (nothing a player sees in normal play, apart from R2's note); R3 is the owner's play-through.

## Questions for the owner (park in STATUS when reached)

- **Which crash report service**, when the sending part is wanted: a hosted service (for example Sentry, free tier) or crash files the player can attach to a report themselves. Either needs the consent setting and the privacy notice; a hosted service needs an account the owner creates.
