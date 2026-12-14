# UI presentation style

**Locked by the owner, 2026-10-07; extended 2026-10-13 (style guide interview).** Applies to every panel and overlay: the
hero bar and hero panel, Token inspection, the Shop, the Bank, the Token
Summary, tooltips. Layouts and positions are decided per feature in
[`docs/active/ui_rework_list.md`](../active/ui_rework_list.md); this page is
how information *reads* inside them.

The owner's complaint that started it: thick borders, boxes inside boxes, and
clunky labels like "LVL 03" where "3/99" says it better.

## Numbers

- **Levels read `3/99`.** Never "Lv. 3", "LVL 03" or "Level: 3".
- **No zero-padding** (`3`, not `03`) and **no word labels** ("Level:",
  "Charges:", "HP:") where an icon or the position already says it.
- **XP is a thin bar**; the exact number (`1,154 / 1,500 XP`) shows on hover.
- **A hero's HP on the hero bar and sheet: the numbers over a stepped pixel bar**
  (`VitalBar`; owner, 2026-11-02): a smooth fill on a plain black edge, no ticks
  (owner's pick, 2026-11-05). **Every HP bar is green, amber or red by health** (owner,
  2026-11-20, T-556; it replaces the one light red of 2026-11-10): green when healthy, amber when
  hurt, red when low, the thresholds picked at the eye-check; a hero's and an enemy's alike, on
  the hero bar, the Hero drawer, the fight window and its tabs, and over the fighters on the mat.
- **HP elsewhere is a bar**; the exact number shows on hover, except on the mat, where a fighter's bar is a small
  edition of the hero bar's, the same green, amber or red on a stepped black edge, its numbers written on it, `17/30` (owner's pick F,
  2026-11-05).
- Times read `34s`, `4m 57s`, `1h 15m`, `1d 4h`, from the one writer in `src/utils/Formatters.js`: `countdownText` (a running timer: rounded up, zero parts kept, `5m 0s`), `lengthText` (a fixed length: a grow time, a rest, a lap, a cycle, a swing: `2.5s`, `8m`) and `elapsedText` (counting up: a fight's length, playtime, time away: rounded down). No clocks (`4:57`). The save slot's Last saved stays in words. Thousands get separators (`1,154`).

## Frames

- **One frame per panel**: a single thin edge around the whole panel.
- **Rows are never boxed.** Inside a panel, separate sections with spacing or a
  faint divider line, not borders.
- No thick borders, no frames inside frames.
- **Full panels have a coloured pixel backdrop** (owner, 2026-11-05; brief 400): the Bank,
  Shop, the Hall's star panel, world panels, Settings, the Hero drawer, fight windows, the Encyclopedia's two opening pages and the
  away summary. Hard bands from the panel's colour at the top down to the frame's dark fill,
  each step dithered in whole art pixels, never a smooth gradient; text keeps its contrast on
  every band. Each starts from its nav bubble's colour: Bank gold, Shop green, Atlas and world
  blue, Encyclopedia lime, Settings red, Hall purple; the Hero drawer teal, fight windows rust, the away summary
  indigo. One shared piece: `PixelFrame`'s `backdrop` (colours in `panelBackdrop.js`).
  Tooltips, the top bar, bubbles and buttons have none.
- **The Token card wears its skill's scene instead** (owner, 2026-11-29; brief 970 P6, amending
  the line above, which listed the Token card among those with no backdrop): one 256 px picture
  per skill, drawn at a whole multiple behind the whole card, its name band included (the band
  is a see-through dark strip over it; the words keep their hard outline), a window of it
  between the band and the see-through panel. An enemy's and an enemy camp's card take their
  combat style's scene. A Token may name its own picture in the CMS (Card art). Until the owner
  draws a skill's scene a stand-in from the existing pictures stands in (`CARD_SCENES` in
  `tokenCard.js`); a drawing saved as `assets/backgrounds/skills/b_<skill>.png` replaces it.
- **The Token card's middle** (owner, 2026-11-29): the stat line first (never in the name
  band; no Charges cell, a count of charges reads among the Events), then the choice (recipe,
  crop, build, call, camp or kind: one face, a heading, the choice's output drawn large as its
  picture, apart from the Loot below, its Change button beside the picture under the name),
  then the rest, the mastery dial last. Demolish is an icon in the name band (a pixel bomb).
  The band holds Demolish, the Encyclopedia book (an open pixel book) and the close X. The card's
  name and its choice's name never wrap: the card widens from 320 px to at most 440 px, then
  cuts the name with an ellipsis (the whole name on hover). An enemy's card shows no combat stat block: the fight window has it.
- **Pixel frames: nine-slice pictures** (owner, 2026-10-09; research in
  `docs/active/research/pixel_borders.md`, demo approach B). A tiny 7×7
  picture (3 px corners, 1 px edge, 1 px centre, 1 px = 1 art pixel) drawn
  with `border-image` and `image-rendering: pixelated`. **Two styles**:
  **studs** on big docked panels (drawers such as Bank and Shop, the hero
  panel, sidebars) and **chamfer** on small floating ones (tooltips, info
  pop-ups, Token inspect, toasts). **One colour everywhere.** A **hard shadow
  under every panel**: a solid black copy 2 art pixels down-right, like a
  carried Token's. The demo's chamfer and stud pictures are the shipping art,
  not placeholders (owner). The drawn line stays 1 pixel (no thick borders).
  **One exception**: the Guild Hall's Upgrade drawer wears the studs **drawn in purple**
  (`ui-frame-studs-purple`; `ui-frame-chamfer-purple` stays for a small Hall pop-up; owner's
  pick F, 2026-11-06), so the night sky's screen reads as its own place.

