import { getSkill } from '../../../config/registries/skillRegistry.js';

/** A skill's display name, falling back to its id. */
export const skillLabel = (skillId) => getSkill(skillId)?.name || skillId || 'Unknown';
