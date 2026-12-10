# G9: Look and information consistency
*Read at tag audit-build-2 (19270360), 2026-12-06. Build:
`_builds/2026-12-06-queue-wave/Tabletop Guild.exe`. This is a group card, not
one system: every Token and screen, read for whether the same thing is shown
the same way. Starting rules: [concept_polish_pass.md](../concept_polish_pass.md)
section 1, briefs 970 and 1060, the first audit's topic files, and the terms
guide ([TERMS.md](../../reference/TERMS.md), owner 2026-12-01).*

*Nothing of this build is on `main` yet and the eye-check tab `wave-1204` has
no verdicts, so some looks may still change. Those are marked **moving** and
not judged here. Wording is the writer's and numbers are the balancer's:
wording findings are listed for the writer, not filed as faults.*

## In one paragraph

The polish pass did what it set out to do: no decorative outlines, one drop
bubble on hover, "Pick ..." bubbles, one card frame with Loot and Rare Loot,
Sell with amounts. What is left is not one fault but a pattern: **each part
of the screen grew its own way of saying the same thing.** A problem on a
Token is a yellow mark, a red outline, a red hero bubble and a gold hero-bar
line at once. A wait is a green bar on the mat, a gold bar on the card and a
text line further down, in three time spellings. White outline means four
things. Items say a lot in the Bank and only their name everywhere else. The
side screens each close, title and scroll their own way. Nine topics below,
biggest first.

## What the polish pass already covers (not re-filed)

| Rule | State at the tag |
|---|---|
| Every Token moves (970 P1) | Built. |
| The hover moment: 0.4 s, float, name below, skill and level, reach, no badges (970 P2, 1060 H1) | Built as amended. |
| One drop bubble, the most likely drop, on hover; none on camps, spawners, enemies (970 P3) | Built. Edge cases in topic 6. |
| No decorative outline at rest (970 P3) | Holds. Two always-on outlines for the owner to judge in topic 3. |
| Loot, then Rare Loot collapsed with its chance; gold Rare! (970 P4) | Built. |
| One target selector with auto-pick (970 P5) | Built. Its button reads "Change Target" in title case (writer). |
| One card frame, scene behind card and name band, numbers then the choice, dial last, Demolish an icon (970 P6) | Built. The countdown strips sit above the numbers: **moving** (open eye-check question). |
| Sell amounts, starts on Half, every sale confirms, shared with Use (970 P7) | Built. The presets read "1", "50%", "All -1", "All" (writer). |

## What the player sees, and where it disagrees

### 1. Something is wrong: four signs that don't agree

- **On the Token**: a "!" in the centre, yellow for "waiting" (missing
  inputs, too few charges, nothing chosen, guarded) and red for "can't" (no
  room, no tool, level too low). It has **no words and no hover**: the reason
  is only on the card.
- **Around the Token**: a red outline for *any* work problem, so a yellow
  "!" sits inside a red outline. Spawner and growth problems (needs items,
  no room, no Forest) get the "!" but never the outline.
- **Over the hero**: missing inputs, bait, arrows or seed put a **red**
  "Needs Coal" bubble on the hero. A missing tool or too-low level puts
  nothing on the hero.
- **On the hero bar**: the same problem reads "Iron Forge: Needs Coal" in a
  **gold** bubble, on hover only.
- So missing Coal is yellow, red, red and gold on one screen, and bait,
  arrows and fish level mark the hero but not the Token while tool and level
  mark the Token but not the hero.
- A hero whose job is gone wears the same yellow "!" as a Token (bobbing,
  with a "Needs a job" hover); the hero bar calls the same hero "Idle".
- A Bank that is full leaves no sign on any Token or hero, only a banner.

### 2. Waiting for time: three places, three spellings

- **On the mat** a countdown bar sits under a recharging node, a regrowing
  Stump, a fishing spot and an event. It uses the work bar's green and
  **fills**, with a clock: `2:10`.
