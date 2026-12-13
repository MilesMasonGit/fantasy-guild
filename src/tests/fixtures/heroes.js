// Tests: plain hero records, without the hero generator.

/** An idle hero at full health holding only `skills` (`{ skillId: level }`). */
export function skillHero(id, skills, { level = 50 } = {}) {
    const out = {};
    for (const [s, skillLevel] of Object.entries(skills)) out[s] = { level: skillLevel, xp: 0 };
    return { id, name: id, status: 'idle', level, skills: out, hp: { current: 100, max: 100 } };
}
