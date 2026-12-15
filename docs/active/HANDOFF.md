# HANDOFF: what a fresh director resumes from

*Replaced whole each time. Written Tue 15 Dec 2026, about 01:00 PC time, by the director of the 14 Dec batch, at the owner's word: finish everything and leave a clean state for next week. Read `CLAUDE.md`, this file and the top summaries of `STATUS.md` ("Director, batch 17").*

## Where things stand

- **`main` holds everything.** The owner said on 15 Dec: merge to `main` tonight, without the look. `main` at the merge is `5ba8a71e7` (tag `batch1214-06`), pushed; the planning agent has added ticket commits on top. It contains the whole eye-check branch (briefs 1210 to 1240, everything since 10 Dec), the code clean-up pass (`cleanup/1213`) and the 14 Dec batch.
- **Gate on the merged tree:** 1,010 test files, 12,820 passed, 2 skipped; cycles 0; depcruise clean; lint 0 errors (4 old warnings); CMS lint 0 errors; game and CMS builds pass; `cargo check` with and without the `ship` feature (at batch1214-04; `src-tauri` unchanged since); engine work check: every recorded scene the same work as the baseline. Two CMS number-pack tests that were red on `main` after the balancer's solver change were updated to the new numbers; the balancer confirmed them.
- **Nothing is building. No agents are running.** One timer script may still be running or finished: see "Bench" below.
- **Test build of `main`:** `_builds/2026-12-15-main/Tabletop Guild.exe` (from batch1214-06). The director did not open this build. The crash log was driven by script in the build of batch1214-02 (`_builds/2026-12-14-cleanup-batch-2`) and passed; the crash code is unchanged since.

## Eye-checks: five tabs open, verdicts become fixes

Artifact https://claude.ai/artifact/7BxeTfaxXYvH9fiX2jZZDJ (slug `321e9009-0e63-4aad-8f4a-246070797e89`). All point at the build above. Versions: `batches/quiet-1210` v11, `atlas-1210` v10, `picks-1210` v8, `feedback-1211` v8, `cleanup-1214` v5 (checks 01 to 05: shrine ring, bubble clears the hero, plays as before, the crash note, coming back from minimised). No verdicts have come in on any of them. Because the code is already on `main`, a "Change it" is a fix on a new branch, not a hold. After the look: set the tabs to done, copy checks and verdicts to `docs/archive/eyecheck/`, delete the temporary Atlas QA scene (`atlasGroundScene.js`, its QA button and tests).

