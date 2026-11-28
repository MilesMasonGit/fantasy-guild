# Brief 920 — Science: mastery levels for every node and enemy

*Written 2026-11-28 by the planning agent from the feature review's Science
interview ([concept_science_mastery.md](../concept_science_mastery.md),
approved the same day). Closes T-765. Content after the build: T-766 (content
agent), the curve and sizes: the balancer.*

**What the player gets.** A spare hero at a Laboratory studies a kind of node
or enemy in its reach, for free and without harming it. Each kind climbs its
own mastery level from 1 to 99, and every few levels all Tokens of that kind
get a little better: more skill XP and rare finds, faster work or swings at
25, 50 and 75, and a find only a mastered kind gives at 99. A popup after each
study, a dial on the Token's card and a mastery page in the Encyclopedia show
the climb.

## Rulings (owner 2026-11-28)

The concept doc is the rulebook; in short:

1. Mastery belongs to one Token kind, guild-wide (Copper Ore Vein only, never
   all veins).
2. Every gathering node kind and every enemy kind: levels 1 to 99 on an XP
   curve like a skill's. No mastery for buildings, stations or event Tokens.
3. Only studies give mastery XP.
4. The Laboratory picks a **kind** in reach; the scientist studies whichever
   Token of that kind stands in reach, waits when none does. The enemy, not
   its camp.
5. A study never wears the Token: no charge, no Stump, no harm, no fight.
6. Science XP by the Token's level (about what working or fighting it gives).
7. One ladder for every kind: Skill XP and Lucky steps alternating every 5
   levels; Speed majors at 25, 50, 75 (work time on a node, swing time against
   that enemy); at 99 a mastery-only rare find.
8. Laboratory variants at Science 20/40/60/80 reach higher Tokens (content).

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
the concept doc. Code read 2026-11-28 (the code wins):
`src/systems/progression/Mastery.js` (points, ranks, `setKindModifiers`),
`src/config/registries/mastery.js` (points per study fixed at 1),
`src/systems/board/Studies.js` (the study, its `wear`, the unheard
`BOARD_EVENTS.STUDIED`), `src/systems/board/Laboratories.js` (`setTarget`,
`candidatesOf` hides kinds without a track), `RecipeResolver.js` around the
Laboratory's flat 2 XP, `BoardRunner.js` study call sites, `tokenCard.js` (the
pips), `EncyclopediaChartView.jsx`, the Oak's `mastery` block in
`data/tokens.json` (never hand-edit `data/`). **Stop and report rather than
guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| M1 | T-765 | **Mastery as levels.** Per-kind mastery XP and a level 1 to 99 on a curve (a CMS or BALANCE_RULES dial, placeholder until the balancer's pack); **one shared ladder** read from the CMS (one entry: the step at each level and its effect) in place of a track per Token; the CMS editor for it. Kind-aimed effects work for enemies too: Speed as the hero's swing time against that kind, Skill XP on a kill (the hero's combat style), Lucky on that kind's rare table; the 99 find as a rare-table line that opens at a mastery level. The Oak's five-rank track retires; first report what a save's mastery points become (recommended: old saves are refused anyway since 890 S1, so none) | engineer | — |
| M2 | T-765 | **The Laboratory by kind.** The card picks a kind in reach (nodes and enemies alike; a kind with no Token in reach is not offered); the scientist studies any Token of that kind in reach and waits with the usual quiet wait when none stands there; **no wear** (no charge, no Stump; an enemy is not fought or harmed and stays one-use for heroes); Science XP by the studied Token's level; mastery XP a study from the CMS. Laboratory variants' reach by Token level (the field exists) | builder | M1 |
| M3 | T-765 | **Seeing it.** A popup over the Token after each study ("+3 Oak mastery", listening to `STUDIED`, as a theft's callout); a **dial on the Token's card** (level and progress, replacing the pips; look picked from a screenshot page of two or three dials first); an **Encyclopedia mastery page** (every kind with its level, progress and next boost); the gold banner at 25, 50, 75, 99 only | builder | M1, M2 |

## Done when

- The gate passes. **WORK CHANGED expected** only where a bench scenario has a
  Laboratory (say which).
- In the running game: a hero at a Laboratory beside two Oaks and a Wolf camp
  can pick Oak or Wolf; studying an Oak never stumps it; studying a Wolf never
  starts a fight and a hero can still fight it; the popup shows each study;
  the card's dial moves; the Encyclopedia page lists the kinds; a QA-given
  mastery level shows its boost on every Token of that kind (and only that
  kind).
- **Eye-check: yes**: the dial pick first, then one look after M3.

## Owner CMS to-do

After M1, the content agent's pack (T-766): the ladder entry, the 99 finds
(one item per kind), the Laboratory variants. Review and Sync it.
