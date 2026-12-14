import { TARGET_CATEGORIES } from '../effects/constants.js';

/** How far down a `grows` chain the skill is looked for; a chain that loops ends here. */
const CHAIN_STEPS = 8;

/**
 * The skill a growing or resting Token's Grow Time narrows to: its own work skill (a resting vein's
 * Mining), or else that of the first Token down its `grows` chain with one (a Sapling's Tree, so
 * a Forestry-only rule reaches Oak Saplings), or else every skill.
 *
 * `defOf(typeId)` reads a Token type, so the game (`TileModifiers.growTimeOf`), the ledger and the
 * CMS's boost pack all narrow one way.
 *
 * @param {object|null} def the growing Token's definition
 * @param {(typeId: string) => object|null} defOf
 * @returns {string} a skill id, or `TARGET_CATEGORIES.ALL`
 */
export function growSkillOf(def, defOf) {
    for (let step = 0; step < CHAIN_STEPS && def; step++) {
        const skill = def.config?.skill;
        if (typeof skill === 'string' && skill.trim()) return skill;
        def = typeof def.grows?.into === 'string' ? defOf(def.grows.into) : null;
    }
    return TARGET_CATEGORIES.ALL;
}
