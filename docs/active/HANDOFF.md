# HANDOFF: what a fresh director resumes from

*Replaced whole each time. Written Sun 29 Nov 2026, morning, by the director of batch 17, with the session still open and its own queue empty. Read `CLAUDE.md`, this file and `STATUS.md` (the "Director, batch 17" section and "Questions for the owner"), then verify with `git worktree list` and `git log --oneline -5`.*

## ⚠️ Newer than this file: read STATUS.md first

This handoff was written Sun 29 Nov. The session ran on to Wed 2 Dec and paused at a usage limit. **The top summaries of `STATUS.md` ("Director, batch 17") hold the current state**: the whole polish pass 970, briefs 980 and 990 T1 to T5, the rivers pick (option C, not yet built) and the eye-check branch `eye/features-1128` at tag eye1129-14 with a gate whose result was not yet read. Everything below is older.

## Where things stand

The owner said (28 Nov night): keep building; the eye-checks come once the queue is clear. The director's own queue is now empty. Everything left waits on someone else:

1. **The owner**: the eye-check tab `features-1129` (24 checks) and the older `mechanics-week` tab (19 checks, no verdicts yet); three picks from screenshot pages (hover moment, summon look, the new biomes' map looks); the parked calls in STATUS.
2. **The balancer**: three method rulings (RO-9, RO-10, RO-15 in STATUS) before four built read-out tickets merge; then T-791 and T-759.
3. **The content agent**: the opening pack (T-785, with two additions in STATUS), T-776 stations and gear, T-780 price bands, T-766 mastery ladder, rod speeds (T-771), deleting the Shrimp Market (T-781).

## On `main` (pushed, gate green: 887 files, 11,204 tests, cycles 0, same work)

Merged this session, each on its own green gate and work check:
- 940 P1 Foundation prices by copies, P2 coins first in the away summary, P3 thefts and coins in the Encyclopedia.
- 930 N1 recipes name their station (the Brewery no longer offers Shrimp and Roast Meat), N2 gloves, boots and cape, N3 a fight potion is used up.
- 920 M1 Science mastery as levels, M2 the Laboratory by kind.
- 950 F1 enemy moves as percentages, F2 defeat takes the drink-like item.
- Read-out T-793 (Typical is the curve's player) and T-792 (share sold, goods counted).
- T-771 the best rod fishes (code), T-772 a carried shrine keeps its light, T-768 a sprite-less summon drawn as its enemy (fallback), T-787 the world map reads a look per biome (code), T-781 making leftovers (code), T-754 Recalculate never offers a deadlocking source, T-758 a world camp takes its stage from its enemies, T-789 the GDD line.
- 217 old worktrees removed.

**Merged on tests, not seen in the running game by the director** (the dev server hung under load): coins in the away summary, the Encyclopedia's thefts and coins, enemy move percentages, the Brewery split. They are checks 10 to 13 on the eye-check tab.

**The owner's next CMS Sync rewrites every item and Token record, fields only** (T-781 and 930 N1 retire `stackable`, `restoreType`, `regen`, `acceptedTokens`, `stationChargeCost`): a large diff, no ids change. Id-diff it as usual, then run the full suite.

## Branches and worktrees

Verify each with `git -C .claude/worktrees/<name> status --short` and `git log --oneline main..<branch>`.

**Waiting for the owner's eye-check: `eye/features-1128` in `b16`** (tag eye1129-06, 602f4682; gate green 893 files, 11,277 tests, same work). It joins, in order: `feat/mastery-seeing-it` (920 M3, dial A), `feat/fight-window-badges` (950 F3), `feat/every-token-moves` (970 P1), `feat/loot-rare-loot` (970 P4), `feat/sell-quantities` (970 P7), `feat/crime-at-the-camp` (T-767). Build: `_builds/2026-11-29-features/Tabletop Guild.exe`, made from that tag (never started by the director: the owner's mechanics-week build was open). After the look: fixes on the branch, merge main in, gate, fast-forward main, set the batch to done, archive to `docs/archive/eyecheck/2026-11-29_features.md`, close T-770, T-783, T-802, T-803, T-804, T-806, T-767. **The drag bench is owed on this branch** (P1 changed drag code): Monday 01:00 window.

**Held, built and gate green:**
- `feat/readout-fed-pace` (T-795, T-794) and on top of it `feat/readout-setups` (T-797, T-796), both in worktree `ro2` (checked out: `feat/readout-setups`). CMS and tests only. Held because T-795 was built as a full-price detour for boosts while its engineer recommends otherwise, and every stage's way out then reads far over budget. Merge both once the balancer rules RO-9, RO-10, RO-15 (a small follow-up change if the ruling differs from what is built). Main has moved since (T-758 changed `ledger/engine.js` and many ledger figures): merge main in and rerun the read-out before merging.
- `feat/no-free-tools` in `no1` (960 O1, two commits). Waits for the opening pack's Sync and O2; commit 2 has one red test on purpose until then.
- `feat/hover-moment` in `hv1`: only the pick page (already on main). The build starts from the owner's pick; the build plan is in STATUS.

**Merged, worktrees can go** (junction procedure in the director skill): `pc1`, `st1`, `sm1`, `gs1`, `fp1`, `lb1`, `as1`, `en1`, `ro1`, `cl1`, `rd1`, `sh1` (branch `merge/tickets-1129`), `su1`, `wm1`, `ml1`, `rc1`, `wc1`, `gd1`. Their feature branches are all ancestors of main. The six joined on the eye branch (`sm3`, `fw1`, `tm1`, `lo1`, `sq1`, `cr1`) stay until the look.

**Left from before, untouched:** the agents' own worktrees (`pp`, `pco`, `pba`, `psk`, `pcm`, `au`, `rw`); three old unmerged branches (`b1` feat/badge-look, `cf` fix/catchup-spawner-fidelity, `eye` eye/mat-look); 13 merged old worktrees holding a stray untracked file (b12 b15 b2 b9c d2 fx mz pre6 rt ss sv5 t1 t2): look before removing.

## Bench

Baselines of 27 Nov still hold (every merge read same work). Owed in a window (weekdays 13:00 to 17:00, 01:00 to 07:00 Vancouver): the drag bench on `eye/features-1128`; T-675 (the catch-up fidelity margin).

## Lessons this session

- **A new field on a record the bench hashes is a work change even when play is the same.** Crime at the camp put `siteId` on every hero's walking body; the engineer predicted same work; the director's work check caught it. Keep a new field off ordinary records, never accept the fingerprint to hide it.
- **Check that what was built is what the report recommends.** The read-out's T-795 built one reading and recommended another; holding it kept misleading stage figures off main. Briefs now say "build what you recommend; if you find yourself building one reading while recommending another, stop and report".
- **Count the running code agents before starting one.** The director twice started a third against the owner's two-at-a-time rule and had to stop it.
- **Subagents share the browser pane's tabs**: one took over the director's tab mid-check. Tell agents to make their own tab or use headless Chrome (the pick-page scripts in `docs/active/research/*/capture_game.mjs` do this well).
- **The dev server can hang on its package step while two builders run.** An in-game check by the director needs a quiet machine.
- **The PC clock is Mountain time**; bench windows are Vancouver time.
- `New-Item -ItemType Junction` in PowerShell makes the worktree links reliably; `cmd mklink` through bash did not.
- An interrupted `git worktree add` leaves the worktree locked with a stale `index.lock`: unlock, remove the lock, `git reset --hard` in the new empty worktree.
