# Brief 1070 — A wider mat, no native tooltips, the star chart's layering, notification and Hall star fixes

*Written 2026-11-30 by the planning agent from the owner's batch 6 of that
day. Tickets T-842 to T-849.*

**What the player gets.** A wider playmat. Every tooltip in the game's own
style, and nav bubbles named underneath like Tokens. The star chart no longer
spills over the mat in the transition. A loot tab's "+43" lingers. No banner
when an event leaves. A selected Hall star is centred and ringed. The banner
and star wording is plain.

## Rulings (owner 2026-11-30)

1. **A bigger mat, wider** (T-842): the mat itself grows sideways (more room
   for Tokens), the height stays 6.5 steps. Today it is 12 steps × 160 u =
   1,920 u wide (`config/matGeometry.js` `MAT_STEPS`, `MAT_ASPECT` 13/24;
   the dev Mat Tuner has Mat size and shape rows). **The owner picks the
   width from screenshots** at 13, 14 and 15 steps (keep the height, so the
   aspect changes), taken on the owner's screen size **after brief 1060's
   N1 and M1** have freed the nav bar's and the controls' space. Owner: "This
   shouldn't really change balancing at all". Still, tell the balancer, and
   check the world's place layouts (`world/cellMat.js`), the Starter Camp
   layout and the bench boards (a WORK CHANGED is likely: say which).
2. **No native tooltips anywhere** (T-843): every `title=` (and any other
   browser tooltip) is replaced by the game's tooltip or removed. A check in
   the gate (lint or test) keeps them out.
3. **Nav bubbles show their name underneath** (T-844), styled like the Token
   titles, **at once on hover** (no 0.4 s wait).
4. **The star chart stays inside its view** (T-845): switching between the
   Guild Hall and the mat, the chart (taller than the screen) draws over the
   mat above its own top line. Clip it to its view so nothing shows past the
   star map's edge.
5. **An item tab's "+43" stays longer** (T-846): the gain that pops out of
   the side of an item tab lingers **about three times as long** as now (the
   owner may tune it at the eye-check).
6. **No banner when an event leaves** (T-847): if that event's arrival banner
   is still showing, it is **updated** to say the event has left, and is
   dismissed as usual. Otherwise nothing.
7. **A selected Hall star** (T-848): the chart **centres on it** and a
   **circle surrounds its icon**.
8. **Wording** (T-849): the major notifications' (banners') wording and the
   Guild Hall stars' text are rewritten plain and exact (today, for example,
   "Far Horizons – lands past the next border"). **The planning agent drafts
   both lists** (`docs/active/banner_and_star_wording.md`) and the owner
   approves them before W1.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/active/concept_tone_and_world.md`, `concept_token_spacing.md`.
Code: `config/matGeometry.js`, `matTuning.js`; `nav/BubbleMenu.jsx`; the
Guild Hall view and its transition (`ReactRoot.jsx`, the sky/constellation
components); `notifications/ItemStubColumn.jsx`, `routing.js`,
`BannerStack.jsx`, `bannerKinds.js`, the events' leave path
(`TimedChanges.js` `event_time_up`, `event_unworked`); the Hall star
inspection (`GuildUpgradeInspection.jsx`), `hallStarText.js`. **Stop and
report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| W0 | T-842 | **The mat width pick**: screenshots at 13, 14, 15 steps on the owner's screen; then the owner's width fixed in, with layouts, the Starter Camp and bench boards checked | builder | 1060 N1, M1; 1080 X2 (art at whole sizes) |
| T1 | T-843, T-844 | **No native tooltips; nav bubble names** | builder | 1060 N1 |
| S1 | T-845, T-848 | **The star chart's clip; a selected star centred and ringed** | builder-lite | — |
| B1 | T-846, T-847 | **The "+43" lingers; the event-left banner** | builder-lite | — |
| W1 | T-849 | **The approved wording** into the banners and Hall stars | builder-lite | owner approval |

## Done when

- The gate passes (with the new no-native-tooltip check). The work check is
  same work, except W0's mat width (say which scenarios moved).
- In the running game: the mat is the picked width. No browser tooltip on any
  button (hover every nav bubble, the top bar, the Bank, the Hall). Nav names
  show under the bubbles at once. Hall to mat and back: nothing of the chart
  over the mat. A Hall star click centres and rings it. A loot "+43" lingers.
  An event leaving updates its banner if it's still up, else shows nothing.
- **Eye-check: yes**: the width screenshots, then one look.

## Owner CMS to-do

None. Owner to-do: pick the mat width from the screenshots; approve the
wording list when the planning agent posts it.
