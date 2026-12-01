# Brief 1100 — Settings over any screen, the top bar's look, a cleaner combat card, damage splashes

*Written 2026-11-30 by the planning agent from the owner's batch 9 (the last)
of that day. Tickets T-865 to T-869.*

**What the player gets.** Settings and Limes's Guidebook open over whatever
screen you're on. A new top bar, picked from three layouts. A combat card
that shows only what matters. A minimised fight that can be moved, maximised
or closed and still shows the hits. Damage numbers that splash on the target
and stay readable.

## Rulings (owner 2026-11-30)

1. **Settings and the Guidebook open on top** (T-865): today opening
   Settings sends the view back to the playmat. Settings and Limes's
   Guidebook (brief 1050) open **over the current screen** (Hall, Atlas,
   Encyclopedia, Bank, mat) without closing it, and **close when a
   different navigation is chosen**.
2. **The top bar's look** (T-866): keep the **location banner**, add the
   **logo**, keep the **coins in the centre**. Today's arrangement doesn't
   work as a whole. **A screenshot page of three layouts in the real game
   first** (for example: logo left, coins centre, banner right; the banner
   centred with the coins under it; a slim bar with the banner hanging
   below); the owner picks or mixes, then that one is built.
3. **The combat card** (T-867), the fight window's enemy and hero sides:
   - **Attacks**: show **icon, name and % chance** only. **No "Just used"**:
     the used attack's row gives **a brief coloured flash** (the builder
     proposes the colour; the owner sees it at the eye-check). The **damage
     type shows on hover**, not on the row.
   - **Combat styles**: show **the hero's style and the enemy's**. Levels
     without "/99".
   - **No "Won/Lost" line** on the card: the result shows **over the combat
     pane** when the fight ends. **No "Defeated Goblin in 5s"** line.
4. **The minimised combat pane** (T-868): **movable** (drag it, and it
   remembers where), with **maximise and close buttons**. Closing only hides
   the pane; the fight goes on. It **shows the damage numbers**.
5. **Damage numbers** (T-869): **a splash over the target**, not floating
   upward, and **staying on screen longer** (about twice today's time; the
   owner may tune it at the eye-check). On the mat and in the fight window
   alike.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/active/concept_combat_v2.md`, `concept_combat_styles.md`, brief 950
(moves as percentages, the fight window's badges), brief 1050 (the
Guidebook), brief 1060 N1 (the nav bar). Code: `nav/BubbleMenu.jsx`,
`hooks/useUIModals.js` (what Settings closes), `SettingsModal.jsx`; the top
bar (`MatTopBar.jsx`, `MatCoinCount.jsx`, the location banner,
`config/areaBanners.js`); `combat/FightPanel.jsx`, the enemy card,
`fightFloats.js` and the CSS floats (`tailwind.css` around 663). **Stop and
report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| S1 | T-865 | **Settings and the Guidebook on top** | builder-lite | 1050 L2 (the Guidebook) for its half |
| T1 | T-866 | **The top bar**: three layouts on a screenshot page, then the pick | builder | — |
| F1 | T-867 | **The combat card** | builder | — |
| F2 | T-868, T-869 | **The minimised pane; damage splashes** | builder | F1 |

S1, T1 and F1 touch different files and can run in parallel.

## Done when

- The gate passes; the work check: same work (display only).
- In the running game: open the Atlas, then Settings. The Atlas stays behind
  Settings, and clicking the Bank closes Settings. The top bar is the picked
  layout. In a fight, the attack rows read icon, name and %, and the used one
  flashes; the damage type shows on hover; both styles show with no "/99";
  no Won/Lost or "Defeated … in 5s" lines; the result appears over the pane.
  Minimise the fight, drag it, maximise and close it, and see the hits on it.
  Damage numbers splash on the target and linger.
- **Eye-check: yes**: the top bar page, then one look at the fight.

## Owner CMS to-do

None.
