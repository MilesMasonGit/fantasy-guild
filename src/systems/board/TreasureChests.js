// a finished cycle's chance at its skill's Treasure Chest

import { ITEMS } from '../../config/registries/itemRegistry.js';
import { chestItemFor } from '../../config/registries/chestTables.js';
import { chestChanceOf } from './chestChance.js';
import * as SpriteLayer from './SpriteLayer.js';
import * as RareDrops from './RareDrops.js';

/**
 * Roll a finished cycle's Treasure Chest: at the hero's chest chance for `skill`
 * (`chestChanceOf`), one of `skill`'s chest (`chestTables.chestItemFor`). `{ itemId, chance }` on a
 * hit, else null. One draw, only for a chance between 0 and 100 and a skill that has a chest.
 *
 * ⚠️ The bench's work check pins the `Math.random` stream: with no chance (every hero today) or no
 * chest for the skill, nothing is drawn and nothing is looked up past the chance.
 */
export function rollChestDrop(instanceId, heroId, skill, random = Math.random) {
    if (!skill) return null;
    const chance = Math.min(100, Number(chestChanceOf(heroId, skill, instanceId ?? undefined)) || 0);
    if (!(chance > 0)) return null;
    const itemId = chestItemFor(ITEMS, skill);
    if (!itemId) return null;
    if (chance < 100 && !(random() * 100 < chance)) return null;
    return { itemId, chance };
}

/**
 * A finished cycle's Treasure Chest, landed beside Token `instanceId` as loot (one chest, never
 * widened by Yield or Double Loot) and marked as a drop at its chance. The chest's id when one
 * landed, else null.
 */
export function dropChest(instanceId, heroId, skill) {
    const hit = rollChestDrop(instanceId, heroId, skill);
    if (!hit) return null;
    RareDrops.noteDrop(SpriteLayer.addSprite('item', hit.itemId, 1, instanceId), hit.chance);
    return hit.itemId;
}
