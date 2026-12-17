# Change packs: how an agent proposes content

`data/` is written only by the CMS's Sync to Game. An agent that wants to add, change or
delete content writes a **change pack** into this folder instead. The owner reviews it in
the CMS (**Changes to review** in the top bar), accepts or rejects each entry, tweaks any
in the normal editor, and Syncs as usual. Finished packs move to `applied/` with a record
of what was applied, so a pack can be undone from there. Everything in this folder except
this README is git-ignored.

Design: `docs/active/concept_cms_agent_authoring.md`. Code: `cms/src/engine/changePacks.js`
(the format and its check), `cms/changePackInbox.js` (the folder), `cms/src/engine/packGate.js`
(the gate) and `packIntent.js` (declaring a move).

## What to read first

The owner's unsynced work is in **`cms/workspace/workspace.json`**, the CMS workspace on disk
(the CMS writes it a second after every edit; `cms/workspace/README.md`). Read your "before"
values from there, not from `data/`, so you see what the owner sees. Its collections sit under
`workspace`: `{ items, tokens, effects, recipePools, starterCamp, skillPerks, hallConstellations,
hallStars, world, events, masteryLadder, planSettings }`; recipes sit in `recipePools[skill]`, each with an `id`. Run
`npm run cms -- validate` on it, and `npm run cms -- validate --data` on `data/`, before writing a
pack: both use the schemas in `cms/schemas/` (`cms/README.md`). In a checkout whose CMS has not
started since the move to disk there is no such file yet; the helper then falls back to the newest
`cms/backups/autosave_*.json`, or `data/` when that is newer.

## The file

One JSON file per pack, named after its id: `cms/incoming/<id>.json`.

```json
{
  "format": "fantasy-guild-change-pack",
  "version": 1,
  "id": "2026-10-20-fir-planks",
  "createdAt": "2026-10-20T15:00:00Z",
  "asked": "Construction needs a second-tier plank (owner, planning session 2026-10-20)",
  "entries": [
    {
      "op": "create",
      "kind": "item",
      "id": "item_fir_planks",
      "value": { "name": "Fir Planks", "type": "material", "sprite": "item_oak_planks", "stackable": true, "autoSyncId": true },
      "note": "Fir Planks: Construction needs a second-tier plank",
      "placeholderArt": true
    },
    {
      "op": "edit",
      "kind": "token",
      "id": "token_sawmill",
      "value": { "...": "the Token's FULL new record, every field, not just the changed ones" },
      "fingerprint": "fp:0123456789abcdef",
      "note": "The Sawmill also cuts Fir Planks"
    },
    {
      "op": "delete",
      "kind": "effect",
      "id": "effect_old_plank_bonus",
      "fingerprint": "fp:fedcba9876543210",
      "note": "Nothing uses it once the Sawmill changes"
    }
  ]
}
```

- **`id`**: letters, digits, `-`, `_`; the file name is `<id>.json`. Date-first reads well.
- **`asked`**: what the owner asked for, in their words. Shown at the top of the review.
- **`entries`**: one per entity; an entity appears once per pack.
  - **`op`**: `create`, `edit` or `delete`.
  - **`kind`**: `item`, `token`, `recipe` or `effect`.
    Or `starterCamp`: the Starter Camp, one record (see below). Or `skillPerks`: one skill's
    milestone perk table (see below). Or `hallStar` / `hallConstellation`: a Guild Hall star or
    constellation (see below). Or `world`: the world tables, one record (see below). Or `event`:
    one row of the events table (see below). Or `masteryLadder`: the Mastery Ladder, one record
    (see below).
  - **`id`**: the entity's id. For a recipe, its `id` field (recipes live in pools).
  - **`value`** (create, edit): the entity's **whole** new record, as it sits in the
    workspace. An edit replaces the record, so copy the current one and change it.
    A recipe's `value.skill` names its pool. `value.id`, if given, equals `id`.
  - **`fingerprint`** (edit, delete): the fingerprint of the value you made the entry
    against. If the owner has changed that entity since, the CMS flags a conflict
    instead of overwriting. Fill it in with the helper below; never invent one.
  - **`note`**: why this entry is here. Shown in review, never written into game data.
  - **`placeholderArt`** (optional, `true`): the sprite is a stand-in (reuse the closest
    existing sprite); the review shows it, so the art to draw is listed.

### The Starter Camp

