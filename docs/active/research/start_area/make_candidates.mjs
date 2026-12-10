// Start area (brief 1230 A1): writes candidates.json, every candidate's seed and settings with its shares and the
// fingerprints of the ground they make, and `today.json`, the same candidates without the Forest edge (what the game
// makes from those settings today). Nothing here changes the game.
//
//     node docs/active/research/start_area/make_candidates.mjs
import { writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { candidateGround, MAT, FOREST_WORD, FOREST_LOOK } from './startGround.mjs';
import { fingerprints } from './remake.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

/**
 * The picks, best first. `recipe` is the biome recipe the water and Stone are shaped by (the meadow's makes a
 * river, the forest's ponds); every candidate's grass is drawn as meadow. `forest` is the Forest edge's layer.
 */
const PICKS = [
    { letter: 'A', recipe: 'forest', seed: 384, side: 'E',
        description: 'Forest edge on the east, two joined ponds top left, a Stone patch bottom left, and the whole middle open meadow.',
        why: 'The most open middle for placing Tokens, each of the four grounds in its own corner, and no stream crossing the mat that the world around it would have to line up with.' },
    { letter: 'B', recipe: 'meadow', seed: 628, side: 'W',
        description: 'Forest edge on the west, a stream from the top right winding down into a lake at the bottom, a Stone patch bottom right beside it, open meadow in the middle and the north.' },
    { letter: 'C', recipe: 'forest', seed: 77, side: 'N',
        description: 'Forest edge along the north, a big pond bottom right and a smaller one in the middle, a Stone patch bottom left, open meadow round the middle pond.' },
    { letter: 'D', recipe: 'meadow', seed: 156, side: 'E',
        description: 'Forest edge on the east, a big lake on the west with a stream running from it along the top, Stone along the bottom left, wide open middle.' },
    { letter: 'E', recipe: 'meadow', seed: 196, side: 'S',
        description: 'Forest edge along the south, a pond top left with a stream running from it down to the south, a Stone patch on the east, open middle.' },
    { letter: 'F', recipe: 'forest', seed: 462, side: 'S',
        description: 'Forest edge along the south, a pond top right with two small ones below it, a Stone patch top left, wide open middle.' }
];

const across = (side) => side === 'W' || side === 'E';
const forestOf = ({ seed, side }) => ({ side, depth: across(side) ? 300 : 210, wander: across(side) ? 110 : 80, salt: seed, cells: [320, 110] });

const generator = execSync('git log -1 --format=%H -- src/systems/atlas src/config/groundRecipe.js', { cwd: here }).toString().trim();

const candidates = PICKS.map((p) => {
    const candidate = {
        letter: p.letter,
        label: `Candidate ${p.letter}`,
        description: p.description,
        ...(p.why ? { recommended: true, why: p.why } : {}),
        mat: { ...MAT },
        ground: { recipe: p.recipe, seed: p.seed },
        drawSeed: p.seed,
        forest: forestOf(p)
    };
    const made = candidateGround(candidate);
    return {
        ...candidate,
        shares: made.shares,
        made: { feature: made.terrain.recipe.feature, rolled: made.terrain.recipe.shares, ranges: made.terrain.recipe.ranges, ok: made.terrain.recipe.ok, hall: made.terrain.hall },
        fingerprints: fingerprints(made)
    };
});

const out = {
    about: 'Start area candidates (brief 1230 A1). Each remakes from its settings alone: storedGround({recipe, seed}) is a '
        + 'settled place made by shares with no Tokens (Layout.layout over GroundMaker.makeGround, the recipe\'s built-in '
        + 'ranges, the mat below); forestEdge(fine, forest) lays the Forest edge on its grass (research only); drawSeed is '
        + 'the Region seed the picture is drawn with, its grass drawn in the meadow look, the Forest edge as a second grass '
        + `word (${FOREST_WORD}) in the ${FOREST_LOOK} look. Shares are percent of the 32-unit cells.`,
    generatorCommit: generator,
    floor: 'Every terrain (Grass, Stone, Water) at least 10 % of the mat: groundRecipe.FLOOR, StarterCamp.CAMP_FLOOR.',
    candidates
};
writeFileSync(path.join(here, 'candidates.json'), `${JSON.stringify(out, null, 1)}\n`);
writeFileSync(path.join(here, 'today.json'), `${JSON.stringify({ candidates: candidates.map(c => ({ ...c, forest: null })) }, null, 1)}\n`);
for (const c of candidates) console.log(c.letter, c.ground.recipe, c.ground.seed, c.forest.side, JSON.stringify(c.shares), c.made.feature);