- **On the card** the same wait is a strip at the top with a gold bar and
  the same clock; other waits (Guild Hall loot, a shrine's lit time, a Field
  waiting to sow, demolition waiting) are text lines in "Events" further
  down, spelled `4m 57s`.
- **A shrine's bar** on the mat is gold and **drains**, spelled `4m 57s`.
  The work bar beside it shows the cycle's length, `3.0s`, which does not
  count down.
- **No countdown on the mat** for: a growing Sapling, a Field's crop, a
  spawner's next spawn, a wait that is paused or stopped.
- A paused or stopped strip prints the code's own word, lowercase "paused"
  or "stopped", where the time would be.
- The first audit ruled that a Token's hover shows every timer and stuck
  reason the card has (T-504, T-505). That hover plate no longer exists: the
  hover is the name and skill line only, and the mat countdown took over
  part of its job. Stuck reasons are now on the card and the hero bar only.
- Two owner rulings on spelling time now disagree: the first audit's
  compact `34s`, `4m 57s` (T-488, built) and the terms guide's "54 s",
  "2 min", "never 54s". Clocks (`2:10`) were to leave the game entirely.

### 3. Outlines: one colour, several meanings

- **White** is: hovered; the job of a hovered or open hero; a booster link
  while dragging; a Search match. They cannot be told apart.
- **Only one outline shows.** Order: green "a carried hero can work here",
  then gold "card open", then white, then red. So a Search match or an open
  card hides a Token's red alert, and while a hero is carried every workable
  Token loses its alert outline.
- **Selected** is gold on a Token, white on a hero, white on a Bank tile and
  a map cell.
- **A second layer** (tutorial target, Token Summary row, banner hover) draws
  a thicker gold line by another method; tutorial and Summary look identical.
- **Always on, for the owner to judge**: the blue ring on a summoned worker;
  the item outlines on Hall stars; the 1-frame white blink each finished
  cycle.
- **Greying** has its own numbers in every place: a resting node, the job
  area, a limping hero, a Search non-match, a protected Token in Demolish
  mode, an unaffordable Shop row, a locked star. The job area greying is
  **moving** (check 35).

### 4. Hover: three speeds, uneven depth

- A mat Token waits 0.4 s; a mat hero's name 0.15 s; everything off the mat
  is instant.
- A Token and an enemy show a line under the name (skill and level; style
  and level). **A hero shows the name alone**: no level, no task. What a
  hero is doing is only on the hero bar's hover.
- An enemy at rest shows its health only on hover, even when hurt.
- **Items**: the Bank tile has the full tooltip. An item in a hero's slot
  shows a line only when something is wrong. Card rows, recipe outputs, Shop
  prices and fight-window elixirs show the name only. Loot on the mat and the
  drop bubble never name the item. Inside the Bank tooltip the effect names
  cannot explain themselves (a tooltip cannot be hovered).
- A Hall star has no tooltip, only its rank.

### 5. The Token card

- **One order for every kind.** Six layouts are named in code; all six are
  the same list. Kinds differ only in which sections they have.
- **An enemy's health bar** on its card is a flat orange-red bar with the
  number beside it; everywhere else health is green, amber or red with the
  number on the bar.
- **Reach** is a number on camps only; stations, boosters, Hideouts and
  Laboratories also act within reach and show none.
- **A level need** is a "Level" cell on most cards, "Crime 12" under a
  Hideout's camp, a bare number on fish rows, "Needs Forestry 99" on
  landmarks.
- **The working hero** has no row: they appear as a face chip among the
  effect badges, and only if they bring effects.
- A greyed Demolish bomb sits on every enemy card.
- An older, fuller enemy card (hit, moves, resistances) is still in the code
  and drawn nowhere. An enemy's hit, speed and resistances show only inside
  a fight's window.

### 6. Bubbles and floats

