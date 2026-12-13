// Tests: a plain hero record with every skill, without the hero generator.
import { getAllSkillIds } from '../../config/registries/skillRegistry.js';

/** An idle hero at full health with every skill at `level`. */
export function allSkillsHero(id, level = 50) {
    const skills = {};
    for (const s of getAllSkillIds()) skills[s] = { level, xp: 0 };
    return { id, name: id, status: 'idle', level, skills, hp: { current: 100, max: 100 } };
}
