# Ideas and the post-crunch plan

The owner's ideas for future features and improvements, sorted into the order
they'll be designed and built. **Nothing here is decided or ready to build**
until its interview is done and it has moved on to a ticket, concept or brief.
Directors don't act on this page.

## How an idea moves on

1. **Listed** here, as the owner said it, in the stage it belongs to.
2. **Interview**: multiple-choice questions until it's clear what the owner
   wants and how it sits with the GDD and the crunch briefs.
3. **Write-up, by size**:
   - small fix or tweak → a ticket in [TICKETS](../reference/TICKETS.md)
   - look or feel note → [design_pass_notes.md](design_pass_notes.md)
   - real feature → a `concept_<name>.md` with the owner's decisions, then a
     numbered brief in [briefs/](briefs/README.md). A concept doc's first
     line is `Status: draft | approved <date> | briefed | built`; only an
     approved doc gets a brief, and only briefs in the README's order table
     reach the director (owner, 2026-10-13).
4. The idea's line leaves this page and points to where it went.

Tags: **⚠️ overlaps** = touches an area a crunch brief is rebuilding ·
**quick** = likely just a ticket · **research** = read-only investigation.

---

## The plan at a glance

The order follows three rules (owner, 2026-10-08): small and simple changes
early; design docs that later work depends on are finished first; each piece
comes after the things it builds on, so planning stays clean.

**Stage A — now, alongside the crunch.** Small changes, quick rulings and
read-only research. None needs a design doc, none blocks a crunch brief.

**Stage B — design interviews, in this order.** Each ends in a concept doc
(or a section of an existing one). Interviews only need the owner's time, so
they run while the crunch builds. **All nine done 2026-10-09** (first pass;
combat details and "what grows with level" deferred; more design passes
expected).

| # | Design doc | Why here | Deadline |
|---|---|---|---|
| D1 | **Ground rules**: tone and world, "pops of activity", sound | Short; guides every later doc and all agent-written text | — |
| D2 | **Progression, pacing and the Atlas loop** | Everything else needs a pacing curve; some questions change the Atlas | **before brief 70 (Atlas)** |
| D3 | **Combat and gear** | Hearts resets every HP and damage number; the Atlas places enemies, ambushes and lures | ideally before brief 70 |
| D4 | **Skill loops and the board as a puzzle** | The biggest content job; needs D2's pacing and D3's numbers | before post-crunch content |
| D5 | **Knowledge: dependency map, encyclopedia, collection log** | Same "what comes from where" data; the CMS map should exist before D4's content is authored | with or right after D4 |
| D6 | **The Guild Hall**: constellation screen, upgrades, transitions | Upgrades are progression (D2); transitions need the Atlas screen | after D2 |
| D7 | **A living game**: events, the return, hero identity, bubbles | Builds on D1's principle and brief 40's summary | after D4 |
| D8 | **Quests and the tutorial** | Teaches what D2–D7 settle; the Atlas replaces today's opening | after the Atlas |
| D9 | **Release package**: saves, playtest, distribution, modding | Last before outside players | pre-release |

**Stage C — build after the crunch, in this order.**

1. Dormant code clean-out (clears the ground for everything after it).
2. CMS dependency map and agent authoring at full strength (tools first, so
   content goes faster).
3. Combat and gear (sets the number scale content uses).
4. Skill loops and adjacency content, neighbour previews, movable markers.
5. Full CMS review and the simulator's model (owner: once loops and the Atlas
   are in).
6. The Guild Hall: constellation screen, upgrade content, transitions.
7. Encyclopedia, collection log, Bank search.
8. Events, hero identity, effects through bubbles.
9. Quests and the tutorial rewrite.
10. Look polish: top bar, pixel borders, animations, faster static Tokens.

**Stage D — before release.** Saves, distribution, translating existing text,
the first outside playtest, modding.

---

## Stage A — now, alongside the crunch

- **Scrolls**: moved on 2026-12-02 → [concept_scrolls_and_specials.md](concept_scrolls_and_specials.md), brief 1130.

### Follow-ups after the running briefs

