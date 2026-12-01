# Brief 1080 — Pixel-perfect drawing and movement everywhere

*Written 2026-11-30 by the planning agent from the owner's batch 7 of that
day. Tickets T-850 to T-852. Builds on brief 550 (sharp sprites) and its
diagnosis, `docs/active/research/sprite_sharpness_2026-11-08.md`.*

**What the player gets.** No moiré, shimmer or misshapen sprites, whether a
sprite stands still or moves: Tokens being dragged, heroes walking or
standing, and the star map, Atlas and Encyclopedia being dragged around.

## The owner's report (2026-11-30)

Moiré or distorted sprites appear when:
- dragging a pannable view (the star map in the Hall upgrades, the Atlas,
  the Encyclopedia);
- moving a Token on the mat;
- a hero stands on certain spots, or is walking.

The floating items were fixed by moving them pixel-perfectly (brief 550, the
loot bob in whole art pixels). The owner wants that everywhere, with
positioning logic so a sprite ends where it should after a drag. Sprites are
drawn at 2x or more; the owner proposes moving by **one screen pixel**, not a
whole 2x2 art pixel, so long as it lines up.

## The cause (from brief 550's diagnosis)

The mat is scaled to fit the window (fits of 0.76 to 0.83 measured), so art
drawn at 2x lands on screen at about 1.6x. **Art at a non-whole size cannot
be drawn cleanly at any position.** At a whole size (the diagnosis: "art at
exactly 2× stays crisp at any sub-pixel offset" for still art) every whole
screen-pixel position is clean. Pannable views translate by fractional
pixels as the mouse moves.

## Rulings (owner 2026-11-30)

1. **Art is always drawn at a whole size** (T-850): a whole number of screen
   pixels per art pixel (2x, 3x…), chosen for the window. **The mat's spacing
   still fits the window**; only the sprites' drawn size steps. Pick the
   step so Tokens never draw larger than their spacing allows (they never
   overlap, brief 890), and show the owner screenshots of the choice at their
   screen before building.
2. **Movement and positions round to one screen pixel** (T-851): every drawn
   position (Tokens, heroes, enemies, loot, bubbles riding sprites, drag
   ghosts, the pannable views' offsets) rounds to a whole **device** pixel
   (devicePixelRatio-aware), in one shared helper. **The game's own positions
   stay exact; only the drawing rounds**, so a sprite lands exactly where the
   game puts it after a drag and nothing in the engine changes.
3. **The owner's screen: 1920×1080 at 100 % Windows scale.** Test there
   first. Also check 125 % scaling, where a CSS pixel is not a device pixel.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/PERFORMANCE.md`, brief 550 and its diagnosis (above),
`bench/crisp.mjs`. Code: the mat's fit (`MatBoard.jsx`, `config/matGeometry.js`,
`boardScaleAt`), `TokenSprite.jsx`, `MatToken.jsx`, `MatHero.jsx`
(`walkerGlide.js`), `board/lootBob.js` (the pattern that works), `lootArc.js`,
`ui/dnd/DragGhost.jsx`, and the pannable views (the Hall's star chart, the
Atlas `WorldMap.jsx`, the Encyclopedia chart `EncyclopediaChartView.jsx`).
**Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| X1 | T-850, T-851 | **Measure and plan**: reproduce each case at 1920×1080 (100 %) and 125 %, with a screenshot of each, extending `bench/crisp.mjs` to judge moving sprites, a hero at rest on many spots, a Token drag and a pan in each view. Propose the whole-size art step for the owner's window with screenshots | engineer | — |
| X2 | T-850 | **Art at whole sizes on the mat**, the spacing fitting the window | engineer | X1, the owner's pick |
| X3 | T-851 | **One screen-pixel rounding helper** for every moving and placed sprite and the drag ghost | engineer | X2 |
| X4 | T-851 | **The pannable views** (star map, Atlas, Encyclopedia) pan in whole device pixels, and art inside them at whole sizes | builder | X3 |
| X5 | T-852 | **The guard**: the crisp bench judges every case from X1 and runs with the drag bench | builder | X4 |

Run X2 before brief 1070 W0 (the mat width pick), so the width screenshots
show the final art size. The drag bench and `bench:draw --compare` run per
phase (drawing and drag code change).

## Done when

- The gate passes; the work check: **same work** (drawing only).
- The crisp bench passes every X1 case at both scales. In the running game
  at 1920×1080: drag the star map, the Atlas and the Encyclopedia slowly. No
  moiré. Drag a Token across the mat and it stays one shape. Walk heroes
  around and park them on many spots with no distortion.
- **Eye-check: yes**: the art-size screenshots after X1, then one look at the
  end.

## Owner CMS to-do

None.