```
+--------------------------+
| Aela          Fighter    |
| HP ====------            |
|--------------------------|
| [pick] Mining      25/99 |
| [axe]  Logging     12/99 |
| [fish] Fishing      3/99 |
+--------------------------+
```

## Labels

- **Icon + name + number**: `[pickaxe] Mining 25/99`. The icon is for
  scanning, the name so nobody has to guess.
  **One exception**: the Hero drawer's skills are icon and level in columns of
  four, with the name in the hover tip (owner, 2026-11-02; brief 570 D2).
- Icons are drawn crisp at whole-pixel scales (the owner noticed fuzzy skill
  icons in the Token inspection).

## Effect names (owner, 2026-11-11)

Effects that come from many sources (Stars, Buildings, gear, drinks) have **one
short name**, used the same way everywhere: Token and item badges, tooltips,
the CMS, the Encyclopedia, Limes's lines and the docs. A source's own name
(Keen Axes, Copper Mine) stays; the effect it gives is named here.

| Name | What it does | Stored as (`data/`) | Where its badge sits |
|---|---|---|---|
| **Speed** | A cycle takes less time | `WORK_TIME` (a time: negative is faster) | the Token |
| **Yield** | Each cycle gives a little more | `YIELD` | the Token |
| **Growth** | A depleted node comes back sooner: a vein's refresh, a Stump's regrowth, a Field's crop | `GROW_TIME` (a time: negative is faster) | the Token |
| **XP** | More XP from the work | `XP_BONUS` | the Token |
| **Double Loot** | A chance the whole cycle's output comes out doubled | `LOOT_MULT` | the Token |
| **Double Item** | A chance one named item comes out doubled | `DOUBLE_DROP` | that item's line on the drop table |
| **Preservation** | A chance a cycle uses none of its materials (ammo, Food, drinks, bait, recipe inputs) | `PRESERVATION` | the Token |
| **Refresh** | A chance a cycle uses none of the Token's charges, failed or not; at 100 it never runs out (a building, a shrine's Nature's Blessing, the Motherlode perk; Can't Run Out was folded into it, its retired `NEVER_RUNS_OUT` read as this on load) | `REFRESH` | the Token |
| **Lucky** | A higher chance on the Token's own rare drop table (a Vein's Gem) | `LUCKY` | the Token |
| **Giant Harvest** | A chance a gathering cycle's drops come in at ten times (brief 620) | `GIANT_HARVEST` | none: a mat celebration says it (owner, 2026-11-12) |
| **Efficiency** | A recipe needs fewer of an input | `INPUT_COST` (a cost: negative is cheaper) | the recipe's input |
| **Abundance** | A node comes back full with more charges: a vein refilled, a tree regrown, a Field ripe with more harvests (a brand-new node starts at its plain count) | `CROP_LOAD` | the Token |
| **Free Replant** | A chance a Field's last harvest sows again with no seed (Farming perk) | `FREE_REPLANT` | the Token (a Field) |
| **Better Catch** | A chance a bite lands the next fish up (Fishing perk) | `BETTER_CATCH` | the Token (a water) |
| **Recovery** | A defeated hero recovers sooner (owner, 2026-11-20) | `WOUND_TIME` (a time: negative is faster) | none: a Guild Hall star's rule |
| **Lap Speed** | The Guild Hall's lap comes round sooner (owner, 2026-11-20) | `PASSIVE_LAP` (a time: negative is faster) | none: a Guild Hall star's rule |
| **Attack Speed** | Each attack comes sooner (owner, 2026-11-20, audit A31) | `SWING_TIME` (a time: negative is faster) | none: an elixir's or an enemy's lingering effect |
| **Regen** | A hero heals faster out of a fight (from gear, perks and Guild Hall stars; no building yet) | `HP_REGEN` | none: listed on the hero's health hover |

**How an effect is written around its number (owner, 2026-11-19).** The name, then the number,
good always plus: `Speed +25%`, `Growth +10%`, `Abundance +1`; a chance plain (`Double Loot 10%`,
`Bird Nest 5%`), a multiplier with `×` (`Lucky ×1.2`). A building's Boosts list reads exactly like
the badge it causes, and a rule line (perks, Hall stars, gear, building rules, the CMS preview) leads
with the same words, then where or when: `Speed +5% on Mining Tokens`, `Lucky ×1.2 on nearby Vein
Tokens`. An inverted effect (a time or a cost) keeps its stored value and sign in `data/`; only the
words flip. An effect against the player keeps its name with a minus, in red (`Speed −10%`); a bad
chance reads plainly, in red (`Failure 5%`). An enemy's own buff reads with its plain sign in the
normal colour (an enraged Goblin: `Attack Speed +25%`). One writer for all of it:
`src/config/registries/effectWords.js`.

