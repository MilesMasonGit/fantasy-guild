# HANDOFF: what a fresh director resumes from

*Replaced whole each time. Written Sun 13 Dec 2026 by the director of batch 17, at the owner's word: tie up, and hand over to a code clean-up and optimisation pass. Read `CLAUDE.md`, this file and the top summaries of `STATUS.md` ("Director, batch 17"). The kickoff prompt for the clean-up pass is [`kickoff_cleanup_pass.md`](kickoff_cleanup_pass.md).*

## Where things stand

- **`main` is far behind what the owner is looking at.** Code on `main` is the eye-check branch as of tag `eye1210-01`; everything since (127 commits, 248 code files) sits on **`eye/features-1128`** (worktree `b16`, tag **`eye1210-25`**, c05aad37d) and waits for the owner's look.
- **Nothing is building. No agents, servers or background commands are running.**
- **The owner's next step for this branch:** look at the four open tabs on the Guild Eye-checks page in `_builds/2026-12-12-grey-rings/Tabletop Guild.exe`. No verdicts have come in on any of the four.
- **The owner's new direction (13 Dec):** a code clean-up and optimisation pass, started as soon as possible, in a fresh session. It works on a branch cut from `eye1210-25`, never from `main` (see the kickoff file for why).

## The eye-check branch: `eye/features-1128` in `b16`, tag eye1210-25

Gate on the joined code (identical tree to the gated `fix/grey-behind-locked-ring`): 981 files / 12,563 tests green, cycles 0, depcruise clean, lint 0 errors, cms and game builds ok. Engine work check on eye1210-24: **same work, no timing regression**, with a control run of `main` reading the same. `bench:draw --compare` on eye1210-24 in the 13:00 window of 11 Dec: **no drawing regression**. eye1210-25 adds UI and test changes only and was not benched again.

It holds, on top of `main`: the quieter mat, the away summary and Save/Main menu/Quit, hero banners, the Redberry sway; the Atlas ground, hex sprites and hover box; the live title mat and the menu panel; cost and skill lines everywhere; larger Shop cards; start ground F behind a QA button; the three hex states with the glow on the current place; the away page's X; item bars without tooltips; sliding cut names; the wider title panel; the backup kept after the X; grey behind an unbought ring star; the four small fixes.

**Open eye-check tabs** (artifact https://claude.ai/artifact/7BxeTfaxXYvH9fiX2jZZDJ, slug `321e9009-0e63-4aad-8f4a-246070797e89`), all pointing at the build above: `quiet-1210` (v6), `atlas-1210` (v5), `picks-1210` (v3), `feedback-1211` (v3, 12 checks). Older tabs still open with no verdicts: `features-1129`, `mechanics-week`, `limes-lessons`.

**After the look:** read `verdicts/`, fix on the branch, run the gate and the work check on the result, merge to `main`, push, set the tabs to done, copy checks and verdicts to `docs/archive/eyecheck/`, delete the temporary Atlas QA scene (`atlasGroundScene.js`, its TestDashboard section, `AtlasGroundScene.test.js`), then clean the worktrees below.

**Not proven on this branch:**
- The director never launched a desktop build this session. The title mat in the desktop app was proven by the engineer in a separate copy; the away page's X and its backup restore were tested in a browser and against a stand-in for the desktop save files.
- Settings from the title (T-978) and the grey rule (T-994) are proven by tests only.
- Draw cost with the Atlas open and with the title open: the draw bench's `atlas` scene times out waiting for the Atlas on this branch (a bench fault), and there is no title scene.

## Branches and worktrees

Verify each with `git -C .claude/worktrees/<name> status --short` and `git log --oneline main..<branch>`.

| Worktree | Branch | State |
|---|---|---|
| `b16` | `eye/features-1128` | eye1210-25, clean. Keep. |
| `sf2` | `fix/grey-behind-locked-ring` | joined at -25, clean; can go after the merge to `main` |
| `sf1` | `fix/slow-tests-and-title-settings` | joined at -25, clean; can go |
| `mp1` | `gate/reach-scroll-load` | joined at -24, clean; can go |
| `wd2` | `feat/load-panel-and-backup` | joined at -24, clean; can go |
| `ls1` | `feat/landing-menu-panel` | joined, clean; can go |
| `sg1` | `fix/title-mat-desktop` | joined; holds an untracked `_testbuild/` folder: look before removing, never stage it |
| `ag1` | detached at an old `main` | used for a control bench; can go |
| `no1` | `feat/no-free-tools` | **held** (960 O1, two commits): waits for the opening pack's Sync and O2; one red test on purpose |
| `ro2` | `feat/readout-setups` on `feat/readout-fed-pace` | **held** for the balancer's rulings (RO-9, RO-10, RO-15 in STATUS) |
| `pp`, `pw` and the other agents' own | `planning`, `writing`, ... | not the director's; leave |

There are 114 worktrees on disk; most are old and merged. Clean-up follows the junction procedure in the director skill. Never `rm -rf` through a junction.

## Owner to-dos and open calls

- Look at the four tabs (above).
- The start camp: after the content agent's list (T-954), QA "Open the start ground", place the Tokens, "Save camp to CMS", CMS "Use this layout", Sync on `main`. Then T-979 (retire the old grown start).
- **Ruled 14 Dec (T-993):** two facts come back on the Token card as plain lines, not hovers: a tool requirement says whether the hero must hold the tool or it only needs to be nearby, and a fish row shows the best hero's Fishing level. The coin sentence stays gone. Not built: the words come from the writer first, then it is a small director job on the eye-check branch (it touches the Token card, which the clean-up pass may also touch, so tell that session).
- T-973: keep or drop the unused title painting.
- **Ruled 13 Dec:** a Shop price over three lines keeps two lines and +N as today (T-976 a closes with no change).
- Parked questions QM-1 to QM-20 in STATUS.

## Director tickets still open

T-992 (one-step backup write, needs a Rust change), T-979 (after the owner's Sync), 960 O2 (after the opening pack), the draw bench's `atlas` scene and a title scene (ticket candidates in STATUS).

## Bench

Engine and draw baselines hold (5 Dec draw baseline e831c8607; every work check this session read same work). Windows: weekdays 13:00 to 17:00 and 01:00 to 07:00 Vancouver; the PC clock is Mountain, one hour ahead.

## Lessons this session

- **Timing verdicts under load lie; a control run of `main` settles it.** Four gates read a x1.2 "regression" on a busy PC; in the quiet window both the branch and `main` read none.
- **Combine finished branches on a `gate/...` branch and gate once.** Two builders' branches joined there, one suite, then one merge into the eye branch with an identical tree.
- **A ruling relayed by the planning agent is checked in the brief or ticket before building.** It was written down each time; one of them overruled the director's own call a day later (T-989 then T-994).
- **Six tests time out at 5 s under load and pass alone**; they now carry their own 20 s limit (T-974), so a timeout in a full run is news again.
- **A background command that ends in a `grep` finding nothing exits 1** though the build before it was fine: read the log, not the exit code.
- **Bash refuses `\\$1` in a path**: write Windows paths for `cmd` in single quotes, one per worktree.
- Carried over: a new field on a record the bench hashes is a work change even when play is the same; check that what was built is what the report recommends; count the running code agents before starting one; subagents use headless Chrome, not the director's browser tab; a running `Tabletop Guild.exe` is the owner's.
