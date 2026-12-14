# Testing and verification

## The merge gate

Nothing merges to `main` until all of these hold:

1. **Tests**: `npm test` shows no new failures. Content-drift failures are
   marked expected (`it.fails`); today no plain red test remains,
   so anything red is new. It runs in a worktree too, once
   `node_modules` **and** `cms/node_modules` are linked (Worktrees, below). The suite takes ~2–3 minutes; read its result with
   `npx vitest run --reporter=dot 2>&1 | tail -30` rather than the full output.
   The everyday run checks a smaller sample of five long sweeps (the Hall guard
   in HallNodesCamps, the impossible ranges in ShareGround, the strict worlds in
   WorldGeneration, cap 256 in AtlasLayout, the fits in GroundOnMat).
   `FG_FULL_SWEEPS=1 npx vitest run src/tests/HallNodesCamps.test.js src/tests/ShareGround.test.js src/tests/WorldGeneration.test.js src/tests/AtlasLayout.test.js src/tests/GroundOnMat.test.js`
   runs them whole (PowerShell: `$env:FG_FULL_SWEEPS='1'` first); the director
   runs that once before a merge to `main`.
2. **Bench**: `npm run bench -- --compare` exits **0**. **The director runs
   it, never a subagent, and only in the owner's downtime**: weekdays
   13:00–17:00 and 01:00–07:00 Vancouver time, one bench at a time (a second
   bench, a test suite or a build moves every number). The window's routine
   also includes the second-seed run, `FG_TEST_SEED=b npx vitest run`: a test
   that fails only under it is relying on luck. Subagents stop at
   items 1, 3 and 4 and report "ready for bench"; the branch waits in the
   bench queue in `docs/active/STATUS.md` until a window.
   - Exit 1 = `REGRESSED` (slower). Timing is noisy under machine load; re-run
     before believing it. The work check and an interleaved A/B at 1× are
     what count (T-111).
   - Exit 2 = `WORK CHANGED`: the change altered what the game does. Stop and
     find out why, unless the ticket says a gameplay change is expected.
   - See [`bench/README.md`](../../bench/README.md).
3. **Cycles and layering**: `npm run cycles` reports 0 groups and
   `npm run depcruise` reports 0 violations.
4. **Lint and build**: `npm run lint` reads 0 errors (warnings stay out of the
   gate) and `npm run build` succeeds.
5. **In the game**: anything a player could see is exercised in the running
   game (below). If something truly can't be automated, hand the owner an
   explicit manual check; never quietly skip it or claim it passed.
6. **Look**: a significant change to how the game looks or plays (a new
   screen or panel, a changed interaction, a look rule) waits for the owner's
   eye-check before merging; wording, placeholder text and look-preserving
   work merge on the gate with a line in STATUS. The director writes the batch's
   checks on the Guild Eye-checks artifact (https://claude.ai/artifact/7BxeTfaxXYvH9fiX2jZZDJ:
   the build to open, the set-up, numbered checks saying where to click and
   what you should see, every one reachable by clicking: a QA-panel button, a
   QA fixture save or authored content, never a console snippet; the owner's
   CMS steps last). The owner clicks a verdict and adds a note on each. Fixes
   from the look go on the branch before it merges; the checks and verdicts
   are then copied to `docs/archive/eyecheck/` and the tab is marked looked at.
   Before the owner is told, the director detaches the agent's worktree,
   switches the owner's folder to the branch, starts the dev server from it and sees the slot screen load (a branch can trigger
   a one-time redraw or rebuild on first start).

**Tests are seeded.** `src/tests/setup/seededRandom.js` replaces `Math.random` with the
bench's mulberry32 and rewinds it before each test from a hash of the test's file and full
name, so a test draws the same numbers on every run (and `EnemyMotion`/`HeroMotion`, which
copy `Math.random` when they load, share it); a test that needs particular rolls still seeds
or stubs by hand. A luck-dependent test now fails every time or never; to hunt for one, run
the suite under other seeds (`FG_TEST_SEED=a npx vitest run`, then b, c…): a test that fails
under some seed is relying on luck.

Also: never weaken or delete a test to make something pass. Rewriting a test
for a deliberate design change is fine; say which and why. Delete tests only
together with the code they test.

## Running the game for verification

`preview_start` with name `dev` (game) or `cms` (CMS). The dev server gets its
own origin, so its saves are separate from the owner's real ones. **Use the
port `preview_start` returns**, never a guessed one: another chat may hold
5173. The browser pane is often hidden: read with `read_page` /
`javascript_tool` first; a screenshot is the last resort (retry once, then
switch method). Most past browser failures came from fighting a hidden pane.

