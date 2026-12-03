# Brief 1150 — Feedback on the newest build: nav Limes, Pick bubbles, hitbox rings, Token cards

*Written 2026-12-02 by the planning agent from the owner's notes on the
newest test build. Tickets T-894 to T-903. Fixes to pieces built by briefs
1050 (Limes), 1060 (Pick bubbles), 1020 (hitbox rings) and 970 P6 (card
layouts): where a piece is still on an eye-check branch, fix it there before
it merges.*

## Rulings (owner 2026-12-02)

### Misc
1. **The nav bar Limes is an orb** (T-894): the same size as the other
   bubbles, popping out the same way. Amends brief 1050 ruling 4 ("a big
   Limes figure, larger than the round buttons").
2. **The "Pick Recipe / Prayer / …" bubble stays put on hover** (T-895):
   today it moves when the hover starts (it rides the sprite's float). Anchor
   it to the Token's resting place, not the floating sprite.

### Hitbox rings (brief 1020)
3. **The ring draws on top of the dragged sprite** (T-896), not under it.
4. **No jitter** (T-897): dragging around another Token's ring, the dragged
   Token jumps as it hunts for space. Smooth it: keep the last spot until a
   new one is clearly better (a little hysteresis), and glide between spots
   rather than snap.
5. **Less sensitive, and arcs, not circles** (T-898): a ring shows **only when
   two Tokens are very close**, and only **the arc where they're close to
   touching** is drawn, fading out along the circle, never the full circle.

### Token cards (970 P6's layouts)
6. **No art gap at the top** (T-899): remove the gap left to show the art;
   the **module backgrounds become see-through** so the scene shows behind
   them.
7. **A status strip for what's happening over time** (T-900): each thing in
   progress (regrowing, refreshing, next spawn, leaving, growing a crop) is
   one strip near the top with an icon, a plain line and a **progress bar**
   with the time left: "Regrowing into an Oak Tree · 0:40". Nothing shows
   when the node is simply ready.
8. **Descriptive lines** (T-900): a line names what it's about. "Spawns Oak
   Tree: 3/3", not "Spawns 4/4 Full". The same goes for every status and
   mechanic line (by `docs/reference/TERMS.md`; the writer owns the
   patterns).
9. **Level, XP, Time and Charges in a 2×2 grid** (T-901) on the card.

### The mat's edges (owner, same day)
10. **The mat controls are still not under the mat** (T-902): brief 1060 M1
    is reported built on `eye/features-1128`, but in the owner's build they
    sit where they were. Check the build against 1060 ruling 5 (below the mat,
    on the left, in the hero bar's row; hidden with the Bank, Shop, Hall,
    Atlas, Encyclopedia) and fix it; say what went wrong.
11. **A hovered nav orb pops out just a touch over the playmat** (T-903),
    barely onto its left edge, drawn above the mat. Amends 1060 N1 ("pop out
    to today's position").
12. The wider mat (1070 W0) stays where it is, after 1080 X2 (owner).

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/TERMS.md`, briefs 1020, 1050, 1060, 970, 1140 (charges and
refresh timers are coming: build the strip so the new timers drop in). Code:
`nav/BubbleMenu.jsx` and the nav Limes; the Pick bubble and the hover float
(`TokenBubbles.jsx`, `lootBob.js`); the hitbox rings and the drag landing
(`MatRings.jsx`, `DragGhost.jsx`, `MatPlacement.findSpot`); the card
(`TokenCard.jsx`, `tokenCard.js`: `spawnLine`, `respawnLine`, `growthLine`,
`leaveLine`, the `LIFECYCLE` block). **Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| F1 | T-894, T-895 | Nav Limes as an orb; the Pick bubble anchored | builder-lite | — |
| F2 | T-896, T-897, T-898 | Hitbox rings: on top, smooth landing, near-contact arcs. **The drag bench runs** | builder | — |
| F3 | T-899, T-901 | Card: no art gap, see-through modules, the 2×2 grid | builder-lite | — |
| F4 | T-900 | Card: the status strip with progress bars, descriptive lines | builder | F3 |
| F5 | T-902, T-903 | The mat controls under the mat; the nav orbs pop out a touch over it | builder-lite | F1 (same nav files) |

F1, F2 and F3 touch different files and can run in parallel.

## Done when

- The gate passes; the work check: same work.
- In the running game: the nav Limes matches the orbs. A Smithy's "Pick
  Recipe" bubble doesn't move when hovered. Dragging a Token past another
  shows a short arc only where they nearly touch, drawn over the dragged
  sprite, and the Token glides without jitter. A card has no gap at the top,
  and the scene shows through its modules. An Oak Forest's card reads
  "Spawns Oak Tree: 3/3" with a strip for the next one. A Stump's strip reads
  "Regrowing into an Oak Tree" with a filling bar. Level, XP, Time and Charges
  sit in a 2×2 grid. The controls sit under the mat at the left, gone with the
  Bank open; a hovered nav orb reaches just onto the mat.
- **Eye-check: yes**, one short look.

## Owner CMS to-do

None.
