# Brief 1000 — The game stays smooth left on overnight

*Written 2026-11-30 by the planning agent from the owner's report. Ticket
T-815. **Runs first** (owner: sequence as reasonable; an idle game that
slows down overnight is essential to fix).*

**What the player gets.** Left running all night, the game is as smooth in
the morning as at the start: no creeping memory, no falling frame rate.

**The report (owner 2026-11-30).** After a night running, the game was at
45 fps and very laggy. Build: probably `2026-11-24-tabletop-guild`. The
window was **open and visible all night; the PC and monitor never sleep**.
So the hidden or minimised path is not the suspect here (test it anyway).

## Rulings (owner 2026-11-30)

1. **Reproduce, diagnose, fix, guard**, in that order.
2. The guard: a long soak becomes a standing check before each test build.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/PERFORMANCE.md` (the soak bench row, `bench/soak.mjs`, its
baseline `bench/soak-baseline.json`). Open leads from earlier soaks: T-350
(the idle page redrawing an unchanged mat), T-389 (glide transitions while
hidden), T-060 (toasts may leave page elements behind). These come from 30-min
soaks, and many systems have landed since (fishing spots drifting in and out,
events, loot trails, task rings, coins, the level-up flash). **Stop and report
rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| L1 | T-815 | **Reproduce.** Extend the soak bench to run for hours (a `--minutes` option; sample every 5 min), visible, recording fps (the draw bench's measure), JS heap after GC, DOM nodes, listeners, EventBus subscribers, canvases, renderer memory, and the engine's own counts (Tokens, heroes, floats and fx alive, queued notifications, log lengths). Run **8 h on today's main** in the 01:00–07:00 window (the director runs it; agents don't bench), plus 1 h minimised. Report what grows and how fast. If nothing grows on main, run the 11-24 build's commit to see whether it was fixed since | engineer | — |
| L2 | T-815 | **Diagnose.** For each thing that grows: heap snapshots diffed by class (`--snapshot`), the owner of the growth, and why it is never freed. Frame time without growth counts too: find what makes a frame slower at hour 8 than at minute 5 (a long list redrawn, a log scanned each tick) | engineer | L1 |
| L3 | T-815 | **Fix**, one commit per cause, each shown flat in a re-run of the long soak | engineer | L2 |
| L4 | T-815 | **Guard.** A long-soak profile (about 2 h, visible) with limits on each slope and on fps at the end against the start; the director runs it before every test build and logs it in PERFORMANCE.md | builder | L3 |

## Done when

- The 8-hour visible soak on main shows flat memory, DOM and listeners
  (within the limits L4 sets) and fps at the end within a few percent of the
  start.
- The engine work check: **same work** (a leak fix must not change the game).
- PERFORMANCE.md has the long-soak row and its first results; TESTING.md says
  when it runs.
- **Eye-check: no.** The owner leaves the next test build on overnight and
  notes the morning's fps in owner_feedback.md.

## Owner CMS to-do

None.
