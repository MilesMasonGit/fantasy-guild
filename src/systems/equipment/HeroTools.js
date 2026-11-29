// the gathering tools a hero holds

import { GameState } from '../../state/GameState.js';
import { getItem } from '../../config/registries/itemRegistry.js';
import { getGrid } from '../../config/registries/equipmentConstants.js';
import { toolOf, toolMeets, HAND_CATEGORY } from '../../config/registries/toolKinds.js';
import { slotBacked } from './heldCopies.js';
import { isSummoned } from '../hero/summoned.js';

/**
 * A tool counts while it is held in the hands (its item's category is Hand) and backed: a copy the
 * hero holds always is; an older save's link only while the Bank holds one (`heldCopies.js`).
 *
 * A Summoned worker holds no tool and needs none: its skill is all its work asks
 * ({@link holdsToolFor}). At water it fishes the first kind the water names, with nothing of a
 * tool's own ({@link catchToolOf}).
 *
 * ⚠️ Reads the hero record straight from state, not through `HeroManager.getHero`, which rehydrates
 * as a side effect: this is asked by the flag chooser and the board runner every tick.
 */

function heroRecord(heroId) {
    if (!heroId) return null;
    return (GameState.state?.heroes || []).find(h => h?.id === heroId) || null;
}

/** The tool an equipped item is, when it is held in a hand; else null. */
function heldTool(itemId) {
    const item = getItem(itemId);
    return item?.equipSlot === HAND_CATEGORY ? toolOf(item) : null;
}

/** Whether an item is a gathering tool. */
export function isToolItem(itemId) {
    return !!toolOf(getItem(itemId));
}

/** The tools a hero record holds, as `[{ itemId, kind, tier, backed }]` in grid order. */
export function toolsOfHero(hero) {
    const out = [];
    getGrid(hero).forEach((itemId, slot) => {
        if (!itemId) return;
        const tool = heldTool(itemId);
        if (tool) out.push({ itemId, kind: tool.kind, tier: tool.tier, backed: slotBacked(hero, slot) });
    });
    return out;
}

/**
 * The tool hero `heroId` fishes with at a water whose pools take `kinds`, as `{ itemId, kind, tier }`,
 * or null: {@link fittingToolSlotOf}'s. A rod in the first hand and a net in the second fish with
 * the rod wherever the water has a rod pool; of two rods, the better one fishes.
 */
export function catchToolOf(heroId, kinds) {
    if (!Array.isArray(kinds) || !kinds.length) return null;
    const hero = heroRecord(heroId);
    if (!hero) return null;
    if (isSummoned(hero)) return { itemId: null, kind: kinds[0], tier: 1 };
    const slot = fittingToolSlotOf(heroId, { kind: kinds[0], kinds, minTier: 1 });
    if (slot === null) return null;
    const itemId = getGrid(hero)[slot];
    const tool = heldTool(itemId);
    return { itemId, kind: tool.kind, tier: tool.tier };
}

/** Whether hero `heroId` holds a backed tool that answers `need`. No need, or a Summoned worker: true. */
export function holdsToolFor(heroId, need) {
    if (!need) return true;
    if (isSummoned(heroRecord(heroId))) return true;
    return fittingToolOf(heroId, need) !== null;
}

/**
 * The item id of the backed tool hero `heroId` works `need` with, or null (also for no need): the
 * highest tier that answers it, the first in grid order among equals. At water the first backed
 * tool in grid order of a kind the water takes picks the kind, and so the pool: the best of that
 * kind fishes, whatever the other hand holds.
 */
export function fittingToolOf(heroId, need) {
    const slot = fittingToolSlotOf(heroId, need);
    return slot === null ? null : getGrid(heroRecord(heroId))[slot];
}

/** The grid slot of {@link fittingToolOf}'s tool, or null: the one a work cycle uses. */
export function fittingToolSlotOf(heroId, need) {
    if (!need) return null;
    const hero = heroRecord(heroId);
    if (!hero) return null;
    const grid = getGrid(hero);
    let kind = Array.isArray(need.kinds) ? null : need.kind;
    let best = null;
    let bestTier = 0;
    for (let slot = 0; slot < grid.length; slot++) {
        const itemId = grid[slot];
        if (!itemId) continue;
        const tool = heldTool(itemId);
        if (!toolMeets(tool, need) || !slotBacked(hero, slot)) continue;
        if (kind === null) kind = tool.kind;
        if (tool.kind !== kind) continue;
        if (tool.tier > bestTier) {
            best = slot;
            bestTier = tool.tier;
        }
    }
    return best;
}