- **Hero flags**: moved on. The smaller pennant is brief 250 (T-150). The
  owner's **flag rework** became a bigger change, **hero orders** (drag a hero
  onto a job; camps for area work; flags and Work Permissions retire):
  [concept_hero_orders.md](concept_hero_orders.md), briefed 2026-10-28 (brief 260). Hero
  colours wait for the owner's art pass.
- **Accessibility**: colour-blind-safe flags (T-151) join that flag rework.
  Text size settings already exist.
- **The return experience, first pass**: brief 40 built the "While you were
  away" summary. Owner (D7): a plain report focused on items and XP gained,
  a small notable-events section, enemies defeated. See
  [concept_living_game.md](concept_living_game.md).

- **Owner session 2026-10-28** (gameplay issues), moved on: hero orders
  (brief 260), classless heroes (brief 270), combat v2 (brief 280), the
  progression ledger (brief 290); the world map that replaces map items as
  the gate is a draft, [concept_world_map.md](concept_world_map.md).

- **Gate and price the Guild Hall upgrades**: moved on 2026-10-29 to a draft
  amendment of [concept_guild_hall.md](concept_guild_hall.md), "Upgrades as a
  main driver" (per-skill constellations of large rate boosts and Token
  upgrades, algorithmic prices; the star list comes with the content work).

### Quick changes and rulings

- **Widen the playmat** and **tuner baselines** (Tokens overlap less; heroes
  get a larger base work radius; ⚠️ the radius part is superseded if hero orders are approved). *quick* · do with **T-097**, which turns the
  Mat Tuner's numbers into fixed game values; the owner picks the numbers in
  the game. Today: up to 40 % overlap, 164 u flag radius. **Widen and overlap
  moved on 2026-11-23** to [brief 830](briefs/830_playmat_declutter.md) D6
  (mat reaches left, overlap 30 %).
- **Translation** setup: ticket **T-119** (the game will be translated, owner
  2026-10-08). Pick how text is stored; new UI uses it.
- **Credits register**: T-124. List every asset pack, its licence and the
  attribution wording, so nothing used goes uncredited.
- **"No work in range." bubble goes** (D1 pops rule): with the brief 30
  follow-up.
- **Thorns in fights**: moved on 2026-12-02 → [concept_thorns.md](concept_thorns.md), brief 1120.
- **The ring to draw attention** (owner, 2026-11-20): the animated ring built by
  brief 720 may pulse elsewhere to point at something the player needs. No uses
  chosen yet; pick them as they come up (the audit's Telling the player group is
  a likely source).
- **Leftover rough edges**: the slot screen's "SYSTEM BOOT" (already T-039),
  nine "coming soon" Settings controls, no gameplay hotkeys. *quick* · tickets.

### Tools that speed everything after

- **Agents author content through the CMS** → designed 2026-10-09,
  [concept_cms_agent_authoring.md](concept_cms_agent_authoring.md), ticket
  **T-133** (includes CMS autosave). Original note: let an agent quickly create and
  manage items and Tokens. *quick to medium* · `data/` is only written by the
  CMS (its workspace lives in the browser; Sync to Game writes `data/`), so
  this likely means a CMS-side import or scripting path the owner reviews and
  syncs. Helps the owner's brief 20 content (Academies) too. Short interview:
  how the owner wants to review agent-made content.
- **CMS saving**: unsynced CMS work lives only in the browser ("Restore from
  Game" rebuilds synced content). Backups; may grow into the modding system.
  Pairs with agent authoring.

### Read-only research (any time, in parallel)

- **Owner art list** → done 2026-10-09: [owner_art_list.md](owner_art_list.md)
  (terrain decided: same-size pixels, muted; plus the picked effect
  animations). One to-draw list, so art is ready before the code.
  - **Terrain**: brief 80's research phase (what of the old terrain system
    survives, the look questions) run early to produce its art list.
    ⚠️ reorders brief 80's first phase only; the code still follows the Atlas.
  - **True animations** with owner art, e.g. falling leaves when a tree is
    hit: plan which and how many frames.
- **In-engine animation brainstorm**: light effects done in code, no new art,
  as a menu to pick from with a rough cost each. Starts from today's hit
  animations and transform glow (T-011); crunch rule: no expensive mat
  effects without a cost-log line.
