# HANDOFF: what a fresh director resumes from

*Replaced whole each time. Written Sat 28 Nov 2026, evening, at the end of mechanics week. Read `CLAUDE.md`, this file and `STATUS.md`, then verify with `git worktree list` and `git log --oneline -5`.*

## Where the owner is taking the game (owner, 28 Nov)

1. **Feature review: the review itself is finished** (d0b4a900a). Every system has a card in `docs/active/feature_review.md` (what the player can do, what the plans promise, what is missing, the owner's rulings); the endgame is parked. Building what it found is the next work.
2. Then an **auditor pass** for consistency, then a **UI pass**, then **supply chains and gameplay content**, then **balancing**.

## On `main` (a01dcfa65, pushed)

Gate green at 16f33e1f9: 868 files, 10,990 tests, cycles 0, depcruise clean, eslint 4 known warnings, game and CMS build; the work check is the same. The owner's last Sync a01dcfa65 (Hall stars and effects only, 51 lines) was checked by a full suite run at handoff; see STATUS's last summary for the result.

Merged this stretch (all closed in `docs/archive/tickets_done.md`):
- **Chests are gone from the game** (T-760, plus the content packs; old saves still load). The Goblin drops Oak Wood and Coal, so Oak Wood no longer needs a tool.
- **Coins:** a reset pack, shop and Hall coin rows, coins on no pace curve for Hall rows.
- **Ring place prices grow by ring** (T-761, `placePriceGrowth` 1.25), the ledger capped at the ring's last cell.
- **The ledger:** Typical keeps a drink that repays its making twice (T-764, bound 1.5); chain XP judged in a ±10-level window (T-762); a stage's way out timed by the direct route, the open-everything time beside it (T-765). T-734B, T-748, T-763, T-484.

## Branches and worktrees

- `b16`: scratch join worktree, detached at a01dcfa65. Switch it before reuse.
- `pp` (planning), `pco` (planning-content), `pba` (planning-balance), `psk`, `pcm`, `au` (audit), `rw` (review): the long-lived agents' worktrees. Leave them alone.
- **About 230 older worktrees** from earlier waves are still listed by `git worktree list`. They are all merged or abandoned, except `feat/hall-payback-curve` (held for the balancer, may now be dead after T-734B; ask the balancer) and the unmerged `eye/mat-look`, `feat/badge-look`, `fix/catchup-spawner-fidelity`, `eyecheck/fights-rivers`, `scratch/r2-rename-check` (old; check `git log main..<branch>` before deleting any). Clean them with the **PowerShell** junction procedure in the director skill, a batch at a time, when the PC is quiet.

## Eye-check waiting

**Mechanics week** tab on the Guild Eye-checks page (batch `mechanics-week`, checks 01 to 19). Build: `_builds/2026-11-28-mechanics-week/Tabletop Guild.exe`. When the owner says they looked: read `verdicts/mechanics-week-NN`, fix any "Change it" on a branch, delete the QA scenes built only for it (with their tests), set the batch to done, archive to `docs/archive/eyecheck/2026-11-28_mechanics-week.md`.

## The queue (briefs README order table)

- **Row 101, brief 920 Science mastery**: M1 → M2 → M3. The owner picks the dial first, then one look.
- **Row 102, brief 930 stations, boost buildings, new gear slots**: N1, N2, N3 in any order. N1 is WORK CHANGED (expected). One look after the first content pack (T-776).
- **Row 103, brief 940 Foundation prices by copies, coins away, thefts and coins in the Encyclopedia**: P1, P2, P3 in any order, no look.
- **Row 104, brief 950 Combat leftovers** and **row 105, brief 960 The new opening** (no free tools, a starting collection): read each brief for its phases and look.
- Tickets **T-766 to T-788** from the feature review (For: lines say who takes each), among them T-767 Crime at the camp, T-768 a summon drawn as its enemy with a tint, T-769 a fixed Token says it can't be moved.
- **The balancer's read-out tickets T-792 to T-797, then T-791** (owner, 28 Nov; rules in BALANCE_RULES.md section 8, "The baseline is a possible player"; record in concept_balance_method.md). Balancer's order: T-792 coins timed with the share sold, T-793 Typical is the curve's hero, T-794 pace when fed plus a supply check, T-795 boosts and drinks never free or early (first check what the read-out does today), T-796 three setups by share of reach, T-797 pace to a skill's last new item. **The balancer holds all number packs until these land**, so weigh them early in the batch proposal beside rows 101 to 105.
- **T-759**: the ledger's ring-arrival read-out (balancer's call on timing).
- Propose each batch as multiple choice; the auditor pass follows once these are built.

**Suggested first batch:** 940 P1 beside 930 N1 (different files; N1 is the bigger engine change, engineer or builder), then 920 M1 once the owner has picked the dial.

## Balancer loose ends (session "Balancer - 261125")

- Farming got slower after T-764; the balancer is testing a cheaper Banana Smoothie.
- Ring-opening Hall stars and Bunk Beds have no coin check yet; T-759 judges them.

## Bench

Baselines retaken 27 Nov 13:00 (engine and draw, after the perks-free scenarios). The work check (`npm run bench -- --compare`) runs on every merge, anytime; timing benches only in the windows.

## Lessons this stretch

- **After an owner Sync, run the full suite before trusting main.** Content-checking tests (CombatChain, FarmingChain, EncyclopediaWorld, NewGameOpening's NOT_YET_PLACED lists) pin authored numbers and need a test-only follow-up commit.
- **Editing a list by script: edit each list separately**; a combined removal once deleted gold and adamantium from the wrong list.
- **The id-diff loader must key by id**: items and tokens files are objects, `hallStars.json` is `.stars`.
- **When main has moved, merge main into the join branch** and check the commits in between are docs only, then fast-forward bare.
- **Content packs the owner can't see** may already be applied and Synced; check `git log main -- data/` before re-sending.
- Older lessons still hold: PowerShell for junctions, never `--ff-only` behind a pipe, own scratch folder per builder.
