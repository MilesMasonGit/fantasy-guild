# Brief 1220: the Atlas shows its ground, and costs read the same everywhere

*Written 2026-12-10 by the planning agent from the owner's feedback of that
day. Tickets T-948 to T-952.*

**What the player gets.**
- **Atlas ground:** the Atlas no longer floats in a void. Ground and water run across the whole map. Only the hexes and what is on them stay hidden past what you can reach.
- **Hexes:** each hex shows its three most common nodes instead of a busy item row.
- **Hover box:** hovering a hex shows sprites outlined green or red, so you can see at a glance what you have.
- **Cost lines:** every full cost list in the game uses one item-cost line and one skill-requirement line.

## Rulings (owner 2026-12-10)

### The Atlas
1. **Ground across the whole view** (T-948).
   - **Today:** ground is painted only under shown cells. Every other pixel is flat fog (`FOG_RGB`, `worldPicture.js`), and shown ground also fades into fog past the shown rings.
   - **Change:** paint ground and water everywhere the map can scroll.
   - **Past what can be reached:** only the **hex lines and the content** (node sprites, names) are hidden. A sneak peek at the ground type is fine.
   - **How the peek is made:**
     - It is a **terrain-only** reading per cell, from the same seed. A place generated later must match the ground its peek showed.
     - It **generates no place**, adds nothing to the world state or the save, and leaves brief 1090 A1's lazy generation as it is: content past ring 3 is still made only for settled and frontier places.
   - **Draw cost:** watch it. The picture is painted in a worker (`worldPicture.worker.js`). If painting the whole view costs too much, stop and report with numbers rather than cut the reach.
2. **Three node sprites on a hex** (T-949).
   - The yield icon row on each hex goes (`Contents` in `WorldMap.jsx`, `MAX_ICONS`).
   - The hex shows its **three most common resource nodes** by copies on that place's mat, layered slightly over each other, centred, with the most common in front.
   - Enemies and buildings are left out.
   - A place with fewer kinds shows fewer.
   - Ring 0 keeps the Guild Hall.
   - **Owner, after G2 (2026-12-10):** the sprites sit on the hex's centre line, and tree nodes show their **Forest**, not single trees. A Forest or Orchard keeps its grove picture and **ranks among the place's nodes by its tree count**.
3. **The hover box shows sprites, not numbers** (T-950), in this order:
   1. **Requirements:** the skill levels needed, as skill sprites.
   2. **Yields:** item sprites.
   3. **Price:** the items and coins paid, as sprites.

   - Requirement and price sprites are **outlined green** when the guild has enough and **red** when not.
   - No names or amounts: the exact costs and names are in the side panel.
   - **Owner, after G2 (2026-12-10):** the sprites are the same size as loot drops on the mat.
   - The terrain line and the ring-lock and beyond notes stay as they are.
   - The green and red here are an icon's own outline inside a tooltip. Check them against brief 1170 O2's outline meanings and say if they clash.

### Cost lines everywhere
4. **One item-cost line** (T-951).
   - **Format:** a cost reads like a regular item bar: sprite, name, and the **amount needed** where an item's quantity sits. Build it on `EntityRibbon`, the shared item bar.
   - **Colour:** it has its own colour scheme so it reads as a cost: **green when the Bank has enough, red when not**.
   - **Under the bar:** a fairly plain text line, **"In bank: 1k"**, in short form (`countShort`). It shows the **exact number on hover** (`countFull`).
   - **Item hover:** hovering the item shows its tooltip, as every item does (brief 1170 O4).
5. **One skill-requirement line** (T-952).
   - **Format:** the same bar with the skill's icon and name, and the **level needed** where the quantity sits.
   - **Colour:** **vibrant blue** when a hero meets it, **faded grey** when not.
   - **Under the bar:** the pick page shows it with and without a matching under-line, for example "Best hero: 12". The owner picks.
6. **Where they are used.** Every **full cost list**:
   - the Atlas side panel's Price (`WorldPrice.jsx` `PriceRows`);
   - the Token card's requirements (`TokenCard.jsx`);
   - the Guild Hall upgrade (`GuildUpgradeInspection.jsx`);
   - the Foundation and shop cards (`ShopPanel.jsx` `PricePill`);
   - the recipe card's ingredients and level, as redesigned in brief 1210.

   **Small hover boxes and compact pills keep sprites only**: the hex hover box above and the recipe list's `InputPill`.