⚠️ **From a worktree, `preview_start` with `dev` serves the main checkout**, not
the worktree's code. To look at a worktree's game, build it inside the
worktree (`npm run build`), then run
`npx vite preview --port <free port> --strictPort` there and open that port.
Stop that server when done.

**Builds and the QA panel.** The dev server and a plain `npm run build` (and so
`npm run tauri:build`, the owner's desktop test builds) carry the QA panel
(`QA_TOOLS` in `src/config/buildFlags.js`): give items, the heroes buttons, place
a Token or enemy, and the owner's Starter Camp tools. `npm run build:ship` and
`npm run tauri:build:ship` leave it out: **a release is always made with
`tauri:build:ship`**. `npm run build:perf` keeps its own rule (the panel behind
Debug Mode). An eye-check that needs a scene the panel cannot make uses a QA
fixture save or authored content, never a console snippet.
Settings shows the version and the build's name: a test build is made with
`FG_BUILD_NAME=<the _builds/ folder name> npm run build` (PowerShell: set
`$env:FG_BUILD_NAME` first); any other build reads "dev build", a ship build
shows the version alone.

**Reading state.** Prefer `read_page`, `read_console_messages` and
`javascript_tool` probes on `window.Game` and `window.GameState` (every entry
and what it is for: [`WINDOW_GAME.md`](WINDOW_GAME.md)). Dynamic
`import('/src/…')` works if the path matches the one the app loaded; after a
code edit Vite may serve a `?t=` copy (a second module instance whose state is
empty). If reads look impossible, restart the dev server.

**Driving time.** The loop barely ticks in the preview pane. Run it
synchronously: `for (let i=0;i<400;i++) window.Game.GameLoop.runHandlers(100)`.

**Quirks that look like bugs but aren't:**
- **Screenshots usually time out** (the particle overlay never goes idle). Use
  text tools and say what you verified.
- **A hidden Browser pane stops `requestAnimationFrame`** and reports a 0×0
  viewport. Drawers won't open; layout measurements are junk; the work bars
  never fill (they draw only on animation frames). Set a size with
  `resize_window` before measuring, or test the function the control calls.
- **Keys**: send `"Enter"`, not `"Return"` (arrives empty). `ctrl+a` arrives
  empty too; `triple_click` a box to replace its value.
- **Click by `ref`** from `find`/`read_page`, not by coordinates (stale frame).
  Re-`find` after anything re-renders the element.
- **`read_console_messages` includes old loads' errors.** For a trustworthy
  check, open a fresh tab, navigate it, then read.
- **`innerText` applies CSS uppercase**; use `textContent` for text checks.
- **Editing a module reloads the page** back to slot select; redo setup after
  every edit, in one script.
- **Subagents share the pane's tabs**; a director should `tabs_create` its own.
- **ResizeObserver never fires** in the pane; responsive code needs a
  `window.resize` path too.
- **Measure containers, not single elements**; single boxes can be stale.

**Drags can be automated** with a synthetic pointer sequence from
`javascript_tool`: `pointerdown` on the handle → one `pointermove` past 8 px →
several stepped moves → `pointerup` at the target, ~30 ms apart, ~250 ms after
the drop. When a move opens a pop-out, wait ≥100 ms after that
move before releasing, so the measurement is not timing-sensitive. Events: `new PointerEvent(type, {bubbles:true, cancelable:true,
composed:true, pointerId:1, pointerType:'mouse', isPrimary:true,
buttons: type==='pointerup'?0:1, clientX:x, clientY:y})`, moves and up
dispatched on `document`.

**Catching notifications**: subscribe to `notification_added` on
`window.Game.EventBus` before triggering the action.

## Save slots

In the browser and dev builds saves live in `localStorage` under
`tabletop_guild_slot_N`; the built desktop game keeps them as files instead
(`SaveFiles.js`; never test on the owner's own folder, build with another
`identifier` so the test app has its own). Planting a
hand-built save is a legitimate way to test loading. **Slot discipline:**
capture every localStorage key before probing, stop the game loop before
restoring, verify character for character. An autosave has clobbered a slot
mid-probe three times. Prefer an empty slot. The owner's test save is slot 3.

**The save bank.** `src/tests/fixtures/saveBank/<version>/` holds real saves of each version as the
game wrote them (a new game, an hour in, a big late guild), made through the engine by
`src/tests/fixtures/saveBank.js` on a fixed clock with counted hero ids, so the same code and content
make the same files. `SaveBank.test.js` opens every one on every run (an older version's through the
version steps, ARCHITECTURE §4.3), checks it keeps what it held, plays a minute and saves again; a
failure says what to do. `node scripts/bankSaves.mjs` banks this version's saves, then checks the
bank: run it after moving `GAME_VERSION`. Before the first public version a deliberate save break may
delete the old version's folder and re-bank instead of adding a step, and its report says so; a
released version's saves are never re-banked.

## The CMS

Never verify on the real CMS workspace (`cms/workspace/workspace.json`, the
owner's content between Syncs): a test effect left there is written into
`data/` by the next Sync to Game. A running CMS for a check starts with
`CMS_SANDBOX_DIR=<dir>` (and its own `PORT` and `CMS_CACHE_DIR`), which moves
its data, plan, workspace and backups into `<dir>` (copy `data/` into
`<dir>/data` first; a Sync there never commits); the command line takes
`--sandbox=<dir>` the same way. In a test, mount the component on a throwaway
`?flag` route, either handing it its own `content`, or calling
`useEntityStore.persist.setOptions({ storage: <no-op> })` before seeding and
checking `localStorage['fantasy-guild-cms-v2']` is unchanged afterwards (the
store reaches the disk only once the page calls `connectDiskWorkspace`, which no
test does against the real server).

**A click can beat React's effects.** When something drawn by a late update (a fetch's answer) is found by `findBy`/`waitFor`, its effects have usually run, but if the machine stalls for a millisecond the test's next line comes first. The component is not yet listening to its stores, so a click that changes a store redraws nothing, and a second click in the same step runs the old drawing's handler. A handler should read a store at click time (`getState()`), not the value from its render; a test can force the moment with a `MutationObserver` (`CMSChangePackReview`, "clicks that come before").

## Code tools and their blind spots

`npm run lint`, `npm run cycles`, `node tools/reachability.mjs`.
**Reachability lies**: it walks from `main.jsx` only (test-only files look
dead), and doesn't know the CMS imports 92 game modules (`cms/src` reaches into `src/`). Before deleting something as dead, grep
for it three ways (import, string id, CMS).

**Git hooks**: `npm run hooks:install` writes the pre-commit hook that refuses a
commit mixing `data/` with code (the check is `scripts/check-content-code-split.mjs`).
`.git/hooks` is not tracked, so run it once after a fresh clone or when the hook
goes missing, in the main checkout: worktrees share its hooks, and the script
stops in a worktree (no `.git/hooks` folder there).

## Worktrees (parallel code phases, spikes and measurements)

`git worktree add --detach …` (or `-b <branch>`); link `node_modules` and
`cms/node_modules` as junctions (`cmd //c "mklink /J <wt>/node_modules node_modules"`,
written with backslashes in the real command, and the same for `cms`), and remove the junctions with `cmd //c rmdir` **before**
removing the worktree (otherwise deleting the worktree deletes the real
packages). With both links the full suite passes in a worktree (checked
2026-10-08). A second dev server needs its own port and Vite `cacheDir`.
Phases that touch the same files stay sequential.
- Keep the worktree **path short** (e.g. `.claude/worktrees/a1`): Windows
  path limits break checkouts of the deeply nested audio files.
- In a worktree, run **simple single git commands** (`git -C <path> …`): no
  loops, heredocs or chained `cd && git`; the safety check refuses git
  commands it can't read.
- **Never `git stash` in a worktree**: the stash list is shared by every worktree, so one agent's pop can apply another's changes. Set work aside with a WIP commit or a patch file.
- Read the worktree's copy of a file before editing it (Edit refuses a file
  you haven't read at that path).

- `performance.getEntriesByType('resource')` holds 250 entries and the dev server fills it at boot; to check whether a picture loads, use the browser tools' network list or fetch the URL.

## Shell and tools on this machine (Windows)

Facts past sessions had to re-learn:
- **Bash paths**: use `/c/Users/...` or `C:/Users/...`, never `C:\Users\...`
  (backslashes get eaten). No `/tmp`: Windows programs (Python, Node) can't
  see it; use the session scratchpad. Run Python with `-X utf8`.
- **Scratch scripts**: write them with the Write tool and run them, instead of
  long heredocs piped into an interpreter.
- **Git line endings**: "LF will be replaced by CRLF" warnings are harmless,
  not errors.
- **Chrome**: `chrome.exe --version` opens a real Chrome window on the owner's
  profile. Read the version from the file's properties instead.
- **The Grep tool** takes the regex in `pattern` and flags (`-n`, `-A`, case)
  as its own parameters; ripgrep has no lookaround, and `{` is special.
- **Edit** needs a fresh Read of that file; re-read after another session or a
  CMS Sync may have changed it.
- **Auto-mode "no verdict"** errors are transient: retry once as-is; don't
  redesign the step. A real denial means stop and tell the owner.
- **Debug output**: game code logs at debug level; filter test and bench
  output to the summary lines.
