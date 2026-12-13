// Micro-benchmarks of the tick's hot paths (`npm run bench:micro -- bench/micro/hotpaths.bench.js`).
//
// Each case times one engine question the tick asks over and over, on a board built for it. The
// file is committed before the change it measures, so the same cases run on the commit before a
// candidate and on the candidate itself: the A/B is the two runs of this file, back to back.
//
//   Whole-mat search (`MatPlacement.findSpotAnywhere`, asked every tick by a station whose finished
//   cycle makes a Token with no room on the mat, through `Placement.hasRoomForProduct`):
//     - a 2×2 on a mat full for it, the board unchanged between asks (what a waiting station does
//       on a quiet mat);
//     - the same, with one Token re-set where it stands before each ask, so nothing a search reads
//       is as it was (a waiting station on a busy mat: a step, a spawn or a move every tick).

import '../lib/prelude.mjs';
import { bench, describe } from 'vitest';
import { boot } from '../lib/harness.mjs';
import * as fixtures from '../fixtures.mjs';
import * as BoardState from '../../src/systems/board/BoardState.js';
import * as MatPlacement from '../../src/systems/board/MatPlacement.js';
import { registerTokenTypes } from '../../src/config/registries/tokenRegistry.js';
import { setMatTuning } from '../../src/config/matTuning.js';
import { pinMat, S2_MAT, CAP_MAT } from '../scenarios/referenceMat.mjs';
import { MAT_STEPS, MAT_ASPECT } from '../../src/config/matSize.js';

registerTokenTypes({
    /** A 2×2 a station makes: no gap on a 160 u lattice of 1×1s holds one. */
    micro_big_product: {
        id: 'micro_big_product', name: 'Micro Big Product', tokenType: 'passive', rarity: 'common',
        theme: 'fixture', uses: null, size: 2, sprite: 's_industry', requiresHero: false, config: null
    }
});

const MATS = [
    { name: 'shipped mat', steps: MAT_STEPS, aspect: MAT_ASPECT },
    { name: "S2's mat", ...S2_MAT },
    { name: 'cap mat', ...CAP_MAT }
];

/**
 * A mat filled with 1×1 passives on a 160 u lattice: no point on it is 208 u from every one of them,
 * so a 2×2 has no room anywhere. The station stands at the first lattice point.
 */
function fullMat(mat) {
    boot(1);
    const { w, h } = pinMat(setMatTuning, mat.steps, mat.aspect);
    setMatTuning('tokenCap', 2000);
    const points = fixtures.lattice(w, h, 160, 80);
    const placed = points.map(p => fixtures.placeAt('fixture_passive', p.x, p.y));
    const station = placed[0];
    if (MatPlacement.findSpotAnywhere('micro_big_product', { x: station.x, y: station.y }, { plan: {} })) {
        throw new Error(`hotpaths: the ${mat.name} still has room for a 2×2`);
    }
    return { station: { x: station.x, y: station.y }, mover: placed[placed.length - 1], count: placed.length };
}

for (const mat of MATS) {
    describe(`findSpotAnywhere, ${mat.name}`, () => {
        let board;
        const options = { time: 1000, warmupTime: 200, setup: () => { board = fullMat(mat); } };

        bench('2×2 with no room, board unchanged between asks', () => {
            MatPlacement.findSpotAnywhere('micro_big_product', board.station);
        }, options);

        bench('2×2 with no room, a Token re-set before each ask', () => {
            BoardState.setTokenPoint(board.mover.id, board.mover.x, board.mover.y);
            MatPlacement.findSpotAnywhere('micro_big_product', board.station);
        }, options);
    });
}
