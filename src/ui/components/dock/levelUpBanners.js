import * as Banners from '../../../systems/notifications/banners.js';
import { tokenName } from '../../../config/registries/tokenRegistry.js';
import { getHero } from '../../../systems/hero/HeroManager.js';
import { levelUpUnlockRows } from './levelUnlocks.js';

/**
 * A level-up's unlocks, one banner each, rising from the hero: each new recipe they can make,
 * each new task (a node or building they can now work) and each new item they can equip. Read off
 * the rules the game runs (`levelUnlocks.js`). One thing is one banner however often it is said
 * (its `groupKey`): a level-up told as several level events raises it once. Only the first of a
 * level-up's banners chimes.
 */

const hero = (heroId) => ({ type: 'hero', id: heroId });

/**
 * @param {{heroId: string, skillId: string, oldLevel?: number, newLevel: number}} levelUp
 * @param {{silent?: boolean}} [options] `silent`: straight into the hero's list (news already told)
 * @returns {number} banners raised
 */
export function pushUnlockBanners({ heroId, skillId, oldLevel, newLevel }, { silent = false } = {}) {
    if (!heroId || !skillId || !Number.isFinite(newLevel)) return 0;
    const who = getHero(heroId);
    const name = who?.name || '';
    const rows = levelUpUnlockRows(heroId, skillId, oldLevel, newLevel);
    const out = [
        ...rows.recipes.map(r => ({
            kind: 'unlockRecipe', key: r.id, name: r.name || r.id,
            sprite: r.outputs?.[0]?.itemId ? { kind: 'item', id: r.outputs[0].itemId } : null
        })),
        ...rows.tokens.map(d => ({ kind: 'unlockTask', key: d.id, name: tokenName(d.id) || d.name || d.id, sprite: { kind: 'token', id: d.id } })),
        ...rows.gear.map(i => ({ kind: 'unlockGear', key: i.id, name: i.name || i.id, sprite: { kind: 'item', id: i.id } }))
    ];
    out.forEach((u, i) => {
        Banners.push({
            kind: u.kind,
            groupKey: `${u.kind}:${heroId}:${u.key}`,
            parts: { hero: name, name: u.name },
            sprite: u.sprite,
            subjects: [hero(heroId)]
        }, { silent, mute: i > 0 });
    });
    return out.length;
}
