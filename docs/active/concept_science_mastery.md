Status: briefed (approved 2026-11-28; brief 920)

# Science: mastery levels for every node and enemy

*Owner interview 2026-11-28, from the feature review
([feature_review.md](feature_review.md), "Science"). It replaces the five-rank
tracks of [content_science.md](content_science.md) and amends
[concept_skill_identities.md](concept_skill_identities.md) "Science" (studying
no longer spends charges; enemies are studied too). Brief 810 K6 built the
first version: the Laboratory, studies, guild-wide mastery, the Oak's track.*

## What Science is for

**A free way to invest in small, lasting gains with a hero who might
otherwise stand idle** (owner). No inputs, no risk, no wear: the hero studies,
the kind gets better for good.

## The rules

1. **Mastery belongs to one Token kind, guild-wide.** Studying a Copper Ore
   Vein raises Copper Ore Vein mastery only, never other veins; every Copper
   Ore Vein, now and later, gets its boosts.
2. **Every gathering node kind and every enemy kind has a mastery level from
   1 to 99**, levelled by mastery XP on a curve like a skill's (the balancer
   sets the curve). Veins, trees, fruit trees, bushes, crops, fishing spot
   kinds, and every enemy kind. Buildings and stations have none. Event
   Tokens that land and leave have none (content_science.md's call stands).
3. **Only studies give mastery XP.** Working a node or killing an enemy gives
   none.
4. **The Laboratory picks a kind in its reach, not a Token.** The scientist
   studies whichever Token of that kind stands in reach, waits when none does,
   and carries on when another arrives (the next Oak after a felled one, the
   next Wolf the camp sends). The scientist studies the enemy, not its camp.
5. **A study never wears the Token**: no charge spent, no Stump, no harm to an
   enemy, and no fight.
6. **Science XP by the Token's level**: about what working that node (or
   fighting that enemy) would give, so harder Tokens teach more. Today's flat
   2 XP a study goes.
7. **Laboratory variants reach higher Tokens** (Science 20, 40, 60, 80), each
   with its own small Speed or XP effect, as content_science.md planned; the
   University stays.

## The ladder (one for every kind)

The same track for nodes and enemies, each boost reading for both:

| Mastery level | Boost |
|---|---|
| every 5 levels (5, 10, 15 … 95) | a small step, alternating **Skill XP** (heroes working that kind earn more of their own skill's XP: Forestry on Oak, Melee on Wolf; not Science) and **Lucky** (that kind's rare finds) |
| 25, 50, 75 (majors) | a bigger **Speed** step: work time on a node, swing time against that enemy |
| 99 (major) | **a mastery-only find**: a rare drop found only on a fully mastered kind (Heartwood from Oak, a trophy from a Wolf), new items by the content agent |

> **Amended by the owner, 2026-12-18 (content review):** the find at 99 is no new item. "One per kind, but this should be a 1% chance to find the item that allows building/creating the token/node. This means that fully researching a node will make it easy to duplicate it as many times as you want." And: "Science doesn't need it's own Items/Tokens, sort of like Crime." So a fully mastered Oak Tree now and then gives an Oak Seedling, a Copper Ore Vein its Prospecting Map, a Wheat Field its seed, an enemy its camp's map. The 1 % is rolled when a hero works the kind, not on a study (owner). Which item each kind gives, and the kinds with none yet: [content_science.md](content_science.md).

Sizes are the balancer's (the small steps about +1 % each, owner's example),
inside mastery's share of the boost budget (BALANCE_RULES section 5).

## What the player sees

- **After each study, a popup over the Token**: "+1 Oak mastery" (the XP
  gained), as a theft shows over a Hideout.
- **A dial on the Token's card**: the kind's mastery level and progress to
  the next level, in place of today's pips. Look picked from screenshots first.
- **An Encyclopedia page for mastery**: every kind, its level, progress and
  next boost.
- The gold banner at each major (25, 50, 75, 99); small steps show in the
  popup only.

## What needs code (for the brief)

- Mastery as levels 1 to 99 with XP on a curve, replacing points and ranks;
  the Oak's track and any save's points carried over (or a fresh start, the
  director's call with the owner's "old saves refused" rule).
- One shared ladder read from the CMS (a single mastery ladder entry) instead
  of a track per Token.
- Kind-aimed effects: Speed as swing time against one enemy kind, Skill XP and
  Lucky on one kind (nodes have them; enemies need them).
- The 99 find: a rare-table line that opens at a mastery level.
- The Laboratory's pick by kind; enemies as study targets; no wear; Science
  XP by the Token's level.
- The popup, the card dial, the Encyclopedia page.

## Content and balance after the build

- The content agent: the 99 finds (one item per kind), Laboratory variants,
  the ladder's CMS entry.
- The balancer: the mastery XP curve and step sizes.

## Open

- None from the owner. The dial's look is picked from screenshots.
