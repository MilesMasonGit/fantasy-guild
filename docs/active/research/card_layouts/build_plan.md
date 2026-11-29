# Card layouts and backgrounds per skill: build plan (brief 970 P6, T-800)

*Builder, 2026-11-29, on `feat/card-layouts` (from the eye-check join 810c6198b). Research only:
nothing here is built. The pictures are in this folder (`page.png` holds them all, in order); they
are the game's own cards, opened on a new guild's mat and photographed by `capture.mjs` (stage
helpers in `stage_lib.js`, the picture list made by `make_specs.py` into `specs.json`,
`build_page.py` stacks `page.png`; heights in `report.json`). Rerun:
`node docs/active/research/card_layouts/capture.mjs 5471 <cacheDir>` then
`python -X utf8 build_page.py`. The code was read on this branch; it wins over the docs.*

## 1. The card today (picture 1)

One frame already exists: `TokenInspectPopup` wraps every card in the chamfer `PixelFrame`;
`TokenCard.jsx` draws the same name band (name, Limes, book, X), the optional scene behind
(`ArtWindow`, a 96 px window under the name), one see-through panel of sections, and Demolish at
the foot. The model (`tokenCard.js`, `tokenCardModel`) decides which blocks show and in what order;
the component maps blocks to sections in that order.

| Kind | Blocks, top to bottom (as drawn) | Scene |
|---|---|---|
| Gathering node (Copper Vein) | stats, Requires (tool), Loot, Rare Loot, Mastery, Events | b_mine |
| Station (Blacksmith) | stats, recipe face, Requires, Loot | b_smithy |
| Field | stats, recipe face (the crop), Loot, Mastery, Events | none (no farming scene) |
| Fishing spot | stats, Requires, Fish here, Catches, Mastery | b_fishing |
| Foundation | stats, recipe face (the building), Requires | none |
| Hideout | stats, target face (Robs, odds, guard, last theft), Steals (Rare Loot inside) | none |
| Laboratory | stats, target face (Studies), Mastery | none |
| Summoning Circle (QA) | stats, recipe face, Requires | none |
| Shrine | stats, recipe face (the offering), Requires, Events | none |
| Enemy | stats (HP bar, style, level, XP), Fight, Loot, Rare Loot, Mastery | none |
| Enemy camp | Mastery, Events | none |

**Accidental differences** (what the layouts should iron out):

1. The recipe face has **no heading**; the target faces have one ("Robs", "Studies"). Change
   buttons are worded per kind (fine), but the face is drawn by two components
   (`RecipeChoice` in `TokenCard.jsx:274`, `TargetChoice` in `TargetSelector.jsx`).