Bonus Drop (a source adds an item the Token does not make, such as
Birdwatcher's bird nests) keeps its name. The badges these names go on
are designed in [concept_effect_badges.md](../active/concept_effect_badges.md)
(brief 600): a row under the Token card's stats line in this table's order,
each hoverable for its sources; an item's effects sit on that item's line.

**Badges (brief 600, the owner's look A, 2026-11-11).** A badge is a **chip**: the effect's 8 × 8
icon at 2× and its number, on a dark well with a 2 px faint edge, no rounding. The Token card's chips
stand **under the stats line** (an enemy's under its combat line) as a **stat block three to a row**
(two rows on a busy card), in the table's order, the **Hero Effects** chip last with the working
hero's face; an effect at zero or one that cannot apply has no chip, and a Token nothing boosts has
no row. Numbers come only from the effect breakdown (`EffectBreakdown.js`), never summed in the UI:
a percent is signed (`+23%`), a chance plain (`8%`), a count signed (`+2`); green, red when it works
against, **gold** with a gold edge when a limit holds it, the chip then showing what counts. The
hover lists one line per source with its amount, then the total, then the limit note ("Held at the
limit: +80% of +95% counts"). An **item's chip** is the same at 1× with a 1 px edge, just before the
count on its line: Double Item on a Makes or Drops line, Efficiency on a Needs line (whose count is
the cost a cycle can take, rounded up). A rare drop table is its own **Rare finds** group under
Drops, its chance in the rare twinkle's colour and Lucky's chip on its heading (Lucky also sits in
the row); a click opens the finds with their odds. "Boosted by" is gone from the card: the hovers
name each source; a building's own Boosts list stays.

## Density

- **Tight and game-like**: one line per skill or stat, small but readable
  text, panels only as big as their content. Nothing stretched to fill space.
- Remember the owner's **All caps** setting: write labels so they still read
  well in capitals.
- **New UI keeps its words in the strings file**, `src/i18n/en.json`, read with
  `t('screen.key')`, never typed into the component, so the game can be
  translated: [`TEXT.md`](TEXT.md).

## Text sizes

- **Three sizes** in panels and menus: **title**, **body**, **small** (counts,
  hints). No in-between sizes; the Text size setting scales all three.
- Celebrations on the mat (a level-up number, a Region name reveal) may use
  one extra **display** size, and only there.
- **Name tags on the mat** (a Token's or hero's name) use `ui-text-name`, one step above
  the title size's default (18 px at the default Text size), read from the Text size setting.
- **The Region name in the mat's top bar** uses the display size too
  (`ui-text-bar-name`, owner 2026-10-23), over its banner with a hard 2 px
  black outline; so does the game's name beside the crest at the bar's left.
- **The top bar is one signboard** (owner's pick A, brief 1100): a studs frame
  as wide as the mat's drawn edges (rounded to whole px, never a fixed width)
  round two hard bands of wood, its hard shadow under it, 64 px in all. Logo
  at the left (a crest and the game's name until the logo is drawn; the name
  drops on a narrow bar), the coins in a sunk slot on the mat's centre line
  (the frames' line outside, black inside), and the place's banner at 3× in a
  framed window at the right end with hard edges, no fade, the name at its
  right. Every box edge lands on a whole pixel.

## Colours

Five meanings, used the same way everywhere. Everything else is the panel's
normal text colour; a new meaning needs the owner's OK.

| Colour | Means |
|---|---|
| Red | short, can't, danger |
| Green | ready, enough |
| Gold | alert, attention, upgrade, the selected tab, the mat's selection (a hero or Token picked by a click) |
| White | hover, inspection |
| Muted grey | locked, unavailable |

- **Hover is a 1-art-pixel white outline**; **attention is a gold one**
  (look here: a quest ready, a level-up, a notification's highlight), which
  may pulse its colour between two golds but never move or resize; **a
  problem (stuck, no input) is a red one** (owner, 2026-10-19). No glows,
  no bobbing, no scaling (T-147, T-153).
- **Hard pixel, everywhere** (owner, 2026-11-04 and 2026-11-06): no soft
  glow, soft shadow or blur anywhere in the game (dev pages aside). A shadow
  is a hard black copy down-right (panels, the problem mark, the state
  badges on a Token, the drag refusal mark); an outline is hard, in a
  meaning colour (the Token Summary lights a type with the gold one). Words
  wear the game's global **1 px** black outline, the mat's words included (a
  name under the pointer, the −1); the 2 px outline stays only on the Region
  name banner. An inline `textShadow` loses to the global outline, so none is
  written. `HardPixelShadows.test.js` checks `src/ui` and the style sheets.
- **Item tiles are tinted by the item's kind** (owner, 2026-10-23): Bank
  tiles and filled loadout slots sit on a dark surface tinted by the item's
  `type` (material, tool, food, drink, potion, map; `itemTint.js`), and hover
  mixes in a little white. The tint names a kind, not a state, so it never
  stands in for the five meanings above.
- **Small pieces in the kit** (owner, 2026-10-24, pixel frames round two):
  item tiles and filled slots are square with a 2 px line in the frames'
  bronze (`--color-ui-frame`), white on hover; empty slots are dark wells;
  buttons are `KitButton` (the chamfer frame with its hard shadow) in three
  tones: main (gold words, the shine), plain (muted words, white on hover) and
  danger (red words); switches are `PixelSwitch`/`PixelToggle` (square track
  and knob, a meaning colour when on); sliders are `ui-range` (flat, square
  thumb). No rounded corners, soft shadows or glows on any of them.
- **Speech on the mat** (owner, 2026-10-24): hero speech, the hero bar's
  level-up alerts and hover status and every callout use one `SpeechFrame`: the chamfer frame
  with its hard shadow and a stepped pixel tail, white words; the frame is
  bronze for news, gold for attention, red for "can't". They rise and fade
  but never scale.
- **The hero bar** (brief 570 D1): a strip along the bottom of **every screen** (the mat, the
  Bank, the Shop, the world map, the Guild Hall), no line and no fill, drawn **over the side
  drawers and the Hero drawer** (layer `--z-hero-bar`, under the nav). The Bank's vertical hero
  tabs are gone: items are dropped on the bar's heroes, and a hero's flag is dragged from it.
  **Equip bubbles**: an item dropped on a hero, or on a slot of their loadout, is answered by a
  `SpeechFrame` over that hero on the bar for about 3 s, plain for "Equipped Iron Woodaxe" (a
  stack linked to the Bank with its short count, "Equipped Shrimp x4.6k"), red for a refusal with
  its reason and numbers, "Can't equip Mythril Scimitar. Melee skill too low. (12/40)". No screen
  callout for equipping. *New, unapproved.*
- **One bottom panel at a time** over the bar: the Shop or the Hero drawer; opening one closes
  the other (`useOneBottomDrawer`).
- **The Hero drawer** (brief 570 D2, the owner's looks 2026-11-10; *new, unapproved*): a click on a
  hero on the bar slides it up from behind the bar (and down again as it closes: the side drawers'
  250 ms, none under reduced motion), across the screen like the Shop (studs frame, the teal
  backdrop), over the side drawers and **down to the screen's bottom edge behind the bar**: no gap
  under it; the bar's strip, names and HP bars stand over a clear band at its foot. **The edit
  quill and the close X** stand in the drawer's own top right corner, clear of a nav on that side.
  **A header** runs above the blocks: the hero's name in the display size over the hero's column
  (the owner's exception to the three panel sizes), the HP `VitalBar` across the rest, over the
  inventory and the skills (it stops short of the corner's X where the blocks reach that far).
  Then three blocks left to right, centred in the room beside the nav: **the hero** at twice the
  mat's size with the job flag behind the shoulder; **Inventory**, one muted word over the loadout
  grid, always in view; **Skills / Combat**, two tabs (glyph and word, the open one over a gold
  line). **Skills**: in columns of four, one list by kind in one colour, no specialist column (owner
  2026-11-21, T-643): combat, gathering, making (Fletching, Enchanting and Tailor among the making
  skills), then Faith, Summoning, Crime and Science; no headers, no scrolling; each cell the skill's icon at 3x (48 px), its name in white, its level and the XP
  bar; hover gives a clean stat block under the name and level (XP, to the next level, XP/h); a
  click opens the **skill panel**, a chamfer panel on the drawer's teal backdrop standing over the
  drawer's top edge, its right on the blocks' right, with its own X (Escape closes it first;
  another skill switches it), in two parts side by side: on the left the icon, name and level, the
  book, what the skill is for (the `skillPurpose` lines in `src/i18n/en.json`, the owner's to
  edit) and the exact XP; on the right, under the word Milestones, every milestone perk in one
  scrolling list (`ArrowScrollList`) as tall as the left part, a row each on one line, the level
  alone right-aligned in a column of its own, then `Even Heat: +10 % XP (Smithing)`, the words the
  perk's own rule renders; held ones in gold, the rest dimmed. **Combat**: one row a stat in
  columns of five, a muted name and a bold value with its tooltip: style, hit, damage (the lowest
  and highest landed hit against the four enemy styles; the tip lists each and a crit), swing,
  crit, accuracy, dodge, resistances, style cuts, gear effects. The block keeps the skills grid's
  width, so the switch never moves the blocks.
- **An item handed from one hero to another** (from one hero's grid onto another hero on the bar)
  keeps the Hero drawer on the hero it shows: the taker says "Equipped …" and the giver
  "Unequipped …", each in the plain frame over them on the bar; a refusal is the red bubble over the
  taker only.

## The work plate (owner, 2026-10-24)

- **While a hero works a Token, one plate on the seam between them**, just below their feet:
  chamfer frame, hard shadow, over any loot at their feet. It never shows **what is being made**
  (the Token's art says that; owner 2026-10-27). At rest: the **cycle filling along its foot** in
  whole art pixels and the **charges** left; while the Token waits, **exactly what is missing** as
  a red have/need pill, the frame gold (red when it can't go on) and the cycle held grey; with
  neither, the **skill icon**, so every plate keeps one shape.
- **Resting the pointer** on the hero, the Token or the plate opens the full line: skill, the
  problem, charges, time to the next one, each with its tooltip. Pressing it grabs the Token.
- **A Token's name sits over its art's bottom edge**, on the plate's top line, so it reads just
  above any plate and never moves when one comes or goes (owner, 2026-10-29). A small Token's
  plate stands where a full-size Token's would, so its name sits under the small art, on the
  same line. Heroes' names still drop below their plate.
- **The hovered Token's name and gear draw over everything but the plates** (owner's list,
  2026-11-02): its art stays where it stands, behind whatever is in front of it, and heroes are
  always over Tokens, so without this a hover could bring up a name nobody can read. A hero's
  name and health bar stand with their figure, over every Token. A plate is over heroes' feet.
- **One gear size on a Token** (owner, 2026-10-29): the gear is drawn the size of the "!" mark
  (its 16 px sprite at the Token's art pixel), on a Foundation, a station with nothing chosen
  and a station with a recipe alike. A choice waiting shows the yellow "!" at rest; the moment
  the pointer reaches the Token, the "!" becomes the gear in its spot, with no rest delay.
- **A Token nobody works**, once the pointer rests on it, gets the **same plate under itself**
  (owner 2026-10-27): its problem, charges, the time to its refill, growth, ripening or turn, a
  quest's progress, a spawner's count, as apply; nothing to say, no plate. Its "!" stays on the
  Token at rest. Enemies get none (name and HP only). **No round rings on the mat**; the Token
  inspection keeps its own. No floating "-1": the plate counts down.
- **A fight has no plate** (owner's pick F, 2026-11-05): its **fight button**, the crossed swords in the
  chamfer frame with no shadow (owner), stands **between the two fighters' health bars**, its middle on
  theirs, and opens the fight's detail view. An enemy's special move (it lands an effect or does not
  hit; a plain hit, named or not, never bubbles on the mat) or a status landing is said in the
  speech frame over the bar of the fighter it is about; floats rise over the fighter, under the bar.

## Fight windows (owner, 2026-11-05)

- **A window, "like an operating system's"**: the chamfer frame and hard shadow, a title bar
  ("Kira vs Goblin", "vs" muted) that drags it, then a **minimize** button (a gold bar at its
  foot, drawn in code, the X's size) beside the red close X. Several open at once; the one pressed
  is on top; Escape closes the top one.
- **One narrow column** (pick B): the battle with the fighters at 2×, the hero's `VitalBar` with
  its numbers over each fighter; the stat block as one shared column (owner, 2026-11-05): a row a
  stat, its icon in a 20 px middle column (the hero's style, Hit, a clock, a shield), the hero's
  value right-aligned to its left and the enemy's left-aligned to its right, body type, bold
  numbers, no captions (the icon's tooltip names the row); the enemy's attacks in small type tiles, the last
  gold-edged and "just used"; effects in two columns; elixirs and the Log button at the foot.
- **A minimized window is a tab** (pick D): faces at 1× cropped to 44 px, both names, two small
  `VitalBar`s. Tabs stand in a strip along the mat's foot above the hero bar, from the left.

## The world map (owner's picks C and D, 2026-11-06; brief 380)

- **The view pans down from the mat** to the map, as the Guild Hall's glides up; no book. The
  top bar leaves with the mat; the hero bar and the nav stay.
- **Under the whole screen**, as the Guild Hall's sky (owner, 2026-11-06): the painted world and
  the hexes run to the screen's edges under the nav, the hero bar and the World Map drawer, with no
  edge at the mat's column. The map centres in the room they leave. The pan moves the whole screen as one: the mat and the table up, the map up from
  below the hero bar.
- **A painted world beneath** (pick D): a colour field per kind of land, wobbly borders, a
  darker ink line where lands meet, sand on shores, tiny pixel symbols; past the rings shown it
  fades into fog. **No hexes past the third ring** unless the guild can reach into a wild ring.
- **Cells are board tiles** (pick C) at 2x: the top in the land's colours, the side in its
  earth, a hard shadow on the world; the place's commonest Token stands on it at 1x (a big one
  at half), its first three outputs in a dark plate below the middle, "+N" for the rest.
- **Ring lines** are a rope with a knot at each corner, along every edge where rings meet; no
  numbers anywhere.
- **Cell looks**: settled and settle-able in full colour; **can be settled now**: a 2-art-pixel
  gold outline pulsing between two golds (steady under reduced motion); on the frontier but too
  dear, or behind a ring star: darkened; further out: black and white. The pointer over any cell
  shows it in full colour with the 1-art-pixel white outline; the chosen cell keeps it.
- **The guild's place** carries the hero job flag (`FlagMark`), drawn at 48 px, on the map and
  in the drawer's header; no "the guild is here" words.
- **The hover tip**: the place's name as its title, its land and line under it, then the price
  as pills (sprite, have/need in the 9.9k shorthand, red when short). No ring, no yields. A cell
  behind a ring star adds one small line naming the Guild Hall star ("Light the Guild Hall's
  Charted Roads star to settle here"), never the ring's number (brief 380 M4).
- **The World Map drawer** (brief 570 D4; *new, unapproved*): the side drawer in the world's blue,
  open with the map, its own X closing the map. The header: the flag, the name with the **quill**
  to rename it once settled, the land and line. A settled place's mat drawn small with its
  **Tokens over the cap** in its bottom-right corner (`28/128`, no label); **three ground dials**,
  Water, Grass and Stone, on every place: a ring of whole art pixels at 2× filling clockwise from
  twelve in the world map's own paint for that land, the whole percent under it and the ground's
  name, hover saying what it counts; a settled place's **time there** (the clock glyph, `1h 24m`).
  Then what it yields as ribbons, its price as rows, and a large main **Settle** across the drawer
  (greyed with what is short under it, or with the ring star's line when its ring waits for one),
  or **Travel**. No Ground, Tokens or Heroes rows and no Token list.
- **Settling's title** (brief 380 M5; *new, unapproved*): after the gold banner, a dark band across
  the mat above the Guild Hall, under the banners, opening from its middle line in four held
  frames; the place's banner at the top bar's 3× fading out at both ends; a 2 px gold line at its
  top and foot; the name in the display size with the hard 2 px outline, its land and line in the
  title size under it. Under three seconds; a click or any key skips it; reduced motion: no
  opening or closing. Travel keeps the plain arrival card.

## The Guild Hall's upgrade ceremony (brief 390 G4)

- **Hard pixels, held frames**: a burst is rays of square art pixels (the sky's 2×) thrown out
  past the star in four held frames of 70 ms, white, white, gold, dark gold; a finished
  constellation's has six frames and sixteen rays. Light along a line is a six-art-pixel dash that
  hops whole steps (`steps()`), never a glide. No glow, blur or scaling.
- **Reduced motion**: one burst frame and the whole line lit, held still, then gone.
- **Once, while the sky is open**: never on load, after time away or for a rank bought while the
  Hall was closed.

## Sprites and icons

- **Every sprite draws at a whole multiple of its art size** (1×, 2×, 3×),
  never in between, never stretched. The box is sized to the sprite, never the
  sprite to the box.
  **One exception**: an enemy sprite on a quest poster draws at exactly half
  size, to match the items there (owner, 2026-10-13).
- **Sprites on the mat stay sharp while things move.** An animation that plays
  among the resting Tokens carries `will-change: contents` (the browser then
  draws it itself rather than on a separate layer), and anything hidden on the
  mat is `invisible`, not just transparent, when it carries a soft shadow or
  blur: otherwise the Tokens in front go soft and jump a pixel (T-145;
  `npm run bench:crisp` checks it). Not on the whole mat: that cost a third
  more frame work.
- **The icon rule** (owner, 2026-11-02; audit in
  [`icon_audit_2026-10-29.md`](../active/research/icon_audit_2026-10-29.md)):
  - **Pixel** for anything that is a thing in the world: items, Tokens, skills,
    heroes, enemies, statuses, hearts, locks. Where no sprite exists yet, use a
    placeholder sprite and add the icon to
    [`owner_art_list.md`](../active/owner_art_list.md).
  - **Lucide** for meta marks and the app's own controls: nav bubbles, Settings,
    the start screen, small panel buttons (search, select, edit, expand), and on
    the mat the hero's job flag (`FlagMark`) and the gear slot icons.
  - **No emoji** anywhere a player can see.
  - Where a panel already has pixel art for the same idea (the close X, a lock),
    the pixel version wins.
  - **An item not found yet** is the pixel "?" (`PixelGlyph` `unknown`) wherever its
    sprite would be; **a locked Bank tab** shows the pixel lock (`lock`): both code
    placeholders on the art list. The loadout's slot marks are Lucide (`slotIcons.js`).
  - **A skill with no icon yet** draws the one shared placeholder, a plain pixel
    stone (`SkillIcon`); a skill never falls back to its emoji.

## Item references

An item *named* (in a recipe, a price, a drop table, an upgrade cost), not an
item held.

- **Ribbon row** (sprite, name, count: the shared `EntityRibbon`) wherever
  items are listed with room: recipes, drops, the Shop, inspection.
- **Pill** (sprite and count, name on hover) only where space is tight: inside
  buttons, the top bar, tooltips.
- **Costs read have/need**: `3/10`, the count **red** when short, normal when
  enough. Same in the Shop, upgrades and recipes.

```
[oak] Oak Log          3/10    <- ribbon, short: 3/10 in red
[Upgrade  [oak]3/10 [stone]5/5]  <- pills inside a button
```

## The item tooltip and the Item drawer (briefs 400, 570)

- **The item tooltip** (`ItemInfo`): the name with the count beside it, **what it is** in a word or
  two under them (a tool's tier and skill, else the item's first tag, else its type), its worth in
  coins at the right, then its tool and break chance, the level it needs and its effect lines. No
  tag pills and no "Equippable" line anywhere. Where there is no Item drawer (the Encyclopedia's card) the details
  follow; in the Bank they are the drawer's.
- **The side drawer** (`SideDrawer`): the one drawer for inspecting the world, items and upgrades.
  Flush to the screen's edge on the side away from the nav (Menu on Right Side flips it), the full
  height, the hero column wide (`NOTIFICATION_COLUMN`), the studs frame with the screen's backdrop;
  it slides in from its edge with the Bank's timing. Its content stops above the hero bar's strip
  (64 px), which stands in front of its foot. *New, unapproved.*
- **The Item drawer**: the side drawer in the Bank's gold, opened and closed with the Bank, no X.
  It shows the item last clicked in the Bank this session, else the open tab's first item, else a
  calm empty line; the tile it shows has the white selection line. Top to bottom: the **name** (title
  size, gold) with the **book** in the top corner; the **sprite at 4×** on its kind's tile surface;
  the **count**; **what it is** in a word or two ("Sword", "Ore", "Drink"; no tag pills);
  **what it does** (tool,
  break chance, weapon stats, arrow, resists and cuts, what it restores, the description); then the
  **actions** and, its last line, **Lifetime Collected** small at the foot. The mat stays put while the Bank and
  the drawer lie over it. *New, unapproved.*
- **The drawer's actions** (briefs 400 B4, 870 C1, 970 P7): one row of main `KitButton`s, **Use N**
  first (an item with a Use only) and **Sell N**. Over the row, for every item, the amount: four
  small square chips in one row, **1 · 50% · All -1 · All**, on a dark fill with the
  frames' line, muted words, white on hover, the chip matching the amount in gold (as a selected
  tab), greyed where it would mean 1 on a stack of one; under them a `ui-range` slider over the
  stack and, at its right, a small number box on the same dark fill, white bold figures (neither
  for a stack of one). The same control is each line of the Bank's **Sell selected** window (a
  `GIModal`: item icon, name, count in the Bank and the line's coins in gold over each line's
  control; a row of the same chips over every line; the total in amber and Confirm, Cancel at the
  foot). Under the row, after a Use, one small line of what came ("Used 5
  Bird Nest: 7 Wheat Seed, 2 Oak Seedling and 4 more.", three named at most) and, in amber, what
  waits on the mat ("No room in the Bank for 2 kinds: they wait on the mat as loot."). While Sell
  asks to confirm, the amount and the Use button step aside. *New, unapproved.*

## The Upgrade drawer and the Hall's star titles (brief 570)

- **The Upgrade drawer**: the side drawer in the Hall's purple studs over the sky's backdrop. The
  Hall opens with it **closed**; a **click** on a star opens it (a hover only shows the star's
  rank, it never changes the drawer); its X or Escape closes it (Escape closes the drawer first,
  the Hall on the next press). No Return button: the nav bubble or Escape leaves the Hall.
- **Top to bottom**: the X in the top corner; the star's **icon large and always grey** (the
  biggest whole multiple of its art up to 96 px); the **title** in display size, centred; the
  sentence of what it does; then **Ranks**, a scrolling list (`ArrowScrollList`) of every rank,
  opened on the last bought rank with the next one under it (again after a buy). A rank's badge is
  its **Roman numeral** (I, II, IV) and turns into the **Arabic number** while the row is under
  the pointer; beside it one short line of what that rank gives ("+12% XP", "4 tabs"). Bought
  ranks in gold; the chosen rank in a gold line, the ranks up to it in a faint band; later ranks
  muted.
- **Choosing and buying**: the next rank is chosen by default; a click on any later rank chooses
  it. The foot shows **"Rank IV price"** as item ribbons with the Bank's count against it in short
  numbers ("3.6k/30"); while the pointer is on the Upgrade button and more than one rank is chosen
  it shows **"Total, ranks II to IV"** instead. The button reads **"Upgrade (+3 Ranks)"** and buys
  them all at once (one purchase, one ceremony). When the Bank cannot pay, the button is greyed and
  a red line says what is short, in short numbers ("Short: 1.1k Oak Wood"). The drawer's last line
  stops 64 px above the screen's foot, where the hero bar lies over it.
- **Star titles never overlap** (a drawing rule, `hallStarStagger.js`): once drawn, every title
  is measured; stars standing side by side whose titles would touch are staggered, every second
  one of the row dropped just far enough to clear, and a star under another's title moves down
  clear of it. Only the drawing moves: the authored places stay. The sky's view stops 64 px above
  the foot, so every title can be panned clear of the hero bar. *New, unapproved.*

## The Shop (brief 410)

- **A panel from the bottom** beside the nav, on whichever side the nav is: it rises from behind
  the hero bar down to the screen's bottom edge, the bar staying in front with its strip, names and
  HP bars over a clear band at the panel's foot, no gap under it (brief 570 D1, the owner's look
  2026-11-10; before, it covered the bar); studs frame,
  the green backdrop. **Across the whole screen** (owner, 2026-11-06): from the
  screen's edge under the nav to the far edge, its rows padded for the nav as the Bank drawer's.
  The cards keep their size and sit from the nav's side (from the left beside a left nav, against
  a right one); the arrows show only when the row overflows. The header: title, one muted hint
  line, Tokens / cap, the X.
- **Cards side by side, all one size** (`SHOP_CARD_W` x `SHOP_CARD_H` in `ShopPanel.jsx`):
  the name (a dropdown for a group), the Token at 128 px, its skill icons (32 px), then the
  price as **pills**, two by two at most, have / need in the shorthand counts. No skill
  headings; rows of cards are never boxed (the white hover outline only).
- **Can't afford**: the Token dims and the short counts are red; nothing else changes and no
  "Need" line. A full Token cap writes its reason in red where the price stands.
- Hover a skill icon for the skill's name; hover the card's name or Token for what it builds.
- *New, unapproved*: the panel's height and the card's size are the owner's to tune.

## The title screen (brief 450)

- **The game's name in the display size over a picture, the slots beneath** in one chamfer
  window (`ui-text-title` heading, rows unboxed). Stand-ins until the owner's art exists: the
  name written out with the hard 2 px outline, and the `b_guild_hall` banner. The owner's files
  replace them with no code change: **`public/assets/ui/u_title_logo.png`** (the logo, drawn at
  the largest whole multiple that fits the slots' width and 240 px) and
  **`public/assets/backgrounds/title/b_title_painting.png`** (the painting, covering its box at a
  whole multiple). Three looks are built (`TITLE_LOOK` in `titleArt.js`): **framed** (the
  picture in a studs frame the slots' width, the name on a plate at its foot; the default
  until the owner picks), **backdrop** (the picture fills the screen) and **strip** (a band at
  3× fading at its sides). *New, unapproved.*
- A slot's stats are Lucide: heroes, playtime, and the time away (an hourglass; `24 h (max)` past
  the cap), whose tip gives the last save (`AWAY_REPLACES_LAST_SAVED`; false shows both). A slot whose save can't be read
  says **Damaged** in red, and keeps Load and delete.
- **Open Saves Folder** (desktop game only): a plain kit button with a Lucide folder, under the
  slots at the right, and full width under Save Now in Game settings; its tip gives the folder's
  path. It draws nothing in a browser or a dev build (`SaveFolderButton.jsx`).

## Panel headers

- **Title on the left** (with an optional sprite), **the red pixel close X at
  the top right**: `ui_cancel_red.png` (16 px) at 2×. Same on every panel,
  drawer and modal. Small floating pop-ups (tooltips) have no header and no X.
  **One exception**: the Hero drawer's close and edit stand at the top left of
  its hero block (brief 570 D2).
- **The side screens' kit** (the owner's pick, kit C, 7 Dec; brief 1180 K4): the
  **title** in gold capitals, spaced out (`PANEL_TITLE_CLASS`), on a **strip with a
  line under it** (`PanelHeader`, `PANEL_STRIP_CLASS`); a screen's **search box** is
  one small box (`KitSearch`, 176 px) in that strip, just left of the X. Every
  screen's name wears the title: Bank, Shop, Encyclopedia, Guidebook, Settings and
  every window (`GIModal`), the Item, Atlas and Hall star drawers' names, the away
  summary. The Encyclopedia's X stays on its book's corner; the Guidebook's strip
  keeps the book's wood and Limes.

## Buttons

Two kinds, nothing else:

- **Main action** (Upgrade, Settle, Craft): chamfer pixel frame, gold text.
  When it can't be used it greys out and the reason shows underneath.
- **Icon button**: the bare sprite, white outline on hover.

## Tabs

- **On the side screens** (Bank, Encyclopedia, Guidebook, Settings; `KitTab`): a
  **chip** with the frames' line, white on hover. **The open one is filled gold
  with dark words, and those words have no outline** (the owner, 7 Dec: black
  letters with a black outline on gold are hard to read; `.ui-kit-tab-on`). The
  others keep the game's outlined white words on a dark well. A Bank tab is a
  chip holding its first item's picture.
- Elsewhere (the hero panel's Skills / Combat, the fight window): a row of
  **sprite + word** tabs. The open one has a 1-art-pixel **gold line** under it
  and bright text; the others are muted.

## Lists and scrolling

- Panels **grow tall first**, using the screen's height, then scroll. Text is
  **never cut off with "…"**: it wraps.
- **No scrollbars.** A list with more to scroll to has an **arrow bar above and
  below**: one shared piece, not a copy per panel. **A list that fits has no
  bars**, and no space kept for them (owner, 2026-11-02).
  - The arrow is a small pixel triangle drawn in code at whole-pixel scale.
  - An arrow shows **only while there is more in its direction** (owner,
    2026-11-23): at its end of the list it goes, but its bar keeps its space,
    so the list does not jump while it is scrolled.
  - **A click scrolls about two rows**, smoothly; **holding** keeps scrolling;
    the **mouse wheel** works as normal.
  - **A row of cards** (the Shop) is the same piece on its side: the arrows stand
    left and right (`ArrowScrollList axis="x"`). *New, unapproved.*
  - **The side screens use the thin bars** (`compact`, 20 px): the Bank's grid,
    the Shop's row, the Encyclopedia, the Guidebook's topics and page, Settings,
    the drawers and the away summary.

## Helper text

- **No banners.** Explanations go on hover, or at most one short muted line.
- **Don't repeat what the layout shows** ("Apple Juice makes 1 Apple Juice").
- Only a **blocking reason** shows inline, in red: `Needs Fishing 20/99`.

## New pieces

- The style sheet page is gone (owner, 2026-11-12: the QA panel keeps only its
  essentials). Builders copy the standard pieces from where the game uses them.
- **A piece the guide doesn't cover**: the builder builds it and lists it in
  the eye-check, marked *new, unapproved*.
  The owner approves it into this guide or asks for a change; work doesn't stop.
