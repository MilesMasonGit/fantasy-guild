import { getSkill } from '../../../config/registries/skillRegistry.js';
import { getAllTokenTypes } from '../../../config/registries/tokenRegistry.js';
import { contextRequirementsOf } from '../../../config/registries/recipePoolRegistry.js';
import { toolNamer, withArticle } from '../../../systems/effects/toolNames.js';

// a recipe in one line of words, for the gear badge hover

/** A skill's display name, falling back to its id. */
export const skillLabel = (skillId) => getSkill(skillId)?.name || skillId || 'Unknown';

/** "an anvil, an Iron Pickaxe or better" — the context Tokens a recipe needs beside it, or null. */
export function contextSummary(recipe) {
    const requirements = contextRequirementsOf(recipe);
    if (!requirements.length) return null;
    const tool = toolNamer(getAllTokenTypes());
    return requirements.map(c => withArticle(tool(c.tag, c.minTier))).join(', ');
}
