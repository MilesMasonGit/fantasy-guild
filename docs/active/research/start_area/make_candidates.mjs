// Start area (brief 1230 A1): writes candidates.json, every candidate's seed and settings with its shares, what the
// game's own checks said of it, and the fingerprints of the ground it makes. Nothing here changes the game.
//
//     node docs/active/research/start_area/make_candidates.mjs
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { candidateGround, MAT, BIOME } from './startGround.mjs';
import { fingerprints } from './remake.mjs';
import { FLOOR } from '../../../../src/config/groundRecipe.js';

const here = path.dirname(fileURLToPath(import.meta.url));

/** The picks, best first: Meadow seeds chosen from scan.mjs's read of seeds 1 to 800. */
const PICKS = [
    { letter: 'A', seed: 196,
        description: 'A lake in the top left with a stream running from it down the west side, a Stone patch on the east, and the whole middle open meadow.',
        why: 'The water and the Stone keep to opposite edges, so the middle is one wide open meadow for the Hall, the Forests and the other Tokens, with fishing and mining a short walk either way.' },
    { letter: 'B', seed: 628,
        description: 'A stream from the right edge winding into a lake at the bottom, a Stone patch bottom right beside it, and the west half all open meadow.' },
    { letter: 'C', seed: 9,
        description: 'A stream down the east side feeding a lake at the bottom middle, Stone along the west edge, and an open middle between them.' },
    { letter: 'D', seed: 156,
        description: 'A big lake on the west with a stream running from it along the top, a Stone patch along the bottom, and a wide open middle.' },
    { letter: 'E', seed: 644,
        description: 'A stream that splits in two across the top, a lake on the bottom of the east edge, Stone down the west side, and an open middle.' },
    { letter: 'F', seed: 265,
        description: 'A big lake along the east side fed by a short stream at the top edge, a pond top left, a Stone patch bottom left, and the most open middle of all.' }
];

const generator = execSync('git log -1 --format=%H -- src/systems/atlas src/config/groundRecipe.js', { cwd: here }).toString().trim();

const candidates = PICKS.map((p) => {
    const candidate = {
        letter: p.letter,
        label: `Candidate ${p.letter}`,
        description: p.description,
        ...(p.why ? { recommended: true, why: p.why } : {}),
        mat: { ...MAT },
        ground: { biome: BIOME, seed: p.seed },
        drawSeed: p.seed
    };
    const made = candidateGround(candidate);
    const r = made.terrain.recipe;
    const floor = Object.values(made.shares).every(v => v >= FLOOR * 100);
    if (!r.ok || !floor) throw new Error(`${p.letter} (seed ${p.seed}) misses the generator's checks or the floor`);
    return {
        ...candidate,
        shares: made.shares,
        checks: { generatorOk: r.ok, meetsFloor: floor, feature: r.feature, rolled: r.shares, ranges: r.ranges, attempt: r.attempt, fixups: r.fixups },
        fingerprints: fingerprints(made)
    };
});

const out = {
    about: 'Start area candidates (brief 1230 A1): plain Meadow places from the normal generator, nothing added. Each remakes '
        + 'from its settings alone: startGround.storedGround({seed}) is what Layout.layout stores for a Meadow world place with no '
        + 'Tokens (GroundMaker.makeGround with the meadow recipe and its built-in ranges, the world tables authoring none, '
        + 'on the mat below); drawSeed is the Region seed the picture is drawn with (the grass and scatter only). Shares are '
        + 'percent of the 32-unit cells; checks.generatorOk is the ground maker\'s own judge (floor, ranges, a six-Token '
        + 'region of each terrain, a dry spot for the Hall).',
    forPhaseA2: 'Owner ruling 2026-12-10: the start place stores the made ground itself (the stored terrain record, as '
        + 'storedGround returns it), plus the seed and settings it came from, so a later change to the generator does not '
        + 'change every game\'s start place. The fingerprints below hold for the generator at generatorCommit.',
    generatorCommit: generator,
    floor: `Every terrain (Grass, Stone, Water) at least ${FLOOR * 100} % of the mat: groundRecipe.FLOOR, StarterCamp.CAMP_FLOOR.`,
    candidates
};
writeFileSync(path.join(here, 'candidates.json'), `${JSON.stringify(out, null, 1)}\n`);
for (const c of candidates) console.log(c.letter, c.ground.seed, JSON.stringify(c.shares), c.checks.feature, c.checks.generatorOk);