- **Pixel-style UI borders** → researched and decided 2026-10-09: nine-slice
  frames, studs for big panels, chamfer for small pop-ups, one colour, hard
  shadow (UI_STYLE "Pixel frames"); build ticket **T-136**. Original note: how to make borders look pixel-like to match the
  art, within UI_STYLE.md's "no thick borders, no frames inside frames".
  Related: T-013 (switch the remaining glows and text-shadows to the
  hard-pixel style).

---

## Stage B — design interviews

### D1 — Ground rules ✅

Done 2026-10-09 → [concept_tone_and_world.md](concept_tone_and_world.md):
tone and world, the story hook, pops of activity, sound.

### D2 — Progression, pacing and the Atlas loop ✅

Done 2026-10-09 → [concept_progression.md](concept_progression.md). Covered
progression and pacing, endgame, economy and item sinks, moving day, showing
what can move; "something else that improves with level" is deferred there.

### D3 — Combat and gear ✅ (general)

General direction done 2026-10-09 → [concept_combat.md](concept_combat.md); detail pass done 2026-10-24 → [brief 220](briefs/220_combat.md);
the details (numbers, style traits, statuses, roster, gear slots) are
deferred to a later design pass. Covered: combat system, gear, enemy
variety, status effects.

### D4 — Skill loops and the board as a puzzle ✅

Done 2026-10-09 → [concept_skill_loops.md](concept_skill_loops.md): the nine
Starting skills' loops, adjacency as a theme and how it's shown, gathering
tools as hero gear (T-126); specialist skills are sketches (incl. the
Enchanting sketch); skill list scope stays open. Prototyping waits for the
Atlas.

### D5 — Knowledge ✅

Done 2026-10-09 → [concept_knowledge.md](concept_knowledge.md): one automatic
"what comes from where" graph for the CMS dependency map, the encyclopedia
(spoiler hints, 2–3 steps back, uses one step ahead), map previews, the
collection log and Bank search.

### D6 — The Guild Hall ✅

Done 2026-10-09 → [concept_guild_hall.md](concept_guild_hall.md): themed
constellations (Hearth, Vault, Compass, Well), ranked stars, neighbour and
material gates, camera-move transitions. The starter upgrade list is written
later, with the content work.

### D7 — A living game ✅

Done 2026-10-09 → [concept_living_game.md](concept_living_game.md): events
(treats, a few per hour, landings, visitors, Region happenings), dialogue in
bubbles with requests as quest Tokens, the return summary as a plain report,
hero recolouring.

### D8 — Quests and the tutorial ✅

Done 2026-10-09 → [concept_quests_tutorial.md](concept_quests_tutorial.md).

### D9 — Release package ✅

Done 2026-10-09 → [concept_release.md](concept_release.md): playtest after the
Atlas and first loops, Steam (store page once the Atlas looks good), real
save files, automatic crash reports, languages decided near release, content
mods via the CMS after release.

---

## Stage C notes — build items without their own interview

- **Dormant code clean-out**: Time Bank, energy (ruled to go), Villager heroes,
  Map bursts, the unloaded `stations.json`, the old status engine (D3:
  statuses move to the Rules system). Leftovers breed misleading comments
  and slow every agent. First after the crunch.
- **Full CMS review** once the new loops and the Atlas are in, including **the
  simulator's model**: it prices in an abstract "gold per hour", built before
  items-only currency, Hearts and the Atlas. Review, then tickets.
- **Top bar visuals** → designed 2026-10-13, T-170.
- **Faster drawing for static Tokens**: if a Token can't move, it may be drawn
  more cheaply. Fits brief 90 (the Performance Envelope) or a follow-up; brief
  60 runs before the Atlas, so it can't use this.
- Implementing the Stage A research: pixel borders, chosen in-engine effects,
  true animations once the owner's art exists.

---

## Being interviewed

- **The node lifecycle**: moved on 2026-12-02 → [concept_node_lifecycle.md](concept_node_lifecycle.md), brief 1140 (it settles **Charges as a chance**: no chances, charges and a refresh timer).

- **Charges as a chance**: settled the other way on 2026-12-02 (concept_node_lifecycle.md).