One entry, `"kind": "starterCamp"`, `"id": "starterCamp"`, `create` (only when the workspace has
never held one) or `edit`; never `delete` (the Starter Camp page's Clear does that). Its `value`
is the whole camp in the shape of `src/config/starterCampShape.js` (the autosave's `starterCamp`):
`{ version, savedAt, mat: { w, h }, hall: { x, y }, tokens: [{ typeId, x, y }], bank: { itemId: n }, banner? }`,
points in mat units on the mat it was saved from, no `id`. Copy the current one and change it; the
review lists the Tokens added, moved and removed and the Bank lines that change, and the owner can
open the Starter Camp page to tweak it before finishing.

### The world tables

One entry, `"kind": "world"`, `"id": "world"`, `create` (only when the workspace has never held
tables) or `edit`; never `delete`. Its `value` is the whole record in the shape of
`src/config/worldTablesShape.js`, no `id` and no `plan`; the CMS refuses tables that cannot be
generated from (six lines with distinct ids). Copy the current record and change it. The review
lists the origins and guaranteed camps (`camps`, per strict ring) in and out per line and ring, then
each other part that changed; the Ledger's World page draws the world they make. Sync writes them to
`data/world.json` as they are; while the workspace holds none the game generates from its placeholder.

### An event

One entry per event, `"kind": "event"`, its `id` the event's id (`event_copper_comet`), `create`,
`edit` or `delete`. Its `value` is the row in the shape of `src/config/eventTable.js`:
`{ id, name, typeId, kind: "node" | "buff", weight, ground: [], biomes: [], durationMinutes }`,
`durationMinutes` for a buff only. `ground` holds Stands-on words (`water`, `shore`, `grass`, `stone`;
an old `rock` or `sand` is read as `stone`) and `biomes` Region biomes (`EVENT_BIOMES` there); empty means anywhere. The
event's Token is an ordinary Token entry (`kind: "token"`, in the same pack if it is new): a rich
node has a big `uses`, no `respawn` and `staysPut: true`; a buff is movable, with one `Provides`
rule in the standard reach and no charges. The CMS refuses a row with no kind, no Token, a weight
of 0 or a buff with no time. Sync writes the table to `data/events.json`; while the workspace holds
none, no event lands.

### The Mastery Ladder

One entry, `"kind": "masteryLadder"`, `"id": "masteryLadder"`, `create` when the workspace has
never held a ladder, else `edit` (copy the current record and change it); never `delete`. Its
`value` is `{ "curve": { "firstLevelXp": 10, "stepPct": 5 }, "ladder": [{ "level": 5, "effectId":
"effect_...", "scale": 1 }] }`, no `id` and no `plan` (shape: `src/config/registries/mastery.js`
`normaliseMasteryLadder`). Every kind of gathering node and enemy climbs this one ladder from 1 to
99: each step, reached at its whole `level` (1 to 99; two steps may share a level), gives its library
effect (create it in the same pack with `"kind": "effect"`), at `scale` 1 to 5, to every Token of a
kind at that level. Only standing `Provides` rules reach the Tokens; leave the rule's aim and reach as
they are. Skill XP (`XP_BONUS`) widens the kind's own work XP (a kill's in the hero's combat style),
Lucky (`LUCKY`) its rare table, and Speed (`WORK_TIME`, a percentage) its work time, or on an enemy
kind the hero's swing time against it. `curve`: level 2 takes `firstLevelXp`, each level after it
`stepPct` % more; a missing number reads as the placeholder's (10, 5). Sync writes it to
`data/masteryLadder.json`; while the workspace holds none, kinds still level but no step gives
anything. A **mastery find** (the 99 find) is not on the ladder: it is an entry of the kind's own
Token's `rareTable` with `"masteryLevel": 99`, in the table only once that kind reaches 99.

### Farmland: planting recipes and what grows from them

The shape the game reads for Farmland (brief 1260, `src/systems/board/Planting.js`). Today's
Construction builds on Farmland keep working beside it until they are taken out.

**Farmland** stays an ordinary Foundation (`foundation: { kind: "farmland", skill: "construction" }`,
its `shop`, `standsOn`). Nothing new on it. The Grow Time that shortens growing is whatever reaches
the Farmland Token itself while it grows: aim the Well at it (by id, or a tag the Farmland carries).
A rule narrowed to a skill (`payload.category`) reaches it when the planting recipe is of that skill.

**A planting recipe** is a recipe that names Farmland's kind and carries a `plant` block. It is a
Farming recipe at the plant's own level, or Forestry for a Forest, in that skill's pool; it is offered
on every Foundation of a kind it names, whatever the Foundation's own `skill`. No hero works it: the
player picks it, its `inputs` (the seeds) leave the Bank, then the loot on the mat, at that moment,
and the Farmland grows for `plant.growMs` (game ms; Grow Time in reach shortens it, down to the
standard floor). Then the Farmland becomes the recipe's one `tokenId` output where it stands. The pick
is refused, saying what is missing, when no hero holds the skill at `levelRequirement`, or the seeds
are short. `durationMs` and `xp` are not read (nobody works it), so leave `durationMs` 0 and `xp` 0.

```json
{
  "id": "recipe_plant_wheat_field", "name": "Wheat Field", "skill": "farming", "levelRequirement": 4,
  "foundationKinds": ["farmland"], "plant": { "growMs": 2880000 },
  "inputs": [{ "itemId": "item_wheat_seed", "quantity": 2 }],
  "outputs": [{ "tokenId": "token_wheat_field", "chance": 100, "minQty": 1, "maxQty": 1 }],
  "durationMs": 0, "xp": 0, "requiresContext": []
}
```

**What it becomes** is an ordinary Token of one of three kinds. The same Token serves wild and grown.
Each one starts with its `uses` plus the Abundance (Crop Load) in reach, such as a Composter.

- **A Field** (also a herb garden: "Lavender Garden") is a resource worked by Farming. It is ripe
  from the start: its `uses` are its harvests. It carries `"returnsToFoundation": true`: standing on
  Farmland, its last harvest turns it back into empty Farmland, which waits for the next pick.
  Standing anywhere else (a map's wild one), its `respawn` refill brings it back where it stands, as
  Wild Lavender does today. So a Field carries both.

```json
{
  "id": "token_wheat_field", "name": "Wheat Field", "tokenType": "resource", "sprite": "t_field_wheat",
  "tags": ["Field"], "size": 1, "uses": 8, "requiresHero": true, "staysPut": true,
  "config": { "skill": "farming", "skillRequired": 4, "cycleTimeMs": 5500, "xp": 3, "inputs": [],
    "outputs": [{ "itemId": "item_wheat", "chance": 100, "minQty": 1, "maxQty": 2 },
                { "itemId": "item_wheat_seed", "chance": 43, "minQty": 1, "maxQty": 1 }] },
  "respawn": { "mode": "refill", "afterMs": 2880000, "restingSprite": "t_farmland" },
  "returnsToFoundation": true
}
```

- **A Patch, Grove or Bush** is a resource with `uses` and a `respawn` refill and no
  `returnsToFoundation`: it rests at 0 and refills where it stands, on Farmland or wild.

```json
{
  "id": "token_redberry_bush", "name": "Redberry Bush", "tokenType": "resource", "sprite": "t_bush_redberry",
  "uses": 5, "requiresHero": true, "staysPut": true,
  "config": { "skill": "farming", "skillRequired": 1, "cycleTimeMs": 6000, "xp": 3, "inputs": [],
    "outputs": [{ "itemId": "item_redberry", "chance": 100, "minQty": 1, "maxQty": 4 }] },
  "respawn": { "mode": "refill", "afterMs": 60000, "restingSprite": "t_garden" }
}
```

- **An Orchard or a Forest** is a spawner of its trees, as today's Apple Orchard and Oak Forest are
  (`spawner: { spawns, allowance, intervalMs }`); its recipe's seeds were its whole price, so it pays
  no upkeep.

```json
{
  "id": "token_cherry_orchard", "name": "Cherry Orchard", "tokenType": "spawner", "sprite": "t_orchard_red",
  "requiresHero": false, "clearable": true,
  "spawner": { "spawns": [{ "typeId": "token_cherry_tree", "weight": 1 }], "allowance": 2, "intervalMs": 45000 }
}
```

**Clearing** (a demolition) of anything standing on a Farmland that has planting recipes gives the
Farmland back, empty; an Orchard's or a Forest's own trees stop coming back, as today. Clearing a
growing Farmland empties it and its seeds are lost (the game asks first). Clearing empty Farmland
takes it away, as today. The **Evergreen** perk (Free Replant): the harvest that ends a Field on
Farmland gives back its planting recipe's seeds, dropped where it stood.

**What a pack is refused for** (the game's own check, `lifecycleAudit.js`, in its words): a planting
with no growing time (`plant: {}` or `growMs` of 0 or less), one that does not become exactly one
Token (no `tokenId` output, an item output, or a second output), one that names no seeds (no
`inputs`, or only quantities of 0), a `plant` that is not a block, and a `plant` block on a recipe
that names no Foundation kind (nothing would ever plant it). A Token with `returnsToFoundation`
must hold Charges (`uses` of 1 or more), and the field is `true` or left out, never `false`.

**How the Ledger prices it.** The planting takes no hero time: its seeds are paid, then it grows. A
Field is rated planted: one planting's harvests, then its seeds and its growing again (never an
endless source), its Farmland taken as planted again the moment it is empty. Its read-out row shows
the harvests, the hero's minutes on them against the growing minutes, and which holds it back. A Bush
or an Orchard is paid once, as a build is, and worked as it is in the wild.

### A skill's perks

One entry per skill, `"kind": "skillPerks"`, `"id"` the skill's id (`forestry`), `create` when the
workspace has no table for that skill yet, else `edit` (copy the current table and change it). Its
`value` is `{ "perks": [{ "level": 10, "effectId": "effect_...", "scale": 1 }] }`: whole levels from
2 to 99 (the CMS offers 10, 25, 50, 75 and 99 by default), each a library effect (create it in the same
pack with `"kind": "effect"`), `scale` 1 to 5 and optional. Shape and meaning:
`src/systems/hero/perkTable.js`. A perk reaches its hero as a carried item's rule does, so narrow a work
rule to its skill (`payload.category`), and it spends nothing.

### Guild Hall stars and constellations

`"kind": "hallConstellation"`, `"id"` its id (a skill's constellation takes the skill's id, `mining`):
`{ "name", "label": { "x", "y" }, "skill"? }`. `"kind": "hallStar"`, `"id"` the star's id:
`{ "constellation", "name", "description", "node": { "x", "y" }, "tag"?, "links": ["hall"], "sprite"?, "outline"?, "opensRing"?, "ranks": [...] }`.
`opensRing` (a whole number from 2) makes a **ring star**: buying its first rank lets the guild settle
that ring of the world map; ring 1 is always open, and a ring no star opens is left open (the
Ledger's checks F say so). One star per ring past the first, the wild rings too.
Positions are in the sky's unit space centred on the Hall (+x right, +y down; the built-in stars sit 0.5
out). `links` name the Hall (`"hall"`) or other stars (the built-in `roster_size`, `bank_tabs`,
`wishing_well` included); a star opens once a linked star has a rank, at once when linked to the Hall.
Each rank is `{ "tier", "price": [{ "itemId", "quantity" }], "rules": [statement], "lines": [{ "itemId", "quantity" }] }`
and holds the rank's **whole** effect, not an increment (rank 3 of +10 % a rank lists +30 %). `rules`
are standing `provides` statements: narrowed to a skill by `payload.category` (XP, Yield, Work Time,
Double Loot, Grow Time, Camp Reach), or aimed at Tokens by `to` (`{ "mode": "id" | "tag" | "tokenType", "value" }`:
a vein's rest is Grow Time to its Token, a camp's reach Camp Reach to its camp); Wound Time and Loadout
Slots (category a loadout kind, `food`, `trinket`) reach every hero. `lines` are Passive Production
the Guild Hall pays each lap; Lap Time (`PASSIVE_LAP`, a percentage, negative is shorter) shortens that one
lap from its 10 minutes, for every Token that pays. The built-in ids are taken. Shape: `src/config/hallStars.js`.

### The plan (the ledger)

An item, map, Token or recipe may carry `"plan": { "status", "tier", "note" }` in its `value`
(`src/systems/progression/ledger/plan.js`): `status` is `planned`, `draft`, `live` or `parked`
(no status means Live), `tier` a whole number from 0 (0 the Starter Camp, 1 plane 1, and so on), set
by the owner's plan, and `note` text. `plan.tier` is not the item's or Token's own `tier`. A
**Planned** entry is a stub (a `create` whose record has at least a `name`, an item's `type` and a
`plan`; a recipe needs its `skill` too) that never reaches `data/`: Sync keeps it, and every `plan`
block, in `cms/plan/plan.json`. To set a tier on an existing entity, `edit` it with its whole record
plus the `plan` block, as for any edit.

An origin (a wild node's Token) may also carry `"wedge"` (a line of the world tables: `ores`,
`trees`, `crops`, `herbs`, `waters`, `arcane`) and `"ring"` (1, 2 or 3) in its `plan`: where the
World plan puts it on the world map, over where the game's tables have it. Check a world pack with
`node cms/changePackTool.mjs world [--seeds 100] [--from <workspace.json>]`: how many worlds pass
the ledger's checks F, what fails and in how many worlds, per-skill bands and price spreads (the
Ledger's World page shows the same).

Numbers are a proposal: the owner runs Recalculate after accepting.

Sync runs Recalculate too, so a number it derives on a tagged entry (a cycle time, XP a cycle, an
item's value) is put back whatever a pack says. XP a cycle has a way out: `"sim": { "xpPinned": true }`
beside the entry's `tempo` and `purpose` keeps its `config.xp` (a recipe's `xp`) as written.
`changePackTool.mjs balance --out` sets it on the XP numbers it proposes. The owner sees and clears a
pin in the editor, under the XP field.

An item's coin worth (`coinWorth`) is derived the same way: once anything asks or drops coins
(`cms/src/engine/ledger/coins.js` `coinsInPlay`), Recalculate writes its value in whole coins. A
pack that sets a worth by hand pins it beside: `"sim": { "coinWorthPinned": true }` on the
item, and Recalculate keeps the number. Coin costs (`shop.coins` on a Shop Token, `coins` on a Guild
Hall star's rank, `prices[ring].coins` in the world tables) and an enemy's `enemy.coinDrop` are never
derived: a pack writes them. `node cms/changePackTool.mjs coins [--from <workspace.json>]` lists
what one hero earns in coins by each stage, what the Ledger's coin curve proposes for every price,
and each enemy's Coin drop beside what its loot sells for; `balance --out` sets the coins of every
price that already asks some to the curve's number.

### Declaring a move (optional)

A pack that means to move a stage's time (the time a new game first has everything planned for
that tier, at the Typical player, as the Ledger's timeline shows it) says so in a top-level
`intent`; a pack that declares nothing leaves it out and works as before:

```json
"intent": {
  "stages": [
    { "tier": 2, "move": "faster", "note": "Plane 2's buildings come at Construction 5–8", "toHours": 24 }
  ]
}
```

- **`tier`**: the stage, a whole number from 0 (0 the Starter Camp), one declaration per tier.
- **`move`**: `faster` or `slower`. When entries lose their time, a stage time that drops would
  read as slower; a declared `faster` still matches when the timed part got faster, and the gate
  notes how many entries went untimed.
- **`note`**: why, in a sentence; the review shows it.
- **`toHours`** (optional): where the stage should land, in hours from a new game; the move then
  matches only if it lands within the Ledger's tolerance (±25 % by default) of it.

Only stages can be declared. A pack that changes tiers (`plan.tier`) moves the stages those
entries leave and join, so it declares them too.

## The helper

```
node cms/changePackTool.mjs stamp cms/incoming/<id>.json   # fill in fingerprints, then check
node cms/changePackTool.mjs check cms/incoming/<id>.json   # will the CMS accept it?
node cms/changePackTool.mjs gate cms/incoming/<id>.json    # the gate: may the pack go to the owner?
```

Without `--from`, `stamp`, `gate`, `world`, `balance` and `coins` read `cms/workspace/workspace.json`
when it exists. Without it they read the newest autosave while it is newer than every file in
`data/`; otherwise (`data/` is newer, or there is no autosave) `data/` with `cms/plan/plan.json`,
which may flag conflicts the owner then judges. Each prints which it used and why
(`Stamped ... against ...`, `Against ...`). `--from <workspace.json>` names another (a workspace
file or a bare backup). `check` reads no workspace. The CMS lists a
malformed pack with the same reasons and will not open it for review.

### The gate

`gate` applies the pack to the same workspace in memory (every entry, conflicts included),
works the Ledger out before and after (reach, the pace at Typical, every check), and prints
what moves: stage times, entries earlier or later on the timeline, checks turned on and off.
**Run it last, and send no pack it blocks** (it exits 1). It blocks a pack that:

- adds a **Block** finding (one the workspace did not already have; Live content needing a
  Planned entry is one);
- moves a stage's time beyond the tolerance without declaring it, or against its declaration
  (the other way, or away from its `toHours`);
- adds a **waiver** to an entry's `plan` (only the owner waives a check);
- is malformed.

Problems the workspace already had are never blocking. `--write` records the verdict in the
pack as `gate` (`{ workspaceFingerprint, toolVersion, at, verdict, summary, blocks, notes,
deltas }`); never write `gate` by hand. The CMS shows each pack's gate on its card (`stale`
once the owner's workspace has changed since) and runs it again whenever a pack is opened.

## What the CMS does with it

- One row per entry: new / changed / deleted, before and after, the note, the art flag.
- Accept, reject, or open in the editor to tweak first; accept all, reject all.
- A row is a **conflict** when a create's id already exists, or an edit's or delete's
  entity has changed since (fingerprint) or is gone. It is never applied silently; the
  owner may apply it anyway on purpose.
- **Finish review** applies the accepted entries to the workspace and moves the pack to
  `applied/`. **Undo** there puts the workspace back as it was before the pack, flags any
  entry the owner has edited since, and returns the pack to the inbox.
