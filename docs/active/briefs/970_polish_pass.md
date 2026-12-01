# Brief 970 — Polish pass, part one: every Token moves, the hover moment, cards, loot and selling

*Written 2026-11-28 by the planning agent from the owner's interview
([concept_polish_pass.md](../concept_polish_pass.md)). Tickets T-798 to
T-806; cancels T-769 (except its warning look, kept for a fighting enemy).*

**What the player gets.** Any Token can be dragged anywhere. Resting the
mouse on a Token for 0.4 s lifts it off the mat, shows a small badge strip
above it (settings gear, skill icon), its name below and its reach; every
producing Token shows its main drop in a bubble. Outlines appear only when
they mean something. Token cards are laid out per skill on a skill
background, share one target picker that picks for you when there's only
one choice, and show Loot and a collapsed Rare Loot section; a rare drop
pops a gold "Rare!". Selling lets you choose how many, one item or several
at once.

## Rulings (owner 2026-11-28)

All in [concept_polish_pass.md](../concept_polish_pass.md); the ones a
builder could get wrong:

1. **Every Token moves**, map nodes and enemies too. A tree dragged away
   stays its Forest's tree. A worked Token can be moved (its hero walks to it
   or drops it out of reach); **only an enemy in a fight can't**, with the X
   and "This can't be moved".
2. ⚠️ **Amended 2026-11-30 (owner, brief 1060 H1, T-837): no badge strip or frame; skill and level under the name; a 'Pick Recipe' speech bubble at rest replaces the gear; the lift is the loot float.** Was: **Hover: one moment at 0.4 s** (lift, badge strip, name below, reach).
   Only Tokens that can move lift. The centre gear moves into the strip and
   **shows there at all times while the Token needs a recipe or target**.
3. **Bubble: the one most likely drop**, on hover, on every Token that drops
   items; **none on camps, spawners, enemies**.
4. **Outlines at rest only when they mean something**: drag highlights,
   Find matches, the red alert, the appear flash, tutorial highlights stay.
5. **Card backgrounds per skill, a Token may override**; missing ones get a
   **stand-in picked from the existing backgrounds** (list them for the owner).
6. **Auto-pick** when a target selector has one option; it stays when more
   appear.
7. **Rare Loot** collapsed with its overall chance; enemy cards use Loot and
   Rare Loot too; gold **"Rare!"** like Crit!, no twinkle.
8. **Sell starts on Half**, single item and every popup line; **every sale
   confirms**.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`.
Code read 2026-11-28 (the code wins):
`systems/board/FixedTokens.js` around 71 (fixture, landmark, planted,
`staysPut`), `Placement.moveTokenTo` around 213, `MatToken.jsx` around 339
(no pointer-down on fixed Tokens), `Cartography.js` around 138;
`board/hoverRest.js` (name 150 ms, ring 400 ms), `TokenBadges.jsx`,
`matMarks.js`, `centreAlert.js` (the centre gear and its pulse);
`TokenBubbles.jsx` around 228-283, `RecipeBubble.jsx`; `spriteOutline.js`;
`TokenCard.jsx` (Loot around 444, Rare finds around 672-734, CampList and
NodeList around 935-1065), `tokenCard.js`; `lootEffects.js`
(`LOOT_RARE_TWINKLE`), `fightFloats.js` (the Crit! look);
`drawer/ItemDrawer.jsx` (Sell), `BankTab.jsx` (select mode, Sell selected),
`Coins.js`; `assets/backgrounds/` and `sprite-manifest.js`. **Stop and
report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| P1 | T-804 | **Every Token moves.** Lift the fixed rule for the player (keep it for the dev layout tool only if it still has a use); Forest membership survives a move; a worked Token's hero re-walks or drops; a fighting enemy refuses with T-769's X and bubble. Check what else read "fixed" (spawner replanting, map nodes, events' timers, fishing spots' drift) and report each | engineer | — |
| P2 | T-805 | **The hover moment** at 0.4 s: lift, badge strip (gear, skill icon), name below, reach. **Screenshot page first** (two or three lifts and strips), then build the owner's pick. The centre gear moves to the strip, always shown while a pick is missing | builder | P1 (what can lift) |
| P3 | T-798, T-799 | **Bubbles and outlines.** The most-likely-drop bubble on every dropping Token, on hover; none on camps, spawners, enemies. Find and remove any decorative outline at rest | builder | P2 (the bubble's place under the strip) |
| P4 | T-802, T-803 | **Loot and Rare Loot** sections on every card, enemy cards included; the gold "Rare!" float on a rare drop | builder-lite | — |
| P5 | T-801 | **One target selector** (Hideout camps, Laboratory kinds) with auto-pick; the dial on camp cards | builder | 920 M2, M3 |
| P6 | T-800 | **Card layouts per skill, backgrounds per skill.** One frame; Crime and Summoning layouts with the standard recipe selector; Enchanting when its content exists. **Screenshot page first.** Stand-in backgrounds listed for the owner | builder | P4, P5 |
| P7 | T-806 | **Sell quantities**: inline presets, slider, number box (start Half, confirm every sale); the multi-item popup with a master bar and per-line controls. Share the quantity control with Use | builder | 400 B4 |

P1 and P4 can run in parallel; P2 and P3 touch the same mat files, one at a
time.

## Done when

- The gate passes; **expect WORK CHANGED** only if a bench scenario relied on
  a Token being fixed (say which).
- In the running game: drag a Copper Vein, an Oak Tree from a Forest (the
  Forest doesn't replant), a map enemy; try to drag an enemy mid-fight (X and
  bubble); rest the mouse on a Token (lift, strip, name below, reach, all at
  once; a quick sweep shows nothing); a new station shows its gear in the
  strip until a recipe is picked; a tree's bubble shows Logs; a camp shows no
  bubble; a card's Rare Loot is closed and names its chance; QA a rare drop
  and see "Rare!"; a Hideout with one camp in reach picks it; sell Half of a
  stack and three stacks from the popup.
- **Eye-check: yes**: the two screenshot pages (P2, P6) first, then one look
  after P4 and one at the end.

## Owner CMS to-do

None. Art: the owner draws the missing skill backgrounds from P6's list,
whenever they like.
