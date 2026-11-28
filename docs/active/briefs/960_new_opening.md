# Brief 960 — The new opening: no free tools, a Goblin camp, the first hero apart

*Written 2026-11-28 by the planning agent from the feature review's guild
interview ([feature_review.md](../feature_review.md), "Limes, the
Encyclopedia, notifications, the opening"). Replaces the Scrap Heap opening of
concept_tutorial_npc.md "The opening". Closes T-743, T-682, T-784; content
T-785; Limes's lines T-786 (planning agent).*

**What the player gets.** A new game starts with one hero, no tools, and a
Bank holding a starting collection of basic items and some coins: what the
first copper tools need. The first job is making a pickaxe, an axe and a sword
at the Blacksmith. A small Goblin camp on the Starter Camp keeps sending
goblins whose drops are those same materials, so a player who sold theirs can
fight bare-handed for more. Bunk Beds' first rank buys the second hero.

## Rulings (owner 2026-11-28)

1. **No free tools**, on a new game or a load.
2. **A starting collection of basic items and coins in the Bank.**
3. **The Scrap Heap is cut.** Rusty tools retire; **the first tools are
   copper**, made from the Bank.
4. **A Goblin camp on the Starter Camp**, its goblins dropping the first-tool
   materials.
5. **The first hero sits outside Bunk Beds**: rank 1 buys hero two, up to 8.
6. **The Wishing Well's first rank must be bought, at no cost** (content).

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
concept_tutorial_npc.md "The opening". Code read 2026-11-28 (the code wins):
`core/EngineBootstrap.js` around 264 (starter tools given) and 291-298
(`createFirstHero` forces Bunk Beds rank 1), `equipment/StarterTools.js` and
items marked `starter`, `config/guildUpgrades.js` around 15 and 50-53
(`ROSTER_BASE`, the 8-rank check), `data/starterCamp.json` (the Bank, the
Scrap Heap; never hand-edit), `quests/lessonPlan.js` (lessons 3 and 8 name the
heap and the rusty sword; the woodaxe outline, T-682). **Stop and report
rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| O1 | T-784 | **No free tools, the first hero apart**: no starter tools on a new game or a load (`StarterTools` retires, and the `starter` mark with it if nothing else reads it); the first hero is outside Bunk Beds (base roster 1, each rank one more, up to 8 heroes); the QA panel's kit still works | builder | — |
| O2 | T-743 | **The lessons follow the opening**: lessons 3 and 8 and the woodaxe outline point at the new steps (make a copper tool at the Blacksmith; equip the copper sword), from Limes's lines (T-786); nothing names the Scrap Heap or a rusty tool | builder | O1, T-785 Synced, T-786 |

## Done when

- The gate passes. **WORK CHANGED expected** if the bench's heroes start with
  starter tools (say how the bench follows: give them in the fixture).
- In the running game: a new game has one hero with an empty gear grid, a
  Bank of the starting collection and coins, a Goblin camp and no Scrap Heap;
  the lessons run start to end; Bunk Beds rank 1 adds the second hero; a load
  gives no tools.
- **Eye-check: yes**, one look: play the first ten minutes.

## Owner CMS to-do

Review and Sync the content agent's opening pack (T-785): the starting
collection and coins, the Goblin camp and its drops on the Starter Camp, the
Scrap Heap and rusty tools retired, the copper tool recipes reachable from the
Bank, the Wishing Well's first rank at no cost. Delete the Scrap Heap in the
CMS after O2 merges.
