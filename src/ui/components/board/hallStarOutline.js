// The item a Guild Hall star stands for: its icon in the Upgrade drawer when it has no sprite of its own.

import { CONSTELLATIONS, rankEffectOf } from '../../../config/guildUpgrades.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { EFFECT_TYPES } from '../../../systems/effects/constants.js';
import { resolveSpritePath } from '../../../utils/AssetManager.js';

/** A ring star's outline (`hallStars.opensRing`): a map. */
const RING_STAR_OUTLINE = 't_map_base';

/** A skill's tool, for a work-speed star. */
const SPEED_BY_SKILL = {
    forestry: 'i_woodaxe_copper',
    mining: 'i_pick_copper',
    smithing: 'i_tongs',
    fishing: 'i_rod_wood',
    farming: 'i_seed_pile',
    cooking: 'i_coal',
    crafting: 'i_chisel_copper',
    construction: 'i_stone_brick',
    alchemy: 'i_potion_bottle'
};

/** A skill's product, for a yield star. */
const YIELD_BY_SKILL = {
    forestry: 'i_wood_oak',
    mining: 'i_ore_copper',
    smithing: 'i_ingot_copper',
    fishing: 'i_trout_raw',
    farming: 'i_wheat',
    cooking: 'i_pie_cherry',
    crafting: 'i_plank_oak',
    construction: 'i_stone_brick',
    alchemy: 'i_potion_tube_green'
};

/** What grows back, for a regrowth star, by its constellation's skill. */
const GROW_BY_SKILL = {
    forestry: 'i_seedling_oak',
    mining: 'i_ore_iron',
    farming: 'i_apple',
    alchemy: 'i_lavender'
};

/** A loadout kind's item, for a loadout-slot star. */
const SLOT_BY_KIND = {
    food: 'i_bread',
    trinket: 'i_ring_gold_ruby'
};

/**
 * The sprite a star stands for: the star's own `outline` (an item id or a sprite name) when it
 * names one, else one picked by the star's kind from its first rank, or null for a
 * kind with no pick (a plain star).
 */
export function outlineSpriteName(def) {
    if (!def) return null;
    if (def.star?.outline) return def.star.outline;
    if (def.star?.opensRing) return RING_STAR_OUTLINE;
    const first = rankEffectOf(def, 1);
    if (!first) return null;
    if (first.lines.length) return first.lines[0].itemId;
    const payload = first.rules[0]?.payload || {};
    const skill = CONSTELLATIONS.find(c => c.id === def.constellation)?.skill;
    switch (payload.type) {
        case EFFECT_TYPES.WORK_TIME: return SPEED_BY_SKILL[payload.category || skill] || null;
        case EFFECT_TYPES.YIELD: return YIELD_BY_SKILL[payload.category || skill] || null;
        case EFFECT_TYPES.XP_BONUS: return 'i_feather';
        case EFFECT_TYPES.CAMP_REACH: return 'i_torch';
        case EFFECT_TYPES.GROW_TIME: return GROW_BY_SKILL[payload.category || skill] || null;
        case EFFECT_TYPES.WOUND_TIME: return 'i_potion_round_red';
        case EFFECT_TYPES.LOADOUT_SLOTS: return SLOT_BY_KIND[payload.category] || null;
        case EFFECT_TYPES.PASSIVE_LAP: return 'i_candle_white';
        default: return null;
    }
}

/** That sprite as a URL: an item id goes through its item's sprite. */
export function outlineSrc(def) {
    const name = outlineSpriteName(def);
    if (!name) return null;
    const path = resolveSpritePath(getItem(name) || name);
    if (!path) return null;
    return path.startsWith('/') ? path : `/${path}`;
}
