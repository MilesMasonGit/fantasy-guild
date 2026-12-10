// Start area (brief 1230 A1): the remake check. Makes every candidate of candidates.json again from its recorded
// seed and settings alone, twice in this process (the ground maker's memo bypassed by making all the others in
// between), and compares the sha-256 of the stored ground, of the Forest edge and of the shares with what
// candidates.json recorded when it was written (another process). Exits 1 on any difference.
//
//     node docs/active/research/start_area/remake.mjs
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { candidateGround } from './startGround.mjs';

const sha = (text) => createHash('sha256').update(text).digest('hex');

/** The fingerprints of a candidate's ground: its stored record, its Forest edge and its shares. */
export function fingerprints(made) {
    return {
        terrain: sha(JSON.stringify(made.terrain)),
        forest: sha(Buffer.from(made.forest)),
        shares: sha(JSON.stringify(made.shares))
    };
}

const settingsOf = (c) => ({ letter: c.letter, ground: c.ground, drawSeed: c.drawSeed, forest: c.forest });

if (process.argv[1] && process.argv[1].endsWith('remake.mjs')) {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const { candidates } = JSON.parse(readFileSync(path.join(here, 'candidates.json'), 'utf8'));
    // More candidates than the ground maker keeps in its memo (4), so the second pass makes every mat afresh.
    if (candidates.length <= 4) throw new Error('the memo would serve the second pass: needs five or more candidates');
    const passes = [1, 2].map(() => candidates.map(c => fingerprints(candidateGround(settingsOf(c)))));
    let bad = 0;
    candidates.forEach((c, i) => {
        const same = ['terrain', 'forest', 'shares'].every(k => passes[0][i][k] === c.fingerprints[k] && passes[1][i][k] === c.fingerprints[k]);
        if (!same) bad++;
        console.log(`${c.letter}: ${same ? 'same' : 'DIFFERENT'} (stored ground ${passes[0][i].terrain.slice(0, 12)}, Forest edge ${passes[0][i].forest.slice(0, 12)})`);
    });
    console.log(bad ? `${bad} candidate(s) did not remake` : `all ${candidates.length} candidates remade identically, twice, against the recorded fingerprints`);
    process.exit(bad ? 1 : 0);
}
