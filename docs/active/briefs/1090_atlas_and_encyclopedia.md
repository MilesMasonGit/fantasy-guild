# Brief 1090 — The Atlas shows what you can reach; the Encyclopedia gets filters, an inspection pane and readable text

*Written 2026-11-30 by the planning agent from the owner's batch 8 of that
day. Tickets T-853 to T-864.*

**What the player gets.** The Atlas draws one rope, at the edge of the rings
you've opened. Past ring 3, the world only appears as you reach it. Every
reachable place has a clean map preview and lists its enemies. The
Encyclopedia sits properly between the top bar and the heroes, has filters,
opens an inspection pane beside the book, shows mastery on each entry, and
its text is readable.

## Rulings (owner 2026-11-30)

### The Atlas
1. **One rope** (T-853): only the **edge of the furthest open ring** shows;
   it moves out when the next ring star is bought. Today every ring has one.
2. **What shows and is generated** (T-854):
   - **Rings 1 to 3 show in full**, as today.
   - **From ring 4 outward, only settled places and their frontier** (the
     places next to them) inside opened rings are **generated and shown**.
     Settling one place in ring 5 must not generate and draw all of ring 6.
   - Generation stays deterministic: a place generated later is the same
     place it would have been (same seed per cell).
3. **Map previews** (T-855): **every shown place that can be reached**
   (settled and frontier) has a preview, and a preview **shows only the map**
   (ground, water), **no Tokens**.
4. **An Enemies section** (T-856) beside Yields on a place: its camps and
   bosses, as Yields lists its resources.

### The Encyclopedia
5. **The Encyclopedia button on a Token card** (T-857) gets the same outline
   as the card row's other buttons (Demolish, X).
6. **The book's layering** (T-858): the book sprite draws **above the top
   bar and below the heroes** (today both cut it off).
7. **The search and recently viewed panes** (T-859) get their own gradient,
   in the style of the other menus' gradients.
8. **Text removed** (T-860): "Find any item, Token, enemy or recipe, then
   follow its chart", and "Already above" on an entry.
9. **Filters** (T-861): kind chips (Items, Nodes, Buildings, Enemies,
   Recipes; one or several) and a **skill picker** that narrows any of them;
   search works inside the filter.
10. **Mastery on the entry** (T-862): each node's and enemy's own entry
    shows its mastery (the dial, brief 920). **The Mastery button and its
    list of every kind go** (amends 920 M3's Encyclopedia mastery page).
11. **An inspection pane on the left of the book** (T-863): selecting an
    item or a Token opens it there, showing the **same item info**
    (brief 1040) **or Token card** (per skill, brief 970 P6) as on the mat,
    enemies their card.
12. **Readable text** (T-864): the collection log lines at the bottom use
    dark text with a dark outline. Use **white text with a dark outline**.
    *Look rule (owner): almost always white text with a dark outline,
    meant to be highly readable* (also in `design_pass_notes.md`).

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/active/concept_world_map.md`, `concept_biomes_and_terrain.md`,
briefs 920, 970 P6, 1040. Code: `systems/world/` (`frontier.js`
settled / frontier / beyond, `generate.js`, `ringStars.js`),
`ui/components/atlas/` (`WorldScreen.jsx`, `WorldMap.jsx`, `MapPreview.jsx`,
`mapPreview.js`); `ui/components/encyclopedia/` (`EncyclopediaScreen.jsx`,
`EncyclopediaChartView.jsx`), the Token card's button row (`TokenCard.jsx`).
**Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| A1 | T-854 | **Lazy world past ring 3**: generate and show only settled and frontier places from ring 4 (in open rings), deterministic per cell; check saves, the world map drawer, ring stars and the ledger's world reading | engineer | — |
| A2 | T-853, T-855, T-856 | **One rope; previews for every reachable place, map only; Enemies section** | builder | A1 |
| E1 | T-857, T-858, T-859, T-860, T-864 | **Encyclopedia look fixes**: button outline, layering, pane gradients, text removed, white outlined text | builder-lite | — |
| E2 | T-861, T-862 | **Filters; mastery on the entry, the Mastery list gone** | builder | E1 |
| E3 | T-863 | **The inspection pane** on the book's left | builder | E2, 1040 I1 |

A and E touch different files and can run in parallel.

## Done when

- The gate passes; the work check: same work (A1 must not change an existing
  world's settled places, so say if a fixture moved).
- In the running game: the Atlas shows one rope at the open edge. Rings 1 to
  3 show whole. Settle into ring 4 (QA) and only its neighbours appear
  beyond. A frontier place's preview shows ground and water, no Tokens, and
  lists its enemies. The Encyclopedia's book sits over the top bar and under
  the heroes. Filters and the skill picker narrow the list. An Oak's entry
  shows its mastery dial with no Mastery button. Clicking an item opens its
  info on the left. The log text is white with a dark outline.
- **Eye-check: yes**, one look for the Atlas and one for the Encyclopedia.

## Owner CMS to-do

None.