7. **Look first** (owner's way: pick from a screenshot page, then build only that design).
   - The builder makes one pick page with two or three looks of each line: the shade of the green, red, blue and grey; a tinted bar or a coloured edge; the under-line's size.
   - Each look is shown in a real panel at real size.
   - Use the greys the owner picked (brief 1170 O5) where a grey is needed.

## Picks (owner 2026-12-10)

- **Cost line: look C.** A dark bar with a full bright outline in the game's green and red, and the In bank line under the name. The amount (x5) and the In bank number are in **white**, for legibility.
- **Skill line: look C.** A bright blue outline, grey when unmet, with the level text in white. Built with the Best hero line under it; the owner rules on that line at the look.

**Later rulings (owner 2026-12-10, evening):**
- **Shop and Foundation cards may grow** taller or wider to fit cost lines. They were built at 220 × 442 (from 184 × 280).
- **Recipe card ingredients are full cost lines**, and the ingredient pills there are gone.
- **The Best hero line** under a skill requirement is **kept**.

**Owner, after the eye1210-19 build (2026-12-10, late):**
- **Three hex states:** settled in full colour; could be settled at half colour; cannot be settled in greyscale. The flashing on could-be-settled hexes goes. **Half colour means in reach** (owner 2026-12-11; T-989): any place next to the guild's land, whether or not it can pay. Grey means beyond reach, **including places behind a ring star not yet bought** (owner 2026-12-11, T-994). The hover box's green and red sprites say what is missing. This replaces the built rule, where half colour meant affordable now. **The glow moves to the current place** (owner, same night; T-986): the hex the guild is on glows in place of today's flag, and the flag goes.
- **Up to four node sprites** on a hex, in a 2 × 2 layout (this amends ruling 2's three).
- **The hover box** (this amends ruling 3):
  - **Requires** becomes **Requires Skill**, drawn with the skill-requirement bar.
  - **Price** becomes **Settling Costs**: sprites with the amount needed at the bottom of each sprite.
  - **Yields** comes last, each sprite with a white outline.
- **No hover tooltips on item bars anywhere**: cost lines, loot tables and the rest. The amount must not flicker when its short and full forms are the same (T-980).

## Read first

- **Project docs:** `CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`, `docs/reference/TERMS.md`.
- **Briefs:** 1090, 1170 (O2, O4, O5), 1210 (the recipe card).
- **Atlas code:** `ui/components/atlas/` (`WorldMap.jsx` `Contents` and its tooltip, `WorldPrice.jsx` `CellTip`, `PricePills`, `PriceRows`, `worldPicture.js` `landGrid`, fog and fade, `worldView.js` `cell.token`, `worldMapLayout.js`) and `systems/world/Settling.js` (`shownCellIds`, `growWorld`, `outputsOf`).
- **Shared pieces:** `ui/components/base/EntityRibbon.jsx`, `utils/Formatters.js` (`countShort`, `countFull`, `haveNeedText`).

**Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| G1 | T-948 | **Ground across the whole view**: terrain-only peek per cell, no hex lines or content past what can be reached, no fog void; draw cost measured | engineer | — |
| G2 | T-949, T-950 | **Three node sprites on a hex; the hover box in sprites** | builder | — |
| C1 | T-951, T-952 | **Pick page** for the two lines (two or three looks each, in real panels) | builder-lite | — |
| C2 | T-951, T-952 | **The two shared lines**, used in the Atlas side panel, the Token card, the Guild Hall upgrade and the Foundation and shop cards | builder | C1 picked |
| C3 | T-951, T-952 | **The recipe card** uses the lines | builder-lite | C2, 1210 Q3 |

- G1 and G2 touch different files and can run in parallel, but G2's hover box and C2's side panel both touch `WorldPrice.jsx`, so run them one after the other.
- G2's hover box and brief 1170's hover and tooltip work may share files: cut G2 after 1170.

## Done when

- **The gate:** the gate passes, and the work check reads same work. The peek changes no world state, so say if a fixture moved.
- **In the running game:**
  - the Atlas shows ground and water to every edge you can scroll to, with no hexes or nodes past the frontier;
  - a settled place later matches the ground its peek showed;
  - each hex shows up to three overlapping node sprites and no item row;
  - the hover box shows requirement, yield and price sprites, outlined green or red;
  - the side panel, Token card, Guild Hall upgrade and Foundation cards show the picked cost and skill lines, with "In bank: 1k" turning exact on hover.
- **Bench:** `bench:draw --compare` for the Atlas after G1.
- **Eye-check: yes**, one look for the Atlas and one for the cost lines.

## Owner CMS to-do

None.