- **Star upgrades, effect families and Events** (owner, 2026-11-11): the
  owner's marks on 117 Star ideas and four takeaways (families with
  per-target versions; effect icons on the Token card; Stars tiny and global
  vs Buildings big and in reach; an Events session) →
  [star_ideas_review.md](star_ideas_review.md). Stars vs Buildings, effect icons and Events
  were done 2026-11-11/12 (briefs 600, 620, 630, 640); only **Limes on the journey** is left.

- **Standing projects for spare agent time** (owner, 2026-12-14, relayed from
  a side session): the owner has more token quota than the work uses. Rule
  agreed: the owner's attention is the scarce thing, so every project checks
  itself (merge gate, script, simulation) or ends in a quick verdict, never a
  pile to review. Approved in principle ("1 thru 4 sounds good to me"); order,
  which agent runs each, and cadence are open. Preparing the next game was
  dropped by the owner.
  1. **A robot play-tester** that plays fast by simple strategies and reports
     pace; the balancer runs it, adjusts within the dials, reports. ⚠️ the
     owner ruled on 2026-10-29 against a pretend player (pathing and a rate
     calculator instead, `concept_progression_ledger.md`); the ledger today
     works by sums, not play. Needs the owner's call before sizing.
  2. **Content drafted ahead of the gaps** (`balance_gaps.md`), paced to the
     owner's review and drawing speed.
  3. **Code health in the background**: tests, misleading comments,
     ARCHITECTURE.md against the code, speed. Overlaps the reviewer and the
     clean-up pass (cleanup/1213).
  4. **Release readiness**: old saves surviving updates, crash handling, the
     first hour, store page drafts. `concept_release.md` (D9) is approved but
     not yet briefed; reconcile with it.

- **The detail pass** (UI and UX, section by section): [concept_detail_pass.md](concept_detail_pass.md).
- **The content roadmap** (every item, skill, recipe and enemy, so art is known in advance):
  [concept_content_roadmap.md](concept_content_roadmap.md).

## Moved on

- **Selling items, Gold Coins** (owner 2026-11-05, 2026-11-24) → [concept_gold_coins.md](concept_gold_coins.md), brief 870 (2026-11-25).
- **Collectors, visitors and quests**: cut by the owner 2026-11-25.

- **Skill identities: Faith, Crime, Summoning, Science** → approved 2026-11-22 after a deep dive (Taming cut; Crime steals from camps, Summoning charges Summoned workers, Science builds node mastery), [concept_skill_identities.md](concept_skill_identities.md); [brief 810](briefs/810_skill_identities.md), content T-663.
- **Milestone perks: signature perks and small steps** → approved 2026-11-21, [concept_milestone_perks.md](concept_milestone_perks.md); brief 800 for the new rules and the level-up flash, T-522 for the tables (content agent).
- **Combat styles: what each one is for** → approved 2026-11-21, [concept_combat_styles.md](concept_combat_styles.md); style texts in brief 750 S5, weapon traits and perks with the content agent (T-565, T-522).
- **Systems Audit** (owner, 2026-11-18): a design review, system by system, owner in the loop on one tagged build; cross-system sweep first; fishing spots that appear on water and fade; effects aligned; combat easy to understand → [concept_systems_audit.md](concept_systems_audit.md), approved 2026-11-18. Starts once the outstanding briefs are built; the `/auditor` skill is still to write.

- **Events: rich nodes and buff Tokens that land on the mat** (owner, 2026-11-12) → [concept_events.md](concept_events.md), brief 640. Trainers and other visitors later.

- **Floating Foundations, standardized reach across all reach features, and in-range dot icons during drag** (owner, 2026-11-09) → [concept_foundation_reach.md](concept_foundation_reach.md), approved 2026-11-09.
- **Limes the Slime playmat NPC conversation framework & UI mechanic hover blurbs** (owner, 2026-11-09) → [concept_tutorial_npc.md](concept_tutorial_npc.md), approved 2026-11-09.
- **Default font updated to Silkscreen** (owner, 2026-11-09) → **T-396** in [TICKETS](../reference/TICKETS.md).
- **Flashy travel animation for flying items (trail/flourish experiment with planning agent)** (owner, 2026-11-09) → **T-295** in [TICKETS](../reference/TICKETS.md).
- **Inspection drawers rework: bottom hero drawer, right-side Item, World Map and Guild Hall Upgrade drawers** (owner, 2026-11-09) → [concept_inspection_drawers.md](concept_inspection_drawers.md), approved 2026-11-09.

