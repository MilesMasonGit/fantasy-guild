# Systems Audit — status

*The living view of the audit. The plan and the owner's rulings:
[concept_systems_audit.md](../concept_systems_audit.md). Sessions start with
`/auditor`.*

## Start gate

**Open (tag `audit-build`, 1c04f5f6, 2026-11-19).** Build: `_builds/2026-11-19-audit-build/Fantasy Guild.exe` (desktop test build of main, QA panel included).

**Group 9: open (tag `audit-build-2`, 19270360, 2026-12-06; owner asked for it 2026-12-06, the director made it).** Build: `_builds/2026-12-06-queue-wave/Tabletop Guild.exe` (desktop test build of the eye-check branch `eye/features-1128` at `eye1206-01`, the same commit; QA panel included; holds the whole polish pass 970 and the owner's queue of 30 Nov; **not yet on `main`**, and the owner's eye-check tab `wave-1204` is still open on it, so a look may still change). Groups 1 to 8 were read at `audit-build`.

## Sessions

In the order the owner approved on 2026-11-19 (S0's proposal). **Every system is audited (2026-11-21); group 9, the look audit, is done too (2026-12-06): the audit is complete.** All eight groups are ready to brief; the planning agent briefs them group by group. **Every audit ticket says who takes it** (owner, 2026-11-20): *For: director* (code), *For: content agent* (CMS content, change packs), *For: planning agent* (concept docs, the GDD), or a mix naming each part. Group 8, Telling the player, was interviewed early by topic (owner, 2026-11-19/20) and is ready to brief.
"From S0" lists what the sweep saw in that system, for its session to start
from (details in [S0_sweep.md](S0_sweep.md)).

| Session | System | Group | State | Tickets | Concept docs | Notes | From S0 |
|---|---|---|---|---|---|---|---|
| S0 | Cross-system sweep | — | done 2026-11-19 | 0 | 0 | overlap map, 8 groups, order; A3 merged into A1 | |
| A37 | The Guild Hall and Stars | Effects | done 2026-11-20 | 4 (T-511 to T-514) | 0 | fine as is: nav-only sky, loot payout, stars everywhere, whole-effect ranks, locked stars unworded | Hall exempt by name from some effects, not others; the drop lap ignores its lines' times; Stars reach hero Damage, Accuracy, Swing Time but not Crit, Dodge, Resistance (D2 note); a rank replaces the one below |
| A29 | Equipment and tools | Effects | done 2026-11-20 | 7 (T-515 to T-521) | 0 | fine as is: defeat gear loss stays, chosen cell replaces | two trinkets cap at 5, a perk adds past it; tool Tokens (`acceptedTokens`) and `Requires` unused or unread; heal amounts on drinks and `regen`/`restoreType` unread |
| A27 | Milestone perks | Effects | done 2026-11-20 | 3 (T-522 to T-524) | 1 (concept_milestone_perks.md) | 1 design pass note (flashy level-up); fine as is: no choices, nothing stored, no banner | all 9 perks written with "nearby", which does nothing on a hero |
| A28 | Health, food and defeat | Effects | done 2026-11-20 | 7 (T-525 to T-531; T-253 and T-521 widened) | 0 | enemy health back to full parked on A31; fine as is: drinks never heal (ruled 2026-10-24) | **from A29 (owner 2026-11-20): decide what drinks do: six drinks and a potion carry a heal amount the game ignores (Water 1 to Limeade 30, Shrimp Trawler Potion 5, its tooltip says restores 5); `regen`, `restoreType` unread on 3 items; the defeat losses (10% a gear piece, 25% of carried food and drink) stay but are never shown beforehand**; only Food heals; three HP rounding rules; regen can't be sped up; Wound Time counts only from the next wound; a hero's recovery is silent |
| A31 | The hit | Combat | done 2026-11-20 | 7 (T-532 to T-538; T-253 and T-494 widened) | 0 | Dodge, Crit from the guild already T-512; | resistance sums differ hero vs enemy (the Crab); Poison type vs Venom status; `ignoresArmor` unread |
| A33 | Status effects and boss moves | Combat | done 2026-11-20 | 5 (T-539 to T-543) | 0 | Passive and Active; fine as is: statuses end with the fight; | **from A31 (owner 2026-11-20): Venom deals Poison damage (T-534); decide the same for other damaging statuses (Burn as Fire?); the Toxic Frog lands Venom on every hit, even its Crush tongue**; three ways an enemy lands an effect (kind, rule, move); kind presets and effects move the same numbers; six "how long" clocks |
| A32 | Enemies and encounters | Combat | done 2026-11-20 | 6 (T-544 to T-549) | 0 | fine as is: enemies stand still, never start a fight, one hero each; kinds discovered by fighting | **from A33 (owner 2026-11-20): enemy effects are Passive or Active (T-539); kinds become CMS effects (T-540); the boss flag is cut (T-542)**; a camp at its cap waits a whole interval after a kill |
| A34 | Winning, losing and loot | Combat | done 2026-11-20 | 6 (T-550 to T-555) | 0 | combat cycles and work cycles; | ~~enemy health on return~~ settled in A32 (T-546: keeps damage, heals 5% a second); a kill skips Fail, Preservation, Refresh, neighbour Applies; enemies' written XP ignored |
| A35 | The combat screen | Combat | done 2026-11-20 | 9 (T-556 to T-564; T-488 and T-530 widened) | 0 | fine as is: the window shows the details the mat can't; Defeated replaces knock-out | fight clock rounds down, other clocks round up |
| A15 | Melee | Combat | done 2026-11-20 | 7 (T-565 to T-571) | 1 (concept_combat_styles.md) | fine as is: fist is Crush, the Rusty Sword breaks, no built-in Melee rule | |
| A16 | Ranged | Combat | done 2026-11-20 | 5 (T-572 to T-576) | 0 (concept_combat_styles.md filled) | fine as is: one roll a shot, arrow spent hit or miss; the silent-moments ruling settled (T-573) | **owner ruling 2026-11-20 (silent moments topic): no bow without arrows, work stops with a speech bubble; settle the details here**; arrows run out silently and come from the Bank only; the code leaves an empty quiver to the owner; **from A15 (owner 2026-11-20): fill this style's section of concept_combat_styles.md (what it needs, how steady, how gear specialises it); weapon traits and levels by tier apply (T-565, T-566)** |
| A17 | Magic | Combat | done 2026-11-20 | 6 (T-577 to T-582; T-253 widened) | 0 (concept_combat_styles.md filled) | glass cannon moved to Stealth | **from A15 (owner 2026-11-20): fill this style's section of concept_combat_styles.md (what it needs, how steady, how gear specialises it); weapon traits and levels by tier apply (T-565, T-566)** |
| A18 | Stealth | Combat | done 2026-11-20 | 6 (T-583 to T-588; T-253 and T-578 widened) | 0 (concept_combat_styles.md finished) | the opening strike stays dropped | **from A15 (owner 2026-11-20): fill this style's section of concept_combat_styles.md (what it needs, how steady, how gear specialises it); weapon traits and levels by tier apply (T-565, T-566)**; **from A17 (owner 2026-11-20): the glass cannon feel belongs to Stealth** |
| A2 | Spawners and transforms | The living mat | done 2026-11-20 | 6 (T-596 to T-601) | 0 | fine as is: camp clocks held at zero | **owner ruling 2026-11-20 (hover vs card topic): no Tokens turning at random into others; changing into another Token only for a used-up Token that respawns (tree to Stump and back); no content uses turning, retire the mechanic here**; **owner ruling 2026-11-20 (wording drift topic): cut Saplings; trees turn into Stumps and respawn as full trees; settle how oak, fir and the Apple Orchard make new trees here**; five ways to find a spot, four answers to no room; rule spawns announce nothing |
| A4 | Events | The living mat | done 2026-11-20 | 5 (T-602 to T-606; T-253 widened) | 0 | fine as is: any event at any time | removed at once when marked; leaves with no reason given; a buff held in the hand stays; unworked reported as time up; Fish Shoal fished by another model |
| A1 | Placing, reach and removal (A3 merged in) | The living mat | done 2026-11-20 | 6 (T-607 to T-612; T-253 widened) | 0 | fine as is: no refund for a built building | arrival enemies skip the cap check but count; four removal gestures; a hero lets go when a Foundation is built; **from A2 (owner 2026-11-20): one no-room rule: wait, pay nothing, say so (T-598)** |
| A40 | Regions | The living mat | done 2026-11-20 | 5 (T-613 to T-617) | 0 | fine as is: a left Region stands still | another Region's mat stops while hero clocks and bounties run |
| A41 | Time away and saving | The living mat | done 2026-11-20 | 4 (T-618 to T-621; T-253 widened) | 0 | the time-away ruling settled (T-618) | **owner ruling 2026-11-20 (news told twice topic): time away is for a closed game or a sleeping PC; a minimised game keeps playing live; every time away opens the summary (T-506); settle how here**; a kill may count twice in the away summary (reasoned) |
| A8 | Fishing | Gathering | done 2026-11-20 | T-622, T-623 (group: T-622 to T-631) | 0 | interviewed as a group | **from A29: a rod's tier never gates or speeds fishing; T-515 leaves fishing tiers to this overhaul**; **owner direction 2026-11-20 (item sources topic): fishing needs an overhaul: a specific bait per fish or fish by area, tiers of fish each with its own bait, the player choosing the catch by place and gear; the owner may take it to the planning agent ([topic_item_sources.md](topic_item_sources.md))**; **owner ruling 2026-11-20 (silent moments topic): no fishing without bait, work stops with a speech bubble; settle the details here**; two fishing models (catch pool vs Shoal and Shrimp Coast); bait runs out silently, Bank only; **from A16 (owner 2026-11-20): out of arrows the hero leaves the fight and says so (T-573); fishing without bait should stop the same way**; **from A4 (owner 2026-11-20): the Fish Shoal fishes like other water, rich (T-604)** |
| A7 | Forestry | Gathering | done 2026-11-20 | T-626, T-630 | 0 | interviewed as a group | **owner ruling 2026-11-20 (wording drift topic): cut Saplings; trees turn into Stumps and respawn as full trees; settle how oak, fir and the Apple Orchard make new trees here**; Forests split: oak and fir plant Saplings, birch, maple, mahogany rest; only oak and fir Stumps need their Forest; **from A2 (owner 2026-11-20): Forests plant full Trees, Stumps grow straight into Trees (T-596); every wood gets a spawner Forest, the big refill Forest nodes retire, every Stump needs its Forest, a seedling per Tree (T-597)** |
| A6 | Mining | Gathering | done 2026-11-20 | T-624, T-627, T-628 | 0 | interviewed as a group | a vein starting to rest is silent |
| A9 | Farming | Gathering | done 2026-11-20 | T-625, T-629 | 0 | interviewed as a group | seed checked raw at sowing, paid at harvest; no seed sends the hero away with no badge; `wheat_sprout` beside the Field crop |
| A10 | Smithing | Making | done 2026-11-20 | T-632, T-635 (group: T-632 to T-636) | 0 | interviewed as a group | five stations carry both a cycle time and a Faster Station self-boost; inputs from Bank or floor; no room holds the ring at 100 % silently |
| A11 | Crafting | Making | done 2026-11-20 | in T-632, T-635 | 0 | interviewed as a group | |
| A12 | Cooking | Making | done 2026-11-20 | T-633 | 0 | interviewed as a group | |
| A13 | Construction | Making | done 2026-11-20 | T-634 | 0 | interviewed as a group | demolition is its own cycle (no speed-ups, XP or tool) |
| A14 | Alchemy | Making | done 2026-11-20 | in T-632 | 0 | interviewed as a group | rules only (owner, 2026-11-19): no content yet |
| A5 | The Shop | Making | done 2026-11-20 | T-636 | 0 | interviewed as a group | |
| A26 | Roster and XP | Heroes and the guild | done 2026-11-21 | T-641 (group: T-637 to T-642) | 0 | interviewed as a group | |
| A30 | Orders | Heroes and the guild | done 2026-11-21 | T-642 | 0 | interviewed as a group | |
| A36 | Items and the Bank | Heroes and the guild | done 2026-11-21 | T-638, T-639 | 0 | interviewed as a group | an item's effect shows only once worn |
| A38 | Quests and Limes | Heroes and the guild | done 2026-11-21 | T-637 | 0 | interviewed as a group | a moved Token counts as placed for quests (latent); bounty waits a lap when blocked |
| A39 | The world map and settling | Heroes and the guild | done 2026-11-21 | T-640 | 0 | interviewed as a group | arrival enemies with no room are lost, log only; settling can push the mat past the cap |
| A19 | Fletching | Specialist skills | done 2026-11-21 | T-643 to T-645 (one card, A19_A25) | 1 (concept_skill_identities.md) | interviewed as a group | **from A16 (owner 2026-11-20): Fletching makes bows and arrows now, by the approved content_fletching.md (T-572); this session settles the rest of its identity** |
| A20 | Faith | Specialist skills | done 2026-11-21 | T-643 to T-645 (one card, A19_A25) | 1 (concept_skill_identities.md) | interviewed as a group | |
| A21 | Summoning | Specialist skills | done 2026-11-21 | T-643 to T-645 (one card, A19_A25) | 1 (concept_skill_identities.md) | interviewed as a group | |
| A22 | Enchanting | Specialist skills | done 2026-11-21 | T-643 to T-645 (one card, A19_A25) | 1 (concept_skill_identities.md) | interviewed as a group | **from A17 (owner 2026-11-20): build the Enchanting plan now, amended (wands, staffs, tomes as weapon kinds; Motes for crafting and casting, T-577, T-579); this session settles the rest of its identity** |
| A23 | Crime | Specialist skills | done 2026-11-21 | T-643 to T-645 (one card, A19_A25) | 1 (concept_skill_identities.md) | interviewed as a group | |
| A24 | Taming | Specialist skills | done 2026-11-21 | T-643 to T-645 (one card, A19_A25) | 1 (concept_skill_identities.md) | interviewed as a group | |
| A25 | Science | Specialist skills | done 2026-11-21 | T-643 to T-645 (one card, A19_A25) | 1 (concept_skill_identities.md) | interviewed as a group | |
| A42 | Notifications | Telling the player | done 2026-11-20 (6 tickets, 0 concept docs, by topic) | T-496, T-497, T-501, T-503, T-506, T-507 | | | interviewed 2026-11-20: silent moments ([topic_silent_moments.md](topic_silent_moments.md), T-496 to T-499), wording drift ([topic_wording_drift.md](topic_wording_drift.md), T-500 to T-503), hover vs card ([topic_hover_vs_card.md](topic_hover_vs_card.md), T-504, T-505), news told twice ([topic_banners_twice.md](topic_banners_twice.md), T-506, T-507) |
| A43 | Cards, badges and bars | Telling the player | done 2026-11-20 (17 tickets, 0 concept docs, by topic) | T-488 to T-495, T-498 to T-500, T-502, T-504, T-505, T-508 to T-510 | | | interviewed 2026-11-19: time display ([topic_time_display.md](topic_time_display.md), T-488), chances ([topic_chances.md](topic_chances.md), T-489 to T-491), effect wording ([topic_effect_wording.md](topic_effect_wording.md), T-492 to T-495); 2026-11-20 hover vs card ([topic_hover_vs_card.md](topic_hover_vs_card.md), T-504, T-505), item sources ([topic_item_sources.md](topic_item_sources.md), T-508 to T-510) |

## Groups

Approved by the owner 2026-11-19, in this order. A group is **ready to
brief** once all its systems are done; the planning agent then briefs its
tickets together.

| # | Group | Systems | State |
|---|---|---|---|
| 1 | Effects | A37, A29, A27, A28 | **briefed 2026-11-21** (briefs 730, 735)|
| 2 | Combat | A31, A33, A32, A34, A35, A15, A16, A17, A18 | **briefed 2026-11-21** (briefs 740, 750)|
| 3 | The living mat | A2, A4, A1 (with A3), A40, A41 | **briefed 2026-11-21** (briefs 760, 765)|
| 4 | Gathering | A8, A7, A6, A9 | **briefed 2026-11-21** (briefs 770)|
| 5 | Making | A10, A11, A12, A13, A14 (rules only), A5 | **briefed 2026-11-21** (briefs 770)|
| 6 | Heroes and the guild | A26, A30, A36, A38, A39 | **briefed 2026-11-21** (briefs 780)|
| 7 | Specialist skills | A19 to A25 | **briefed 2026-11-21** (briefs 780 (T-644 waits on concept_skill_identities))|
| 8 | Telling the player | A42, A43 | **briefed 2026-11-21** (briefs 790, 795)|
| 9 | Look and information consistency (owner 2026-11-28) | every Token and screen: outlines, bubbles, hover, cards, bars, side screens; card [G9_look_and_information.md](G9_look_and_information.md), read at `audit-build-2` | **briefed 2026-12-06** (briefs 1160, 1170, 1180; T-928 to the writer): 19 tickets (T-910 to T-928; T-928 for the writer), 0 concept docs, 0 design pass notes; interviewed in nine topics the same day. Screenshot pages first for T-915, T-917, T-923, T-925. Two looks left to the eye-check `wave-1204` (the card's bar placement, the job area's grey) |