- **Overlap.** A timed callout ("Needs Pickaxe", "! Spawned Oak Tree", an
  effect's name) and the drag marks are placed without knowing a "Pick ..."
  or drop bubble stands on the Token, so they can cover it.
- **Drop bubble edge cases.** A Token whose only loot is its rare table
  shows no bubble. Ties go to the first item written
  (Scrap Heap shows the Rusty Woodaxe of three at 10%). A shrine shows none
  (its prayers give no item). Once picked, a Hideout, Laboratory, shrine and
  Foundation show nothing at rest or on hover to say what they are set to.
- **Work and combat floats differ.** Fight numbers splash on the fighter and
  hold still; work bonuses ("+2", "Rare!", "Giant!") rise off the Token in a
  smaller font and another green.
- **No float** for ordinary loot, XP or coins on the mat.

### 7. The side screens as a family

- **Closing.** Click-outside closes the hero panel, Token card and
  Encyclopedia; not the Bank, Shop, Atlas, Hall or Guidebook. The Hall's sky
  and the away summary have no X.
- **Opening.** Left-click a Bank tile; left or right-click a hero-bar hero;
  right-click only for a Token or a mat hero.
- **Titles** come in six styles, tabs in four, search boxes in three.
- **Scrolling**: the Bank grid uses the browser's scrollbar; the rest use
  the game's arrow list.
- **Icons**: the Bank's toolbar, the equipment slot marks, the hero Edit
  button and the nav bubbles use plain line icons, not pixel art.
- **One stack, two numbers**: `1.2k` on the Bank tile, `×1,234` in its
  tooltip and drawer. Prices read `1.2k/5k` in the Shop and Hall, `3/5` raw
  on a card's Requires, with commas in the recipe list.
- **Confirming.** Selling confirms; demolishing, unequipping, a Hall
  upgrade, settling and travelling do not.
- **Empty and locked** read: "Nothing ...", "No ...", "None", "–", "Bank
  empty", "Locked", "???", "Out of reach: ...". An empty Bank says "Bank
  empty" in the grid and "The Bank is empty" in the drawer beside it.

### 8. States with no sign on the mat

A spawner counting to its next spawn, or full; a Field's crop growing (the
art changes, no time); charges left; a boosted or boosting Token at rest; a
station's second recipe (progress or problem); an enemy hurt between fights;
standing statuses on a hero or enemy; a boss; a wounded hero's healing time;
a hero idle after their 5 s bubble; a hero waiting for a resting node.

### 9. Wording, for the writer (against the terms guide)

Not filed as faults: the writer's pass has not reached this wave.

- "Item Bank" (panel title, nav) vs "Bank" everywhere else.
- "Pick Recipe" on the mat, "Choose a recipe" on the card, "No recipe
  chosen", "Change recipe"; "Pick Target" vs "Choose a camp to rob".
- Card choice headings "Summon", "Steals from" (the terms guide: summon,
  heist; the 29 Nov ruling: Calls, Robs).
- "Recharging", "Regrowing", "Won't regrow", "Leaves the mat", "exhausted",
  "used up", "Depleted" (the terms guide holds these for the lifecycle
  session).
- "Token cap full" vs "mat full" vs "The mat is full."; "Token" in player
  text at all.
- "Needs a job" / "I need a job." vs "Idle"; "HP" vs "health"; "Requires" vs
  "Needs"; "Inventory", "loadout", "gear", "equipment" for one grid.
- "Tier 3 Fishing tool", "Sort by type, then tier" (the terms guide keeps
  the type line; the older rule said no tier labels).
- "Lifetime Collected", "Sell Selected", "No Room!", "{enemy} Defeated"
  (sentence case).
- "x3" and "x1.5" with a letter x; "All -1" with a hyphen; "heals 5 every
  10 s"; "XP/h" vs "+N/hr".
- Most mat and card strings are typed in the code, not in the text file the
  writer edits.

