# Brief 1260: Farmland grows what you pick

*Written 2026-12-16 by the content agent. Source: [concept_farmland_lifecycle.md](../concept_farmland_lifecycle.md), approved by the owner 2026-12-16. Tickets T-1051 to T-1054. The concept doc's rulings are locked; its "Calls the owner has not ruled on" were shown to the owner and approved with it.*

**What the player gets.** Buy Farmland, pick a recipe, and the seeds go in at once. It grows for a long time with nobody working it, then becomes a Field, a Bush or an Orchard. A harvested Field turns back into Farmland and waits for the next pick.

## Where things stand (read 2026-12-16)

- `src/systems/board/Foundations.js`: Farmland is a Foundation; a Construction hero works it and it becomes the recipe's `tokenId` (30 s). Eleven recipes build on it: the Field, the Herb Garden, the Grapevine, the Apple Orchard and the seven Forests.
- `src/systems/board/Fields.js`: a Field is a station that holds its crop as state (empty, growing, ripe), counts growth on `clocks.fieldMs`, keeps its harvests itself, and sows its pick again at the last harvest. **The seed is owed and paid by the first harvest.**
- Wild bushes and fruit trees already refill in place (`Respawn.js`); Forests and Orchards already spawn (`SpawnerSystem.js`).
- The Well, Composter, Beehive, Greenhouse and Manor Farm reach Fields by the tag `Field`, the id `token_wheat_field` or the farming category.
- `Demolition.js` clears a Token off the mat; it never leaves a Foundation behind.

## What to build

1. **Planting.** Picking a recipe on Farmland takes its seeds from the Bank (then loot on the mat) **at that moment** and growing starts. No hero, no Construction. Short of seeds, the recipe cannot be picked and the picker says what is missing. ⚠️ This overrides "every task takes its items as it ends" (owner, 2026-11-10) for planting only.
2. **Growing.** A clock on the Farmland, shortened by Grow Time in reach down to the standard floor. One shared Growing picture for everything. It runs in time away like any other clock.
3. **Becoming.** When grown, the Farmland turns into the recipe's Token in place: a Field, a Bush or an Orchard/Forest. It remembers that it stands on Farmland (`builtOn`), so the Shop's price still counts it.
4. **A Field's end.** A Field is ripe from the start, is harvested by a Farming hero in a few quick cycles, and after the last one turns back into **empty Farmland**. Nothing is replanted and the pick is not kept.
5. **Clearing** a Bush, an Orchard or a Forest that stands on Farmland leaves the Farmland; an Orchard's or a Forest's own trees stay on the mat, as now (owner, 2026-12-17). Clearing a growing Farmland leaves empty Farmland and the seeds are lost, so it asks first. Clearing empty Farmland works as today.
6. **Wild and camp copies** (a map's Forest, the Starter Camp's Oak Forest) do not stand on Farmland and clear as today. **The same Token serves wild and grown** (owner, 2026-12-16): a Lavender Garden the world placed replaces today's Wild Lavender Token. A wild Field refills where it stands after its last harvest, as Wild Lavender does now; one on Farmland turns back into Farmland.

**Suggested shape** (the engineer may choose better): each crop's Field is its own Token (`Wheat Field`, `Lavender Garden`) holding ordinary charges, which turns into Farmland when they run out; then most of `Fields.js` retires. The content pack needs to know the shape, so settle it first and write it in `cms/incoming/README.md`.

**Default for Evergreen** (the Farming perk that replants a Field for free; the owner may overturn it): the harvest that ends a Field gives its seeds back.

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| F1 | T-1051 | **The engine**: points 1 to 6, Evergreen, time away, saves (old saves need not carry over), the boosts reaching growing Farmland and ripe Fields, and the old Field kept working until the new content is Synced | engineer | none |
| F2 | T-1052 | **What the player sees**: the recipe picker on Farmland (three groups: Fields, Bushes, Orchards and Forests), the growing countdown on the Token and its card, the ripe pop, empty Farmland saying it waits for a pick, the clear prompt | builder | F1 |
| F3 | T-1053 | **The CMS and the Ledger**: the recipe editor's growing time, the schemas, the change pack rules, the sim and the Ledger pricing the three kinds (a Field as one harvest per planting) | engineer | F1's shape |
| F4 | T-1054 | **The words**: Limes's Field line (`limesText.js` `farming`) and the Guidebook's Fields topic (`guidebookText.js`), which both say a Field sows itself again | writer | F2 |

Then the **content pack** (content agent, after F3 merges): the Fields, gardens, Orchards, Bush recipes and seeds; the old Field and Herb Garden leave. Then the **balancer**: growing times, harvest sizes, seeds per planting.

**Stop and report rather than guess**, in particular if the Starter Camp's first hour stalls without a Field that sows itself (the camp's Field becomes a Farmland), or if a Hall star or perk other than Evergreen leans on replanting.

## Done when

- The gate passes. The work check is expected to say WORK CHANGED; the report explains it.
- In the running game, with fixture content: Farmland to Wheat Field to harvest to empty Farmland; Farmland to Redberry Bush, worked, refilled and worked again; Farmland to Apple Orchard, its trees spawning, then cleared back to Farmland. The same three across time away.
- **Eye-check: yes**, with the content pack in.

## Owner to-do

- The Farmland and Growing Farmland pictures (the game has stand-ins for both).
- Review and Sync the content pack when it comes.
