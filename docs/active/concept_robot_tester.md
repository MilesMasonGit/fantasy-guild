Status: draft

# The robot play-tester: small engines run in the real game

*Owner interview, 2026-12-14 (one of four standing projects for spare agent time, relayed from a side session; [ideas.md](ideas.md)). Ticket T-1015. **Built last** of the four (owner).*

## What it is

A tool that sets up **a small working engine** in the real game and runs it fast for a set stretch of game time, then reports what came out. For example: two heroes mining copper, one smelting it, a building nearby, run for an hour or a day of game time.

**Not long play-throughs** (owner: "not long runs, more so setting up basic engines"). The owner ruled on 2026-10-29 against a pretend player that plays the whole game, because it cannot model every factor and would give bad data ([concept_progression_ledger.md](concept_progression_ledger.md)). That ruling stands: **balance numbers still come from the ledger's sums** (pathing and the rate calculator). The robot checks the sums on small pieces where the real game can be measured exactly.

## Rulings (owner, 2026-12-14)

1. **A small setup run.** A short recipe places a few Tokens, buildings and heroes, sets each hero's job, and runs the real engine fast for a set game time. No choices are made during the run (no selling, no buying the next boost).
2. **Checked against the rate calculator.** The report shows, per Token and recipe in the setup, the real items and XP per hour beside the rate calculator's prediction for the same factors, and **flags a big gap**. A gap tells the balancer which sum is missing a factor (walking, respawns, a hero waiting on another).
3. **The balancer runs it**, as part of its slow, iterative tuning: run, adjust within the owner's dials, run again; the owner gets a short report of what changed and what needs their call.
4. **It checks itself or ends in a quick verdict** (the rule for all four projects): no pile of results for the owner.

## Open (for the brief)

- Reuse the landing screen's throwaway scene (brief 1240 L1: a mat with heroes on autopilot, nothing saved) and the bench's headless engine (`bench/`), rather than a new runner.
- Where the recipes live (a small file per engine, in the balancer's folder) and how big a gap counts as big (a balancer dial).
- Whether a run also reports who waited on whom (idle time per hero), which is the supply check's question in `BALANCE_RULES.md`.
