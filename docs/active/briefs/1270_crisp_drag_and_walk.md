# Brief 1270: a carried Token stays crisp and alive; walking heroes stop flickering

*Written 2026-12-21 by the planning agent from the owner's report and interview of that day. Tickets T-1069 to T-1072. Finishes the drag-ghost part of brief 1080 (T-851: "every drawn position rounds to one device pixel ... drag ghosts"), which never reached the carried Token.*

**What the player gets.** A Token in your hand is as sharp as on the mat and keeps moving the way it does there. A walking hero looks the same brightness as a standing one.

## The owner's report (2026-12-21)

- The pixel-perfect drawing does not apply to a sprite while it is dragged.
- A dragged Token's animation should keep playing while it is carried.
- Hero sprites look slightly darker while walking. The owner's reading: **not truly darker, an illusion** from the art moving from one screen pixel to the next; the eye picks up the change in contrast.

## What the planning agent found (read only, 2026-12-21; check before relying on it)

- **The carried Token is placed off the pixel grid.**
  - The drag overlay is positioned by `pickupFlight.js`'s `modifier`, which adds the pointer's offset from the source box's centre (`rect.width / 2`, the source on the scaled mat) without rounding. So the ghost usually stands on a fractional pixel.
  - The overlay's wrapper in `DndKit.jsx` (the `motion.div` around `DragGhost`) has `will-change-transform`, which puts the ghost on its own compositor layer, where the browser resizes and moves it smoothly (blurred) instead of on whole pixels. The mat's walkers avoid this on purpose (`MatHero.jsx`: "Never `will-change: transform`"; `walkerPlace` and `snapToDevice` in `utils/devicePixel.js`).
- **The carried Token goes still.** `MatToken.jsx`: "A Token with a registered sheet animates on the board only". `DragGhost`'s `TokenGhost` draws a plain `TokenSprite`, so an enemy's idle sheet and the mat's small motions (sway, bob, pulse, thump) are not drawn in the hand. A Foundation's bob already is (`hovering`, `bobUnit`).
- **The pickup fades in** from 60 % to full over 0.15 s (`DndKit.jsx`, the `motion.div`'s `initial`/`animate` opacity).
- **Walking heroes** glide in whole device pixels (`walkerGlideAxes`), but the art is drawn at the mat's fit, not a whole size (the owner kept today's art size on 2026-12-03, STATUS: "Art size: keep today's"). At about 1.6 screen pixels per art pixel, each one-pixel step changes which art rows and columns are drawn doubled, so thin light and dark lines swap widths on every step. That fits the owner's reading: a contrast flicker that reads as darker. Unproven: R1 measures it.

## Rulings (owner, 2026-12-21)

1. **A carried Token is drawn crisp**: on whole device pixels, never resized by the compositor, the same pixels as on the mat (T-1069).
2. **A carried Token keeps whatever it does on the mat** (T-1070): an enemy its idle sheet, a tree its sway, a Foundation its bob, any of the stepped motions. Only the lift and its hard shadow say it is in the hand. The animation keeps its place in its cycle where possible, so it does not restart on pick-up.
3. **No pickup fade** (T-1071): the Token is fully solid the moment it is picked up.
4. **Walking heroes: investigate first** (T-1072). The owner thinks the darkness is the contrast change from moving between screen pixels, not darker art. Measure, then fix the cause; if the fix changes how a walking hero looks, show the owner a screenshot or short clip pick first (the owner's way: pick, then build only that one).

## After the measuring (owner interview with the director, 2026-12-21)

- **R1 is done** (`docs/active/research/walk_flicker_2026-12-21.md`, branch `fix/1270-walk-flicker`). The stepping is **not** the cause: at the owner's size the art is drawn at exactly 2 screen pixels per art pixel, and no hero pixel changed colour or width in 777 walking frames. The 1.6 above is wrong.
- The owner compares a walker with **the same hero standing idle**, so it is the walk drawings: darker than the idle ones by 3.0 % (wizard), 2.4 % (ranger), 1.3 % (rogue) and 1.0 % (fighter) on average, up to 7.4 % in the wizard's darkest frame. The recruit's are brighter.
- **W1 is no longer code.** It becomes a touch-up list for the owner: per hero, the darkest walk frames, which colours grew against the idle frames, and pictures. The owner draws; nothing is recoloured by script.
- T-1079: a tick that comes early can leave a walker between pixels for about 100 ms. Small, not the darkness.

## Read first

- `CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md` (section 5, drawing), brief 1080 and brief 550 with its diagnosis (`docs/active/research/sprite_sharpness_2026-11-08.md`), `bench/crisp.mjs`.
- Drag: `src/ui/dnd/DndKit.jsx`, `pickupFlight.js`, `DragGhost.jsx`, `src/ui/components/base/TokenSprite.jsx`, `MatToken.jsx` (the sheet and the stepped motions), `src/ui/utils/devicePixel.js`.
- Walking: `MatHero.jsx`, `walkerGlide.js`, `AnimatedHeroSprite`, `board/lootBob.js` (whole art pixels, the pattern that works).

**Stop and report rather than guess.** In particular, stop before any change to the art size (ruled to stay), and if keeping the carried Token animated would need a second copy of the mat's animation clocks.

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| R1 | T-1072 | **Measure the walking darkness.** Record a walking and a standing hero at the owner's size (maximised, about 1920 x 1017, 100 %; then 125 %), frame by frame, and compare: average brightness of the art, and which art rows and columns are drawn doubled from step to step. Also compare the walk frames' own colours with the standing frames in the sheets. Report: is it the art, the stepping, or both; and what each fix would look like (for example moving a walker in whole art pixels, as the loot bob does, or standing the art on a whole-size grid while walking). No code change | engineer | — |
| D1 | T-1069, T-1071 | **The carried Token crisp.** Round the overlay's position to whole device pixels (one shared helper, `devicePixel.js`); take the ghost off its own compositor layer (no `will-change: transform` on the overlay's wrapper) and check the pick-up flight and drop still play; drop the opacity fade. The bench's crisp check covers a carried Token (with T-852) | builder | — |
| D2 | T-1070 | **The carried Token keeps its animation**: the same animation as the Token on the mat, from the same clocks, continuing its cycle | builder | D1 |
| W1 | T-1072 | **Fix the walking flicker** by R1's finding. If it changes how a walker looks, a screenshot or clip pick page first | engineer | R1, the owner's pick if needed |

- R1 and D1 touch different files and may run in parallel.

## Done when

- **The gate:** it passes, with **same work** on the work check.
- **In the running game**, at the owner's maximised window and at 125 %:
  - a Token carried slowly across the mat stays as sharp as one placed, with no shimmer;
  - an enemy, a tree and a Foundation keep moving in the hand as they do on the mat, and land without a jump in their cycle;
  - picking up shows the Token solid at once;
  - a walking hero no longer looks darker than a standing one (by R1's measure, before and after).
- **Bench:** `bench:drag --compare` (drag code changes) and `bench:draw --compare`.
- **Eye-check: yes:** dragging Tokens of each kind, and a hero walking past a standing one.
