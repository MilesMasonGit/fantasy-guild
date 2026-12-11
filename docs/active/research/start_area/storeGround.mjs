// Start area: writes the picked candidate's ground into the game, as `src/config/startGround.js`. Makes the ground
// again from its seed and settings alone (startGround.storedGround), refuses unless it is byte for byte the ground
// candidates.json fingerprinted for the pick page, and stores it whole with the seed and settings it came from.
// Run only to replace the start ground (every new game's start changes with it):
//
//     node docs/active/research/start_area/storeGround.mjs F
import { readFileSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { candidateGround, MAT, BIOME } from './startGround.mjs';
import { fingerprints } from './remake.mjs';
import { BIOME_RECIPES } from '../../../../src/config/groundRecipe.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const letter = String(process.argv[2] || '').toUpperCase();
const { candidates } = JSON.parse(readFileSync(path.join(here, 'candidates.json'), 'utf8'));
const picked = candidates.find(c => c.letter === letter);
if (!picked) throw new Error(`No candidate ${letter || '(none given)'}: pass one of ${candidates.map(c => c.letter).join(', ')}`);

const made = candidateGround({ ground: picked.ground });
const prints = fingerprints(made);
if (prints.terrain !== picked.fingerprints.terrain || prints.shares !== picked.fingerprints.shares) {
    throw new Error(`Candidate ${letter} no longer remakes as the pick page showed it: the generator changed since. Pick again.`);
}

const commit = execSync('git rev-parse HEAD', { cwd: root }).toString().trim();
const record = {
    id: `${BIOME}_${picked.ground.seed}`,
    biome: BIOME,
    seed: picked.ground.seed,
    drawSeed: picked.drawSeed,
    mat: { ...MAT },
    shares: copy(BIOME_RECIPES[BIOME].shares),
    made: {
        by: 'docs/active/research/start_area/startGround.mjs storedGround({ seed }): Layout.layout of a Meadow place with no Tokens',
        commit,
        candidate: picked.letter,
        fingerprint: prints.terrain,
        percent: made.shares
    },
    terrain: made.terrain
};

function copy(v) {
    return JSON.parse(JSON.stringify(v));
}

const body = JSON.stringify(record, null, 4)
    .replace(/"(\w+)":/g, '$1:')
    .replace(/"/g, '\'');
const out = `// the start ground: the Meadow every new game's Starter Camp stands on, made once by the ground maker and stored whole

/**
 * ⚠️ Generated: do not edit by hand. \`docs/active/research/start_area/storeGround.mjs\` writes it from the
 * picked candidate's seed and settings, and only when the ground comes out byte for byte as the pick page
 * showed it (\`made.fingerprint\`, the sha-256 of \`terrain\` as JSON). \`terrain\` is the record
 * \`Layout.layout\` stores for a place, on the mat it was made for (\`mat\`); \`StartGround.js\` fits it to the
 * mat a game is played on. Nothing remakes it at a new game, so a later change to the ground maker changes no
 * game's start.
 */
export const START_GROUND = ${body};
`;
writeFileSync(path.join(root, 'src/config/startGround.js'), out);
console.log(`Stored candidate ${letter} (${record.id}, ${JSON.stringify(made.shares)}) from commit ${commit.slice(0, 9)}`);
