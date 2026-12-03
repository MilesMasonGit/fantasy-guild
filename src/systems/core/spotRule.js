// the content rules for fishing spots: shared by the boot audit and the CMS audit

import { spotOf, RETIRED_WATER_TOKENS, RETIRED_SPOT_FIELDS } from '../../config/registries/fishingSpots.js';
import { BIOMES } from '../../config/biomeTerrain.js';

/**
 * Where fishing content is written in a way that cannot work (`fishingSpots.js`, `catchPools.js`):
 * a retired fixed water still in the data, a spot kind that can never land, never leaves or catches
 * nothing, and a spot block or catch pool naming a biome the game does not have. A spot block or pool
 * still naming water kinds (`water`, retired: all water is water) is a warning only, `severity:
 * 'warning'`: the game reads the list and ignores it, so the content works as it stands until the
 * list goes. So is a spot's retired chance to move on (not read) and unworked time (read as its stay
 * until one is set).
 *
 * Pure: the caller hands in the Tokens (as authored: a retired water is seen only in the CMS's own
 * data, since the game's registry never loads one).
 *
 * @param {{ tokens?: Record<string, object> }} content
 * @returns {{ entityType: 'Token', entityId: string, entityName: string, message: string, severity?: 'warning' }[]}
 */
export function spotFindings({ tokens = {} } = {}) {
    const out = [];
    for (const [key, def] of Object.entries(tokens || {})) {
        const id = def?.id || key;
        const say = (message, severity = null) => out.push({
            entityType: 'Token', entityId: id, entityName: def?.name || id, message, ...(severity ? { severity } : {})
        });

        if (RETIRED_WATER_TOKENS.includes(id)) {
            say('is a fixed water, retired now that fish come from spots on the water: delete it (the game never loads it, and a save drops it from every board)');
        }

        const raw = def?.spot;
        const spot = spotOf(def);
        if (spot) {
            if (raw.water !== undefined) say('its spot names water kinds, which no longer narrow anything (all water is water): remove them', 'warning');
            for (const biome of spot.biomes) {
                if (!BIOMES.includes(biome)) say(`its spot lands in the biome "${biome}", which the game does not have`);
            }
            if (spot.everyMs > 0 && spot.most < 1) say('is a fishing spot with a rate but a most of 0, so it never arrives: allow at least 1');
            if (!(spot.stayMs > 0)) say('is a fishing spot with no stay, so it never leaves: give it a stay of 1 minute or more');
            for (const field of RETIRED_SPOT_FIELDS) {
                if (raw[field] === undefined) continue;
                say(field === 'leaveChance'
                    ? 'its spot has a chance to move on after a catch, which is retired: a spot stays its time, worked or not. Delete the chance'
                    : `its spot has an unworked time, which is retired: ${raw.stayMinutes === undefined ? 'until its stay is set it stays that long, worked or not' : 'its stay is set, so the time is ignored'}. Delete it`, 'warning');
            }
            if (!(Array.isArray(def.standsOn) && def.standsOn.includes('water'))) {
                say('is a fishing spot that does not stand on Water, so it can never land: tick Water in Stands on');
            }
            if (!(Array.isArray(def.catchPools) && def.catchPools.length)) say('is a fishing spot with no catch pools, so nothing is caught there');
        }

        (Array.isArray(def?.catchPools) ? def.catchPools : []).forEach((pool, n) => {
            if (pool && typeof pool === 'object' && pool.water !== undefined) {
                say(`its catch pool ${n + 1} names water kinds, which no longer narrow anything (all water is water): remove them`, 'warning');
            }
            for (const biome of Array.isArray(pool?.biomes) ? pool.biomes : []) {
                if (!BIOMES.includes(biome)) say(`its catch pool ${n + 1} holds in the biome "${biome}", which the game does not have`);
            }
        });
    }
    return out;
}