## What the owner controls in the CMS

Almost nothing here: these are the game's own rules for drawing. Content
decides which signs can appear (a Token's skill gives the line under its
name; its outputs give the drop bubble, the first written winning a tie; a
resting sprite replaces the grey; card art replaces the skill's scene).

## Where it differs from the earlier rulings

- T-504, T-505: timers and stuck reasons on the idle hover. Gone; see 2.
- T-488: one compact time spelling, clocks leave. Clocks are back on the mat
  countdown and the card strips; the terms guide spells time another way.
- 29 Nov "numbers first": the strips come first (**moving**).
- 29 Nov "Crime target shows just the % chance to get caught": the camp's
  "Crime 12" still shows under its name.

## Try this (in the tagged build, with the QA panel)

1. **One problem, four signs.** Send a hero to a Smelter with a recipe and no
   ore in the Bank. Look at the Token ("!" colour, outline colour), the hero
   (bubble colour), then hover the hero on the hero bar.
2. **Tool vs inputs.** Send a hero with no Pickaxe to a vein. Compare with 1:
   who carries the sign now?
3. **The silent mark.** Rest the mouse on a "!" on a Token, then on a hero's
   "!" if one shows (a hero whose Token has gone for good).
4. **Three countdowns.** Empty a vein and watch the bar under it; open its
   card and find the same wait; then open the Guild Hall's card and find
   "Next loot". Light a shrine if you have one: which way does its bar run?
5. **White.** Type a node's name in Search, then hover another node, then
   hover a hero: can you tell the three whites apart? With Search on, does a
   Token with a problem still look like it has one?
6. **Hover speeds.** Sweep the mouse over a hero and a Token side by side;
   then compare what each tells you.
7. **One item, five places.** Hover the same item in the Bank, in a hero's
   slot, in a card's Loot, in the Shop's price and as loot on the mat.
8. **Cards.** Open a vein, a station, a Field, a Hideout or Laboratory, a
   camp and an enemy in turn: is the order what you expect on each? Look at
   the enemy's health bar against the one over its head.
9. **Covered bubbles.** Place a station with nothing picked beside a
   spawner, or drag a hero over it: does anything cover "Pick Recipe"?
10. **Closing.** Open the Bank, Shop, hero panel, Encyclopedia and a Token
    card; click on the mat each time. Which ones close?

## Owner feedback (2026-12-06, interviewed topic by topic)

### Topic 1: when something is wrong

- **No problem outline.** The red alert outline goes; an outline is never how a problem is told.
- **The reason stands in a speech bubble on the Token, at rest**, like "Pick Recipe" (owner: "We have the speech bubble that will verbalize it. Needs Ore, Pick Prayer, etc."). The wordless "!" goes.
- **Every reason that stops work is told the same way** (inputs, tool, level, skill, bait, arrows, seed, room, charges).
- **Tokens with no hero there** (a spawner needing items or room, a Stump with no seedling or Forest, a Field with no seed, a Token a flag skipped for a tool) wear the same bubble. The 8-second repeating callout goes.
- **One bubble, on the Token**, while the hero stands at it; the hero speaks alone only when away from the Token.
- **It stays until solved.** No dismissing, one bubble a Token (the worst problem).
- **Two tones everywhere** (bubble, hero bubble, hero bar, card line): gold for waiting (clears by itself when something arrives), red for can't (nothing happens until the player acts).
- **An idle hero wears a gold "Idle" bubble** at rest until given a task. "Needs a job", "I need a job." and the hero's "!" go.
- **The hero bar stays hover-only**; its tone follows the problem's own.
- **A full Bank**: loot drops on the mat; **hovering that loot pops a "Bank full" bubble**.
- **Floor loot, changed** (owner): hovering gives the loot a **white outline**; resting 0.4 s shows **its name**; the **flight to the Bank starts when the pointer leaves**.

### Topic 2: waiting for time

- **Time spelling**: anything ticking or beside a bar is compact (`4m 57s`, `34s`, `2.5s`); sentences and item lines follow the terms guide ("54 s", "2 min"). **Clocks (`2:10`) leave the game.**
- **Wait bars on the mat show only on hover** (with the 0.4 s moment), in **their own colour, draining**. The green work bar stays at rest, with the cycle time beside it as today.
- **Waits that get a hover bar**: recharging, regrowing, leaving, a shrine's lit time, and added: **a Field's crop, a spawner's next spawn, the Guild Hall's next loot**.
- **On the card every wait is a bar** in the one block, running or held; a held one says why in words in its tone, never "paused" or "stopped". Events keeps only facts with no clock.
- **A new bar style, picked from a screenshot page first** (owner: "I think we need a better style for timer bars. Showing the time overtop of the bar is preferable." and "I'd like a chroma on white effect for work bars").
- **The bar page shows**: the work bar as a **white bar with the rainbow shimmer** the mat's names have; **the time on the bar, for every bar with a time** (as health bars carry 19/24); candidate colours for the draining wait bar.

### Topic 3: outlines

- **White means pointing**: the thing under the mouse and what it points to (a hovered hero's Token, a booster link).
- **A Search match has no outline**: matches stay bright, the rest dims.
- **Gold means open or picked, everywhere**: Tokens, heroes, Bank tiles, map places.
- **Nothing is outlined or flashes by itself.** The summoned worker's blue ring, the Hall stars' item outlines and the white blink each cycle (with the echo ring) all go.
- **One "look here" outline** for the tutorial's target, a hovered Token Summary row and a hovered banner: the thicker gold line, drawn by the same method as the others, above hover and selection.
- **Two shared greys**, picked from a screenshot page: one for resting or recovering (it comes back), one darker for can't be used now (locked, unaffordable, protected, unmet). The job area's grey is not part of this.

### Topic 4: hovering

- **Heroes on the mat take the same 0.4 s moment as Tokens**; panels stay instant.
- **Under a hovered hero's name: what they are doing**, the hero bar's own line ("Working: Oak Tree", "Healing 3m 12s", "Idle").
- **A hurt enemy shows its health bar at rest** until healed, like a hero.
- **The full item tooltip everywhere an item is drawn** in a panel or card, a hero's slots included (with the slot's own note added). Loot on the mat keeps the name-on-rest of topic 1.

### Topics 5 and 6: cards and bubbles

- **No hero row on the card, and the face chip goes** (owner: "I don't even see the face chip, don't need it"). A hero's effects stay as ordinary effect badges.
- **Nothing about enemies, loot or Tokens is hidden** (owner: "Full enemy stats are always shown. We no longer have hidden information about enemies, drops, or tokens."). Ends: an enemy's kinds hidden until fought; locked recipes shown as "???"; and the Encyclopedia shows every entry from the start.
- **The fight window opens for any enemy**, in a fight or not, from a button on its card (its side filled in, no hero, no log). The card itself stays light (the 29 Nov ruling stands). The unused old enemy card is removed.
- **The hover bubble shows what a Token is working toward**: a Hideout's camp, a Laboratory's kind, a Foundation's building, a shrine's prayer, as well as a producer's most likely loot.
- **Pops on the mat are one family with two motions**: one font, sizes and colours for fights and work (gold for Crit!, Rare!, Giant!; one green for a gain); fights splash, work rises. From a screenshot page.

### Topics 7 to 9: side screens, unseen states, wording

- **Closing**: every screen has the X at top right and closes on Esc; small floating things (a Token card, the hero panel, a menu) also close on a click outside; big screens (Bank, Shop, Atlas, Hall, Encyclopedia, Guidebook) do not.
- **Right-click always inspects**: Token card, hero panel, an item's drawer. Left-click keeps its own job per place; a slot's right-click unequip moves.
- **One kit for all screens** (titles, tabs, search, scroll arrows), from a screenshot page; the plain line icons go on the owner's art list.
- **Counts**: short on tiles and pills with the full number on hover; full with commas where there is room; copies `×3`; have and need `have/need`.
- **Confirming**: settling a place asks first. Demolish, Hall stars, unequip and travel stay as built.
- **States with no sign on the mat**: none added. The card and the fight window are enough.
- **Wording**: the list goes to the writer, after the director moves the typed strings into the text file. Nothing ruled on words here.
- **Small calls accepted**: the enemy card's health bar matches the others; the Demolish bomb is hidden on enemy cards; callouts and drag marks stay clear of a Token's bubble.
- **Fully explored** (owner: "Yes: file it").

## What it became

All blocked on the audit group "look and information", for the planning
agent to brief together.

- **T-910**: a problem speaks in a reason bubble on the Token; the "!", the red alert outline and the repeating callout go.
- **T-911**: two tones for a problem everywhere; a gold "Idle" bubble on a hero with no task.
- **T-912**: floor loot on hover (white outline, name at 0.4 s, flies on leave, "Bank full").
- **T-913**: time compact on counters, the terms guide in lines; clocks leave.
- **T-914**: waits on hover in their own draining bar (Field crop, next spawn, Hall loot added); on the card every wait is a bar.
- **T-915**: the bar screenshot page (white shimmer work bar, time on the bar, wait colours).
- **T-916**: outlines: white points, gold is open, one look-here outline, nothing by itself.
- **T-917**: two shared greys, from a screenshot page.
- **T-918**: heroes at 0.4 s with what they are doing under the name; a hurt enemy's bar at rest.
- **T-919**: the full item tooltip everywhere an item is drawn.
- **T-920**: nothing hidden; the fight window opens for any enemy; the unused enemy card removed.
- **T-921**: card small fixes (face chip, enemy health bar, bomb on enemy cards).
- **T-922**: the hover bubble shows what a Token works toward; nothing covers a Token's bubble.
- **T-923**: pops one family, two motions, from a screenshot page.
- **T-924**: closing rule, right-click inspects, Settle confirms.
- **T-925**: one kit for the side screens, from a screenshot page; icons to the art list.
- **T-926**: one rule for counts.
- **T-927**: the mat's and card's typed strings move into the text file.
- **T-928** (writer): the wording list.
- **Fine as is**: a drop-bubble tie shows the first item written; a Token with only a rare table shows no bubble; reach is a number on camps only; no new mat signs for the unseen states; demolish, Hall stars, unequip and travel do not confirm; the work bar keeps the cycle time.
- **Left to the eye-check** (`wave-1204`): where the card's bars sit against the numbers; the job area's grey.
- **For the planning agent when briefing**: T-910 amends T-799 and replaces T-505's hover reasons; T-914 amends 1140 L3; T-913 settles T-488 against TERMS.md (note it there); T-920 extends the 29 Nov card ruling (the card stays light, the stats open from it); screenshot pages come first for T-915, T-917, T-923, T-925.

## Evidence

Checked by the auditor at the tag unless marked *(reader)*: reported by a
read-only reader with the line given, not re-read. Paths under `src/`;
`board/` is `ui/components/board/`.

- One outline, the order; white for hover, job, booster, Search → `board/spriteOutline.js:17-23`, `board/MatToken.jsx:441-443`
- Red outline for any alert → `board/MatToken.jsx:443` (`alert: !!alert`); alert is the work alert only → `board/useTokenDetail.js:38`
- Mark colours per problem → `board/problemMark.js:32-52`; one mark, red beats yellow → `:88-101`
- The mark has no tooltip → `board/ProblemMark.jsx:5-8, 17-33`; the hero's has → `board/MatHero.jsx:125-149` *(reader)*
- A choice alert is raised only for a hero already on it → `systems/board/BoardRunner.js:838-846`; the "!" withheld for a choice → `board/TokenBubbles.jsx:220`
- Hero's "Needs {item}" in the can't tone → `board/heroNeeds.js:154-161`; hero bar tone for "must act" is attention (gold) → `dock/DockHeroFigure.jsx:344`
- Bait, arrows, fish level on the hero only; tool, level on the Token only → `board/heroNeeds.js:183-229`, `systems/combat/Ammo.js:185-196`, `board/problemMark.js:32-52` *(reader)*
- Mat countdown: which waits, running only → `board/nodeCountdown.js:51-69`; fills, clock text → `board/WorkBarLayer.jsx:208-218`
- Clock spelling, raw state word, strip kinds → `board/statusStrip.js:17-30, 36-47`
- Work bar green, blocked grey, shrine gold → `tailwind.css:714-731`; shrine drains, `4m 57s` → `board/litBar.js:26-40` *(reader)*
- Card: one order under six names, strips first → `board/cardLayouts.js:33-49`
- Enemy card health bar → `board/TokenCard.jsx:232-244`; mat tones → `board/healthBar.js:7-23` *(reader)*
- Choice headings → `board/tokenCard.js:688`, `board/HideoutCard.jsx:49`; target button → `board/hideoutCard.js:124`, `board/laboratoryCard.js:123`
- Unused enemy card → `ui/components/combat/EnemyCard.jsx:36`, `ui/components/combat/fightView.js:471` (no caller outside tests)
- Hover rests 150 and 400 ms; the Token's moment on the longer one → `board/hoverRest.js:4-11`, `board/MatBoard.jsx:106-118`
- A hero's name with no line under it → `board/MatHero.jsx:429`
- No idle hover plate → no `idlePlate.js` or `workPlate.js` in `board/` at the tag
- Drop bubble: who never, tie rule, rare table unread → `board/dropBubble.js:28-43, 71-74, 92-110`; Scrap Heap's three at 10% → `data/tokens.json`
- "Pick ..." words → `board/hoverMoment.js:26-34`; card's "Choose ..." → `board/problemMark.js:147-161`
- Callout placement ignores a Token's bubbles → `board/CalloutLayer.jsx:39-53`; drag marks → `board/OrderDragLine.jsx:172-182` *(reader)*
- Floats → `board/fx/fightFloats.js:57-85`, `board/fx/matFx.js:117-143, 544-555` *(reader)*
- Bank tile: full tooltip, compact count → `drawer/BankTab.jsx:408, 433` (`ui/components/drawer/`); effect names not hoverable in a tooltip → `drawer/ItemInfo.jsx:153-156, 187`
- Hero slot tip only when missing, unmet or dosed → `dock/DockEquipmentGrid.jsx:217-219`
- "Item Bank" → `drawer/BankDrawer.jsx:22`; "Bank empty" vs "The Bank is empty" → `drawer/BankTab.jsx:316`, `i18n/en.json:209`
- Presets "1", "50%", "All -1"; "Lifetime Collected"; "Sell Selected"; "Tier {tier} {skill} tool"; "x{count}" → `i18n/en.json:198, 212, 223-225, 299, 861`; "x1.5" → `drawer/healthTip.js:22`
- Side screens' closing, titles, tabs, scrollbars, confirms → the items reader's table, `drawer/BankDrawer.jsx`, `drawer/ShopPanel.jsx`, `dock/HeroDrawer.jsx:58-89`, `base/GIModal.jsx:90-113` and the screens named there *(reader)*
- States with no mat sign → the state reader's table over `board/TokenBubbles.jsx`, `board/nodeCountdown.js`, `board/MatHero.jsx`, `ui/components/combat/FightPanel.jsx` *(reader)*
- Greying treatments → `tailwind.css:401-409`, `board/taskRing.js:11-24`, `board/MatHero.jsx:13`, `styles/components.css:90-92` *(reader)*