2. A Hideout's loot reads **"Steals"**, not Loot, and its **Rare Loot sits inside Steals**
   (`TokenCard.jsx:986`), not in its own section as on every other card (P4's rule).
3. A Summoning Circle never shows **what it calls**: `makesOf` keeps item outputs only
   (`tokenCard.js:244`), so the summon (a `tokenId` output) is no Loot row; only the recipe's name
   says it, and `CircleSummonLine` appears only while a summon stands.
4. The **dial moves about**: after Loot on nodes, under the face on the Laboratory, last on
   enemies, first on a camp.
5. **Enemies and enemy camps get no scene**: `activityOf` returns null for an enemy, and a camp's
   spawn is an enemy.
6. A Field's Events lists **"Grows" twice** (the grow time and the seed per sowing).
7. `Section` and `Heading` are copied into four files (`TokenCard.jsx`, `HideoutCard.jsx`,
   `LaboratoryCard.jsx`, `TargetSelector.jsx`).

## 2. The three middles (pictures 3 to 5)

Heights at the default text size, today -> proposal (node / station / Hideout / Circle / enemy):
today 648 / 546 / 670 / 378 / 779 px.

| | What it is | Heights | Cost |
|---|---|---|---|
| **A** | Today's order made the rule: stats (captions kept), the choice face with a heading on every card (Recipe, Crop, Builds, Calls, Robs, Studies), Requires, Loot, Rare Loot, dial, Events. Fixes 1-3 only | 648 / 571 / 680 / 434 / 779 | Smallest build; cards grow 10-56 px (the new heading, the summon row) |
| **B** | The choice face first, under the name; the stats one line with no captions; Requires and Loot as one block (Uses then Makes; the Circle Spends then Calls) | 623 / 545 / 663 / 416 / 761 | Moves the stats off the top (a habit change); 1-25 px shorter |
| **C** | The stats ride in the name band (an enemy's HP bar too); the scene window halves (96 -> 48 px); Change on the face's heading line; A's order below | 573 / 462 / 620 / 373 / 750 | 30-85 px shorter (a station fits a 616 px window, today 728); busier name band; half as much scene shows |

In all three the per-skill part is the choice face's own lines: the Hideout's odds, guard and
last theft; the Circle's summon row (its art in the spectral look, name, the skill and level it
works, its trait, the charges a cycle adds); a Laboratory's kind; nothing extra for a node. The
enemy keeps its Fight block where it is.

## 3. Files to change, per proposal

Common to A, B and C:

- **`src/ui/components/board/ChoiceSelector.jsx`** (new, or `TargetSelector.jsx` renamed): the one
  face/list/name part both selectors use. `ChoiceFace` (heading, the pick, the station's own lines
  as children, Change), `ChoiceList`, and the shared `Section`/`Heading` (removing the four copies).
- **Recipe selector split** to match the target picker:
  - `RecipeName` (new, beside `TargetName`): the recipe's name as the Encyclopedia link, with an
    optional sub-line; for a summon recipe the summon's art, name, skill and level, trait and
    charges (the Circle's row).
  - `RecipeChoice` becomes a thin wrapper: `ChoiceFace` with heading Recipe / Crop / Builds /
    Calls (from the station kind: Field, Foundation, Circle), `RecipeName` as the pick,
    `CircleSummonLine` and a Many Hands problem as children, Change recipe as the button. Moves
    out of `TokenCard.jsx` into `RecipeSelector.jsx`.
  - `RecipeList.jsx` stays the list face (it is already its own file, with its rows, search and
    hero dividers); only its Back row takes the shared list header.
  - `SecondRecipeSection` uses the same face (heading "Second recipe").
- **`tokenCard.js`**: a `summon` field on the recipe block for a Circle (the called Token's
  `summonOf` skills and trait, `circleChargesAt` for the charges), since the model has no summon
  data today; the Hideout's rare table moves to the block's own `rare` (as P4 did for nodes).
- **`HideoutCard.jsx`**: Steals headed Loot ("Loot, each theft" or as the owner words it); Rare
  Loot out to `RareLootSection`.
- **`src/ui/components/board/cardLayouts.js`** (new): the section order per layout (below), and
  `TokenCard.jsx`'s `sections` sorted by it instead of by the model's push order.
- Tests: `TokenCard.test.js`, `TargetSelector.test.js`, `RecipeList.test.js`, `SummonedCards.test.js`
  and `EnemyTokenCard.test.js` pin today's order and words; each changes with the layout.

Only A: nothing more. Only B: the stats strip (`StatsSection` without captions, the cells' hover
already names them) and the face moved above the stats in the layout's order. Only C: the stats
strip moved into `NameBlock` (a second row on the band; `HpBar` with it for enemies),
`CARD_ART_GAP_PX` 96 -> 48, and the face's Change on its heading row.

## 4. Where a layout and a background are declared

**What the concept asks**: one frame; each skill or kind arranges its middle; one background per
skill; a Token may override the background. It gives no Token an override of the layout.

**What fits the code**:

- **Layout: a registry in code** (`cardLayouts.js`), keyed by what the card is: `enemy`,
  `crime` (Hideout), `summoning` (Circle), `science` (Laboratory), `enchanting`, and `default`
  for every other skill. It names the section order and which choice face the card has. Read
  through the existing `activityOf` and the kind tests (`isHideout`, `isLaboratory`, `enemyProfileOf`,
  `summonCircle`). No CMS field: the layout is code, as every other card rule is.
- **Background: a registry in code with the CMS override that already exists.** `cardArtOf`
  (`tokenCard.js:117`) already does override -> skill scene -> plain: the CMS Token editor's
  **Card art** field (`cardArt`) is the per-Token override (no Token uses it yet), and the skill
  scene is `b_<skill>` or `ACTIVITY_ART`. The build replaces `ACTIVITY_ART` with one table per
  skill (`CARD_SCENES`: the stand-in sprite and the colour for treatments 2 and 3), adds the enemy
  rule the owner picks, and keeps `cardArt` first.
- ⚠️ **A new picture is not picked up with no code change**, as `owner_art_list.md` §3 says:
  `resolveSpritePath` finds `b_forestry` only through `SPRITE_MANIFEST`, so each new file needs a
  manifest line. Either the build's resolver also tries `assets/backgrounds/skills/b_<skill>.png`
  against the scanned asset list (`asset-manifest.json`, which `AssetPreloader` already fetches),
  which keeps the promise, or the director adds one line per drawing. Recommended: the first.

## 5. Draw cost of a background while a card is open

- **Scene (treatment 1, today's)**: one `<img>` of a 256 px PNG drawn at 2x to 4x with
  `image-rendering: pixelated`, absolutely placed; decoded once and cached by the browser.
  `ArtWindow` re-measures only when the card's size changes (ResizeObserver); the card's
  once-a-second clock re-render leaves the image alone. No canvas, no per-frame work.
- **Strip (treatment 2)**: the same image in a shorter window plus the bands below.
- **Bands (treatments 2 and 3)**: `panelBackdrop.js`'s SVG data URL, built once per colour and
  cached (`panelBackdropStyle`); rasterised when the card first paints or resizes, as every full
  panel's is. The faint icon (treatment 3) is one more small `<img>`.
- None of them runs per frame; the mat's canvas is untouched. For the cost log the director's one
  `bench:draw --compare` of the eye-check batch covers it; the drag bench is not needed (no drag
  code changes).

## 6. What Enchanting needs left ready

Enchanting has no content yet (no recipes, no Token; Leylines and the Enchanter's Tower stub are
Planned, T-732). Its Leylines are worked like veins and its Tower makes items like any station, so:

- `cardLayouts.js` gets an `enchanting` entry that is the `default` layout until its content asks
  for more (the concept names it for later); nothing else in the card is Enchanting-specific.
- `CARD_SCENES` gets its stand-in (b_village_occult) and colour now, so its first Token is not
  plain.
- The recipe face's "outputs or effects" wording: Enchanting's planned outputs are items (Wands,
  Staffs, Tomes, enchanted gear), so the standard face covers them; an output that is an effect
  (not an item) would need a `RecipeName` sub-line like the summon's. Nothing to build until one
  exists.

## 7. Where the owner's art goes

The owner's art to-do list is **`docs/active/owner_art_list.md`**, section 3, "Token card art,
256x256, one scene per activity". The stand-in table (picture 9) replaces its "Missing, so those
cards are plain" bullet: one row per skill, stand-in, size and file name
(`public/assets/backgrounds/skills/b_<skill>.png`), plus the line about enemies and the
manifest fix above. Not edited in this run.

## 8. Contradictions and open points (for the director)

1. **Crime "with the standard recipe selector" vs the code**: a Hideout runs no recipe
   (`recipePoolRegistry.runsNoRecipe`); it picks a camp with the target selector. The pictures
   show option (a). Options: (a) **recommended**: Crime's selector is the target picker, drawn as
   the same face as the recipe selector (one `ChoiceFace`); (b) give Hideouts recipes (ways to
   steal), a content and engine design, out of P6; (c) both, later.
2. **UI_STYLE "Frames" says the Token card has no backdrop.** Treatment 1 (the scene) is already
   in the game and in the art list; treatments 2 and 3 put the panels' colour bands on the card and
   need that line amended if picked.
3. **Enemies have no skill background**: "each skill has one background", but an enemy has no
   activity. Options in the questions.
4. **No Summoning Circle in the content** (Summoning stays Planned until the Motes): its layout is
   built and tested against a fixture, as the eye-check's QA Circle.
5. Treatment 3's faint icon is a flat 16 % see-through copy (no blur or glow); if the owner reads
   it as soft, the build draws it as a one-step-lighter silhouette instead.