**Not proven in the real desktop window:** the minimised work (walkers, stubs, banners, bars placed in the first restored frame; `flushSync` in `commitHold.js`) was measured in headless Chrome with the minimise emulated, never in WebView2. Check 05 covers it. Also unproven: a real ship build (T-1040: `tauri.ship.conf.json` `features: ["ship"]` must reach cargo; read the cargo line in that build's log).

## What the 14 Dec batch built (all on `main`)

- Clean-up tickets T-995 to T-1007; the content review page (Guild Art Board, T-945; slug `75649a55-6d26-49cd-b072-ead3d559a297`, builder `.claude/skills/content/build_board.py`).
- Brief 1250 R1: saves carry over between updates (`SaveSteps.js`; the owner's switch `REFUSE_OTHER_VERSIONS` stays true until the first public version; the save bank under `src/tests/fixtures/saveBank/0.8.2/`, remade by `node scripts/bankSaves.mjs`). R2: the crash log (`CrashLog.js`, `src-tauri/src/crashes.rs`; nothing is sent anywhere; placeholder words under `crashLog` in `en.json` for the writer, T-1026).
- Drawing and idle cost, all look-preserving: the Atlas glow and the name sweep on the frame clock; work bars on a two-timer helper (sprites stay on one timer: **owner ruled 15 Dec, leave it**); nothing is drawn for walkers, stubs, banners or speech while minimised, and the restore is one synchronous commit.
- Code health: T-1018, T-1022, T-1023, T-1024, T-1025, T-1030, T-1033, T-1034, T-1036, T-1037, T-1038, T-1039, T-1041, T-1042, T-1043. T-1019 closed with no change.

## Next work for the director

1. **T-1044** (owner ruled): a level-up while minimised is held and played on restore, each hero once at their newest level, staggered. Look change: eye-check.
2. **T-1020** (owner ruled): the camp's own ground shows under the load cover. Look change.
3. **T-1021** (owner ruled): a screenshot pick page, today's grey beside the cheaper one; the owner picks, then only that one is built.
4. **T-1016, T-1017** (the balancer's read-out work on `feat/readout-fed-pace` / `feat/readout-setups`, worktree `ro2`), **T-1008** (calibration's worm row). The balancer owes nothing more on them.
5. T-1045, T-1046, T-1047, T-1031 (small code health; never ahead of a brief).
6. **Brief 1250 R5** (T-1028, sending crash reports and play statistics by consent): the owner has both accounts. Sentry's agent handoff was skipped by agreement: the owner copies the DSN from the Sentry project's settings when R5 starts. The Aptabase app key is with the owner (it ships inside the game; do not write it into docs). R5 still needs the writer's words (R6, T-1029). R3 waits for the start area and the landing eye-check; R4 is the writer's.
7. The start area still waits on the content agent's Token list (T-954), then the owner places Tokens and Syncs, then T-979.

## Branches and worktrees

104 merged worktrees were removed on 15 Dec (junctions unlinked first; the real `node_modules` checked intact). What is left:

| Worktree | Branch | State |
|---|---|---|
| `q6` | `batch/1214` | equals `main` at batch1214-06; holds the bench logs (`_night*.log`, `_gate*.log`, untracked). Remove after reading them. |
| `b16` | detached at batch1214-06 | the build worktree; keep for test builds |
| `ro2` | `feat/readout-setups` | held work for T-1016; not in `main` |
| `no1` | `feat/no-free-tools` | held (960 O1): waits for the opening pack's Sync; one red test on purpose |
| `b1`, `cc1`, `cf`, `eye`, `gd1` | old branches not in `main` | untouched; look before removing |
| `b9c`, `d2`, `mz`, `ss`, `sv5`, `pre6` | old | hold uncommitted tracked changes; untouched; look before removing |
| `k2` | none | git no longer lists it; a leftover folder the remove could not delete (locked). Delete with PowerShell `Remove-Item -LiteralPath` after a reparse-point scan is empty. |
| `pp`, `pw`, `pba`, `pcm`, `pco`, `psk`, `au`, `rw`, `planning-biomes-a6f4d8` | the other agents' own | leave |

Branches not in `main` and without a worktree: `cleanup/1213-j1`, `cleanup/1213-k` (unjoined clean-up experiments), `docs/node-lifecycle-note`, `eyecheck/fights-rivers`, `feat/readout-fed-pace`, `feat/top-bar-looks`, `research/rivers`, `scratch/r2-rename-check`.

The owner's main folder is on `main` with one uncommitted file of theirs, `.claude/launch.json`. `src-tauri/Cargo.toml` showed as modified but was byte-identical to the committed file (a line-ending flag); it was reset to let the merge through.

## Bench

- Baselines: engine `bench/baseline.json` and draw `bench/draw-baseline.json` (5 Dec, e831c8607). `bench:draw --compare` read no regression twice on 14 Dec (batch1214-01 and -02).
- **A timer script was left waiting in `q6` for the 01:00 Vancouver window (02:05 PC time) of 15 Dec.** In order it runs: RH's first recording (`npm run bench -- --compare --only=RH --accept-work-change=T-1024`: a new scene's first fingerprint, no existing baseline retaken), `--compare`, the draw A/B control with and without warm-up (`--only=hoversweep --cpu=4 --ab-control --repeats=3`, then with `--no-ab-warmup`), and `bench:draw --compare`. Results: `q6/_night.log` (exit codes), `_night_rh.log`, `_night_compare.log`, `_night_ab1.log`, `_night_ab2.log`, `_night_draw.log`. **If it ran: check RH's fingerprint is `tokensHash 9c88ef20, randomDraws 2302`, commit `bench/baseline.json` on its own onto `main` with the date, and write the A/B finding into `bench/README.md`. If the session ended first, the script died with it: run the same commands in a window.**
- Windows: weekdays 13:00 to 17:00 and 01:00 to 07:00 Vancouver; the PC clock is Mountain, one hour ahead.

## Owner to-dos and open calls

- Look at the five tabs when convenient.
- Parked in STATUS: QD-2 (the tagged 28 Aug CMS workspace backup: keep or delete), QD-3 (the Guild Art Board's title and its `handled` field), QM-1 to QM-20 (older).
- T-973: keep or drop the unused title painting.

## Lessons this session

- **A usage limit kills every running subagent at once; their work so far is saved.** Resume each with a message to the same agent instead of starting a new one; say what it had committed and what was uncommitted.
- **Resume the agent that found a problem for its fix.** The same engineer diagnosed and then fixed the name sweep, the late timers and the minimised drawing in one context, and corrected its own earlier report on the way.
- **A probe's own pointer can be the finding.** The Atlas's "165 frames a second" was the measuring script resting on a nav orb.
- **Agents report what they did not check when the brief asks for numbers and a "stop if the bar is not met" rule.** Two stopped rather than ship a near-miss; both near-misses became better fixes.
- **A WebView2 desktop build can be driven by script**: launch the exe with `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=NNNN` and speak the devtools protocol over `ws`. Back up the saves folder first (the build uses the owner's real saves), use an empty slot, delete the test files after, and stop only the processes you started.
- **`main` can go red from another agent's commit** (the balancer's solver change broke two pinned tests). Run the failing tests on `main` itself before blaming the branch.
- **A file git shows as modified may be byte-identical** (line-ending flag). Compare checksums with `\r` stripped before touching an owner's uncommitted file.
- Carried over: timing verdicts under load lie and the work check decides; verify every report; `preview_start dev` from a worktree serves the main checkout; never `rm -rf` through a junction.
