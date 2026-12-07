# Greys and pops: two pick pages (brief 1170 O1, T-917 and T-923)

Two pages for the owner to pick from. Nothing is built in the game yet: only the pick is built (phase O5).

- `greys_options.png`: the two shared greys.
- `pops_options.png`: the pops on the mat as one family.
- `src/`: every cell's source shot (greys: one per case and look; pops: the full screen per look, and each ground's crop).
- `gy_capture_greys.mjs`, `gy_capture_pops.mjs`, `gy_lib.mjs`: the capture scripts. Run against a dev server of this branch, e.g. `node gy_capture_greys.mjs http://localhost:5393/ <this folder>`; add `--page` to build the page again from `src/` without the game.

How they were made: a new game in a headless Chrome at 1920 x 1080, each case set up in the running game, the game loop stopped so it holds. Each look is a `<style>` put in the page over the game's own classes; no file under `src/` was changed.

## Page 1: the two greys

Lighter grey = resting or recovering; darker grey = can't be used now. Rows: full colour (reference), today, A, B, C. Columns: resting vein, limping hero (resting grey); locked Hall star, unaffordable Shop row, Demolish-protected Token, unmet item, far map place (can't-use grey). Each cell is real size with its middle 3x below (nearest neighbour).

Every option is a CSS filter and drops the fading (`opacity`) used today, so the ground or panel never shows through.

| Option | Resting grey | Can't-use grey | In words |
|---|---|---|---|
| A | `grayscale(1) brightness(0.95)` | `grayscale(1) brightness(0.5)` | One grey, two lights: both fully grey, can't-use half as bright |
| B | `grayscale(0.8) sepia(0.35) brightness(0.9)` | `grayscale(1) sepia(0.6) hue-rotate(170deg) saturate(1.4) brightness(0.55)` | Warm faded rest, cold blue-grey and darker off |
| C | `grayscale(0.55) brightness(0.8)` | `grayscale(1) brightness(0.45)` | Rest keeps some colour; off is black and white and dark |

Today, for comparison: resting Token `grayscale(0.85) brightness(0.7)` at 85 % opacity (`tailwind.css` `.gi-token-resting`); limping hero `grayscale(0.7) brightness(0.8) sepia(0.25)` (`MatHero.jsx` `LIMP_FILTER`); Demolish-protected `grayscale(0.6) brightness(0.45)` (`.gi-token-protected`); locked star: the grey star art at 60 % opacity (`GuildHallBoard.jsx`); Shop row 40 % opacity, no grey (`ShopPanel.jsx` `[data-shop-art]`); unmet item 50 % opacity and `grayscale` (`DockEquipmentGrid.jsx`); far map place `grayscale(1) brightness(0.8)` (`worldMapLayout.js` `LOOK_FILTER.grey`).

Notes for the build:
- The locked star's art is already grey (`ui_star_grey.png`), so the option only darkens it; its name stays stone-grey text.
- The Atlas also darkens a ring-1 place the guild cannot pay for yet (`brightness(0.5)`, look `dark`). The page leaves it as it is; whether it takes the can't-use grey too is the owner's call.
- Other greyings in the code not on the page: a disabled kit button, an unreachable card row, a banner with nothing counted, the Bank tile being held, the Leave-mat control refusing. The build should decide which of these take the can't-use grey.

How the cases were reached: a copper vein set to no charges (it rests, its own art greyed, countdown running); the hero sent to a bush and knocked out by the QA tool on the way, the game paused while they limp home; Demolish mode in a new game, where every Token is protected (no Construction hero); the Hall's Far Horizons star (locked); the Shop's first row (nothing affordable in a new game); an Iron Sword (Melee 20) equipped while the hero was raised to Melee 20, then the level put back to 1, so the slot draws it worn below its level (the game refuses to equip it below level, so this is the nearest real case); a ring-2 place in the Atlas.

## Page 2: the pops family

Rows: today, A, B, C. Each band: real size on grass and on the lake (the dark ground), then the 3x of Crit!, Rare!, a heal and +1 on each. Grid on each ground: Crit!, Rare!, a hit / a heal, +1, a miss / a coin gain, -, Giant!. Every pop is made by the game's own code (`fightFloats.playFloat`, `matFx.floatNumber`) and all animations are paused 720 ms in (a splash has landed, a work pop has risen). Fights keep their splash; work keeps its rise.

Sizes are in the mat's art pixels, so the pixel font lands on whole art pixels: `S` = `calc(var(--fx-scale) * 16px)` (one art pixel a font pixel), `L` = `calc(var(--fx-scale) * 32px)` (two). The font is the game's Silkscreen throughout.

| Option | Sizes | Edge (black) | Gold | Green |
|---|---|---|---|---|
| A: two sizes, one-pixel edge | all `S`; Crit's number and Giant! `L` | 1 art pixel all round (8 copies) | `#fbbf24` (the kit's gold) | `#09b554` (the kit's green) |
| B: one size, drop shadow | all `S`; Crit's number `L` | 1 art pixel all round, plus 1 more below | `#ffd84a` (brighter) | `#6ee7b7` (today's work mint) |
| C: big numbers, heavy edge | words (Crit!, Miss, Rare!) `S`; every number and Giant! `L` | 2 art pixels all round (24 copies) | `#f5a623` (deeper amber) | `#4ade80` (leaf green) |

Gold is for Crit!, Rare! and Giant!; green for every gain (a heal, +1, a coin gain). The hit stays white on an enemy (red on a hero), as today.

Today, for comparison (`tailwind.css`): fight splashes `.gi-fight-float` at `--font-size-sm` (18 px) x `--fx-scale`, Crit's number `xl` (32) x scale, Crit! and Miss `xs` (16) x scale, edge 2 x `--fx-scale` px (one art pixel), heal `--color-ui-green` `#09b554`, Crit! gold `#fbbf24`. Work pops `.gi-fx-number` at a fixed 18 px (not scaled with the mat), Giant! 20 px, edge one `--fx-px` (half an art pixel, 4 copies), gain `#6ee7b7`, Rare! and Giant! `#fbbf24`. No pop exists for coins or XP today: the coin gain on the options is a suggestion (a green `+5` with the coin icon `u_coin_small.png`).

Notes for the build: work pops are centred by `translate: -50% -100%`, which can land between screen pixels; the build should snap them as the fight splashes are (`fxSnap`).
