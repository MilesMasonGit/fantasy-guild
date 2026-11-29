import { splitPlanned, buildPlanFile, stripPlanBlocks, stripPlanFromList, PLAN_SYNC_KEY } from './planFile';
import { PERK_FILE, perksFile } from './skillPerks';
import { HALL_STARS_FILE, hallSkyFile, holdsSky } from './hallSky';
import { WORLD_FILE, worldFile, holdsWorld } from './worldTables';
import { EVENTS_FILE, eventsFile, holdsEvents } from './events';
import { MASTERY_FILE, masteryFile, holdsMastery } from './masteryLadder';
import { RENAMES_SYNC_KEY, renameCount, workspaceRenamesFrom } from './renames';

/**
 * How the CMS's authored content becomes the files in `data/`. Recipes go through `recalculateEconomy` like everything else.
 * ⚠️ Copy, never rebuild: a recipe is spread, not reconstructed field by field, because sync drops whatever the writer does not name and a recipe carries fields with no editor behind them (`requiresContext`, `stationChargeCost`, `tokenId` outputs). `src/tests/RecipeSyncRoundTrip.test.js` pins that.
 */

/** Flatten the CMS's skill-keyed recipe pools into the flat array the game reads. The pool key is only a grouping; the recipe's own `skill` field is what the game filters on (`recipePoolRegistry.js`). A recipe with no `skill` is stamped with its pool's key so the flattened list stays loadable. */
export function recipesToFile(recipePools = {}) {
    const out = [];
    for (const [skillId, pool] of Object.entries(recipePools || {})) {
        for (const recipe of pool || []) {
            if (!recipe) continue;
            out.push(recipe.skill ? { ...recipe } : { ...recipe, skill: skillId });
        }
    }
    return out;
}

/**
 * The full set of files one sync writes to `data/`. `balanced` is the output of `recalculateEconomy`, including the recipe pools, the Planned stubs it set aside (`planned`) and the Ledger settings (`planSettings`).
 * ⚠️ Planned stubs never reach the game's files: they are split off here again, whatever the caller did, and go with every plan block into `cms/plan/plan.json`, outside `data/` (under `PLAN_SYNC_KEY`, which `sendSync` sends on its own).
 */
export function syncFiles(balanced = {}) {
    const { live, planned } = splitPlanned(balanced);
    const setAside = balanced.planned || {};
    const plan = buildPlanFile(live, {
        items: { ...(setAside.items || {}), ...planned.items },
        tokens: { ...(setAside.tokens || {}), ...planned.tokens },
        recipes: [...(setAside.recipes || []), ...planned.recipes],
    }, balanced.planSettings ?? null);
    return {
        'items.json': stripPlanBlocks(live.items),
        'tokens.json': stripPlanBlocks(live.tokens),
        'tokenRecipes.json': stripPlanFromList(recipesToFile(live.recipePools)),
        // The named effect library. A Token carries references into it, so it must be written by the same sync as `tokens.json` or the game loads Tokens whose rules resolve to nothing. ⚠️ The write is wholesale; nothing merges with what is already on disk.
        'effects.json': balanced.effects || {},
        // ⚠️ Only when the workspace holds a Starter Camp: a workspace that never loaded one must not overwrite the one in `data/`.
        ...(balanced.starterCamp ? { 'starterCamp.json': balanced.starterCamp } : {}),
        // ⚠️ Only when the workspace holds perk tables, for the same reason; blank rows stay in the workspace.
        ...(balanced.skillPerks ? { [PERK_FILE]: perksFile(balanced.skillPerks) } : {}),
        // ⚠️ Only when the workspace holds a Guild Hall sky, for the same reason; a star with no rank stays in the workspace.
        ...(holdsSky(balanced) ? { [HALL_STARS_FILE]: hallSkyFile(balanced) } : {}),
        // ⚠️ Only when the workspace holds world tables, for the same reason: without the file the game generates from its placeholder.
        ...(holdsWorld(balanced) ? { [WORLD_FILE]: worldFile(balanced) } : {}),
        // ⚠️ Only when the workspace holds an events table, for the same reason: without the file no event lands.
        ...(holdsEvents(balanced) ? { [EVENTS_FILE]: eventsFile(balanced) } : {}),
        // ⚠️ Only when the workspace holds a Mastery Ladder, for the same reason: without the file every kind climbs the placeholder curve and no step gives anything.
        ...(holdsMastery(balanced) ? { [MASTERY_FILE]: masteryFile(balanced) } : {}),
        // ⚠️ Only when the workspace holds a plan, for the same reason.
        ...(plan ? { [PLAN_SYNC_KEY]: plan } : {}),
        // What was renamed since the last Sync. Not a file: the server adds it to `data/renames.json` (`engine/renames.js`).
        ...(renameCount(balanced.renames) ? { [RENAMES_SYNC_KEY]: workspaceRenamesFrom(balanced.renames) } : {}),
    };
}
