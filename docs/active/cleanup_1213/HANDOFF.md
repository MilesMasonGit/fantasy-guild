# Clean-up and optimisation pass: handoff (14 Dec 2026)

For the director who merges this, and the planning agent who triages its
findings. The owner's kickoff: the same game in less and clearer code that
runs at least as fast; nothing a player can see or feel changes.

## Where it stands

- **Branch `cleanup/1213`** in worktree `.claude/worktrees/cl2`, cut from
  the tag `eye1210-25`. Last fully gated state: tag **`cleanup1213-14`**
  (342d0c5bd); the only commit after it is a notes-only commit. Local only,
  nothing pushed, never merged anywhere.
- **Not to be merged until the owner's eye-check of `eye/features-1128`
  lands.** That branch has not moved since the cut (c05aad37d) and is
  contained in this one. If it moves, merge it into `cleanup/1213` first
  and run the gate again.
- Against `eye1210-25`, survey notes aside: 1,140 files changed, about
  8,900 lines added and 13,900 removed. In `src/` without tests: 445 files,
  +3,600 / -7,000.

## The gate at `cleanup1213-14` (quiet PC, owner away)

- Tests with the five long sweeps in full (`FG_FULL_SWEEPS=1`): 987 files,
  12,624 passed, 3 skipped, 0 failed.
- Cycles 0; dependency rules clean; lint 0 errors, 4 warnings (the same
  four as before the pass); CMS build and game build pass.
- Ground pixel check against the starting point: 5,591 compared, 0 differ.
- Engine bench `--compare`: same work on every scenario, and no timing
  regression: every line at or below the baseline (S2 p50 0.85x, S3 p50
  0.87x, S7 p50 0.73x, SR p50 0.05x).
- Looked at in a built game (`npm run build`, then `vite preview`): new
  game, mat, dragging a Token, Encyclopedia chart (pan, expand, back to
  start), Guild Hall sky (pan, pick a star, drawer), Atlas open and close,
  the ground the same after each return, no console errors.
  ⚠️ `preview_start {name: "dev"}` from a worktree serves the MAIN
  checkout; look at a worktree only through its own build.

## What the pass did

1. Safe removals, slices 1 to 12 (13 Dec): unused screen, engine and CMS
   code, 81 unused text keys, overridden style rules, the retired ground
   tuner, three QA panel extras, unreachable save-upgrade steps, shared
   helpers in place of copies, shared test mocks, smaller everyday test
   sweeps. See `CHANGELOG.md`, "Code clean-up pass".
2. Comment passes over the engine, the screens, the CMS and tools, and
   (14 Dec) the mat files and bench tools: comments only, code tokens
   identical; about 55 comments that described machinery that does not
   exist were corrected or removed.
3. Structure (14 Dec), all proven as moves: drop geometry out of the drag
   file; chart layout out of the Encyclopedia chart file; Guild Hall and
   alert bubble hooks; the ledger's `buildWorld` (454 lines) as one
   function per rule family, every ledger result identical; the mat
   board's three engine reads in `matBoardReads.js`; three Token effect
   groups as hooks with the same hook order.
4. Speed-ups (14 Dec), each measured alone: five engine ones and one
   drawing one joined; four left out for no measurable gain. Numbers in
   `TICKET_CANDIDATES.md`, "Added 14 Dec".
5. Bench repairs: the Atlas draw scene opens its map; new `title` and
   `hoversweep` scenes; ground builds counted per window; engine scenario
   SR, its baseline recorded once on a quiet machine.

## Left undone, on purpose

- **Ledger calibration stamp not retaken.** It is stale (it was before the
  pass), and a fresh run reads the Field's worm rate outside tolerance on
  the starting point too. For the balancer; see `TICKET_CANDIDATES.md`.
- Two small structure items skipped (Bank tab, ReactRoot), and two hooks
  that could not be lifted without changing a dependency list (the mat
  hover, the Hall dip).
- No tests comment pass; "slider" wording in some test titles; the test
  start-up experiments from the survey (`L_tests.md`).
- The temporary Atlas QA scene and everything the open eye-check tabs use
  were left alone.

## Branches and worktrees

- Joined side branches, safe to delete once `cleanup/1213` is merged:
  `cleanup/1213-ui`, `-engine`, `-s3` to `-s12`, `-docs`, `-css`, `-c1` to
  `-c4`, `-f-ui`, `-f-eng`, `-f5`, `-bench`, `-jkeep`, `-k1r`.
- Kept unjoined on purpose: `cleanup/1213-j1` (holds the one engine
  speed-up left out) and `cleanup/1213-k` (the three drawing ones).
- Worktrees `cl3` (on `cleanup/1213-f5`) and `cl4` (on `cleanup/1213-c4`)
  are clean and no longer needed. Remove their `node_modules` junctions
  with `cmd //c rmdir` before removing the worktree; never `rm -rf`.

## For the planning agent

`TICKET_CANDIDATES.md` in this folder lists everything found that would
change behaviour, look or text and was therefore not touched. The survey
notes (`A_` to `L_`) are the evidence behind the slices.
