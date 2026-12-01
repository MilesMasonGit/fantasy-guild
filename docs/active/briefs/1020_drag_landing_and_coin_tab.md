# Brief 1020 — Drag shows where it lands, with hitbox rings; coins fly like loot

*Written 2026-11-30 by the planning agent from the owner's batch 2 of that
day. Tickets T-820 to T-822.*

**What the player gets.** While you drag a Token, it is always drawn where it
would really land, and faint hitbox circles show what is in the way,
brightening where two Tokens would touch. Coin piles fly to a coin tab in
the notification column like any other loot. That tab counts every coin you
earn and shows your coins per hour.

## Today (code read 2026-11-30)

- **The drag ghost always follows the cursor** (`ui/dnd/DragGhost.jsx`
  around 82-127), even over a crowded spot, dry land for a Dock or off the
  mat. A drop is nudged to the nearest legal spot within `nudgeReach` (160 u,
  `MatPlacement.js` around 412-442, `matTuning.js` around 105) or flies back
  with a reason (`dropOnMat.js` around 56-118). The honest landing point
  already exists: `useTokenDragLanding` in `MatRings.jsx` (around 58-93)
  runs `MatPlacement.findSpot` every frame, but only a few Tokens show a ring
  there. Hitboxes are never drawn. Spacing is `minGap` = (hitR_A + hitR_B) ×
  (1 − overlap) with hitbox 100 %, overlap 0 (`MatPlacement.js` around
  118-128).
- **Coins**: a kill's or theft's coin pile (`CoinDrops.js`) flies to the
  **Guild Hall** (`lootFlight.js` `lootFlightTarget`,
  `ParticleOverlay.jsx` around 360-456), because coins have no stub
  (`stubLanding.js` around 130, `routing.js` fed only by
  `INVENTORY_UPDATED`). Selling and refunds show nothing but the top-bar
  count (`MatCoinCount.jsx`, `COINS_UPDATED`).

## Rulings (owner 2026-11-30)

1. **The dragged Token is drawn at the spot it would land**: the nearest
   legal spot `findSpot` gives, with the cursor free. **When no legal spot is
   in reach, it stays at the last legal spot**, and a drop puts it there.
   Before any legal spot has been found (a Shop or Bank Token still off the
   mat), it follows the cursor as today. For every Token and every drag: mat
   Tokens, the Shop, the Bank.
2. **Hitbox rings**: during a drag, the carried Token shows a faint circle
   (its hitbox, `hitR`), and so does each Token near it (about one Token's
   width beyond touching). Where two circles meet or would meet, **both
   brighten at the meeting point**. Faint everywhere else.
3. **Coins get a tab in the notification column like any item's**, in the
   usual order (not pinned first): coins gained, and the rate per hour on
   hover. **Coin piles fly to it** like loot (no more Guild Hall flight).
   **Every coin earned counts in the tab**, selling and refunds included, but
   those have no flight.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/active/concept_token_spacing.md`, brief 890, and **brief 970 P1–P2**
(every Token moves, the hover lift: same drag files, so build this after
them). **Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| H1 | T-820 | **The ghost lands honestly**: draw the dragged Token at `findSpot`'s spot each frame; keep the last legal one when none is in reach; the cursor stays free. Check the drag bench and the 970 P1 rule that a fighting enemy can't be lifted | builder | 970 P1, P2 |
| H2 | T-821 | **Hitbox rings**: **a screenshot page first** (two or three looks: line weight, colour, how the meeting point brightens), then build the owner's pick. Measure with the drag bench (the ring is drawn every frame of a drag) | builder | H1 |
| C1 | T-822 | **The coin tab**: a stub for coins in the item column, fed by `COINS_UPDATED` (every coin, sales and refunds too), with a rate per hour; coin piles fly to it; the Guild Hall fallback stays for real items without a stub | builder | — |

C1 can run beside H1. **The drag bench runs for H1 and H2** (drag code
changes).

## Done when

- The gate passes; the work check: **same work** (nothing here changes the
  game's rules).
- In the running game: drag a Token into a crowded corner. It is drawn at the
  free spot beside the crowd, never on top of it, and dropping leaves it
  exactly there. Drag a Dock over dry land and it stays at the last water
  spot. The circles show and brighten where Tokens would touch. A kill's coin
  pile flies to the coin tab. Selling 50 items raises the coin tab's count
  with no flight.
- **Eye-check: yes**: the ring screenshot page, then one look after H2 and C1.

## Owner CMS to-do

None.