- **A Tailor skill** (owner, 2026-11-04) → [concept_content_roadmap.md](concept_content_roadmap.md), T-304.

- **The very early game and a new tutorial** (owner, 2026-11-04) → [concept_tutorial_npc.md](concept_tutorial_npc.md), brief 480.

- **Owner refinement pass** ([refinement_pass_todo.md](refinement_pass_todo.md),
  2026-10-10) was fully worked through by the planning session on
  2026-10-13: bugs and tweaks → T-145 to T-157; the UI style guide →
  [UI_STYLE.md](../reference/UI_STYLE.md) and T-159 to T-162; information
  layers → [concept_info_layers.md](concept_info_layers.md); Work
  Permissions → [concept_work_permissions.md](concept_work_permissions.md),
  T-164; map tool modes → [concept_map_tools.md](concept_map_tools.md),
  T-165, T-166; notifications →
  [concept_notifications.md](concept_notifications.md), T-168; the recipe
  list → [concept_recipe_list.md](concept_recipe_list.md), T-169; the top bar → concept_map_tools.md, T-170; the Hall sky's look → concept_guild_hall.md, T-171; the Atlas tome and area banners → concept_atlas_tome.md, T-172 to T-174; collectors → concept_collectors.md, T-175; quest boards → concept_quests_tutorial.md, T-176; level-up and shine → concept_level_up.md, T-177, T-178; the Studio → T-179; the vibrancy pass → T-180; the title diorama → parked in concept_release.md. **Fresh saves** (owner): these builds need no old-save conversions. Every item has moved on; that file shows where each went.
- **D9 Release package** → [concept_release.md](concept_release.md), done
  2026-10-09. **All nine design interviews are done.**
- **D8 Quests and the tutorial** → [concept_quests_tutorial.md](concept_quests_tutorial.md),
  done 2026-10-09.
- **D7 A living game** (events, dialogue, the return, hero identity) →
  [concept_living_game.md](concept_living_game.md), done 2026-10-09.
- **D6 The Guild Hall** (constellation screen, upgrade content, transitions)
  → [concept_guild_hall.md](concept_guild_hall.md), done 2026-10-09.
- **D5 Knowledge** (dependency map, encyclopedia, collection log, Bank at
  scale) → [concept_knowledge.md](concept_knowledge.md), done 2026-10-09.
- **D4 Skill loops and the board as a puzzle** → [concept_skill_loops.md](concept_skill_loops.md),
  done 2026-10-09. Changes the Atlas (growing places keep spawning; noted on
  brief 70) and tools (T-126: gathering tools become hero gear).
- **D3 Combat and gear** (general direction: Hearts as HP, everyone fights,
  bosses and party fights, gear crafted plus rare drops, potions from Alchemy)
  → [concept_combat.md](concept_combat.md), 2026-10-09; details deferred.
- **D2 Progression, pacing and the Atlas loop** (pacing, implicit tiers, moving
  day, economy, endgame and new game plus, the Starter Camp, movable markers)
  → [concept_progression.md](concept_progression.md), done 2026-10-09;
  brief 70 points to it; tickets T-125 (level speed), T-126 (tools last
  forever), T-127 (markets cut). **What grows with level** stays open there,
  deferred.
- **D1 Ground rules** (tone and world, story hook, pops of activity, sound) →
  [concept_tone_and_world.md](concept_tone_and_world.md), done 2026-10-09.
- **Master allow / disallow all per hero** and the **hero control button** →
  brief 30's work rules grid (owner eye-check, 2026-10-09): a Work Rules
  button on the hero bar; clicking a hero's row header allows or disallows
  the whole row.

## Dropped

Suggestions the owner turned down, so they aren't raised again.

- **Automated progression bot** (a headless playthrough to check pacing): the
  owner would rather understand and control the dependencies directly (the CMS
  dependency map). 2026-10-08.
- **Stations at scale** (stations suggesting or cycling recipes): not a
  concern. 2026-10-08.
