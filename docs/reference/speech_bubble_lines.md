# Speech bubble lines — every line a hero or a Token says on the mat

*The owner's list of every speech bubble: what it says and when. Cut to the owner's keep list on
2026-12-09 (brief 1210 Q1, T-941): the mat talks less. Tell us what to add, remove or reword.*

**How to read this.** Words in `{curly brackets}` are filled in by the game, e.g. `{token}`
becomes "Oak Tree". The game shows bubble text in capitals if the all-caps setting is on. Every
line's words are in `src/i18n/en.json` (none in `data/*.json`); the writer owns their wording
([TERMS.md](TERMS.md)).

Where the switches live (for whoever changes them): a hero's moments in `MOMENT_SPOKEN`
(`src/ui/components/board/heroSpeech.js`), a hero's waiting lines in `heroNeeds.js`, the mat's
popups in `CalloutLayer.jsx` (`callouts.js`), a Token's reason bubble in `problemMark.js`.

---

## 1. Over a hero

| Line | When it appears | How long |
|---|---|---|
| **Idle** (gold) | A hero with no task: at the Guild Hall, at a spot they were sent to, or their ordered Token gone for good. | Until they are given an order. |
| **Needs {Skill} {level}** (red), e.g. "Needs Fishing 30" | The fish at their water are above their level. | Until hovered or clicked, or they go back to work there or get another order. |
| **Needs {item}** (gold; red for bait or arrows they do not carry), e.g. "Needs Coal" | Their work stops for want of an item. Said by the hero only away from the Token; standing at it, the Token says it for both. | Until hovered or clicked, the item is within reach again, or another order. |
| **{status}!**, e.g. "Venom!" | A status lands on the hero in a fight, over their health bar. | About 2 seconds; one line per status. |

A level-up is not a line: the skill's icon and number float over the hero (`levelUpFloats.js`).
A meal or drink taken shows its icon in a small "used" bubble ("+5 ♥", an elixir's name).

## 2. On the hero bar

| Line | When it appears |
|---|---|
| Equipped {item} / Equipped {item} ×{count} | An item dropped on a hero's slot is equipped. |
| Can't equip {item}. {reason} (red) | A drop on a hero's slot is refused. |
| Unequipped {item} | An item handed from one hero to another leaves the first. |

Each stands about 3 seconds, one per hero (a newer one replaces it).

## 3. Over a Token (the mat's popups)

Quick popups in the speech frame: they appear over the Token, hold about 2 seconds and fade.
Nobody says them; they are drawn by the mat (`CalloutLayer`).

| Line | When it appears |
|---|---|
| **Spawned {token}!**, e.g. "Spawned Goblin!" | A spawner makes a Token, over the spawner, as it lands. The Guild Hall says it for a new quest. Not during a catch-up. |
| {token} exhausted, e.g. "Copper Vein exhausted" | A Token ran out of charges and rests, to come back later. (Its word is the writer's to settle, T-928.) |
| {token} / {token} built, e.g. "Oak Tree", "Smithy built" | A Token has just become another: grown, grown back, turned or changed by a rule; a Foundation's build finished. |
| Demolished {token} | Where a demolished Token stood. |
| Refunded {items}, e.g. "Refunded 2 Planks" | Where a Foundation handed back to the Shop stood. |
| {effect name} | A named effect fires on a Token (a bonus drop, a boss's rule); above an enemy's health bar in a fight. |
| {move} / {status}!, e.g. "Shiv", "Burn!" | In a fight, over the enemy's health bar: its special move, or a status landing on it. |
| +{xp} {kind} mastery | A Laboratory studies a Token, over the Token studied. |
| {reason} (red) | A refused drop or action, at the spot aimed at or over the Token involved ("Needs Pickaxe", "Guild Hall cannot be removed from the playmat."); a Token a shrunk mat left crowded. |

The "-1" / "+50" charge number is not a popup: it rises from the Token's charges corner.

## 4. A Token's own bubbles

- **The reason bubble** (brief 1160 P2): one bubble over a stopped Token at rest, the worst of its
  problems: **gold** while it waits (clears by itself), **red** while it can't (the player must
  act). "Needs Copper Ore", "Needs Pickaxe", "Needs Mining 50", "No room", "Token cap full",
  "Guarded", "Fully mastered", "Can't be built here", "Too few charges left". The Token card's line
  says the same in full. A resting Token is drawn greyed, with no bubble.
- **The Pick bubble**: a station, shrine, Field, Foundation, Hideout or Laboratory with nothing
  chosen shows its skill's icon in a gold bubble, no words ("Pick Recipe", "Pick Building", ...
  remain only as its accessible name). Clicking it opens the card on its list.
- **The hover bubble**: resting on a Token with a recipe chosen shows its output; loot on the mat
  says "Bank full" when the Bank cannot take it.

## 5. Not said any more

Cut by the owner on 2026-12-09 (brief 1210 Q1), with their words and code:

| Was | Said where |
|---|---|
| Nothing to work here. / Nothing to fight here. | Over a hero going idle at their job (a War Camp's own words). The Idle bubble shows a hero with no task instead. |
| Waiting for {enemy}. | Over a hero going idle beside a fight, or a Token, another hero holds. |
| Recovered, ready to work! | Over a hero back from a wound. |
| My {item} broke! | Over a hero whose tool or weapon broke. The Token they stopped at still says "Needs {tool}" in red, as does the hero bar's line; the away summary lists what broke. |
| No {fish} here | Over a hero whose lure names no fish of their spot. |
| {enemy} Defeated | Over the hero who beat an enemy. The fight's banner still says Defeated. |
| {token} used up | A popup where a Token that ran out of charges stood. |
| {name} is spent | A popup where a Summoned worker out of charges stood. |
| Stole {items} from {camp} / Found nothing to steal at {camp} / Caught at {camp}! A guard stands on it | Popups over the camp robbed and its new guard. The Hideout's card still says the last theft. |

Retired earlier: the hero's problem lines ("I need Oak Wood to work Sawmill.", "My Mining level is
too low ..."; the Token's reason bubble says them, the record is `blockedText` in
`heroBubbles.js`), "I need a job." (the Idle bubble), and "Working at {token}." (kept in code,
switched off in `MOMENT_SPOKEN`).
